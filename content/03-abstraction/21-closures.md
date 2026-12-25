---
title: Closures
lead: How closures capture their environment, the traits `Fn`, `FnMut` and `FnOnce`, and how to accept, store and return closures.
minutes: 20
sources:
- The Rust Programming Language, 13.1 and 20.4 <https://doc.rust-lang.org/book/ch13-01-closures.html>
- The Reference, Closure types <https://doc.rust-lang.org/reference/types/closure.html>
---
A closure is an anonymous function that can use variables of the surrounding scope. As in C++, the compiler generates a unique type for it, with one field for each captured variable.

```compare
int limit = 10;
auto small = [&](int n) { return n < limit; };
auto owned = [name = std::move(name)] {
    return name.size();
};
---
let limit = 10;
let small = |n: i32| n < limit;
let owned = move || {
    name.len()
};
```

There is no capture list. The compiler inspects the body and captures each variable in the least restrictive way: by shared reference, by mutable reference or by value.

```life
total own 2 9
add mut 3 5
show shared 7 8
---
fn main() {
    let mut total = 0;
    let mut add = |n: i32| total += n;
    add(2);
    add(3);

    let show = || println!("{total}");
    show();
}
---
2: `total` is owned by `main`.
3: The closure modifies `total`, so it captures it by mutable reference.
5: The last call of `add`. The mutable borrow ends.
7: This closure only reads `total`, so it captures it by shared reference.
8: The closure holds the borrow until its last call.
```

A C++ lambda that captures by reference can outlive its variables without a diagnostic. A Rust closure is a value that contains references, and the borrow checker treats it as such.

```rust predict fails=E0373
fn counter() -> impl Fn(i32) -> i32 {
    let start = 10;
    |n| n + start
}

fn main() {
    println!("{}", counter()(1));
}
```

## move

`move` makes the closure capture every variable by value. It is required when the closure outlives the current scope, in particular when it is returned or passed to a new thread.

```rust
fn counter(start: i32) -> impl FnMut() -> i32 {
    let mut n = start;
    move || {
        n += 1;
        n
    }
}

fn main() {
    let mut next = counter(10);
    println!("{} {}", next(), next());
}
```

Capturing by value copies `Copy` types and moves others. To move only some variables, create references to the others first and capture the references.

## Fn, FnMut and FnOnce

What a closure does with its captured variables determines how it may be called.

| Trait | Call takes | Implemented by closures that |
|---|---|---|
| `FnOnce` | `self` | Do anything, including moving captured values out |
| `FnMut` | `&mut self` | Modify captured values, but do not move them out |
| `Fn` | `&self` | Only read captured values |

Each trait is a supertrait of the next: every `Fn` closure also implements `FnMut` and `FnOnce`. `move` does not affect this, because it changes how variables are captured and not how they are used.

```rust predict fails=E0382
fn main() {
    let name = String::from("ferrust");
    let consume = || drop(name);
    consume();
    consume();
}
```

This closure moves `name` out, so it implements only `FnOnce` and can be called once.

## Accepting closures

A function should require the weakest trait it needs, which gives the caller the most freedom.

```rust
fn retry<T>(times: u32, mut action: impl FnMut(u32) -> Option<T>) -> Option<T> {
    (1..=times).find_map(|n| action(n))
}

fn main() {
    let mut log = Vec::new();
    let result = retry(5, |n| {
        log.push(n);
        if n == 3 { Some("done") } else { None }
    });
    println!("{result:?} after {log:?}");
}
```

- `FnOnce` if the closure is called at most once
- `FnMut` if it is called several times, in sequence
- `Fn` if it is called through a shared reference or from several threads

Generic parameters allow the call to be inlined. `&dyn Fn(i32)` or `Box<dyn Fn(i32)>` permits different closures in one collection, at the cost of an indirect call. `Box<dyn Fn>` is similar to `std::function`, but is never empty.

## Function pointers

`fn(i32) -> i32`, in lower case, is the type of a plain function pointer. Functions and closures without captures convert to it. Tuple struct and enum variant names are functions as well, and method paths can replace simple closures.

```rust
fn main() {
    let table: [(&str, fn(f64) -> f64); 2] = [("sqrt", f64::sqrt), ("double", |x| x * 2.0)];
    for (name, f) in table {
        println!("{name}: {}", f(9.0));
    }

    let some: Vec<Option<i32>> = [1, 2].into_iter().map(Some).collect();
    let lengths: Vec<usize> = ["iron", "rust"].iter().map(|s| s.len()).collect();
    println!("{some:?} {lengths:?}");
}
```

:::rule
Since edition 2021, closures capture **disjoint fields**: a closure that uses only `self.name` captures that field and not `self`. A closure implements `Copy`, `Clone`, `Send` and `Sync` if all its captured values do.
:::

```rust exercise title="A cache for a function"
use std::collections::HashMap;

/// Calls `f` at most once for each argument.
pub struct Cache<F> {
    f: F,
    seen: HashMap<u64, u64>,
}

impl<F> Cache<F> {
    pub fn new(f: F) -> Self {
        Cache { f, seen: HashMap::new() }
    }

    pub fn get(&mut self, n: u64) -> u64 {
        todo!()
    }
}
--- hint
`get` needs a bound on `F`: which of the three traits is the weakest that permits several calls? To call a closure stored in a field, write `(self.f)(n)`.
--- solution
use std::collections::HashMap;

/// Calls `f` at most once for each argument.
pub struct Cache<F> {
    f: F,
    seen: HashMap<u64, u64>,
}

impl<F: FnMut(u64) -> u64> Cache<F> {
    pub fn new(f: F) -> Self {
        Cache { f, seen: HashMap::new() }
    }

    pub fn get(&mut self, n: u64) -> u64 {
        if let Some(&known) = self.seen.get(&n) {
            return known;
        }
        let value = (self.f)(n);
        self.seen.insert(n, value);
        value
    }
}
--- tests
    #[test]
    fn calls_once_per_argument() {
        let mut calls = 0;
        let mut cache = Cache::new(|n| {
            calls += 1;
            n * n
        });
        assert_eq!(cache.get(4), 16);
        assert_eq!(cache.get(4), 16);
        assert_eq!(cache.get(5), 25);
        drop(cache);
        assert_eq!(calls, 2);
    }
```

```quiz
What does `move` change?
+ How variables are captured
- Which of the `Fn` traits the closure implements
- Whether the closure can be called twice
> The traits depend on what the body does with the captured values.
A function calls its closure argument exactly once. Which bound is best?
- `Fn`
- `FnMut`
+ `FnOnce`
> `FnOnce` accepts every closure, so the caller has the most freedom.
Why is `Box<dyn Trait>` larger than `Box<T>`? (from chapter 20)
- It stores a reference count
+ It stores a second pointer, to the vtable
- It stores the size of the value on the heap
> The vtable contains the size, the alignment, the destructor and the methods.
```
