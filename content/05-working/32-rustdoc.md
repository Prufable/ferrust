---
title: Documentation with rustdoc
lead: Documentation comments, examples that are compiled and tested, links between items, and what a complete description contains.
minutes: 15
sources:
- The rustdoc Book <https://doc.rust-lang.org/rustdoc/>
- Rust API Guidelines, Documentation <https://rust-lang.github.io/api-guidelines/documentation.html>
- RFC 1574, More API documentation conventions <https://rust-lang.github.io/rfcs/1574-more-api-documentation-conventions.html>
---
`cargo doc --open` generates an HTML reference for a crate and its dependencies. All documentation on docs.rs is created this way.

```rust show title="src/lib.rs"
//! Conversions between units of length.
//!
//! All functions use `f64` and do not allocate.

/// Converts feet to metres.
///
/// The result is exact up to rounding, because a foot is defined
/// as 0.3048 metres.
///
/// # Examples
///
/// ```
/// let m = units::feet_to_metres(10.0);
/// assert!((m - 3.048).abs() < 1e-12);
/// ```
pub fn feet_to_metres(feet: f64) -> f64 {
    feet * 0.3048
}
```

- `///` documents the item that follows, and `//!` the item that contains the comment, usually a crate or module.
- The text is Markdown.
- The first paragraph is a summary that also appears in lists and search results. It should be one sentence.

## Sections

| Heading | Content |
|---|---|
| `# Examples` | At least one example for each public item |
| `# Panics` | Conditions under which the function panics |
| `# Errors` | Conditions under which it returns `Err` |
| `# Safety` | Obligations of the caller. Required for `unsafe fn` |

Clippy reports missing sections through the lints `missing_panics_doc`, `missing_errors_doc` and `missing_safety_doc`. The compiler lint `missing_docs` reports public items without documentation.

## Documentation tests

`cargo test` compiles and runs every Rust code block in the documentation. An example that no longer matches the code causes a test failure.

Lines that begin with `# ` are compiled but not displayed. They are used for imports and for setup that would distract from the example.

````markdown
/// ```
/// # fn main() -> Result<(), std::num::ParseIntError> {
/// let n: u32 = "42".parse()?;
/// # Ok(())
/// # }
/// ```
````

| Annotation | Effect |
|---|---|
| ` ```no_run ` | Compile only, for example for network access |
| ` ```should_panic ` | The example must panic |
| ` ```compile_fail ` | The example must not compile |
| ` ```ignore ` | Not compiled. Avoid it if possible |
| ` ```text ` | Not Rust code |

`compile_fail` is also useful for testing: it verifies that the type system rejects incorrect use of an interface.

## Links

An identifier in square brackets is resolved like a path in the code, and the build reports links that do not resolve.

```rust show
/// Returns the first match, or [`None`] if there is none.
///
/// See also [`Regex::find_iter`] and the [module documentation](crate::syntax).
pub fn find(&self, text: &str) -> Option<Match<'_>> { /* ... */ }
```

## Attributes

- `#[doc(hidden)]` removes an item from the documentation. It is used for items that must be public for technical reasons, such as helper functions of macros.
- `#[deprecated(since = "1.2.0", note = "use `find` instead")]` displays a notice, and the compiler issues a warning at each use.
- `#![doc = include_str!("../README.md")]` uses the README as the crate documentation. The examples in it are then tested.

:::cpp
Doxygen repeats parameter names and types with `@param` and `@return`. In Rust the signature is displayed with links to all types, so the text describes only what the signature does not state: meaning, units, edge cases, errors and complexity.
:::

:::rule
A documentation test is compiled as a separate crate that links the documented one. If the block contains no `fn main`, rustdoc adds one. From edition 2024, the tests of a crate are combined into one executable where possible, unless they are marked `standalone_crate`.
:::

```rust exercise title="Make the function match its documentation"
/// Divides `total` into `parts` shares that differ by at most one.
/// Larger shares come first.
///
/// # Errors
///
/// Returns `Err(NoParts)` if `parts` is zero.
///
/// # Examples
///
/// ```
/// assert_eq!(shares(10, 3), Ok(vec![4, 3, 3]));
/// ```
pub fn shares(total: u32, parts: u32) -> Result<Vec<u32>, NoParts> {
    Ok(vec![total / parts; parts as usize])
}

#[derive(Debug, PartialEq)]
pub struct NoParts;
--- hint
The first `total % parts` shares are one larger than the others.
--- solution
/// Divides `total` into `parts` shares that differ by at most one.
/// Larger shares come first.
///
/// # Errors
///
/// Returns `Err(NoParts)` if `parts` is zero.
///
/// # Examples
///
/// ```
/// assert_eq!(shares(10, 3), Ok(vec![4, 3, 3]));
/// ```
pub fn shares(total: u32, parts: u32) -> Result<Vec<u32>, NoParts> {
    if parts == 0 {
        return Err(NoParts);
    }
    let (each, extra) = (total / parts, total % parts);
    Ok((0..parts).map(|i| each + u32::from(i < extra)).collect())
}

#[derive(Debug, PartialEq)]
pub struct NoParts;
--- tests
    #[test]
    fn as_documented() {
        assert_eq!(shares(10, 3), Ok(vec![4, 3, 3]));
        assert_eq!(shares(2, 4), Ok(vec![1, 1, 0, 0]));
        assert_eq!(shares(7, 0), Err(NoParts));
    }
```

```quiz
What does `cargo test` do with a code block in a `///` comment?
- It checks the formatting
+ It compiles and runs it
- It ignores it
> Unless the block is annotated, for example with `no_run` or `text`.
Which section must the documentation of an `unsafe fn` contain?
- `# Examples`
- `# Panics`
+ `# Safety`
> It states the conditions that the caller must guarantee.
Which kind of test can access private functions? (from chapter 31)
+ Unit tests
- Integration tests
- Documentation tests
> Unit tests are part of the crate itself.
```
