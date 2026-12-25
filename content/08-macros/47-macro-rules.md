---
title: Declarative macros
lead: `macro_rules!`, fragment specifiers, repetition, hygiene, and when a macro is preferable to a function.
minutes: 25
sources:
- The Reference, Macros By Example <https://doc.rust-lang.org/reference/macros-by-example.html>
- The Little Book of Rust Macros <https://veykril.github.io/tlborm/>
- The Rust Programming Language, 20.5 <https://doc.rust-lang.org/book/ch20-05-macros.html>
---
The C++ preprocessor replaces text before the compiler analyses the program.

```cpp title="C++"
#define SQUARE(x) x * x
int a = SQUARE(1 + 2);   // 1 + 2 * 1 + 2 = 5
```

A Rust macro operates on **token trees** and produces syntax tree nodes. Its arguments are parsed as complete units, so an expression stays an expression.

```rust
macro_rules! square {
    ($x:expr) => {
        $x * $x
    };
}

fn main() {
    println!("{}", square!(1 + 2));
}
```

The argument is still evaluated twice. If it has side effects, bind it first: `{ let x = $x; x * x }`.

## Structure

A macro consists of rules of the form `(pattern) => { result };`. The rules are tried in order, and the first match is used.

| Fragment | Matches |
|---|---|
| `expr` | An expression |
| `ident` | An identifier or keyword |
| `ty` | A type |
| `pat` | A pattern |
| `literal` | A literal |
| `block`, `stmt`, `item` | A block, statement or item |
| `path`, `lifetime`, `vis` | A path, lifetime or visibility |
| `tt` | A single token tree |

A token tree is one token, or a group in parentheses, brackets or braces including its content.

## Repetition

`$( ... ),*` matches any number of repetitions separated by commas. `+` requires at least one, and `?` permits at most one.

```rust
use std::collections::HashMap;

macro_rules! map {
    ($($key:expr => $value:expr),* $(,)?) => {{
        let mut map = HashMap::new();
        $(map.insert($key, $value);)*
        map
    }};
}

macro_rules! max {
    ($x:expr) => { $x };
    ($x:expr, $($rest:expr),+) => {{
        let a = $x;
        let b = max!($($rest),+);
        if a > b { a } else { b }
    }};
}

fn main() {
    let ages = map! { "Ada" => 36, "Grace" => 85, };
    println!("{} {}", ages["Ada"], ages.len());
    println!("{}", max!(3, 9, 4));
}
```

The outer braces in `{{ ... }}` belong to the rule, and the inner ones create a block expression.

## Generating items

Macros can define functions, types and implementations. This is commonly used to implement a trait for several types.

```rust
trait Bits {
    const COUNT: u32;
}

macro_rules! impl_bits {
    ($($t:ty),+) => {
        $(impl Bits for $t {
            const COUNT: u32 = <$t>::BITS;
        })+
    };
}
impl_bits!(u8, i32, u64);

macro_rules! commands {
    ($($name:ident = $text:literal),+ $(,)?) => {
        #[derive(Debug, PartialEq)]
        enum Command { $($name),+ }

        impl Command {
            const ALL: &[&str] = &[$($text),+];
            fn parse(s: &str) -> Option<Command> {
                match s {
                    $($text => Some(Command::$name),)+
                    _ => None,
                }
            }
        }
    };
}
commands! { Start = "start", Stop = "stop" }

fn main() {
    println!("{} {}", u8::COUNT, u64::COUNT);
    println!("{:?} {:?} {:?}", Command::parse("stop"), Command::parse("x"), Command::ALL);
}
```

The enum, its list of names and its parser are generated from one definition and cannot become inconsistent.

## Hygiene

Local variables created in a macro are invisible to the caller, and a macro cannot access variables of the caller unless they are passed to it.

```rust predict
macro_rules! double {
    ($x:expr) => {{
        let n = 100;
        let _ = n;
        $x * 2
    }};
}

fn main() {
    let n = 5;
    println!("{}", double!(n));
}
```

The two variables named `n` are distinct, and the program prints 10. Hygiene applies to local variables and labels. Items such as functions and types are resolved where the macro is used. Inside an exported macro, `$crate` refers to the crate that defines it, so a path like `$crate::internal::helper` works everywhere.

## Limitations

- After an `expr` fragment, only `=>`, `,` or `;` may follow. This permits later extensions of the expression syntax.
- Once a fragment such as `expr` has been parsed, another macro cannot inspect its content. Pass `tt` if the tokens have to be examined again.
- If a fragment does not parse, the complete expansion fails, and no other rule is tried.
- Identifiers cannot be combined in stable Rust. The crate `pastey` provides this.

`cargo expand` displays the result of all macros. `compile_error!("message")` in a final rule produces a clear error for incorrect use.

## When to use a macro

Prefer a function or a generic. A macro is justified if

- the number of arguments varies,
- new items must be generated,
- control flow of the caller is affected, for example by `return`,
- or a separate notation makes the code clearly more readable.

:::rule
A macro defined with `macro_rules!` is visible after its definition in textual order, including in child modules. `#[macro_export]` additionally makes it available at the root of the crate as a path, such as `crate::map!`. The expansion of a macro is parsed as an expression, pattern, type, statements or items, depending on where it is called.
:::

```rust exercise title="Assertions with a tolerance"
/// `close!(a, b)` compares two f64 values with a tolerance of 1e-9.
/// `close!(a, b, tolerance)` uses the given tolerance.
/// Each argument must be evaluated exactly once. A trailing comma is allowed.
macro_rules! close {
    ($a:expr, $b:expr) => {
        $a == $b
    };
}

/// `any!(x; p1, p2, ...)` is true if `x` matches at least one of the patterns.
macro_rules! any {
    ($x:expr) => {
        false
    };
}
--- hint
Let the first rule call the second: `close!($a, $b, 1e-9)`. In `any!`, use `$x:expr; $($p:pat),+` and expand to `match $x { $($p)|+ => true, _ => false }`.
--- solution
/// `close!(a, b)` compares two f64 values with a tolerance of 1e-9.
/// `close!(a, b, tolerance)` uses the given tolerance.
/// Each argument must be evaluated exactly once. A trailing comma is allowed.
macro_rules! close {
    ($a:expr, $b:expr $(,)?) => {
        close!($a, $b, 1e-9)
    };
    ($a:expr, $b:expr, $tolerance:expr $(,)?) => {{
        let (a, b, tolerance): (f64, f64, f64) = ($a, $b, $tolerance);
        (a - b).abs() <= tolerance
    }};
}

/// `any!(x; p1, p2, ...)` is true if `x` matches at least one of the patterns.
macro_rules! any {
    ($x:expr; $($p:pat),+ $(,)?) => {
        match $x {
            $($p)|+ => true,
            _ => false,
        }
    };
}
--- tests
    #[test]
    fn compares() {
        assert!(close!(0.1 + 0.2, 0.3));
        assert!(!close!(1.0, 1.1));
        assert!(close!(1.0, 1.1, 0.2,));
        let mut calls = 0;
        let mut next = || {
            calls += 1;
            1.0
        };
        assert!(close!(next(), 1.0));
        assert_eq!(calls, 1);
    }
    #[test]
    fn matches_any() {
        assert!(any!(5; 0..=3, 5));
        assert!(!any!(Some(4); None, Some(1..=3)));
    }
```

```quiz
Why does `square!(1 + 2)` give 9?
- The macro is a function
+ The argument is parsed as one expression
- The compiler inserts parentheses into the text
> The fragment `$x:expr` is a node of the syntax tree and not a sequence of characters.
What does `$crate` refer to?
- The crate that calls the macro
+ The crate that defines the macro
- The standard library
> It allows an exported macro to use items of its own crate.
What does dropping the `JoinHandle` of a Tokio task do? (from chapter 46)
- It cancels the task
+ It detaches the task
- It waits for the task
> `abort` requests cancellation.
```
