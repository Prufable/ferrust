---
title: Error handling with Result
lead: Recoverable errors as values, the `?` operator, custom error types, and the conventions for libraries and applications.
minutes: 25
sources:
- The Rust Programming Language, 9 <https://doc.rust-lang.org/book/ch09-00-error-handling.html>
- std::error::Error <https://doc.rust-lang.org/std/error/trait.Error.html>
- The Reference, The question mark operator <https://doc.rust-lang.org/reference/expressions/operator-expr.html#the-question-mark-operator>
---
C++ functions report errors in several ways: exceptions, return codes, `errno`, or `std::expected`. A caller cannot see from the signature `int parse(const std::string&)` whether an error is possible. In Rust, recoverable errors are part of the return type:

```rust show
enum Result<T, E> {
    Ok(T),
    Err(E),
}
```

`Result` is marked `#[must_use]`, so ignoring one produces a warning.

```rust
fn parse_port(text: &str) -> Result<u16, std::num::ParseIntError> {
    text.trim().parse::<u16>()
}

fn main() {
    match parse_port("8080") {
        Ok(port) => println!("port {port}"),
        Err(e) => println!("error: {e}"),
    }
    match parse_port("80800") {
        Ok(port) => println!("port {port}"),
        Err(e) => println!("error: {e}"),
    }
}
```

## The ? operator

`expression?` evaluates to the value inside `Ok`, or returns the error from the current function. The point at which a function may exit early is visible in the code.

```rust
use std::num::ParseIntError;

fn area(text: &str) -> Result<u32, ParseIntError> {
    let mut parts = text.split('x');
    let width: u32 = parts.next().unwrap_or("").parse()?;
    let height: u32 = parts.next().unwrap_or("").parse()?;
    Ok(width * height)
}

fn main() {
    println!("{:?}", area("6x7"));
    println!("{:?}", area("6xseven"));
}
```

`?` also converts the error with `From::from`. A function can therefore combine several error types if its own error type implements `From` for each of them. `?` works for `Option` as well, in functions that return `Option`.

```rust predict fails=E0277
fn first_number(text: &str) -> u32 {
    let n: u32 = text.parse()?;
    n
}

fn main() {
    println!("{}", first_number("7"));
}
```

## Custom error types

A library should define an error type that lets callers distinguish the cases.

```rust
use std::error::Error;
use std::fmt;
use std::num::ParseIntError;

#[derive(Debug)]
enum ConfigError {
    MissingKey(&'static str),
    BadNumber { key: &'static str, source: ParseIntError },
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ConfigError::MissingKey(key) => write!(f, "missing key `{key}`"),
            ConfigError::BadNumber { key, .. } => write!(f, "`{key}` is not a number"),
        }
    }
}

impl Error for ConfigError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            ConfigError::BadNumber { source, .. } => Some(source),
            ConfigError::MissingKey(_) => None,
        }
    }
}

fn number(config: &str, key: &'static str) -> Result<u32, ConfigError> {
    let value = config
        .lines()
        .find_map(|l| l.strip_prefix(key)?.strip_prefix('='))
        .ok_or(ConfigError::MissingKey(key))?;
    value.parse().map_err(|source| ConfigError::BadNumber { key, source })
}

fn main() {
    let config = "width=80\nheight=tall";
    println!("{:?}", number(config, "width"));
    for key in ["height", "depth"] {
        if let Err(e) = number(config, key) {
            println!("{e}");
            if let Some(cause) = e.source() {
                println!("  caused by: {cause}");
            }
        }
    }
}
```

`Error::source` returns the underlying error, which allows a program to print the complete chain. A message should describe only its own level, in lower case and without a final full stop.

The crate `thiserror` generates these implementations:

```rust crates=thiserror
use thiserror::Error;

#[derive(Debug, Error)]
enum ConfigError {
    #[error("missing key `{0}`")]
    MissingKey(String),
    #[error("invalid number")]
    BadNumber(#[from] std::num::ParseIntError),
}

fn parse(value: Option<&str>) -> Result<u32, ConfigError> {
    let text = value.ok_or_else(|| ConfigError::MissingKey("width".into()))?;
    Ok(text.parse()?)
}

fn main() {
    println!("{:?}", parse(Some("80")).unwrap());
    println!("{}", parse(None).unwrap_err());
    println!("{}", parse(Some("x")).unwrap_err());
}
```

## Applications

An application usually reports errors instead of distinguishing them. `Box<dyn Error>` accepts any error type. The crate `anyhow` provides a similar type with context messages and backtraces.

```rust crates=anyhow
use anyhow::{Context, Result, bail};

fn load(text: &str) -> Result<u32> {
    let n: u32 = text.parse().with_context(|| format!("reading the limit from {text:?}"))?;
    if n == 0 {
        bail!("the limit must not be zero");
    }
    Ok(n)
}

fn main() {
    println!("{}", load("12").unwrap());
    println!("{:#}", load("twelve").unwrap_err());
    println!("{:#}", load("0").unwrap_err());
}
```

`main` can return `Result<(), E>`. An `Err` is printed with `Debug` and the process exits with status 1.

## Choosing between Option, Result and panic

| Situation | Use |
|---|---|
| A value may be absent, and this needs no explanation | `Option` |
| The operation can fail for reasons outside the program's control | `Result` |
| A defect in the program: a violated precondition or invariant | `panic!`, `assert!` or `expect` |

:::cpp
Exceptions have no cost on the success path, and errors propagate without additional syntax. `Result` adds a branch per call but makes each possible failure visible, and the cost of the error path is predictable. `std::expected` in C++23 is similar, but C++ has no equivalent of `?`.
:::

:::rule
`e?` on a `Result<T, E>` is equivalent to `match e { Ok(v) => v, Err(e) => return Err(From::from(e)) }`. It is defined through the unstable `Try` trait, which in stable Rust is implemented for `Result`, `Option`, `Poll` and `ControlFlow`.
:::

```rust exercise title="Parse a coordinate"
use std::num::ParseFloatError;

#[derive(Debug, PartialEq)]
pub enum CoordError {
    MissingComma,
    BadNumber(ParseFloatError),
    OutOfRange,
}

/// Parses "latitude,longitude". Latitude is within -90..=90, longitude within -180..=180.
/// Use `?` for every step that can fail.
pub fn parse(text: &str) -> Result<(f64, f64), CoordError> {
    todo!()
}
--- hint
Implement `From<ParseFloatError> for CoordError`, so that `?` converts the error. `text.split_once(',').ok_or(CoordError::MissingComma)?` handles the first case.
--- solution
use std::num::ParseFloatError;

#[derive(Debug, PartialEq)]
pub enum CoordError {
    MissingComma,
    BadNumber(ParseFloatError),
    OutOfRange,
}

impl From<ParseFloatError> for CoordError {
    fn from(e: ParseFloatError) -> Self {
        CoordError::BadNumber(e)
    }
}

/// Parses "latitude,longitude". Latitude is within -90..=90, longitude within -180..=180.
/// Use `?` for every step that can fail.
pub fn parse(text: &str) -> Result<(f64, f64), CoordError> {
    let (lat, lon) = text.split_once(',').ok_or(CoordError::MissingComma)?;
    let lat: f64 = lat.trim().parse()?;
    let lon: f64 = lon.trim().parse()?;
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        return Err(CoordError::OutOfRange);
    }
    Ok((lat, lon))
}
--- tests
    #[test]
    fn valid() {
        assert_eq!(parse("19.07, 72.87"), Ok((19.07, 72.87)));
    }
    #[test]
    fn invalid() {
        assert_eq!(parse("19.07"), Err(CoordError::MissingComma));
        assert!(matches!(parse("north,72"), Err(CoordError::BadNumber(_))));
        assert_eq!(parse("91,0"), Err(CoordError::OutOfRange));
        assert_eq!(parse("0,nan"), Err(CoordError::OutOfRange));
    }
```

```quiz
What does `?` do with the error value before returning it?
- It prints it
+ It converts it with `From::from`
- It wraps it in a `Box`
> This allows one function to combine several error types.
Which type suits the errors of a library?
+ An enum that implements `std::error::Error`
- `anyhow::Error`
- `String`
> Callers can then react differently to each case.
What does `*value` call for a type that implements `Deref`? (from chapter 23)
- `Clone::clone`
+ `Deref::deref`
- `AsRef::as_ref`
> The same trait drives deref coercion.
```
