---
title: Pattern matching
lead: `match` and exhaustiveness checking, the pattern syntax, `if let`, `let else` and `while let`.
minutes: 20
sources:
- The Rust Programming Language, 6.2 and 19 <https://doc.rust-lang.org/book/ch19-00-patterns.html>
- The Reference, Patterns <https://doc.rust-lang.org/reference/patterns.html>
---
When a new enumerator is added in C++, existing `switch` statements still compile, at most with a warning. In Rust, a `match` that does not handle every variant is a compile error.

```rust predict fails=E0004
enum Signal {
    Red,
    Amber,
    Green,
}

fn may_go(s: Signal) -> bool {
    match s {
        Signal::Red => false,
        Signal::Green => true,
    }
}

fn main() {
    println!("{}", may_go(Signal::Amber));
}
```

A `match` must be **exhaustive**. The wildcard `_` matches everything else. On enums that may grow it is better to list the variants, because a wildcard arm also accepts variants that are added later.

## Pattern syntax

```rust
fn describe(n: i32) -> &'static str {
    match n {
        0 => "zero",
        1 | 2 | 3 => "small",
        4..=99 => "medium",
        n if n < 0 => "negative",
        _ => "large",
    }
}

fn main() {
    for n in [0, 2, 50, -7, 1000] {
        println!("{n}: {}", describe(n));
    }
}
```

Arms are tried from top to bottom and the first fit wins. There is no fall-through. The `if` is a **guard**. The compiler does not look inside guards when it checks that every case is covered.

Patterns can also destructure nested values:

```rust
struct Point {
    x: i32,
    y: i32,
}

enum Event {
    Click { at: Point, button: u8 },
    Key(char),
    Text(String),
}

fn show(e: &Event) -> String {
    match e {
        Event::Click { at: Point { x, y: 0 }, .. } => format!("top edge at {x}"),
        Event::Click { at, button: 1 } => format!("left click at {},{}", at.x, at.y),
        Event::Click { button, .. } => format!("button {button}"),
        Event::Key(c @ 'a'..='z') => format!("letter {c}"),
        Event::Key(c) => format!("key {c:?}"),
        Event::Text(t) if t.is_empty() => "nothing".to_string(),
        Event::Text(t) => format!("text {t}"),
    }
}

fn main() {
    let events = [
        Event::Click { at: Point { x: 9, y: 0 }, button: 2 },
        Event::Click { at: Point { x: 9, y: 5 }, button: 1 },
        Event::Key('q'),
        Event::Key('\n'),
        Event::Text(String::new()),
    ];
    for e in &events {
        println!("{}", show(e));
    }
}
```

`..` skips the rest, and `name @ pattern` checks the pattern and keeps the value.

## Matching on references

`show` takes `&Event` and still pulls out a `String`. When you match on a reference, the names inside become references too. So `t` is a `&String` and nothing is moved. If you match on the value itself, the parts move out of it.

## Slice patterns

```rust
fn sum(values: &[i32]) -> i32 {
    match values {
        [] => 0,
        [first, rest @ ..] => first + sum(rest),
    }
}

fn ends(words: &[&str]) -> String {
    match words {
        [] => "none".to_string(),
        [one] => format!("only {one}"),
        [first, .., last] => format!("{first} to {last}"),
    }
}

fn main() {
    println!("{} {} {}", sum(&[1, 2, 3]), ends(&["a"]), ends(&["a", "b", "c"]));
}
```

## if let, let else and while let

```rust
fn port_of(address: &str) -> Option<u16> {
    // Carry on with the parts, or leave.
    let Some((host, port)) = address.split_once(':') else {
        return None;
    };
    if host.is_empty() {
        return None;
    }
    port.parse().ok()
}

fn main() {
    println!("{:?} {:?}", port_of("ferrust.dev:443"), port_of("ferrust.dev"));

    let mut stack = vec![1, 2, 3];
    while let Some(top) = stack.pop() {
        print!("{top} ");
    }
    println!();

    if let Some(p) = port_of("a:80")
        && p < 1024
    {
        println!("{p} is a privileged port");
    }

    println!("{}", matches!(port_of("a:1"), Some(1..=9)));
}
```

- `if let` does something for one pattern.
- `let ... else` keeps the normal path unindented. The `else` block must leave: its type is `!`.
- `while let` repeats as long as the pattern fits.
- `matches!` turns a pattern into a `bool`.

A plain `let` takes a pattern as well, and so do function parameters. `let (a, b) = pair;` is the structured binding you know. These places need an **irrefutable** pattern: one that always fits.

:::cpp
Structured bindings take apart one level. `std::visit` with an `overloaded` helper gives you checked cases, but not nested patterns, ranges, or guards.
:::

:::rule
Scrutinee, then arms in order: for each arm the pattern is tested first, then its guard. Bindings use the **binding mode** of the value: matching through a `&` binds by shared reference, through `&mut` by mutable reference, and otherwise by move or copy.
:::

```rust exercise title="Evaluate a binary expression"
#[derive(Debug, Clone, PartialEq)]
pub enum Token {
    Number(f64),
    Plus,
    Minus,
    Times,
    Divide,
}

/// Works out `number operator number`. Anything else is None, and so is dividing by zero.
pub fn calculate(tokens: &[Token]) -> Option<f64> {
    None
}
--- hint
Match on the slice: `[Token::Number(a), Token::Plus, Token::Number(b)] => Some(a + b)`. Put the arm for division by zero before the arm for division, or use a guard.
--- solution
#[derive(Debug, Clone, PartialEq)]
pub enum Token {
    Number(f64),
    Plus,
    Minus,
    Times,
    Divide,
}

/// Works out `number operator number`. Anything else is None, and so is dividing by zero.
pub fn calculate(tokens: &[Token]) -> Option<f64> {
    let [Token::Number(a), op, Token::Number(b)] = tokens else {
        return None;
    };
    match op {
        Token::Plus => Some(a + b),
        Token::Minus => Some(a - b),
        Token::Times => Some(a * b),
        Token::Divide if *b != 0.0 => Some(a / b),
        Token::Divide | Token::Number(_) => None,
    }
}
--- tests
    use Token::*;
    #[test]
    fn calculates() {
        assert_eq!(calculate(&[Number(2.0), Plus, Number(3.0)]), Some(5.0));
        assert_eq!(calculate(&[Number(2.0), Minus, Number(3.0)]), Some(-1.0));
        assert_eq!(calculate(&[Number(2.0), Times, Number(3.0)]), Some(6.0));
        assert_eq!(calculate(&[Number(6.0), Divide, Number(3.0)]), Some(2.0));
    }
    #[test]
    fn refuses_nonsense() {
        assert_eq!(calculate(&[]), None);
        assert_eq!(calculate(&[Plus, Plus, Plus]), None);
        assert_eq!(calculate(&[Number(1.0), Number(1.0), Number(1.0)]), None);
        assert_eq!(calculate(&[Number(1.0), Divide, Number(0.0)]), None);
    }
```

```quiz
What is the danger of a `_ =>` arm on your own enum?
- It is slower
+ New cases are swallowed without an error
- It must be the first arm
> Listing every case means the compiler shows you each place to update.
What must the `else` block of `let ... else` do?
- Return a default value
+ Leave: return, break, continue or panic
- Nothing in particular
> After the `let`, the names must exist, so the other path may not continue.
Which value does an `Option<&T>` use for `None`? (from chapter 7)
- A separate tag byte
+ The null pointer
- The largest address
> References are never null, so that pattern is free to use.
```
