---
title: Structs and methods
lead: Struct definitions, methods and the three forms of `self`, field privacy, newtypes and derived traits.
minutes: 20
sources:
- The Rust Programming Language, 5 <https://doc.rust-lang.org/book/ch05-00-structs.html>
- The Reference, Struct types and Implementations <https://doc.rust-lang.org/reference/items/implementations.html>
- The Rustonomicon, Constructors <https://doc.rust-lang.org/nomicon/constructors.html>
---
A C++ constructor runs while the object is only partly initialised. This leads to several special rules, for example for member initialisation order, virtual calls in constructors, and exceptions thrown before construction completes.

```cpp title="C++"
struct Range {
    int length;
    int first, last;
    Range(int a, int b)
        : first(a), last(b), length(last - first) {}  // length is set first
};
```

Members are initialised in the order they are declared, so `length` reads two uninitialised integers.

Rust has no constructors. A struct is created by a struct expression that gives every field a value.

```rust
#[derive(Debug, Clone, PartialEq)]
struct Range {
    length: i32,
    first: i32,
    last: i32,
}

impl Range {
    /// `new` is an ordinary function. The name is a convention.
    fn new(first: i32, last: i32) -> Self {
        Range {
            length: last - first,
            first,
            last,
        }
    }

    fn contains(&self, n: i32) -> bool {
        self.first <= n && n < self.last
    }

    fn grow(&mut self, by: i32) {
        self.last += by;
        self.length += by;
    }

    fn into_parts(self) -> (i32, i32) {
        (self.first, self.last)
    }
}

fn main() {
    let mut r = Range::new(2, 5);
    r.grow(3);
    println!("{r:?} {}", r.contains(7));
    println!("{:?}", r.into_parts());
}
```

A partly initialised `Range` cannot exist. If `new` returns early or panics, no `Range` has been created. A constructor function that can fail returns `Option<Self>` or `Result<Self, E>`.

## Forms of self

| Written | Meaning | C++ |
|---|---|---|
| `&self` | Shared borrow | `const` member function |
| `&mut self` | Mutable borrow | Non-`const` member function |
| `self` | Takes ownership | `&&`-qualified member function, but enforced |

The third form has no exact C++ equivalent. After `r.into_parts()`, `r` can no longer be used. An interface can use this to guarantee that a method is called last. By convention the names of conversion methods that take ownership start with `into_`.

Rust has no `->` operator. Method calls dereference automatically, so `r.contains(7)` works for a `Range`, a `&Range` and a `Box<Range>`.

## Privacy

Fields are private unless marked `pub`. Private means **this module and those inside it**, not this type. So two types in one module can use each other's fields, without `friend`.

```rust fails=E0451
mod account {
    pub struct Account {
        pub owner: String,
        balance: i64,
    }

    impl Account {
        pub fn open(owner: &str) -> Account {
            Account { owner: owner.to_string(), balance: 0 }
        }
        pub fn balance(&self) -> i64 {
            self.balance
        }
    }
}

fn main() {
    let a = account::Account::open("Ada");
    println!("{} {}", a.owner, a.balance());

    let fake = account::Account { owner: "Eve".to_string(), balance: 1_000_000 };
}
```

A single private field prevents code outside the module from constructing the struct directly. Types use this to protect their invariants.

## Update syntax and defaults

```rust
#[derive(Debug, Default, Clone)]
struct Window {
    title: String,
    width: u32,
    height: u32,
    resizable: bool,
}

fn main() {
    let w = Window {
        title: "Editor".to_string(),
        width: 800,
        ..Default::default()
    };
    println!("{w:?}");
}
```

This syntax covers many uses of default arguments and builder classes. `..base` fills in what you left out, and moves those fields out of `base`.

## Tuple structs and unit structs

```rust
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd)]
struct Metres(f64);

#[derive(Debug, Clone, Copy, PartialEq, PartialOrd)]
struct Feet(f64);

impl From<Feet> for Metres {
    fn from(f: Feet) -> Metres {
        Metres(f.0 * 0.3048)
    }
}

fn main() {
    let height: Metres = Feet(6.0).into();
    println!("{height:?} {}", height > Metres(1.8));
    println!("{} bytes", size_of::<Metres>());
}
```

A struct around one value is called a **newtype**. It has no run-time cost, and the compiler rejects code that confuses feet with metres.

## Derived traits

`#[derive(...)]` generates standard implementations: `Debug` for printing with `{:?}`, `Clone` for explicit copies, `PartialEq` for `==`, `Hash`, `Default` and more. No trait is implemented automatically. A struct has no `==` operator, for example, until `PartialEq` is derived or implemented.

:::rule
Field order in memory is **not** specified: the compiler reorders fields to save space. Write `#[repr(C)]` when the layout has to match C. Chapter 52 goes into this. Fields are dropped in the order they are declared, which is the reverse of C++.
:::

```rust exercise title="A type with an invariant"
mod temperature {
    /// Never below absolute zero.
    #[derive(Debug, PartialEq)]
    pub struct Celsius {
        pub degrees: f64,
    }

    impl Celsius {
        /// None if this is below -273.15.
        pub fn new(degrees: f64) -> Option<Celsius> {
            todo!()
        }

        pub fn degrees(&self) -> f64 {
            self.degrees
        }

        /// Cools down, and stops at absolute zero.
        pub fn cool(&self, by: f64) {
            todo!()
        }
    }
}
use temperature::Celsius;
--- hint
Three changes: which fields are `pub`, what `cool` takes as its `self`, and the bodies. `f64` has a method `max`.
--- solution
mod temperature {
    const ZERO: f64 = -273.15;

    /// Never below absolute zero.
    #[derive(Debug, PartialEq)]
    pub struct Celsius {
        degrees: f64,
    }

    impl Celsius {
        /// None if this is below -273.15.
        pub fn new(degrees: f64) -> Option<Celsius> {
            if degrees >= ZERO { Some(Celsius { degrees }) } else { None }
        }

        pub fn degrees(&self) -> f64 {
            self.degrees
        }

        /// Cools down, and stops at absolute zero.
        pub fn cool(&mut self, by: f64) {
            self.degrees = (self.degrees - by).max(ZERO);
        }
    }
}
use temperature::Celsius;
--- tests
    #[test]
    fn checks_the_limit() {
        assert!(Celsius::new(-300.0).is_none());
        assert_eq!(Celsius::new(20.0).unwrap().degrees(), 20.0);
    }
    #[test]
    fn cannot_cool_for_ever() {
        let mut t = Celsius::new(20.0).unwrap();
        t.cool(5.0);
        assert_eq!(t.degrees(), 15.0);
        t.cool(1000.0);
        assert_eq!(t.degrees(), -273.15);
    }
```

```quiz
What does a method that takes plain `self` do to the value?
- Copies it
- Borrows it
+ Takes ownership of it
> The caller loses the value, unless its type is `Copy`.
Who can read a private field?
- Only methods of that type
+ Any code in the same module or inside it
- Any code in the same crate
> Privacy follows modules, so there is no need for `friend`.
What is the type of a block that ends in a semicolon? (from chapter 5)
+ `()`
- `!`
- The type of its last expression
> The last value is dropped, and what remains is unit.
```
