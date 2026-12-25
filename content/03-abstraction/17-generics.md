---
title: Generics and monomorphisation
lead: Generic functions and types, how they are compiled, and why their errors are reported at the definition.
minutes: 20
sources:
- The Rust Programming Language, 10.1 <https://doc.rust-lang.org/book/ch10-01-syntax.html>
- The Reference, Generic parameters <https://doc.rust-lang.org/reference/items/generics.html>
- rustc development guide, Monomorphization <https://rustc-dev-guide.rust-lang.org/backend/monomorph.html>
---
A C++ template is checked when it is instantiated. A Rust generic is checked when it is defined, and it may only use operations that its bounds allow.

```rust predict fails=E0369
fn largest<T>(values: &[T]) -> &T {
    let mut best = &values[0];
    for v in values {
        if v > best {
            best = v;
        }
    }
    best
}

fn main() {
    println!("{}", largest(&[3, 9, 4]));
}
```

The call is valid for `i32`, but the function is rejected because nothing states that `T` can be compared. The bound `T: PartialOrd` adds this requirement.

```rust
fn largest<T: PartialOrd>(values: &[T]) -> Option<&T> {
    let mut best = values.first()?;
    for v in values {
        if v > best {
            best = v;
        }
    }
    Some(best)
}

fn main() {
    println!("{:?} {:?}", largest(&[3, 9, 4]), largest(&["b", "c", "a"]));
    println!("{:?}", largest::<f64>(&[]));
}
```

| | C++ template | Rust generic |
|---|---|---|
| Body checked | At each instantiation | Once, at the definition |
| Requirements | Optional, as concepts | Mandatory, as trait bounds |
| Error location | Often inside the template | At the call that violates a bound |
| Specialisation | Full and partial | Not available in stable Rust |

## Monomorphisation

The compiler generates a separate copy of the function for each concrete type, as C++ does. This is called **monomorphisation**. Calls are direct and can be inlined, so generic code is as fast as code written for one type.

The cost is compile time and code size. A common technique is to keep the generic part small and to move the remaining work into a function that is not generic:

```rust
fn write_all<S: AsRef<str>>(lines: &[S]) -> usize {
    // One copy of this function exists for any S.
    fn inner(line: &str) -> usize {
        line.len() + 1
    }
    lines.iter().map(|l| inner(l.as_ref())).sum()
}

fn main() {
    println!("{}", write_all(&["iron", "oxide"]));
    println!("{}", write_all(&[String::from("rust")]));
}
```

## Generic types

```rust
#[derive(Debug, Clone, Copy, PartialEq)]
struct Pair<A, B> {
    first: A,
    second: B,
}

impl<A, B> Pair<A, B> {
    fn swap(self) -> Pair<B, A> {
        Pair { first: self.second, second: self.first }
    }
}

// Methods that exist only for some types.
impl Pair<f64, f64> {
    fn length(&self) -> f64 {
        self.first.hypot(self.second)
    }
}

fn main() {
    let p = Pair { first: 1, second: "one" }.swap();
    println!("{p:?}");
    println!("{}", Pair { first: 3.0, second: 4.0 }.length());
}
```

`impl<A, B>` introduces the parameters, and `Pair<A, B>` uses them. Type arguments are normally inferred. They can be given explicitly with the syntax `largest::<f64>(...)`, which is known as the **turbofish**.

## impl Trait

In parameter position, `impl Trait` is a short form for a generic parameter. In return position it has a different meaning: the function returns one concrete type, which is not named.

```rust
use std::fmt::Display;

fn show(value: impl Display) -> String {
    format!("<{value}>")
}

fn even_numbers(limit: u32) -> impl Iterator<Item = u32> {
    (0..limit).filter(|n| n % 2 == 0)
}

fn main() {
    println!("{} {}", show(3), show("x"));
    println!("{:?}", even_numbers(10).collect::<Vec<_>>());
}
```

The caller of `even_numbers` only knows that the result is an iterator. The compiler knows the exact type, so there is no allocation and no dynamic dispatch. Without `impl Trait`, the type could not be written, because every closure has a unique type without a name.

## Unused parameters

A type parameter must occur in the fields of the type.

```rust fails=E0392
struct Id<T> {
    value: u32,
}

fn main() {}
```

The marker type `PhantomData<T>` declares the parameter without storing a value. It is useful for identifiers that belong to a particular type.

```rust fails=E0308
use std::marker::PhantomData;

struct User;
struct Order;

struct Id<T> {
    value: u32,
    of: PhantomData<T>,
}

fn load_user(id: Id<User>) -> u32 {
    id.value
}

fn main() {
    let order: Id<Order> = Id { value: 7, of: PhantomData };
    println!("{}", load_user(order));
}
```

Mixing the two kinds of identifier is a compile error, and `Id<T>` is still four bytes long.

:::rule
Generic parameters can be lifetimes, types and constants, in the order lifetimes first. A generic item is type-checked under its declared bounds only. After monomorphisation, each instance is an independent function with its own address.
:::

```rust exercise title="A generic stack"
/// A stack that remembers its largest element.
pub struct MaxStack {
    items: Vec<i32>,
}

impl MaxStack {
    pub fn new() -> Self {
        MaxStack { items: Vec::new() }
    }
    pub fn push(&mut self, item: i32) {
        self.items.push(item);
    }
    pub fn pop(&mut self) -> Option<i32> {
        self.items.pop()
    }
    pub fn max(&self) -> Option<&i32> {
        self.items.iter().max()
    }
}
--- hint
Replace `i32` with `T`. Only `max` requires an ordering, so put it into a separate `impl<T: Ord>` block. `new`, `push` and `pop` should work for any type.
--- solution
/// A stack that remembers its largest element.
pub struct MaxStack<T> {
    items: Vec<T>,
}

impl<T> MaxStack<T> {
    pub fn new() -> Self {
        MaxStack { items: Vec::new() }
    }
    pub fn push(&mut self, item: T) {
        self.items.push(item);
    }
    pub fn pop(&mut self) -> Option<T> {
        self.items.pop()
    }
}

impl<T: Ord> MaxStack<T> {
    pub fn max(&self) -> Option<&T> {
        self.items.iter().max()
    }
}
--- tests
    #[test]
    fn works_for_strings() {
        let mut s = MaxStack::new();
        s.push("iron".to_string());
        s.push("oxide".to_string());
        assert_eq!(s.max().map(String::as_str), Some("oxide"));
        assert_eq!(s.pop().as_deref(), Some("oxide"));
    }
    #[test]
    fn works_without_an_ordering() {
        let mut s = MaxStack::new();
        s.push(1.5);
        assert_eq!(s.pop(), Some(1.5));
        assert_eq!(s.pop(), None);
    }
```

```quiz
When is the body of a generic function type-checked?
- At each call
+ Once, at its definition
- When the program is linked
> The body may only use operations that the bounds permit, so every valid call is known to compile.
What does `-> impl Iterator<Item = u32>` mean?
- The caller chooses the type
+ The function returns one specific type that it does not name
- The result is allocated on the heap
> Dispatch is static. A boxed trait object would be written `Box<dyn Iterator<Item = u32>>`.
Which function removes a field from behind a mutable reference and leaves the default value? (from chapter 10)
+ `std::mem::take`
- `std::mem::drop`
- `std::mem::swap`
> `replace` does the same with a value that you supply.
```
