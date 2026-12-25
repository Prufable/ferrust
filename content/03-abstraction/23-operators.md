---
title: Operators, Deref, conversions and method lookup
lead: Operator overloading through traits, automatic dereferencing, the conversion traits, and the algorithm that resolves a method call.
minutes: 20
sources:
- std::ops <https://doc.rust-lang.org/std/ops/index.html>
- The Reference, Method-call expressions <https://doc.rust-lang.org/reference/expressions/method-call-expr.html>
- The Reference, Type coercions <https://doc.rust-lang.org/reference/type-coercions.html>
- std::convert <https://doc.rust-lang.org/std/convert/index.html>
---
Each overloadable operator corresponds to a trait in `std::ops` or `std::cmp`. `a + b` is evaluated as `Add::add(a, b)`.

```rust
use std::ops::{Add, AddAssign, Index, Mul, Neg};

#[derive(Debug, Clone, Copy, PartialEq, Default)]
struct Vec2 {
    x: f64,
    y: f64,
}

impl Add for Vec2 {
    type Output = Vec2;
    fn add(self, o: Vec2) -> Vec2 {
        Vec2 { x: self.x + o.x, y: self.y + o.y }
    }
}
impl AddAssign for Vec2 {
    fn add_assign(&mut self, o: Vec2) {
        *self = *self + o;
    }
}
impl Mul<f64> for Vec2 {
    type Output = Vec2;
    fn mul(self, k: f64) -> Vec2 {
        Vec2 { x: self.x * k, y: self.y * k }
    }
}
impl Neg for Vec2 {
    type Output = Vec2;
    fn neg(self) -> Vec2 {
        self * -1.0
    }
}
impl Index<usize> for Vec2 {
    type Output = f64;
    fn index(&self, i: usize) -> &f64 {
        match i {
            0 => &self.x,
            1 => &self.y,
            _ => panic!("index {i} out of range for Vec2"),
        }
    }
}

fn main() {
    let mut p = Vec2 { x: 1.0, y: 2.0 };
    p += Vec2 { x: 0.5, y: 0.0 } * 2.0;
    println!("{p:?} {:?} {}", -p, p[1]);
}
```

The operators `&&`, `||`, `=`, the comma and `.` cannot be overloaded. `Mul<f64> for Vec2` defines `vector * number`. The reverse order requires `impl Mul<Vec2> for f64`, which the orphan rule permits because `Vec2` is a local type.

Operators take their operands by value. For large types it is common to implement the traits for `&T` as well, so that `&a + &b` does not consume the operands.

## Comparison

| Trait | Operators | Requirement |
|---|---|---|
| `PartialEq` | `==`, `!=` | Symmetric and transitive |
| `Eq` | None | Also reflexive: `a == a` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | Values may be incomparable |
| `Ord` | None | A total order |

`f64` implements only the partial versions, because `NaN != NaN`. For this reason `sort()` is not available for floats:

```rust predict fails=E0277
fn main() {
    let mut v = vec![2.5, 1.0];
    v.sort();
    println!("{v:?}");
}
```

Use `v.sort_by(f64::total_cmp)`, which defines an order for all bit patterns.

## Deref

`Deref` defines the result of `*value` and enables **deref coercion**: where `&U` is expected and `&T` is supplied, the compiler calls `deref` as often as necessary.

```rust
use std::ops::{Deref, DerefMut};

struct Logged<T> {
    value: T,
    name: &'static str,
}

impl<T> Deref for Logged<T> {
    type Target = T;
    fn deref(&self) -> &T {
        println!("reading {}", self.name);
        &self.value
    }
}
impl<T> DerefMut for Logged<T> {
    fn deref_mut(&mut self) -> &mut T {
        println!("writing {}", self.name);
        &mut self.value
    }
}

fn length(s: &str) -> usize {
    s.len()
}

fn main() {
    let mut text = Logged { value: String::from("iron"), name: "text" };
    println!("{}", length(&text));
    text.push('!');
}
```

`&Logged<String>` is converted to `&String` and then to `&str`. `Deref` is intended for smart pointers. Using it to imitate inheritance produces interfaces that are difficult to understand, because the methods of another type appear without being declared.

## Method lookup

For a call `receiver.method()`, the compiler builds a list of candidate types and uses the first match:

```order title="Order the receiver types that the compiler tries for `b.len()`, where `b: Box<Vec<u8>>`"
`Box<Vec<u8>>`
`&Box<Vec<u8>>`
`&mut Box<Vec<u8>>`
`Vec<u8>`
`&Vec<u8>`, which matches `Vec::len(&self)`
```

For each candidate, inherent methods take precedence over trait methods. This explains a frequent surprise: calling `.clone()` on a `&T` where `T` does not implement `Clone` copies the reference, because `&T` itself implements `Clone`.

## Conversion traits

| Trait | Use | Cost |
|---|---|---|
| `From` / `Into` | Conversion that cannot fail | May allocate |
| `TryFrom` / `TryInto` | Conversion that can fail | May allocate |
| `AsRef<T>` | Cheap view as `&T`, for flexible parameters | None |
| `Borrow<T>` | As `AsRef`, with the same `Eq`, `Ord` and `Hash` | None |
| `ToOwned` | From borrowed to owned | Usually allocates |
| `FromStr` | Parsing with `str::parse` | |

Implement `From` and not `Into`, because the standard library derives `Into` from it. The same applies to `TryFrom`.

:::cpp
There are no converting constructors and no conversion operators, so conversions never happen implicitly. Coercions are limited to a fixed set, such as `&mut T` to `&T`, deref coercion, `[T; N]` to `[T]` behind a pointer, and `T` to `dyn Trait` behind a pointer.
:::

:::rule
A **coercion site** is a place where the expected type is known: `let` with a type, function arguments, struct fields and return values. Coercions apply only there. Operators are not coercion sites for their right-hand operand in general, and generic parameters are not coercion sites.
:::

```rust exercise title="Fractions"
use std::cmp::Ordering;
use std::ops::Add;

/// A fraction with a positive denominator. It does not have to be reduced.
#[derive(Debug, Clone, Copy)]
pub struct Fraction {
    pub top: i64,
    pub bottom: i64,
}

// Implement:
// - Add, so that 1/2 + 1/3 works
// - PartialEq, so that 1/2 == 2/4
// - PartialOrd
// - From<i64>
--- hint
`a/b + c/d` is `(a*d + c*b) / (b*d)`. Compare `a*d` with `c*b`. `partial_cmp` returns `Some(ordering)`.
--- solution
use std::cmp::Ordering;
use std::ops::Add;

/// A fraction with a positive denominator. It does not have to be reduced.
#[derive(Debug, Clone, Copy)]
pub struct Fraction {
    pub top: i64,
    pub bottom: i64,
}

impl Add for Fraction {
    type Output = Fraction;
    fn add(self, o: Fraction) -> Fraction {
        Fraction { top: self.top * o.bottom + o.top * self.bottom, bottom: self.bottom * o.bottom }
    }
}

impl PartialEq for Fraction {
    fn eq(&self, o: &Fraction) -> bool {
        self.top * o.bottom == o.top * self.bottom
    }
}

impl PartialOrd for Fraction {
    fn partial_cmp(&self, o: &Fraction) -> Option<Ordering> {
        (self.top * o.bottom).partial_cmp(&(o.top * self.bottom))
    }
}

impl From<i64> for Fraction {
    fn from(n: i64) -> Fraction {
        Fraction { top: n, bottom: 1 }
    }
}
--- tests
    fn f(top: i64, bottom: i64) -> Fraction {
        Fraction { top, bottom }
    }
    #[test]
    fn adds_and_compares() {
        assert_eq!(f(1, 2) + f(1, 3), f(5, 6));
        assert_eq!(f(1, 2), f(2, 4));
        assert!(f(1, 3) < f(1, 2));
        assert!(f(-1, 2) < f(0, 5));
    }
    #[test]
    fn converts() {
        let two: Fraction = 2.into();
        assert_eq!(two + f(1, 2), f(5, 2));
    }
```

```quiz
Why does `f64` not implement `Ord`?
+ `NaN` cannot be ordered
- Floats are too large
- Comparison of floats is slow
> `total_cmp` provides a total order when one is required.
Which trait should you implement for an infallible conversion?
- `Into`
+ `From`
- `AsRef`
> `Into` is then provided by a blanket implementation.
What happens to an iterator adapter that is never consumed? (from chapter 22)
+ It does nothing
- It runs when it is dropped
- It runs when the function returns
> Iterators are lazy.
```
