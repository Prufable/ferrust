---
title: Compatibility and publishing
lead: Semantic versioning for Rust interfaces, minimum supported Rust versions, edition migration, and publishing a crate.
minutes: 15
sources:
- The Cargo Book, SemVer Compatibility <https://doc.rust-lang.org/cargo/reference/semver.html>
- The Cargo Book, Publishing on crates.io <https://doc.rust-lang.org/cargo/reference/publishing.html>
- The Edition Guide, Rust 2024 <https://doc.rust-lang.org/edition-guide/rust-2024/index.html>
- RFC 1105, API evolution <https://rust-lang.github.io/rfcs/1105-api-evolution.html>
---
Cargo relies on version numbers to select compatible releases. A release that breaks its dependants without a new major version affects every project that runs `cargo update`.

## Major and minor changes

| Change | Release |
|---|---|
| Remove or rename a public item | Major |
| Add a required method to a trait that others can implement | Major |
| Add a variant to an enum without `#[non_exhaustive]` | Major |
| Add a public field to a struct whose fields are all public | Major |
| Tighten a generic bound | Major |
| Add a function, type or trait method with a default | Minor |
| Loosen a generic bound | Minor, usually |
| Raise the minimum supported Rust version | Minor by convention |
| Correct a defect | Patch |

Some minor changes can still break code. For example, a new trait method may conflict with a method of the same name from another trait. RFC 1105 defines these as acceptable, because the user can always resolve them by writing the full path.

`cargo semver-checks` compares a crate with its last published version and reports violations.

The following change appears harmless but is breaking. Consider which existing calls would no longer compile:

```compare
// Version 1.0
pub fn total(items: &[u32]) -> u32
---
// Version 1.1
pub fn total<T: Into<u32> + Copy>(items: &[T]) -> u32
```

A call `total(&[])` compiled in version 1.0. In version 1.1 the type `T` cannot be inferred.

## Types from other crates

If a public signature contains a type from a dependency, that dependency is part of the interface. Changing its major version is then a breaking change. For this reason, libraries avoid exposing types from crates that have not reached version 1.0, or place such implementations behind a feature.

## Minimum supported Rust version

`rust-version` in `Cargo.toml` states the oldest compiler that can build the crate. Cargo reports a clear error for older compilers, and from resolver version 3 it prefers dependency versions that support the stated version. Verify the value in continuous integration by building with that compiler.

## Migrating to a new edition

```sh
cargo fix --edition        # apply changes that work in both editions
# change edition = "2024" in Cargo.toml
cargo test
```

Edition 2024 includes the following changes:

- `return impl Trait` captures all lifetime parameters in scope by default.
- Temporaries in the tail expression of a block are dropped before local variables.
- `extern` blocks must be written `unsafe extern`, and `#[no_mangle]` as `#[unsafe(no_mangle)]`.
- References to `static mut` are denied by default.
- `gen` is a reserved keyword.

## Publishing

```sh
cargo login
cargo publish --dry-run
cargo publish
```

A published version is permanent. It cannot be changed or deleted, so that existing builds continue to work. `cargo yank` marks a version so that no new project selects it, but lock files that contain it remain valid.

Before the first release, check the following:

```toml title="Cargo.toml"
[package]
description = "Conversions between units of length"
license = "MIT OR Apache-2.0"
repository = "https://github.com/example/units"
documentation = "https://docs.rs/units"
categories = ["science"]
keywords = ["units", "length"]
exclude = ["/benches/data"]
```

- `cargo package --list` shows the files that will be uploaded. Verify that it contains no credentials.
- A changelog should describe each release from the perspective of a user.
- `MIT OR Apache-2.0` is the usual licence for Rust libraries.

```order title="Order the steps for a breaking release"
Mark the old interface with `#[deprecated]` in a minor release, and name the replacement
Give dependants time to migrate
Remove the old interface
Increase the major version and describe the migration in the changelog
Run `cargo publish --dry-run`, then `cargo publish`
```

:::cpp
C++ libraries must also consider binary compatibility: adding a private member changes the size of a class and breaks programs compiled against the old version. Rust crates are compiled from source with a single compiler, so only source compatibility matters. The exception is a library with a C interface.
:::

:::rule
A crate has different types in each of its versions. If two versions are present in one build, values of one cannot be passed to the other. The **semver trick** avoids this for widely used types: the old major version depends on the new one and re-exports its types.
:::

```rust exercise title="Classify a change"
#[derive(Debug, PartialEq, Clone, Copy, PartialOrd, Eq, Ord)]
pub enum Release {
    Patch,
    Minor,
    Major,
}

pub enum Change {
    FixDefect,
    AddFunction,
    RemoveFunction,
    AddTraitMethod { has_default: bool, sealed: bool },
    AddVariant { non_exhaustive: bool },
}

/// The release required for a set of changes. No changes need a patch release.
pub fn required(changes: &[Change]) -> Release {
    todo!()
}

/// The next version. Before 1.0.0, a breaking change increases the minor version,
/// and any other change the patch version.
pub fn next(version: (u32, u32, u32), release: Release) -> (u32, u32, u32) {
    todo!()
}
--- hint
Map each change to a `Release` and take the maximum, which the derived `Ord` provides. A new method without a default is compatible only if the trait is sealed.
--- solution
#[derive(Debug, PartialEq, Clone, Copy, PartialOrd, Eq, Ord)]
pub enum Release {
    Patch,
    Minor,
    Major,
}

pub enum Change {
    FixDefect,
    AddFunction,
    RemoveFunction,
    AddTraitMethod { has_default: bool, sealed: bool },
    AddVariant { non_exhaustive: bool },
}

/// The release required for a set of changes. No changes need a patch release.
pub fn required(changes: &[Change]) -> Release {
    changes
        .iter()
        .map(|c| match c {
            Change::FixDefect => Release::Patch,
            Change::AddFunction => Release::Minor,
            Change::RemoveFunction => Release::Major,
            Change::AddTraitMethod { has_default: false, sealed: false } => Release::Major,
            Change::AddTraitMethod { .. } => Release::Minor,
            Change::AddVariant { non_exhaustive: true } => Release::Minor,
            Change::AddVariant { non_exhaustive: false } => Release::Major,
        })
        .max()
        .unwrap_or(Release::Patch)
}

/// The next version. Before 1.0.0, a breaking change increases the minor version,
/// and any other change the patch version.
pub fn next(version: (u32, u32, u32), release: Release) -> (u32, u32, u32) {
    match (version, release) {
        ((0, minor, _), Release::Major) => (0, minor + 1, 0),
        ((0, minor, patch), _) => (0, minor, patch + 1),
        ((major, _, _), Release::Major) => (major + 1, 0, 0),
        ((major, minor, _), Release::Minor) => (major, minor + 1, 0),
        ((major, minor, patch), Release::Patch) => (major, minor, patch + 1),
    }
}
--- tests
    #[test]
    fn classifies() {
        assert_eq!(required(&[]), Release::Patch);
        assert_eq!(required(&[Change::FixDefect, Change::AddFunction]), Release::Minor);
        assert_eq!(required(&[Change::AddVariant { non_exhaustive: false }]), Release::Major);
        assert_eq!(required(&[Change::AddTraitMethod { has_default: false, sealed: true }]), Release::Minor);
    }
    #[test]
    fn numbers() {
        assert_eq!(next((1, 4, 2), Release::Major), (2, 0, 0));
        assert_eq!(next((1, 4, 2), Release::Minor), (1, 5, 0));
        assert_eq!(next((0, 4, 2), Release::Major), (0, 5, 0));
        assert_eq!(next((0, 4, 2), Release::Minor), (0, 4, 3));
    }
```

```quiz
What does `cargo yank` do?
- It deletes a version
+ It prevents new projects from selecting a version
- It replaces a version
> Existing lock files that contain the version continue to work.
Your public function returns a type from the crate `uuid` 1.x. When may you change to `uuid` 2.x?
- In any minor release
+ In a new major release
- Never
> The type is part of your interface, and the two versions have different types.
How are invalid states excluded in the typestate pattern? (from chapter 34)
+ Each state is a separate type, and transitions consume the old one
- A run-time check in each method
- A private enum
> Operations that are not permitted in a state do not exist for its type.
```
