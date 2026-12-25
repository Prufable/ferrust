---
title: Rust compared with C++
lead: The C++ features that have a direct Rust equivalent, and the features that exist in only one of the two languages.
minutes: 15
sources:
- The Rust Programming Language <https://doc.rust-lang.org/book/>
- The Reference, Influences <https://doc.rust-lang.org/reference/influences.html>
---
Rust and C++ share their main design goals: direct control over memory, no garbage collector, and abstractions without run-time overhead. The main difference is in how memory rules are enforced. In C++ the programmer is responsible for them. In Rust the compiler verifies them and rejects programs it cannot verify.

## Equivalent features

| C++ | Rust | What changes |
|---|---|---|
| `std::unique_ptr<T>` | `Box<T>` | Never null, and no moved-from state |
| `std::shared_ptr<T>` | `Rc<T>`, `Arc<T>` | You choose whether the count is atomic |
| `T&&` and `std::move` | Plain assignment | Moving is the default |
| `const T&` | `&T` | Nobody may change the value while it exists |
| `T&` | `&mut T` | Nobody else may even look while it exists |
| `std::optional<T>` | `Option<T>` | No undefined behaviour on empty |
| `std::variant<...>` | `enum` | Built into the language, checked by `match` |
| Concepts | Traits | Checked where the generic is written, not where it is used |
| Virtual functions | `dyn Trait` | The vtable is in the pointer, not the object |
| Exceptions | `Result<T, E>` and `?` | Errors are in the type |
| Headers and CMake | Modules and Cargo | One build tool, one package registry |

## Features only in C++

- **Inheritance of data.** Traits can inherit from traits, but a struct never inherits fields.
- **Overloading** by argument types, and default arguments. Traits, builders and `Option` cover most uses.
- **Implicit conversion** between number types. You write `x as f64` or `f64::from(x)`.
- **Null references, uninitialised variables, data races.** Safe Rust has no way to write them.
- **A stable ABI** for its own types. Between libraries built separately you use the C ABI.

## Features only in Rust

- **The borrow checker.** It verifies that no reference outlives its value, and that no value is modified while a shared reference to it is in use.
- **Exhaustive matching.** Add a case to an enum and the compiler lists every place that must handle it.
- **`Send` and `Sync`.** Whether a type may cross threads is part of its type.
- **`unsafe`.** The code that can break the rules is marked, so it can be found and reviewed.

## Example

```compare
std::vector<int> v{3, 1, 2};
std::ranges::sort(v);

std::optional<int> biggest;
if (!v.empty()) biggest = v.back();

if (biggest)
    std::cout << *biggest << '\n';
---
let mut v = vec![3, 1, 2];
v.sort();

let biggest: Option<&i32> = v.last();

if let Some(n) = biggest {
    println!("{n}");
}
```

The two versions compile to similar machine code. In the C++ version `biggest` is a copy, because a pointer into the vector could be invalidated. In the Rust version it is a reference into the vector. The compiler rejects any modification of `v` while that reference is in use:

```rust predict fails=E0502
fn main() {
    let mut v = vec![3, 1, 2];
    v.sort();
    let biggest = v.last();
    v.push(9);
    println!("{biggest:?}");
}
```

`push` may move the vector's buffer, which would leave `biggest` pointing at freed memory. In C++ this is iterator invalidation, and it is undefined behaviour. In Rust it is a compile error.

## Costs

Compile-time verification has costs:

- **Correct programs are sometimes rejected**, because the compiler cannot prove that they are correct. Part 2 covers the common cases and their solutions.
- **Graphs and doubly linked structures need more work**, because their nodes have no single owner. The usual solutions are indices, `Rc`, or `unsafe` code.
- **Compilation is slow**, for the same reasons as in C++ code that uses many templates.

:::rule
"Safe Rust has no undefined behaviour" is a guarantee about code that does not use `unsafe`, provided that any `unsafe` code it depends on is correct. The guarantee does not cover leaks, deadlocks, overflow panics or logic errors.
:::

```rust exercise title="Longest word"
/// Returns the longest word, or None if there are no words.
/// The first one wins if several are equally long.
pub fn longest(words: &[&str]) -> Option<String> {
    todo!()
}
--- hint
Keep a `let mut best: Option<&str> = None;` and loop with `for w in words`. `w.len()` is the length.
--- solution
/// Returns the longest word, or None if there are no words.
/// The first one wins if several are equally long.
pub fn longest(words: &[&str]) -> Option<String> {
    let mut best: Option<&str> = None;
    for w in words {
        if best.is_none_or(|b| w.len() > b.len()) {
            best = Some(w);
        }
    }
    best.map(|b| b.to_string())
}
--- tests
    #[test]
    fn finds_the_longest() {
        assert_eq!(longest(&["to", "rust", "iron"]), Some("rust".to_string()));
    }
    #[test]
    fn nothing_in_nothing() {
        assert_eq!(longest(&[]), None);
    }
```

```quiz
What is the closest Rust type to `std::unique_ptr<T>`?
- `&mut T`
+ `Box<T>`
- `Rc<T>`
> A `Box` owns one heap value and frees it at the end of its scope. It is never null.
Which of these can still happen in safe Rust?
- A dangling reference
- A data race
+ A memory leak
> Leaking memory is safe: nothing reads freed memory. `std::mem::forget` is even a safe function.
In chapter 1, how was the format string of `println!` checked?
+ By a macro, while compiling
- At run time
- By a separate tool
> Macros run in the compiler, so a wrong format never becomes a program.
```
