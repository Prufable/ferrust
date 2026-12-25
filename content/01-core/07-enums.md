---
title: Enums and Option
lead: Enums whose variants carry data, `Option` as a replacement for null pointers, and the memory layout of both.
minutes: 20
sources:
- The Rust Programming Language, 6.1 <https://doc.rust-lang.org/book/ch06-01-defining-an-enum.html>
- The Reference, Enumerations <https://doc.rust-lang.org/reference/items/enumerations.html>
- std::option, Representation <https://doc.rust-lang.org/std/option/index.html#representation>
---
The following C++ struct represents a value with three possible states.

```cpp title="C++"
struct Connection {
    enum State { Connecting, Connected, Failed } state;
    std::string session;   // only if Connected
    int error_code;        // only if Failed
};
```

The comments describe constraints that the compiler does not check: `session` can be read in any state. A Rust enum expresses the same constraints in the type.

```rust
#[derive(Debug)]
enum Connection {
    Connecting,
    Connected { session: String },
    Failed(i32),
}

impl Connection {
    fn describe(&self) -> String {
        match self {
            Connection::Connecting => "please wait".to_string(),
            Connection::Connected { session } => format!("session {session}"),
            Connection::Failed(code) => format!("error {code}"),
        }
    }
}

fn main() {
    let all = [
        Connection::Connecting,
        Connection::Connected { session: "a1b2".to_string() },
        Connection::Failed(404),
    ];
    for c in &all {
        println!("{}", c.describe());
    }
}
```

`session` can be accessed only after matching the `Connected` variant, so invalid combinations of state and data cannot be represented.

```memory title="Layout of an enum value"
> An enum has room for its largest case, plus a tag that says which case it is.
state: tag Failed | 404 | unused | unused
===
> The same variable can hold a different case. The session's text is on the heap, and the string's three words are inside the enum.
+state: tag Connected | -> A | len 4 | cap 4
[A] a | 1 | b | 2
```

## Option instead of null

`Option` is an ordinary enum from the standard library:

```rust show
enum Option<T> {
    None,
    Some(T),
}
```

A `&T` or a `Box<T>` is never null. A value that may be absent has an `Option` type, and the absent case must be handled before the value can be used.

```rust predict fails=E0308
fn find(names: &[&str], wanted: &str) -> Option<usize> {
    names.iter().position(|n| *n == wanted)
}

fn main() {
    let names = ["ada", "bjarne", "graydon"];
    let at: usize = find(&names, "bjarne");
    println!("{at}");
}
```

Common ways to access the value:

```rust
fn main() {
    let port: Option<u16> = Some(8080);
    let none: Option<u16> = None;

    if let Some(p) = port {
        println!("using {p}");
    }
    println!("{}", none.unwrap_or(80));
    println!("{:?}", port.map(|p| p + 1));
    println!("{:?}", none.or(Some(443)));

    // Panics with this message if the value is None.
    println!("{}", port.expect("the port was set above"));
}
```

`unwrap()` behaves like `expect` with a generic message. It is acceptable in tests and prototypes. In production code `expect` is preferable, because its message documents why the value cannot be `None`.

## The niche optimisation

An `Option<&T>` is the same size as a pointer. The compiler knows a reference is never zero, so it represents `None` as zero. This is the **niche optimisation**. It also applies to user-defined types.

```rust native="The output was recorded on a 64-bit computer. The compiler in this page uses 32-bit pointers."
use std::num::NonZeroU32;

fn main() {
    println!("{} {}", size_of::<&u8>(), size_of::<Option<&u8>>());
    println!("{} {}", size_of::<Box<u8>>(), size_of::<Option<Box<u8>>>());
    println!("{} {}", size_of::<u32>(), size_of::<Option<u32>>());
    println!("{} {}", size_of::<NonZeroU32>(), size_of::<Option<NonZeroU32>>());
    println!("{} {}", size_of::<char>(), size_of::<Option<Option<char>>>());
}
```

A `u32` uses all its bit patterns, so its `Option` needs a separate tag. A `char` has unused patterns to spare, enough for two layers.

:::cpp
`std::optional<T&>` did not exist until C++26, and dereferencing an empty `std::optional` is undefined behaviour. `std::variant` can become `valueless_by_exception` when an assignment throws. A Rust enum cannot, because moves do not fail.
:::

## Enums with numeric values

An enum without data can have numbers, and be cast to them. The other direction needs a check, so there is no cast back.

```rust
#[derive(Debug, Clone, Copy, PartialEq)]
#[repr(u8)]
enum Level {
    Low = 1,
    High = 10,
}

impl TryFrom<u8> for Level {
    type Error = u8;
    fn try_from(n: u8) -> Result<Level, u8> {
        match n {
            1 => Ok(Level::Low),
            10 => Ok(Level::High),
            other => Err(other),
        }
    }
}

fn main() {
    println!("{} {:?} {:?}", Level::High as u8, Level::try_from(1), Level::try_from(7));
}
```

:::rule
The layout of an enum is unspecified, except that `Option<T>` is guaranteed to have the size of `T` when `T` is a reference, `Box`, function pointer, `NonNull` or `NonZero` type. Creating an enum value with an invalid tag, for example through `transmute`, is undefined behaviour.
:::

```rust exercise title="Replace a struct with an enum"
/// Replace this struct with an enum that cannot represent an invalid shape:
/// a circle has a radius, a rectangle has a width and a height.
pub struct Shape {
    pub kind: String,
    pub a: f64,
    pub b: f64,
}

pub fn circle(radius: f64) -> Shape {
    todo!()
}

pub fn rectangle(width: f64, height: f64) -> Shape {
    todo!()
}

pub fn area(shape: &Shape) -> f64 {
    todo!()
}
--- hint
`pub enum Shape { Circle { radius: f64 }, ... }`, then a `match` in `area`. Pi is `std::f64::consts::PI`.
--- solution
pub enum Shape {
    Circle { radius: f64 },
    Rectangle { width: f64, height: f64 },
}

pub fn circle(radius: f64) -> Shape {
    Shape::Circle { radius }
}

pub fn rectangle(width: f64, height: f64) -> Shape {
    Shape::Rectangle { width, height }
}

pub fn area(shape: &Shape) -> f64 {
    match shape {
        Shape::Circle { radius } => std::f64::consts::PI * radius * radius,
        Shape::Rectangle { width, height } => width * height,
    }
}
--- tests
    #[test]
    fn areas() {
        assert_eq!(area(&rectangle(2.0, 3.0)), 6.0);
        assert!((area(&circle(1.0)) - 3.14159).abs() < 0.001);
    }
```

```quiz
Why is `Option<Box<T>>` as small as `Box<T>`?
- The tag is stored on the heap
+ `None` is stored as the null pointer, which no `Box` uses
- `Option` has no tag in release builds
> A value that the inner type never uses is called a niche, and the compiler puts `None` there.
What does `None.expect("no port")` do?
- Returns an error
- Returns a default value
+ Panics with the message "no port"
> It is `unwrap` with a reason.
How many ways are there to create a struct? (from chapter 6)
- One per constructor
+ One: give every field a value
- Two: `new` and `Default`
> `new` and `Default` are ordinary functions that end up doing exactly that.
```
