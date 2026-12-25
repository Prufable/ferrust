---
title: Modules, crates and visibility
lead: The module tree, how modules map to files, paths and `use`, and the levels of visibility.
minutes: 15
sources:
- The Rust Programming Language, 7 <https://doc.rust-lang.org/book/ch07-00-managing-growing-projects-with-packages-crates-and-modules.html>
- The Reference, Visibility and privacy <https://doc.rust-lang.org/reference/visibility-and-privacy.html>
- The Reference, Paths <https://doc.rust-lang.org/reference/paths.html>
---
`#include` inserts the text of another file. This is why C++ headers need include guards, depend on include order, and expose macros to every file that includes them. A Rust module is a named node in the module tree of its crate, not a piece of text.

```rust
mod kitchen {
    pub fn order(dish: &str) -> String {
        format!("{} with {}", cook(dish), sauces::house())
    }

    fn cook(dish: &str) -> String {
        format!("hot {dish}")
    }

    mod sauces {
        pub fn house() -> &'static str {
            "tamarind"
        }
    }
}

fn main() {
    println!("{}", kitchen::order("dosa"));
}
```

`cook` has no `pub`, so only `kitchen` and the modules inside it can call it. Try calling `kitchen::cook` from `main`, or `kitchen::sauces::house`: the second fails because `sauces` itself is private.

## Modules in separate files

`mod sauces;` with a semicolon says "this module exists, and its text is in another file".

```text title="A small crate"
src/
  main.rs          mod kitchen;
  kitchen.rs       mod sauces;  pub fn order() ...
  kitchen/
    sauces.rs      pub fn house() ...
```

The `mod` line is written **once**, by the parent. It is not an include: writing it in two places makes two different modules. A file that is not named by any `mod` declaration is not compiled.

## Paths and use

| Path | Starts at |
|---|---|
| `crate::kitchen::order` | The root of this crate |
| `super::cook` | The parent module |
| `self::sauces` | This module |
| `std::collections::HashMap` | Another crate |

`use` gives a path a short name in this module, and only here. It has no effect on code that uses the module.

```rust
use std::collections::HashMap;
use std::fmt::{self, Display};

struct Bill(HashMap<&'static str, u32>);

impl Display for Bill {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} rupees", self.0.values().sum::<u32>())
    }
}

fn main() {
    println!("{}", Bill(HashMap::from([("dosa", 80), ("chai", 20)])));
}
```

By convention, types are imported directly, and functions are called through their parent module, as in `mem::take`.

## Levels of visibility

```rust fails=E0603
mod engine {
    pub mod api {
        pub fn start() -> u32 {
            super::parts::spark()
        }
    }

    pub mod parts {
        pub(super) fn spark() -> u32 {
            7
        }
    }
}

fn main() {
    println!("{}", engine::api::start());
    println!("{}", engine::parts::spark());
}
```

- No keyword: this module and those inside it.
- `pub(super)`: the parent module.
- `pub(crate)`: anywhere in this crate, but not part of the public interface.
- `pub`: anyone who can reach it.

Something is visible outside only if **every** module on its path is visible too, or if it is re-exported with `pub use`.

## Re-exports

`pub use` makes an item available under another path. This allows the public interface to differ from the internal module structure.

```rust
mod shapes {
    mod circle {
        pub struct Circle(pub f64);
    }
    pub use circle::Circle;
}

fn main() {
    let c = shapes::Circle(2.0);
    println!("{}", c.0);
}
```

:::cpp
There is no argument-dependent lookup. `sort(v)` never finds a function in the namespace of `v`'s type. Methods come from the type, and trait methods are found when the trait is in scope through `use`.
:::

:::rule
A **package** is what a `Cargo.toml` describes. It has at most one library crate and any number of binary crates. A **crate** is what one call to `rustc` compiles. Two crates never share private items, and the crate is also the border for the orphan rule in chapter 18.
:::

```rust exercise title="Set the visibility of each item"
/// Make this compile. The test may only use `shop::Cart`, `add` and `total`.
/// Keep `prices` out of reach of everyone outside `shop`.
mod shop {
    mod cart {
        struct Cart {
            items: Vec<String>,
        }

        impl Cart {
            fn new() -> Cart {
                Cart { items: Vec::new() }
            }
            fn add(&mut self, item: &str) {
                self.items.push(item.to_string());
            }
            fn total(&self) -> u32 {
                self.items.iter().map(|i| prices::of(i)).sum()
            }
        }
    }

    mod prices {
        fn of(item: &str) -> u32 {
            match item {
                "pen" => 10,
                "book" => 200,
                _ => 0,
            }
        }
    }
}
--- hint
You need `pub` on the type and its methods, `pub(super)` or `pub(crate)` on `of`, the right path to `prices` from inside `cart`, and a `pub use` in `shop`.
--- solution
mod shop {
    mod cart {
        use super::prices;

        pub struct Cart {
            items: Vec<String>,
        }

        impl Cart {
            pub fn new() -> Cart {
                Cart { items: Vec::new() }
            }
            pub fn add(&mut self, item: &str) {
                self.items.push(item.to_string());
            }
            pub fn total(&self) -> u32 {
                self.items.iter().map(|i| prices::of(i)).sum()
            }
        }
    }
    pub use cart::Cart;

    mod prices {
        pub(super) fn of(item: &str) -> u32 {
            match item {
                "pen" => 10,
                "book" => 200,
                _ => 0,
            }
        }
    }
}
--- tests
    #[test]
    fn adds_up() {
        let mut cart = shop::Cart::new();
        cart.add("pen");
        cart.add("book");
        assert_eq!(cart.total(), 210);
    }
```

```quiz
A file `src/util.rs` has an error, but `cargo build` succeeds. Why?
+ No `mod util;` names it, so it is not part of the crate
- Cargo only compiles files that changed
- Errors in unused files are warnings
> The module tree decides what is compiled, not the folder.
What does `pub(crate)` mean?
- Public to crates that depend on this one
+ Visible anywhere in this crate, and nowhere else
- Visible in the parent module
> It lets modules share things without promising them to the outside.
What does the compiler ignore when it checks that a `match` covers everything? (from chapter 8)
- Ranges
+ Guards
- Nested patterns
> It cannot know when a guard is true, so an arm with a guard never counts as covering its pattern.
```
