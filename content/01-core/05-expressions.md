---
title: Expressions, control flow and functions
lead: Blocks, `if`, `match` and `loop` as expressions, the unit type, functions, and the never type.
minutes: 15
sources:
- The Rust Programming Language, 3.3 and 3.5 <https://doc.rust-lang.org/book/ch03-03-how-functions-work.html>
- The Reference, Statements and expressions <https://doc.rust-lang.org/reference/statements-and-expressions.html>
- The Reference, Never type <https://doc.rust-lang.org/reference/types/never.html>
---
In C++, initialising a `const` variable with several statements requires an immediately invoked lambda.

```cpp title="C++"
const int limit = [&] {
    if (fast) return 10;
    log("slow mode");
    return 100;
}();
```

In Rust a block is an expression. Its value is the value of its final expression, which has no semicolon.

```rust
fn main() {
    let fast = false;
    let limit = if fast {
        10
    } else {
        println!("slow mode");
        100
    };
    println!("{limit}");
}
```

Rust has no `?:` operator, because `if` serves the same purpose.

## Semicolons and the unit type

A semicolon turns an expression into a statement and discards its value. A block without a final expression has the value `()`, called **unit**. Unit is a type with exactly one value. It corresponds to `void`, but it can be stored and passed like any other type.

```rust predict fails=E0308
fn square(n: i32) -> i32 {
    n * n;
}

fn main() {
    println!("{}", square(4));
}
```

The error message identifies the semicolon as the cause.

## Loops

```rust
fn main() {
    // `loop` runs until `break`, and `break` can carry a value.
    let mut n = 27u64;
    let mut steps = 0;
    let steps = loop {
        if n == 1 {
            break steps;
        }
        n = if n % 2 == 0 { n / 2 } else { 3 * n + 1 };
        steps += 1;
    };
    println!("{steps} steps");

    // Ranges are values: 0..3 leaves out 3, and 0..=3 includes it.
    for i in (0..=3).rev() {
        print!("{i} ");
    }
    println!();

    // Labels break out of nested loops. No flag variable is needed.
    'rows: for row in 1.. {
        for col in 1..=row {
            if row * col == 42 {
                println!("{row} x {col}");
                break 'rows;
            }
        }
    }
}
```

Rust has no three-part `for` statement. A `for` loop always iterates over an iterator. `while` behaves as in C++.

Conditions must be `bool`. `if n` with an integer does not compile, and neither does `if x = 5`, because an assignment has the value `()`.

## Functions

Parameters need types. The return type comes after `->`. The last expression is returned, and `return` is only for leaving early.

```rust
fn grade(score: u32) -> &'static str {
    if score > 100 {
        return "impossible";
    }
    match score {
        90..=100 => "A",
        75..90 => "B",
        _ => "C",
    }
}

fn main() {
    println!("{} {} {}", grade(95), grade(80), grade(200));
}
```

There is no overloading and there are no default arguments. Two functions that do different things get two names: `Vec::new` and `Vec::with_capacity`.

## The never type

Expressions that do not produce a value, such as `panic!()`, `return` or a call that ends the process, have the type `!`, the **never type**. It has no values, and it can be coerced to any other type.

```rust
fn parse(text: &str) -> u16 {
    let port: u16 = match text.parse() {
        Ok(n) => n,
        Err(_) => {
            println!("not a port, using 80");
            return 80;
        }
    };
    port
}

fn main() {
    println!("{} {}", parse("8080"), parse("http"));
}
```

Both arms of the `match` must have the same type. The first is `u16`. The second ends in `return`, whose type is `!`, so it fits. `todo!()` works the same way: it allows an unfinished function to compile.

:::cpp
`[[noreturn]]` is not verified by the compiler, and returning from such a function is undefined behaviour. `-> !` is a type: a function that could return does not compile.
:::

:::rule
A block `{ ...; e }` has the type and value of `e`. If it ends in a statement it has the type `()`, or `!` if the end can never be reached. An `if` without `else` must have the type `()`.
:::

```rust exercise title="First value above a limit"
/// The position of the first value above `limit`, or -1.
pub fn first_above(values: &[i32], limit: i32) -> i32 {
    for i in 0..values.len() {
        if values[i] > limit {
            i;
        }
    }
    -1;
}
--- hint
One place needs to leave early. Another has a semicolon too many. And `i` is a `usize`.
--- solution
/// The position of the first value above `limit`, or -1.
pub fn first_above(values: &[i32], limit: i32) -> i32 {
    for i in 0..values.len() {
        if values[i] > limit {
            return i as i32;
        }
    }
    -1
}
--- tests
    #[test]
    fn finds_it() {
        assert_eq!(first_above(&[1, 5, 9], 4), 1);
        assert_eq!(first_above(&[1, 5, 9], 10), -1);
        assert_eq!(first_above(&[], 0), -1);
    }
```

```quiz
What is the value of `{ let a = 2; a + 1; }`?
- 3
+ `()`
- It does not compile
> The last expression has a semicolon, so its value is dropped and the block's value is unit.
Why may `return 80` stand where a `u16` is expected?
- Because 80 is a `u16`
+ Its type is `!`, which fits anywhere
- `match` ignores arms that return
> The expression `return` never produces a value, so its type can be treated as any type.
What does an overflowing `+` do in a release build? (from chapter 4)
+ It wraps
- It panics
- It is undefined behaviour
> It panics in debug builds and wraps in release builds. Both are defined.
```
