---
title: Traits and coherence
lead: Defining and implementing traits, default methods, bounds, blanket implementations, and the rules that prevent conflicting implementations.
minutes: 25
sources:
- The Rust Programming Language, 10.2 and 20.2 <https://doc.rust-lang.org/book/ch10-02-traits.html>
- The Reference, Traits and Implementations <https://doc.rust-lang.org/reference/items/implementations.html#trait-implementation-coherence>
- RFC 2451, Re-rebalancing coherence <https://rust-lang.github.io/rfcs/2451-re-rebalancing-coherence.html>
---
A trait is a named set of methods and other items that a type can provide. It serves the purposes of C++ concepts, abstract base classes and type traits.

```rust
trait Shape {
    fn area(&self) -> f64;

    /// A default method, which implementations may replace.
    fn describe(&self) -> String {
        format!("a shape with area {:.2}", self.area())
    }
}

struct Circle(f64);
struct Square(f64);

impl Shape for Circle {
    fn area(&self) -> f64 {
        std::f64::consts::PI * self.0 * self.0
    }
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.0 * self.0
    }
    fn describe(&self) -> String {
        format!("a square with side {}", self.0)
    }
}

fn print(s: &impl Shape) {
    println!("{}", s.describe());
}

fn main() {
    print(&Circle(1.0));
    print(&Square(2.0));
}
```

A C++ concept is satisfied by any type with the right members. A trait must be implemented explicitly. A type cannot satisfy a trait by accident, and the implementation is checked where it is written.

## Implementing traits for existing types

A trait can be implemented for a type that was defined elsewhere, including built-in types.

```rust
trait Shout {
    fn shout(&self) -> String;
}

impl Shout for str {
    fn shout(&self) -> String {
        self.to_uppercase()
    }
}

fn main() {
    println!("{}", "rust".shout());
}
```

The method is available only where the trait is in scope. This is why some libraries ask you to import a trait or a `prelude` module. A trait whose purpose is to add methods to a foreign type is called an **extension trait**.

## Bounds

```rust
use std::fmt::Debug;

fn show_all<T>(items: &[T]) -> String
where
    T: Debug + PartialOrd,
{
    let sorted = items.windows(2).all(|w| w[0] <= w[1]);
    format!("{items:?} sorted: {sorted}")
}

trait Named: Debug {
    fn name(&self) -> String {
        format!("{self:?}").to_lowercase()
    }
}

#[derive(Debug)]
struct Falcon;
impl Named for Falcon {}

fn main() {
    println!("{}", show_all(&[1, 2, 3]));
    println!("{}", Falcon.name());
}
```

`+` combines bounds, and `where` moves them out of the parameter list. `trait Named: Debug` declares a **supertrait**: every type that implements `Named` must also implement `Debug`. This is a requirement and not inheritance.

## Blanket implementations

An implementation can cover every type that satisfies a bound. The standard library implements `ToString` for every type that implements `Display`:

```rust show
impl<T: Display + ?Sized> ToString for T { /* ... */ }
```

This is why implementing `Display` also provides `to_string()`, and why implementing `From` also provides `Into`.

## Coherence and the orphan rule

There must be at most one implementation of a trait for a type in the complete program. Otherwise two crates could define `Hash` differently for the same type, and a map created by one crate would be corrupted by the other. This property is called **coherence**. It is enforced by two rules.

**No overlap.** Two implementations may not apply to the same type.

```rust predict fails=E0119
trait Describe {
    fn describe(&self) -> String;
}

impl<T: std::fmt::Debug> Describe for T {
    fn describe(&self) -> String {
        format!("{self:?}")
    }
}

impl Describe for i32 {
    fn describe(&self) -> String {
        format!("the number {self}")
    }
}

fn main() {}
```

**The orphan rule.** An implementation is permitted only if the trait or the type is defined in the current crate.

```rust fails=E0117
use std::fmt::Display;

impl Display for Vec<i32> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} items", self.len())
    }
}

fn main() {}
```

The standard solution is a newtype: define `struct List(Vec<i32>)` and implement `Display` for it.

:::cpp
C++ has the same problem but does not diagnose it. Two different specialisations of `std::hash<T>` in two translation units violate the one-definition rule, and the program is ill-formed with no diagnostic required.
:::

## Ambiguous methods

If two traits provide a method with the same name, the call must state which one is meant.

```rust
trait Pilot {
    fn fly(&self) -> &'static str;
}
trait Wizard {
    fn fly(&self) -> &'static str;
}

struct Human;

impl Pilot for Human {
    fn fly(&self) -> &'static str {
        "by aeroplane"
    }
}
impl Wizard for Human {
    fn fly(&self) -> &'static str {
        "by broom"
    }
}

fn main() {
    println!("{} {}", Pilot::fly(&Human), <Human as Wizard>::fly(&Human));
}
```

The second form is **fully qualified syntax**. It works for every associated item, including functions without a `self` parameter.

:::rule
`impl<P1..=Pn> Trait<T1..=Tn> for T0` is allowed if `Trait` is local, or if at least one `Ti` is a local type and no uncovered type parameter occurs before the first local type. `&T`, `&mut T`, `Box<T>` and `Pin<T>` are **fundamental**: they count as local if `T` is local.
:::

```rust exercise title="An extension trait"
/// Statistics for slices of numbers.
pub trait Stats {
    fn mean(&self) -> Option<f64>;
    fn spread(&self) -> Option<f64>;
}

// Implement Stats for [f64]. Both methods return None for an empty slice.
// `spread` is the largest value minus the smallest.
--- hint
`impl Stats for [f64]`. Use `self.iter().copied().fold(f64::INFINITY, f64::min)` for the smallest value, because `f64` does not implement `Ord`.
--- solution
/// Statistics for slices of numbers.
pub trait Stats {
    fn mean(&self) -> Option<f64>;
    fn spread(&self) -> Option<f64>;
}

impl Stats for [f64] {
    fn mean(&self) -> Option<f64> {
        if self.is_empty() {
            return None;
        }
        Some(self.iter().sum::<f64>() / self.len() as f64)
    }
    fn spread(&self) -> Option<f64> {
        if self.is_empty() {
            return None;
        }
        let min = self.iter().copied().fold(f64::INFINITY, f64::min);
        let max = self.iter().copied().fold(f64::NEG_INFINITY, f64::max);
        Some(max - min)
    }
}
--- tests
    #[test]
    fn numbers() {
        assert_eq!([1.0, 2.0, 6.0].mean(), Some(3.0));
        assert_eq!(vec![1.0, 2.0, 6.0].spread(), Some(5.0));
    }
    #[test]
    fn empty() {
        let none: [f64; 0] = [];
        assert_eq!(none.mean(), None);
        assert_eq!(none.spread(), None);
    }
```

```quiz
Your crate wants to implement `serde::Serialize` for `std::time::Duration`. What does the orphan rule require?
- Nothing, both are public
+ A newtype around `Duration`
- An `unsafe impl`
> Neither the trait nor the type is defined in your crate.
What does `trait Named: Debug` mean?
- `Named` inherits the fields of `Debug`
+ Every type that implements `Named` must implement `Debug`
- `Debug` is implemented automatically
> A supertrait is a requirement on implementing types.
What is monomorphisation? (from chapter 17)
+ Generating one copy of a generic function per concrete type
- Checking a generic function at its definition
- Replacing generics with trait objects
> It allows direct calls and inlining, at the cost of code size.
```
