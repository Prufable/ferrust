---
title: Trait objects and dynamic dispatch
lead: The representation of `dyn Trait`, its cost compared with generics, and the conditions a trait must meet.
minutes: 20
sources:
- The Rust Programming Language, 18.2 <https://doc.rust-lang.org/book/ch18-02-trait-objects.html>
- The Reference, Trait objects and Dyn compatibility <https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility>
- std::any <https://doc.rust-lang.org/std/any/index.html>
---
Generics are resolved at compile time. When the concrete type is known only at run time, for example in a list of different shapes, Rust uses **trait objects**, written `dyn Trait`.

```rust
trait Shape {
    fn area(&self) -> f64;
}

struct Circle(f64);
struct Square(f64);

impl Shape for Circle {
    fn area(&self) -> f64 {
        3.0 * self.0 * self.0
    }
}
impl Shape for Square {
    fn area(&self) -> f64 {
        self.0 * self.0
    }
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![Box::new(Circle(1.0)), Box::new(Square(2.0))];
    let total: f64 = shapes.iter().map(|s| s.area()).sum();
    println!("{total}");
}
```

## Representation

`dyn Shape` has no fixed size, so it is always used behind a pointer. That pointer is **wide**: it consists of the address of the value and the address of a vtable.

```memory title="Two boxed shapes"
> Each `Box<dyn Shape>` contains two addresses. The value on the heap has no hidden fields.
shapes[0]: data -> A | vtable -> Circle as Shape
shapes[1]: data -> B | vtable -> Square as Shape
[A] 1.0
[B] 2.0
[Circle as Shape] drop | size 8 | align 8 | Circle::area
[Square as Shape] drop | size 8 | align 8 | Square::area
```

(The vtables are stored in the read-only data of the program, not on the heap.)

| | C++ virtual functions | Rust trait objects |
|---|---|---|
| Vtable pointer | In every object | In the pointer |
| Size of the object | Increased by one word | Unchanged |
| Size of the pointer | One word | Two words |
| Existing types | Must be derived from the base class | Can implement the trait later |
| Destructor | Must be declared `virtual` | Always in the vtable |

Deleting a derived object through a base pointer without a virtual destructor is undefined behaviour in C++. This error cannot occur with trait objects.

## Choosing between generics and trait objects

| `fn draw(s: &impl Shape)` | `fn draw(s: &dyn Shape)` |
|---|---|
| One copy of the function per type | One copy |
| Calls can be inlined | Indirect calls |
| All elements of a `Vec<T>` have the same type | Elements can have different types |

Generics are the usual choice. Trait objects are appropriate for heterogeneous collections, for plug-in interfaces, and to reduce code size and compile time. If the set of types is known and closed, an enum is often better than both.

## Dyn compatibility

A vtable contains one function pointer per method. Methods for which this is impossible prevent the use of `dyn`.

```rust predict fails=E0038
trait Duplicate {
    fn duplicate(&self) -> Self;
}

impl Duplicate for i32 {
    fn duplicate(&self) -> i32 {
        *self
    }
}

fn main() {
    let d: Box<dyn Duplicate> = Box::new(1);
}
```

The size of the return value `Self` is unknown to a caller that has only a `dyn Duplicate`. A trait is **dyn compatible** (formerly "object safe") if it has no associated constants, does not require `Self: Sized`, and each method:

- has no type parameters,
- does not use `Self` except as the receiver,
- has a receiver such as `&self`, `&mut self`, `Box<Self>`, `Rc<Self>` or `Pin<&mut Self>`,
- is not an `async fn` and does not return `impl Trait`.

A method that does not meet these conditions can be excluded with `where Self: Sized`. The remaining methods can then be used through `dyn`. `Iterator` uses this for `map`, `filter` and many others.

## Upcasting and downcasting

A `&dyn Sub` can be converted to `&dyn Super` if `Super` is a supertrait. The opposite direction, from a trait object to a concrete type, is available through `std::any::Any`.

```rust
use std::any::Any;
use std::fmt::Debug;

trait Event: Debug + Any {}

#[derive(Debug)]
struct Key(char);
#[derive(Debug)]
struct Quit;

impl Event for Key {}
impl Event for Quit {}

fn handle(event: &dyn Event) {
    let any: &dyn Any = event;
    if let Some(Key(c)) = any.downcast_ref::<Key>() {
        println!("key {c}");
    } else {
        println!("other event: {event:?}");
    }
}

fn main() {
    handle(&Key('q'));
    handle(&Quit);
}
```

`downcast_ref` compares type identifiers, like `dynamic_cast` to a final class. Frequent downcasting suggests that an enum would be a better representation.

:::rule
A trait object type is `dyn Base + Auto1 + Auto2 + 'lifetime`, with at most one trait that is not an auto trait. The default lifetime is `'static` in `Box<dyn Trait>`, and the lifetime of the reference in `&'a dyn Trait`.
:::

```rust exercise title="A pipeline of filters"
/// Changes a text in some way.
pub trait Filter {
    fn apply(&self, text: &str) -> String;
}

pub struct Trim;
pub struct Replace {
    pub from: String,
    pub to: String,
}

/// Runs filters of different types in the order they were added.
#[derive(Default)]
pub struct Pipeline {
    // Add a field.
}

impl Pipeline {
    pub fn add(mut self, filter: impl Filter + 'static) -> Self {
        todo!()
    }
    pub fn run(&self, text: &str) -> String {
        todo!()
    }
}
--- hint
Store `filters: Vec<Box<dyn Filter>>`. In `run`, start with `text.to_string()` and apply each filter to the current result. Implement `Filter` for `Trim` and `Replace`.
--- solution
/// Changes a text in some way.
pub trait Filter {
    fn apply(&self, text: &str) -> String;
}

pub struct Trim;
pub struct Replace {
    pub from: String,
    pub to: String,
}

impl Filter for Trim {
    fn apply(&self, text: &str) -> String {
        text.trim().to_string()
    }
}

impl Filter for Replace {
    fn apply(&self, text: &str) -> String {
        text.replace(&self.from, &self.to)
    }
}

/// Runs filters of different types in the order they were added.
#[derive(Default)]
pub struct Pipeline {
    filters: Vec<Box<dyn Filter>>,
}

impl Pipeline {
    pub fn add(mut self, filter: impl Filter + 'static) -> Self {
        self.filters.push(Box::new(filter));
        self
    }
    pub fn run(&self, text: &str) -> String {
        self.filters.iter().fold(text.to_string(), |t, f| f.apply(&t))
    }
}
--- tests
    #[test]
    fn runs_in_order() {
        let p = Pipeline::default()
            .add(Trim)
            .add(Replace { from: "a".into(), to: "b".into() })
            .add(Replace { from: "bb".into(), to: "c".into() });
        assert_eq!(p.run("  aab "), "cb");
        assert_eq!(Pipeline::default().run(" x "), " x ");
    }
```

```quiz
Where is the vtable pointer of a `Box<dyn Shape>` stored?
- In the object on the heap
+ In the box, next to the data pointer
- In a global table indexed by type
> The object itself is unchanged, so any existing type can be used.
Which method prevents a trait from being dyn compatible?
- `fn len(&self) -> usize`
+ `fn map<F>(&self, f: F)`
- `fn close(self: Box<Self>)`
> A generic method would need an unlimited number of vtable entries.
What does the trait bound in `fn f<T: Debug>(x: T)` allow the body to do? (from chapter 17)
+ Use only the operations that `Debug` provides
- Use any method of the actual type
- Check the type at run time
> Generic bodies are checked against their bounds, not against the types used in calls.
```
