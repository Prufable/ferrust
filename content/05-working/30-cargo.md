---
title: Cargo in depth
lead: Manifests, version requirements, features, profiles, workspaces and dependency auditing.
minutes: 20
sources:
- The Cargo Book, Specifying Dependencies <https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html>
- The Cargo Book, Features <https://doc.rust-lang.org/cargo/reference/features.html>
- The Cargo Book, Profiles <https://doc.rust-lang.org/cargo/reference/profiles.html>
- The Cargo Book, Workspaces <https://doc.rust-lang.org/cargo/reference/workspaces.html>
---
Cargo combines the functions of CMake, a package manager and a test runner. A project is described by its manifest, `Cargo.toml`.

```toml title="Cargo.toml"
[package]
name = "ledger"
version = "0.3.1"
edition = "2024"
rust-version = "1.90"

[dependencies]
serde = { version = "1", features = ["derive"] }
rand = { version = "0.8", optional = true }
parser = { path = "../parser" }

[dev-dependencies]
proptest = "1"

[build-dependencies]
cc = "1"
```

`dev-dependencies` are available to tests, examples and benchmarks only. `build-dependencies` are available to the build script described in chapter 50.

## Version requirements

A requirement such as `"1.4.2"` is not an exact version. It accepts every version that is **compatible** according to semantic versioning.

| Requirement | Accepted versions |
|---|---|
| `1.4.2` | 1.4.2 up to, but not including, 2.0.0 |
| `0.4.2` | 0.4.2 up to, but not including, 0.5.0 |
| `0.0.3` | 0.0.3 only |
| `~1.4.2` | 1.4.2 up to, but not including, 1.5.0 |
| `=1.4.2` | 1.4.2 only |

Before version 1.0, a change of the second number counts as incompatible.

The resolver selects one version for all compatible requirements. If two dependencies require incompatible versions of the same crate, both are included in the program. Their types are then different types, even if they have the same name, which explains errors of the form "expected `Uuid`, found `Uuid`". `cargo tree -d` lists such duplicates.

`cargo update` selects newer compatible versions and writes them to `Cargo.lock`.

## Features

A feature is a named option that enables code or optional dependencies.

```toml title="Cargo.toml"
[features]
default = ["std"]
std = []
random = ["dep:rand"]
```

```rust show
#[cfg(feature = "random")]
pub fn random_id() -> u64 {
    rand::random()
}
```

Features are **additive**. If two crates in a build use the same dependency with different features, it is compiled once with the union of both sets. A feature must therefore never remove functionality or change the behaviour of existing code. For this reason a feature is called `std` and not `no_std`.

## Profiles

A profile defines compiler settings. `dev` and `release` are predefined.

```toml title="Cargo.toml"
[profile.release]
lto = "thin"
codegen-units = 1
panic = "abort"
strip = "symbols"

[profile.dev.package."*"]
opt-level = 2
```

`lto` enables optimisation across crates, and `codegen-units = 1` allows better optimisation. Both increase compile time. The last section optimises all dependencies in debug builds while the current package remains unoptimised, which is useful for graphics or numerical code. Only the profile settings of the top-level package are used; those of dependencies are ignored.

## Project layout

```text title="Files that Cargo recognises"
Cargo.toml
Cargo.lock
build.rs              build script
src/lib.rs            library crate
src/main.rs           binary crate, named after the package
src/bin/tool.rs       additional binary
examples/demo.rs      cargo run --example demo
tests/api.rs          integration test, a separate crate
benches/speed.rs      benchmark
```

A common structure places the logic in the library and keeps `main.rs` small. The binary then uses the library like any other crate, and integration tests can access it.

## Workspaces

A workspace is a set of packages that share one `Cargo.lock` and one output directory.

```toml title="Cargo.toml of the workspace"
[workspace]
members = ["crates/*"]
resolver = "3"

[workspace.dependencies]
serde = { version = "1", features = ["derive"] }

[workspace.lints.clippy]
unwrap_used = "warn"
```

Members refer to the shared definitions with `serde.workspace = true` and `[lints] workspace = true`. Dividing a large crate into several also improves compile time, because crates are compiled in parallel and unchanged crates are not compiled again.

## Dependencies as a risk

Each dependency executes code on the development machine, through build scripts and procedural macros, and in the final program. The following tools support a review:

| Command | Purpose |
|---|---|
| `cargo tree` | Show the dependency graph |
| `cargo audit` | Report known vulnerabilities |
| `cargo deny check` | Check licences, sources and duplicates |
| `cargo vet` | Record which versions have been reviewed |
| `cargo build --locked` | Fail if `Cargo.lock` would have to change |

`--locked` should be used in continuous integration.

:::rule
`Cargo.lock` is used only for the top-level package or workspace. When a crate is used as a dependency, its lock file is ignored and its version requirements are resolved again. The manifest must therefore state the lowest version that the crate really needs.
:::

```rust exercise title="Compatibility of versions"
/// Whether Cargo accepts version `found` for the requirement `wanted`.
/// Both are given as (major, minor, patch), without pre-releases.
pub fn accepts(wanted: (u32, u32, u32), found: (u32, u32, u32)) -> bool {
    todo!()
}
--- hint
Tuples are compared from left to right, so `found >= wanted` is the first condition. The second is that the leftmost non-zero number of `wanted` is unchanged in `found`.
--- solution
/// Whether Cargo accepts version `found` for the requirement `wanted`.
/// Both are given as (major, minor, patch), without pre-releases.
pub fn accepts(wanted: (u32, u32, u32), found: (u32, u32, u32)) -> bool {
    let compatible = match wanted {
        (0, 0, patch) => found == (0, 0, patch),
        (0, minor, _) => found.0 == 0 && found.1 == minor,
        (major, _, _) => found.0 == major,
    };
    compatible && found >= wanted
}
--- tests
    #[test]
    fn after_one() {
        assert!(accepts((1, 4, 2), (1, 4, 2)));
        assert!(accepts((1, 4, 2), (1, 9, 0)));
        assert!(!accepts((1, 4, 2), (1, 4, 1)));
        assert!(!accepts((1, 4, 2), (2, 0, 0)));
    }
    #[test]
    fn before_one() {
        assert!(accepts((0, 4, 2), (0, 4, 9)));
        assert!(!accepts((0, 4, 2), (0, 5, 0)));
        assert!(accepts((0, 0, 3), (0, 0, 3)));
        assert!(!accepts((0, 0, 3), (0, 0, 4)));
    }
```

```quiz
Two dependencies enable different features of the same crate. What does Cargo do?
- It reports an error
- It compiles the crate twice
+ It compiles the crate once with both sets of features
> Features must be additive for this to work.
Which versions does the requirement `0.4.2` accept?
- 0.4.2 up to 1.0.0
+ 0.4.2 up to 0.5.0
- 0.4.2 only
> Before 1.0, a change of the minor version is treated as incompatible.
What does `Read::read` returning `Ok(0)` mean? (from chapter 29)
+ The end of the input was reached
- No data is available yet
- An error occurred
> For a non-empty buffer, zero bytes indicates the end.
```
