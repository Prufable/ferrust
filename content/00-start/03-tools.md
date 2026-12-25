---
title: The toolchain: rustup, cargo and rustc
lead: Installing Rust, building and testing with Cargo, build profiles, and language editions.
minutes: 15
sources:
- The Cargo Book, Getting Started <https://doc.rust-lang.org/cargo/getting-started/>
- The Edition Guide <https://doc.rust-lang.org/edition-guide/>
- The rustc Book, What is rustc? <https://doc.rust-lang.org/rustc/what-is-rustc.html>
---
A C++ project requires a choice of compiler, build system, package manager, test framework and formatter. The standard Rust distribution includes all of these.

```sh title="Installation on Linux and macOS"
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
cargo new hello
cd hello
cargo run
```

On Windows, download the installer from [rustup.rs](https://rustup.rs) instead.

## Components

- **rustup** installs compilers and keeps them up to date. A new stable version arrives every six weeks.
- **cargo** is the build tool and package manager. It downloads dependencies, builds, runs and tests projects, and generates documentation.
- **rustc** is the compiler. It is normally invoked through Cargo, once per crate.

| Command | C++ equivalent |
|---|---|
| `cargo check` | Checking syntax and types only. Much faster than a build |
| `cargo run` | Build, then run |
| `cargo build --release` | `-O3` |
| `cargo test` | GoogleTest and CTest |
| `cargo clippy` | clang-tidy |
| `cargo fmt` | clang-format, with a standard style |
| `cargo doc --open` | Doxygen |
| `cargo add serde` | Editing vcpkg.json or conanfile.txt |

`cargo check` reports all compiler errors without generating code, which makes it suitable for frequent use during development.

## Crates

C++ compiles each `.cpp` file on its own, after pasting in its headers. Rust compiles a whole **crate** at once: `main.rs` or `lib.rs`, plus every module it names. There are no headers and no forward declarations. The order of functions in a file does not matter.

```rust
fn main() {
    println!("{}", later());
}

fn later() -> &'static str {
    "declared after its use"
}
```

```order title="Order the steps that cargo run performs"
Read `Cargo.toml` to find out what the project needs
Choose exact versions, and write them to `Cargo.lock`
Download the source code of the dependencies
Call `rustc` for each dependency, those without dependencies of their own first
Call `rustc` for your crate, and link the program
Start the program
```

`Cargo.lock` makes builds reproducible on other machines. It should be committed to version control.

## Build profiles

`cargo build` makes a debug build: no optimisation, and integer overflow is checked. `--release` optimises and turns that check off. Performance measurements of debug builds are not meaningful, because iterators and other abstractions rely on optimisation.

```rust panics title="Overflow in a debug build"
fn main() {
    let mut n: u8 = 250;
    for _ in 0..10 {
        n += 1;
    }
    println!("{n}");
}
```

A release build prints 4 instead. Both outcomes are defined by the language.

## Editions

Rust guarantees that code which compiles today will compile with later versions. Changes that would break existing code, such as new keywords, are introduced through **editions**. Each crate declares its edition, and the compiler supports all of them.

```toml title="Cargo.toml"
[package]
name = "hello"
version = "0.1.0"
edition = "2024"

[dependencies]
```

There are four editions: 2015, 2018, 2021 and 2024. They differ from `-std=c++20` in two respects:

- An edition does not decide which library features you get. The compiler version does that.
- Crates of different editions can be linked together. An edition applies to a single crate.

:::rule
An edition may change syntax, lints, macro behaviour and some details of meaning, such as when temporaries are dropped. It may not affect how compiled crates interact. `cargo fix --edition` automates most of the migration.
:::

All examples in this course use edition 2024.

```rust exercise title="Saturating and checked addition"
/// Adds two volumes. The result stops at 255 instead of overflowing.
pub fn louder(a: u8, b: u8) -> u8 {
    a + b
}

/// Adds two sizes, or returns None if the result does not fit.
pub fn total(a: u32, b: u32) -> Option<u32> {
    Some(a + b)
}
--- hint
Integers have methods for this: `saturating_add`, `checked_add`, `wrapping_add` and `overflowing_add`.
--- solution
/// Adds two volumes. The result stops at 255 instead of overflowing.
pub fn louder(a: u8, b: u8) -> u8 {
    a.saturating_add(b)
}

/// Adds two sizes, or returns None if the result does not fit.
pub fn total(a: u32, b: u32) -> Option<u32> {
    a.checked_add(b)
}
--- tests
    #[test]
    fn volume_stops() {
        assert_eq!(louder(100, 20), 120);
        assert_eq!(louder(250, 20), 255);
    }
    #[test]
    fn sizes_may_not_fit() {
        assert_eq!(total(1, 2), Some(3));
        assert_eq!(total(u32::MAX, 1), None);
    }
```

```quiz
What does `cargo check` leave out?
- Type checking
- Borrow checking
+ Producing machine code
> It runs the whole front half of the compiler, so you see every error, and skips the slow half.
A 2024 crate depends on a 2018 crate. What happens?
- The build fails
+ They link normally
- The older one is upgraded
> The edition is a per-crate setting that ends at the crate's border.
What does Rust use where C++ has `std::variant`? (from chapter 2)
+ `enum`
- `union`
- `dyn Trait`
> Rust enums can carry data, and `match` checks that every case is handled.
```
