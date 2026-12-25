---
title: Values, types and overflow
lead: Primitive types, type inference, explicit conversions, integer overflow, shadowing and constants.
minutes: 20
sources:
- The Rust Programming Language, 3.1 and 3.2 <https://doc.rust-lang.org/book/ch03-01-variables-and-mutability.html>
- The Reference, Types <https://doc.rust-lang.org/reference/types.html>
- The Reference, Type cast expressions <https://doc.rust-lang.org/reference/expressions/operator-expr.html#type-cast-expressions>
---
The following C++ function returns the wrong result for an empty vector, and overflows for vectors with more than `INT_MAX` elements.

```cpp title="C++"
bool last_is_zero(const std::vector<int>& v) {
    for (int i = v.size() - 1; i >= 0; --i)   // size_t to int
        if (v[i] != 0) return false;
    return v.size() - 1 > 0;                  // wraps when empty
}
```

Both defects are caused by implicit conversions between signed and unsigned integers. Rust has no implicit numeric conversions.

```rust predict fails=E0308
fn main() {
    let small: i32 = 7;
    let big: i64 = small;
    println!("{big}");
}
```

Widening conversions must also be explicit. They are less common than this suggests, because type inference usually selects the required type at the point of declaration.

## Type inference

`auto` takes the type of the expression on its right. Rust also takes later uses of the variable into account.

```rust
fn main() {
    let mut sizes = Vec::new();
    sizes.push(3u8);

    let n = "42".parse().unwrap_or(0);
    let total: u64 = n + 1;

    println!("{} {total}", size_of_val(&sizes[0]));
}
```

`Vec::new()` does not say what it holds; the `push` on the next line does. `parse` can produce many types, and `total: u64` decides which one. Inference does not cross function boundaries. Parameter types and return types must always be written.

## Primitive types

| Type | Notes |
|---|---|
| `i8` to `i128`, `u8` to `u128` | The size is in the name |
| `isize`, `usize` | As wide as a pointer. Lengths and indices are `usize` |
| `f32`, `f64` | IEEE 754 |
| `bool` | One byte, only `true` or `false`. Not a number |
| `char` | A Unicode scalar value, **four bytes**. A byte is `u8` |

A literal is `i32` unless something says otherwise. `1_000_000u64` and `b'a'` both work.

## Conversions

```rust
fn main() {
    let n: u8 = 200;

    // Always fits: From and Into.
    let wide = u32::from(n);

    // May not fit: TryFrom gives a Result.
    let narrow = i8::try_from(n);

    // Never fails: `as` truncates, wraps or saturates.
    let cut = n as i8;

    println!("{wide} {narrow:?} {cut}");
    println!("{} {}", 300.7f32 as u8, -1i32 as u32);
}
```

These are listed in order of preference. An `as` conversion can lose information without any indication, so it should be used only when that is intended. A float to integer conversion saturates, whereas an out-of-range conversion in C++ is undefined behaviour.

## Overflow

In C++, signed overflow is undefined behaviour and unsigned overflow wraps. In Rust both are defined: they **panic** in debug builds and **wrap** in release builds. Integer types provide methods that select a specific behaviour:

```rust
fn main() {
    let n: i32 = i32::MAX;
    println!("{:?}", n.checked_add(1));
    println!("{}", n.wrapping_add(1));
    println!("{}", n.saturating_add(1));
    println!("{:?}", n.overflowing_add(1));
}
```

## Shadowing

A second `let` with the same name declares a new variable. The earlier variable still exists but can no longer be named.

```rust
fn main() {
    let input = " 42 ";
    let input = input.trim();
    let input: i32 = input.parse().unwrap();
    println!("{}", input + 1);
}
```

Shadowing differs from assignment, because the new variable may have a different type. It is commonly used when a value is transformed in several steps.

```memory title="Shadowed variables in memory"
> The first `input` is a pointer and a length, into the program's own data.
input: -> text | len 4
===
> `let input = input.trim()` makes a second variable. The first is still there, but nothing can name it.
input (hidden): -> text | len 4
+input: -> text + 1 | len 2
===
> The third one is a number. All three live until the end of the function.
input (hidden): -> text | len 4
input (hidden again): -> text + 1 | len 2
+input: 42
```

## Constants

`const` is a value computed while compiling and inlined at each use, similar to `constexpr`. `static` is one place in memory that lives for the whole program. Both need a type.

```rust
const LIMIT: usize = 4 * 1024;
static GREETING: &str = "hello";

fn main() {
    println!("{LIMIT} {GREETING}");
}
```

:::rule
Every variable must be initialised before use, and the compiler checks every path. `let x;` followed by an assignment in each branch of an `if` is allowed: it is initialised once, so it does not need `mut`.
:::

```rust exercise title="Average of unsigned integers"
/// The average as f64. An empty slice gives 0.0.
pub fn average(values: &[u32]) -> f64 {
    let sum: u32 = values.iter().sum();
    sum / values.len()
}
--- hint
Two problems: the types do not match, and the sum of many `u32` may not fit in a `u32`. Sum into a `u64` with `values.iter().map(|&v| u64::from(v)).sum()`.
--- solution
/// The average as f64. An empty slice gives 0.0.
pub fn average(values: &[u32]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    let sum: u64 = values.iter().map(|&v| u64::from(v)).sum();
    sum as f64 / values.len() as f64
}
--- tests
    #[test]
    fn small() {
        assert_eq!(average(&[1, 2]), 1.5);
        assert_eq!(average(&[]), 0.0);
    }
    #[test]
    fn large() {
        assert_eq!(average(&[u32::MAX, u32::MAX]), 4294967295.0);
    }
```

```quiz
What does `300 as u8` give?
- A compile error or a panic
+ 44
- 255
> `as` keeps the low bits between integers. From a float it would saturate to 255.
How big is a `char`?
- 1 byte
- It depends on the character
+ 4 bytes
> It holds any Unicode scalar value. Text in a `String` is UTF-8, which is a different, variable-width form.
What makes builds repeatable on another machine? (from chapter 3)
- `Cargo.toml`
+ `Cargo.lock`
- The edition
> `Cargo.toml` gives ranges. `Cargo.lock` records the exact versions that were chosen.
```
