---
title: Attributes, conditional compilation and build scripts
lead: `cfg` and `cfg_attr`, platform-specific code, and code generation with `build.rs`.
minutes: 15
sources:
- The Reference, Attributes and Conditional compilation <https://doc.rust-lang.org/reference/conditional-compilation.html>
- The Cargo Book, Build Scripts <https://doc.rust-lang.org/cargo/reference/build-scripts.html>
---
## Conditional compilation

`#[cfg(...)]` includes an item only if a condition holds. It replaces `#ifdef`, with an important difference: it applies to complete syntactic items, and code that is excluded must still consist of valid tokens.

```rust
#[cfg(target_pointer_width = "64")]
const WORD: &str = "64-bit";
#[cfg(not(target_pointer_width = "64"))]
const WORD: &str = "not 64-bit";

#[cfg(unix)]
fn line_end() -> &'static str {
    "\n"
}
#[cfg(windows)]
fn line_end() -> &'static str {
    "\r\n"
}
#[cfg(not(any(unix, windows)))]
fn line_end() -> &'static str {
    "\n"
}

fn main() {
    println!("{} {:?}", WORD.len() > 3, line_end());
    if cfg!(debug_assertions) {
        println!("debug build");
    }
}
```

| Condition | True if |
|---|---|
| `target_os = "linux"` | The target is Linux |
| `target_arch = "aarch64"` | The target is 64-bit ARM |
| `unix`, `windows` | The target belongs to this family |
| `target_has_atomic = "64"` | 64-bit atomic operations are available |
| `debug_assertions` | Debug assertions are enabled |
| `test` | The crate is compiled for testing |
| `feature = "std"` | The Cargo feature is enabled |

Conditions are combined with `all(...)`, `any(...)` and `not(...)`.

The macro `cfg!(...)` evaluates to `true` or `false`. Both branches of `if cfg!(...)` must compile on all platforms. This is an advantage where it is possible, because errors in the unused branch are found.

`#[cfg_attr(condition, attribute)]` applies an attribute conditionally:

```rust show
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
pub struct Settings { /* ... */ }
```

The compiler checks names and values of conditions. An unknown condition such as `#[cfg(feature = "sedre")]` produces the warning `unexpected_cfgs`. In C++, an incorrectly spelled macro name in `#ifdef` is not diagnosed.

## Organising platform-specific code

Conditions that are distributed over many functions are difficult to test. A common structure uses one module per platform with the same interface:

```rust show
#[cfg_attr(unix, path = "sys/unix.rs")]
#[cfg_attr(windows, path = "sys/windows.rs")]
mod sys;

pub use sys::open;
```

The standard library is structured in this way. Compile for every supported target in continuous integration, for example with `cargo check --target x86_64-pc-windows-gnu`.

## Frequently used attributes

| Attribute | Effect |
|---|---|
| `#[derive(...)]` | Generate implementations |
| `#[must_use = "..."]` | Warn if the result is ignored |
| `#[inline]`, `#[inline(never)]`, `#[cold]` | Hints for the optimiser |
| `#[repr(...)]` | Memory layout, chapter 52 |
| `#[track_caller]` | Report the position of the caller in panics |
| `#[non_exhaustive]` | Reserve the right to add variants or fields |
| `#[deprecated]` | Warn at each use |
| `#[diagnostic::on_unimplemented]` | Provide a specific message for a missing trait implementation |

```rust fails=E0277
#[diagnostic::on_unimplemented(
    message = "`{Self}` cannot be drawn",
    note = "implement `Draw`, or wrap the value in `Label`"
)]
trait Draw {
    fn draw(&self);
}

fn show(item: impl Draw) {
    item.draw();
}

fn main() {
    show(5);
}
```

## Build scripts

If a package contains a file `build.rs`, Cargo compiles and runs it before the package itself. It is used to compile C code, to find system libraries and to generate Rust code.

```rust show title="build.rs"
use std::{env, fs, path::Path};

fn main() {
    // Run again only if this file changes.
    println!("cargo::rerun-if-changed=words.txt");

    let words = fs::read_to_string("words.txt").unwrap();
    let list: Vec<&str> = words.lines().collect();
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("words.rs");
    fs::write(out, format!("pub static WORDS: &[&str] = &{list:?};")).unwrap();
}
```

```rust show title="src/lib.rs"
include!(concat!(env!("OUT_DIR"), "/words.rs"));
```

The script communicates with Cargo through its standard output:

| Line | Effect |
|---|---|
| `cargo::rerun-if-changed=PATH` | Repeat only if the file has changed |
| `cargo::rustc-link-lib=static=foo` | Link a library |
| `cargo::rustc-cfg=NAME` | Define a condition |
| `cargo::rustc-env=KEY=VALUE` | Set a variable for `env!` |

- Generated files belong in `OUT_DIR` and never in the source directory.
- Without a `rerun-if` line, the script runs after every change in the package.
- The script runs on the host. For cross-compilation, read the target from `CARGO_CFG_TARGET_OS` and similar variables, and do not use `cfg!`.

The crate `cc` compiles C and C++ files, and `bindgen` generates declarations from C headers. Chapter 56 uses both.

:::rule
`#[cfg]` is evaluated before name resolution and type checking. An excluded item does not exist for later phases. Attributes are either active, in which case they are removed after processing, like `cfg` and `test`, or inert, like `inline` and `derive` helper attributes.
:::

```rust exercise title="A function with a portable fallback"
/// Counts the bytes equal to `wanted`.
/// On targets with 64-bit pointers, use `count_words`, otherwise `count_simple`.
/// The function `count` must exist exactly once on every target.
pub fn count(data: &[u8], wanted: u8) -> usize {
    todo!()
}

pub fn count_simple(data: &[u8], wanted: u8) -> usize {
    data.iter().filter(|&&b| b == wanted).count()
}

/// Processes eight bytes at a time. Complete the marked line.
pub fn count_words(data: &[u8], wanted: u8) -> usize {
    const LOW: u64 = 0x0101_0101_0101_0101;
    let (chunks, rest) = data.as_chunks::<8>();
    let mut total = 0;
    for chunk in chunks {
        // Bytes that equal `wanted` become zero.
        let x = u64::from_ne_bytes(*chunk) ^ (LOW * wanted as u64);
        // The lowest bit of each byte is set if the byte is not zero.
        let mut y = x | (x >> 4);
        y |= y >> 2;
        y |= y >> 1;
        let zero_bytes = 0; // Complete this line.
        total += zero_bytes;
    }
    total + count_simple(rest, wanted)
}
--- hint
`y & LOW` has one bit for each byte that is not zero, so the number of zero bytes is `8 - (y & LOW).count_ones()`. For `count`, write two functions with opposite `#[cfg]` conditions, or use `if cfg!(...)`.
--- solution
/// Counts the bytes equal to `wanted`.
/// On targets with 64-bit pointers, uses `count_words`, otherwise `count_simple`.
pub fn count(data: &[u8], wanted: u8) -> usize {
    if cfg!(target_pointer_width = "64") {
        count_words(data, wanted)
    } else {
        count_simple(data, wanted)
    }
}

pub fn count_simple(data: &[u8], wanted: u8) -> usize {
    data.iter().filter(|&&b| b == wanted).count()
}

/// Processes eight bytes at a time.
pub fn count_words(data: &[u8], wanted: u8) -> usize {
    const LOW: u64 = 0x0101_0101_0101_0101;
    let (chunks, rest) = data.as_chunks::<8>();
    let mut total = 0;
    for chunk in chunks {
        // Bytes that equal `wanted` become zero.
        let x = u64::from_ne_bytes(*chunk) ^ (LOW * wanted as u64);
        // The lowest bit of each byte is set if the byte is not zero.
        let mut y = x | (x >> 4);
        y |= y >> 2;
        y |= y >> 1;
        let zero_bytes = 8 - (y & LOW).count_ones() as usize;
        total += zero_bytes;
    }
    total + count_simple(rest, wanted)
}
--- tests
    #[test]
    fn both_versions_agree() {
        let data: Vec<u8> = (0..1000u32).map(|n| (n * n % 251) as u8).collect();
        for wanted in [0, 1, 4, 9, 128, 255] {
            let expected = data.iter().filter(|&&b| b == wanted).count();
            assert_eq!(count(&data, wanted), expected);
            assert_eq!(count_words(&data, wanted), expected);
        }
        assert_eq!(count(b"", 0), 0);
    }
```

```quiz
What is the difference between `#[cfg(unix)]` and `if cfg!(unix)`?
- There is none
+ With `cfg!`, both branches must compile on every target
- `cfg!` is evaluated at run time
> The macro expands to the constant `true` or `false`.
Where should a build script write generated code?
- In `src/`
+ In the directory given by `OUT_DIR`
- In the current directory
> The source directory may be read-only, for example in a published crate.
What does `const _: () = assert!(...)` do? (from chapter 49)
+ It checks a condition at compile time
- It checks a condition at program start
- Nothing, because the constant is unused
> An unnamed constant is always evaluated.
```
