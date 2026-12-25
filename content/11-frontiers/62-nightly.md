---
title: Unstable features and current development
lead: How features become part of Rust, the new borrow checker and trait solver, and how to continue after this course.
minutes: 20
sources:
- Enabling the next iteration of the borrow checker on nightly, 2026 <https://blog.rust-lang.org/2026/08/04/enabling-polonius-alpha-on-nightly/>
- Enabling the next-generation trait solver on nightly, 2026 <https://blog.rust-lang.org/2026/08/21/enabling-next-solver-on-nightly/>
- Rust Project Goals 2026 <https://goals.rust-lang.org/2026/index.html>
- The Unstable Book <https://doc.rust-lang.org/unstable-book/>
- Rust RFCs <https://rust-lang.github.io/rfcs/>
---
This chapter describes the state of December 2026. Statements about future versions can become outdated.

## From an idea to a stable feature

```order title="Order the development of a language feature"
An idea is discussed, and an RFC (request for comments) is written
The responsible team accepts the RFC, and a tracking issue is opened
The feature is implemented on nightly behind a feature gate
Users test it, and the design is adjusted
A stabilisation report is published, followed by a final comment period
The feature becomes part of the beta version
It is released in a stable version, about six weeks later
```

An unstable feature must be enabled explicitly, and only the nightly compiler accepts this:

```rust fails=E0554 native="The compiler in this page is a nightly version and accepts this attribute."
#![feature(try_blocks)]

fn main() {
    println!("only on nightly");
}
```

A stable version guarantees that existing code continues to compile. **Editions** permit changes that would otherwise be incompatible: each crate selects its edition, and crates of different editions can be combined.

## The borrow checker: Polonius

Chapter 15 presented a function that the stable borrow checker rejects, although it is correct:

```rust fails=E0499
use std::collections::HashMap;

fn get_or_insert(map: &mut HashMap<u32, String>, key: u32) -> &mut String {
    match map.get_mut(&key) {
        Some(value) => value,
        None => {
            map.insert(key, String::new());
            map.get_mut(&key).unwrap()
        }
    }
}

fn main() {
    let mut map = HashMap::new();
    get_or_insert(&mut map, 1).push('a');
    println!("{map:?}");
}
```

The current analysis (NLL) computes one set of loans for each lifetime, valid for the whole function. Since the loan is returned in the first branch, it is considered active in the second as well.

**Polonius** determines for each point in the control-flow graph which loans can still be accessed. The restricted version **Polonius Alpha** has been enabled by default on nightly since August 2026. It accepts this function. It still rejects some correct programs, for example certain loops that move a mutable reference through a linked list. The announcement states the goal of stabilising it by the end of 2026. It is not part of Rust 1.101.

## The trait solver

The trait solver decides whether a type implements a trait and which type an associated type represents. The original implementation contained errors that could not be corrected individually. After about four years of development, the new solver was enabled by default on nightly in August 2026. Its stabilisation has been merged for version 1.102, which is expected on 4 February 2027.

For most programs, little changes. Type inference improves in some cases and differs in others. The new implementation is the precondition for further features:

- **Type alias `impl Trait`**: names for opaque types, such as `type Handler = impl Future<Output = ()>;`
- **Return type notation**: bounds on the future returned by an async trait method
- Corrections of known soundness problems

## Other areas of development

| Area | Goal |
|---|---|
| Const traits | Trait methods, operators and `for` in `const fn` |
| Const generics | Structs and enums as parameters |
| `gen` blocks | Writing iterators like async functions |
| `Try` trait | `?` for user-defined types |
| Portable SIMD | `std::simd` for all architectures |
| Allocator parameter | Selecting the allocator for each collection |
| In-place initialisation | Creating large or pinned values directly at their destination, important for the Linux kernel |
| Parallel front end | Shorter compile times |

The pages of the Rust Project Goals describe the status of these projects.

## Research

Current research on Rust falls into several areas: semantics of unsafe code (chapter 58), verification (chapter 61), automatic translation of C to Rust, and studies on how programmers learn ownership. The page [Library](/library/) lists papers for each area with a short summary.

## Continuing after this course

1. **Read code.** The standard library is well documented. `Vec`, `Rc` and the `mpsc` channels are suitable starting points. Smaller crates such as `anyhow`, `once_cell` and `itoa` are also instructive.
2. **Write a complete program.** Suitable projects are a command-line tool, an HTTP server with Tokio, an interpreter for a small language, or a data structure with unsafe code that you test with Miri.
3. **Port a C++ component.** Choose a component with a small interface, and connect it as described in chapter 56.
4. **Contribute.** Many projects mark suitable issues with `good first issue`. The rustc development guide explains how to work on the compiler, and error messages and Clippy lints are frequent first contributions.

:::cpp
The C++ standard is published every three years as a document that several compilers implement. Rust has one main compiler and a release every six weeks. The Reference describes the language, and since 2025 the project also maintains the FLS, a specification originally written by Ferrous Systems for the qualification of compilers. The `gccrs` project is developing a second front end for GCC.
:::

:::rule
A library should not require nightly features if it is intended for general use. If they provide an additional benefit, enable them through a Cargo feature or a `cfg` condition, and test both configurations.
:::

```rust exercise title="Final exercise: a small cache"
use std::collections::HashMap;
use std::hash::Hash;

/// A cache with a maximum number of entries. When it is full, inserting a new
/// key removes the entry that has not been used for the longest time.
/// `get` and `insert` count as use.
///
/// This exercise combines ownership, generics, traits and the standard library.
/// It must compile with the stable borrow checker.
pub struct Cache<K, V> {
    capacity: usize,
    // Add the required fields.
    _data: HashMap<K, V>,
}

impl<K: Hash + Eq + Clone, V> Cache<K, V> {
    /// Panics if `capacity` is 0.
    pub fn new(capacity: usize) -> Self {
        todo!()
    }
    pub fn get(&mut self, key: &K) -> Option<&V> {
        todo!()
    }
    /// Returns the entry that was removed or replaced.
    pub fn insert(&mut self, key: K, value: V) -> Option<(K, V)> {
        todo!()
    }
    pub fn len(&self) -> usize {
        todo!()
    }
}
--- hint
Store a counter that increases with each use, and the map `HashMap<K, (u64, V)>`. When the cache is full, find the entry with the smallest number using `min_by_key`, and clone its key before removing it. This takes linear time; a linked list with indices would take constant time.
--- solution
use std::collections::HashMap;
use std::hash::Hash;

/// A cache with a maximum number of entries. When it is full, inserting a new
/// key removes the entry that has not been used for the longest time.
pub struct Cache<K, V> {
    capacity: usize,
    /// Each value with the time of its last use.
    entries: HashMap<K, (u64, V)>,
    /// Increases with each use.
    clock: u64,
}

impl<K: Hash + Eq + Clone, V> Cache<K, V> {
    /// Panics if `capacity` is 0.
    pub fn new(capacity: usize) -> Self {
        assert!(capacity > 0, "the capacity must not be 0");
        Cache { capacity, entries: HashMap::with_capacity(capacity), clock: 0 }
    }

    fn tick(&mut self) -> u64 {
        self.clock += 1;
        self.clock
    }

    pub fn get(&mut self, key: &K) -> Option<&V> {
        let now = self.tick();
        let (used, value) = self.entries.get_mut(key)?;
        *used = now;
        Some(value)
    }

    /// Returns the entry that was removed or replaced.
    pub fn insert(&mut self, key: K, value: V) -> Option<(K, V)> {
        let now = self.tick();
        let mut removed = None;
        if self.entries.len() == self.capacity && !self.entries.contains_key(&key) {
            let oldest = self.entries.iter().min_by_key(|(_, (used, _))| *used).map(|(k, _)| k.clone());
            removed = oldest.and_then(|k| self.entries.remove(&k).map(|(_, v)| (k, v)));
        }
        match self.entries.insert(key.clone(), (now, value)) {
            Some((_, old)) => Some((key, old)),
            None => removed,
        }
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }
}
--- tests
    #[test]
    fn removes_the_least_recently_used() {
        let mut c = Cache::new(2);
        assert_eq!(c.insert("a", 1), None);
        assert_eq!(c.insert("b", 2), None);
        assert_eq!(c.get(&"a"), Some(&1));
        assert_eq!(c.insert("c", 3), Some(("b", 2)));
        assert_eq!(c.get(&"b"), None);
        assert_eq!(c.get(&"a"), Some(&1));
        assert_eq!(c.len(), 2);
    }
    #[test]
    fn replaces_values() {
        let mut c = Cache::new(1);
        c.insert("a", String::from("old"));
        assert_eq!(c.insert("a", String::from("new")), Some(("a", String::from("old"))));
        assert_eq!(c.get(&"a").map(String::as_str), Some("new"));
        assert_eq!(c.len(), 1);
    }
```

```quiz
What does Polonius do differently from the current borrow checker?
- It permits two active `&mut`
+ It distinguishes for each control-flow point which loans are still in use
- It checks at run time
> The rules of the language remain the same. Fewer correct programs are rejected.
How can Rust introduce incompatible changes?
- Through a new major version of the language
+ Through editions, which each crate selects separately
- Not at all
> Crates of different editions can be used together.
What does a proof with Kani not show? (from chapter 61)
- That no overflow occurs
+ That the specification describes what was intended
- That assertions hold
> Every proof is relative to its specification and assumptions.
```
