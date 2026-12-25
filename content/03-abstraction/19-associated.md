---
title: Associated types, const generics and generic associated types
lead: Types and constants as members of traits, arrays of generic length, and associated types with their own parameters.
minutes: 20
sources:
- The Rust Programming Language, 20.2 <https://doc.rust-lang.org/book/ch20-02-advanced-traits.html>
- The Reference, Associated items <https://doc.rust-lang.org/reference/items/associated-items.html>
- RFC 1598, Generic associated types <https://rust-lang.github.io/rfcs/1598-generic_associated_types.html>
- RFC 2000, Const generics <https://rust-lang.github.io/rfcs/2000-const-generics.html>
---
The `Iterator` trait does not have a type parameter for its elements. It has an **associated type**:

```rust show
trait Iterator {
    type Item;
    fn next(&mut self) -> Option<Self::Item>;
}
```

This corresponds to a member type such as `Container::value_type` in C++.

## Associated type or type parameter

| | `trait Convert<T>` | `trait Iterator { type Item; }` |
|---|---|---|
| Implementations per type | Many, one for each `T` | One |
| Chosen by | The caller | The implementation |
| Example | `From<u8>` and `From<char>` for `u32` | A `Vec<u8>` iterator yields `u8` |

Use an associated type if the implementing type determines the other type. Type inference benefits, because there is only one possible answer.

```rust
struct Countdown(u32);

impl Iterator for Countdown {
    type Item = u32;

    fn next(&mut self) -> Option<u32> {
        if self.0 == 0 {
            return None;
        }
        self.0 -= 1;
        Some(self.0 + 1)
    }
}

fn total<I>(items: I) -> u32
where
    I: Iterator<Item = u32>,
{
    items.sum()
}

fn main() {
    println!("{:?}", Countdown(3).collect::<Vec<_>>());
    println!("{}", total(Countdown(4)));
}
```

`Iterator<Item = u32>` constrains the associated type. `I::Item` refers to it in signatures, for example `where I::Item: Display`.

## Associated constants

```rust
trait Unit {
    const SYMBOL: &'static str;
    const PER_METRE: f64;
}

struct Centimetre;
struct Inch;

impl Unit for Centimetre {
    const SYMBOL: &'static str = "cm";
    const PER_METRE: f64 = 100.0;
}
impl Unit for Inch {
    const SYMBOL: &'static str = "in";
    const PER_METRE: f64 = 39.3701;
}

fn show<U: Unit>(metres: f64) -> String {
    format!("{:.1} {}", metres * U::PER_METRE, U::SYMBOL)
}

fn main() {
    println!("{} = {}", show::<Centimetre>(1.8), show::<Inch>(1.8));
}
```

The unit types have no values. They are used only to select an implementation at compile time.

## Const generics

Types and functions can have constant parameters, like non-type template parameters in C++. Arrays use this: `[T; N]` is generic over its length.

```rust
#[derive(Debug, PartialEq, Clone, Copy)]
struct Matrix<const R: usize, const C: usize>([[f64; C]; R]);

impl<const R: usize, const C: usize> Matrix<R, C> {
    fn times<const K: usize>(&self, other: &Matrix<C, K>) -> Matrix<R, K> {
        let mut out = [[0.0; K]; R];
        for (r, row) in out.iter_mut().enumerate() {
            for (k, cell) in row.iter_mut().enumerate() {
                *cell = (0..C).map(|c| self.0[r][c] * other.0[c][k]).sum();
            }
        }
        Matrix(out)
    }
}

fn main() {
    let a = Matrix([[1.0, 2.0, 3.0]]);
    let b = Matrix([[1.0], [0.0], [2.0]]);
    println!("{:?}", a.times(&b));
}
```

Multiplying matrices with incompatible dimensions is a compile error. In stable Rust the parameters are limited to integers, `bool` and `char`, and expressions such as `[T; N + 1]` are not permitted in types.

```rust predict fails=any
fn append<const N: usize>(a: [i32; N], last: i32) -> [i32; N + 1] {
    todo!()
}

fn main() {}
```

## Generic associated types

An associated type can have its own parameters. The most important use is an iterator whose items borrow from the iterator itself. The standard `Iterator` cannot express this, because `Item` cannot refer to the borrow of `self` in `next`.

```rust
trait LendingIterator {
    type Item<'a>
    where
        Self: 'a;

    fn next(&mut self) -> Option<Self::Item<'_>>;
}

/// Overlapping mutable windows, which a standard iterator could not provide.
struct WindowsMut<'t, T> {
    slice: &'t mut [T],
    start: usize,
    size: usize,
}

impl<'t, T> LendingIterator for WindowsMut<'t, T> {
    type Item<'a>
        = &'a mut [T]
    where
        Self: 'a;

    fn next(&mut self) -> Option<&mut [T]> {
        let window = self.slice.get_mut(self.start..self.start + self.size)?;
        self.start += 1;
        Some(window)
    }
}

fn main() {
    let mut data = [1, 1, 1, 1];
    let mut windows = WindowsMut { slice: &mut data, start: 0, size: 2 };
    while let Some(w) = windows.next() {
        w[1] += w[0];
    }
    println!("{data:?}");
}
```

Each window must be released before the next one is requested, and the compiler verifies this.

:::rule
Every associated type of a trait must be given exactly one value in each implementation. `<T as Trait>::Assoc` is a **projection**. The compiler normalises projections to concrete types when it can, and otherwise treats them as opaque types that satisfy their declared bounds.
:::

```rust exercise title="A fixed-size ring buffer"
/// Keeps the last N values.
pub struct Ring<const N: usize> {
    values: [i32; N],
    next: usize,
    len: usize,
}

impl<const N: usize> Ring<N> {
    pub fn new() -> Self {
        Ring { values: [0; N], next: 0, len: 0 }
    }

    pub fn push(&mut self, value: i32) {
        todo!()
    }

    /// The stored values, oldest first.
    pub fn to_vec(&self) -> Vec<i32> {
        todo!()
    }
}
--- hint
`push` writes at `next`, then sets `next = (next + 1) % N` and increases `len` up to `N`. The oldest value is at `(next + N - len) % N`.
--- solution
/// Keeps the last N values.
pub struct Ring<const N: usize> {
    values: [i32; N],
    next: usize,
    len: usize,
}

impl<const N: usize> Ring<N> {
    pub fn new() -> Self {
        Ring { values: [0; N], next: 0, len: 0 }
    }

    pub fn push(&mut self, value: i32) {
        self.values[self.next] = value;
        self.next = (self.next + 1) % N;
        self.len = (self.len + 1).min(N);
    }

    /// The stored values, oldest first.
    pub fn to_vec(&self) -> Vec<i32> {
        let start = self.next + N - self.len;
        (0..self.len).map(|i| self.values[(start + i) % N]).collect()
    }
}
--- tests
    #[test]
    fn keeps_the_last_values() {
        let mut r = Ring::<3>::new();
        assert_eq!(r.to_vec(), []);
        r.push(1);
        r.push(2);
        assert_eq!(r.to_vec(), [1, 2]);
        r.push(3);
        r.push(4);
        r.push(5);
        assert_eq!(r.to_vec(), [3, 4, 5]);
    }
```

```quiz
A type should be convertible from several other types. What does the trait need?
- An associated type
+ A type parameter
- A const parameter
> A type parameter permits several implementations for one type, as with `From<T>`.
Which const generic parameter is allowed in stable Rust?
- `const S: &'static str`
- `const X: f64`
+ `const N: usize`
> Integers, `bool` and `char` are permitted.
When may you implement a foreign trait for a foreign type? (from chapter 18)
+ Never directly; a newtype is required
- When both are public
- When no other crate has done so
> The orphan rule prevents conflicting implementations in different crates.
```
