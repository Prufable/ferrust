---
title: API design
lead: Newtypes, builders, typestate and sealed traits, and the conventions of the Rust API Guidelines.
minutes: 25
sources:
- Rust API Guidelines <https://rust-lang.github.io/api-guidelines/>
- Rust Design Patterns <https://rust-unofficial.github.io/patterns/>
- Rust for Rustaceans, chapter 3, Gjengset, 2021 <https://rust-for-rustaceans.com/>
---
The type system can enforce many rules that are otherwise stated only in documentation. This chapter describes the most common techniques.

## Validate once, at the boundary

A function that accepts a `&str` as an e-mail address must check it, and so must every function that it calls. A type with a private field and a checking constructor records that the check has already been performed.

```rust
mod email {
    #[derive(Debug, Clone, PartialEq, Eq, Hash)]
    pub struct Email(String);

    impl Email {
        pub fn parse(text: &str) -> Result<Email, String> {
            match text.split_once('@') {
                Some((user, domain)) if !user.is_empty() && domain.contains('.') => {
                    Ok(Email(text.to_lowercase()))
                }
                _ => Err(format!("{text:?} is not an e-mail address")),
            }
        }
        pub fn as_str(&self) -> &str {
            &self.0
        }
    }
}
use email::Email;

/// No check is required: an invalid `Email` cannot exist.
fn invite(to: &Email) -> String {
    format!("invitation sent to {}", to.as_str())
}

fn main() {
    println!("{}", invite(&Email::parse("Ada@Example.org").unwrap()));
    println!("{:?}", Email::parse("ada"));
}
```

This principle is often summarised as "parse, don't validate".

## Builders

A builder is useful if a value has many optional settings or if its construction can fail.

```rust
#[derive(Debug)]
pub struct Request {
    url: String,
    retries: u32,
    headers: Vec<(String, String)>,
}

#[derive(Debug, Default)]
pub struct RequestBuilder {
    url: String,
    retries: Option<u32>,
    headers: Vec<(String, String)>,
}

impl Request {
    pub fn builder(url: impl Into<String>) -> RequestBuilder {
        RequestBuilder { url: url.into(), ..Default::default() }
    }
}

impl RequestBuilder {
    #[must_use]
    pub fn retries(mut self, n: u32) -> Self {
        self.retries = Some(n);
        self
    }
    #[must_use]
    pub fn header(mut self, name: &str, value: &str) -> Self {
        self.headers.push((name.into(), value.into()));
        self
    }
    pub fn build(self) -> Result<Request, &'static str> {
        if !self.url.starts_with("https://") {
            return Err("only https is supported");
        }
        Ok(Request { url: self.url, retries: self.retries.unwrap_or(3), headers: self.headers })
    }
}

fn main() {
    let r = Request::builder("https://example.org").header("Accept", "text/html").retries(5).build();
    println!("{r:?}");
    println!("{:?}", Request::builder("ftp://example.org").build());
}
```

Required values are parameters of `builder`, so they cannot be omitted. If all fields are independent and optional, a public struct with `..Default::default()` is simpler.

## Typestate

If an object has states with different permitted operations, each state can be a type. A transition consumes the old state.

```rust fails=E0599
use std::marker::PhantomData;

struct Closed;
struct Open;

struct Door<State> {
    opened: u32,
    state: PhantomData<State>,
}

impl Door<Closed> {
    fn new() -> Self {
        Door { opened: 0, state: PhantomData }
    }
    fn open(self) -> Door<Open> {
        Door { opened: self.opened + 1, state: PhantomData }
    }
}
impl Door<Open> {
    fn close(self) -> Door<Closed> {
        Door { opened: self.opened, state: PhantomData }
    }
}

fn main() {
    let door = Door::new().open().close();
    println!("opened {} time", door.opened);
    door.close();
}
```

Closing a closed door does not compile, and there is no run-time check. C++ can define the same types, but a moved-from door would remain usable. The technique is widely used in embedded libraries, where the configuration of a pin is part of its type. Its disadvantage is that values of different states cannot be stored in one variable; use an enum in that case.

## Sealed traits

A public trait can normally be implemented by any crate, so adding a method without a default implementation is a breaking change. A **sealed** trait has a supertrait that other crates cannot name.

```rust show
mod private {
    pub trait Sealed {}
}

pub trait Encoding: private::Sealed {
    fn name(&self) -> &'static str;
}

pub struct Utf8;
impl private::Sealed for Utf8 {}
impl Encoding for Utf8 {
    fn name(&self) -> &'static str { "utf-8" }
}
```

Similarly, `#[non_exhaustive]` on a public enum or struct requires other crates to include a wildcard arm or `..`, so that variants and fields can be added later.

## Conventions

| Prefix | Cost | Ownership |
|---|---|---|
| `as_` | None | Borrowed to borrowed |
| `to_` | Expensive | Borrowed to owned, or a costly borrow |
| `into_` | Varies | Owned to owned |

- Getters have the name of the field, without `get_`: `len()`, not `get_len()`.
- Implement `Debug` for all public types, and `Clone`, `PartialEq`, `Eq`, `Hash` and `Default` where they are meaningful. Other crates cannot add them later.
- Accept general parameters: `&str`, `&[T]`, `impl Into<String>`, `impl IntoIterator<Item = T>`.
- Let the caller decide about allocation: take ownership if the value is stored, and borrow otherwise.
- Avoid `bool` parameters. `open(path, Mode::ReadOnly)` is clearer than `open(path, true)`.

:::rule
Removing or adding certain implementations is a breaking change even if no signature changes. This includes **auto traits**: if a private field makes a type lose `Send`, `Sync` or `Unpin`, dependent crates may no longer compile. A static assertion in a test detects this: `fn assert_send<T: Send>() {}`.
:::

```rust exercise title="A typestate for an upload"
/// An upload starts as a `Draft`, can receive parts, and is then finished.
/// - `Upload::new()` creates a draft.
/// - `add` is available for drafts only.
/// - `finish` consumes the draft and returns a finished upload.
/// - `size` is available in both states.
/// - `id` is available for finished uploads only, and returns "upload-SIZE".
pub struct Draft;
pub struct Finished;

pub struct Upload {
    parts: Vec<Vec<u8>>,
}
--- hint
Use `Upload<State>` with a `PhantomData<State>` field, or store the state value itself. Write one `impl` block per state and a generic one, `impl<S> Upload<S>`, for `size`.
--- solution
use std::marker::PhantomData;

pub struct Draft;
pub struct Finished;

pub struct Upload<State> {
    parts: Vec<Vec<u8>>,
    state: PhantomData<State>,
}

impl Upload<Draft> {
    pub fn new() -> Self {
        Upload { parts: Vec::new(), state: PhantomData }
    }
    pub fn add(&mut self, part: &[u8]) {
        self.parts.push(part.to_vec());
    }
    pub fn finish(self) -> Upload<Finished> {
        Upload { parts: self.parts, state: PhantomData }
    }
}

impl Upload<Finished> {
    pub fn id(&self) -> String {
        format!("upload-{}", self.size())
    }
}

impl<State> Upload<State> {
    pub fn size(&self) -> usize {
        self.parts.iter().map(Vec::len).sum()
    }
}
--- tests
    #[test]
    fn finishes() {
        let mut u: Upload<Draft> = Upload::new();
        u.add(b"abc");
        u.add(b"de");
        assert_eq!(u.size(), 5);
        let u: Upload<Finished> = u.finish();
        assert_eq!(u.size(), 5);
        assert_eq!(u.id(), "upload-5");
    }
```

```quiz
Which name fits a method that converts `&self` to a `String` with an allocation?
- `as_text`
+ `to_text`
- `into_text`
> `to_` indicates a potentially expensive conversion from a borrowed value.
What does a sealed trait prevent?
- Its use in other crates
+ Its implementation in other crates
- The use of trait objects
> Methods can then be added without a breaking change.
At which level does Clippy report its `correctness` lints? (from chapter 33)
+ `deny`
- `warn`
- `allow`
> They indicate code that is almost certainly wrong.
```
