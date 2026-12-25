---
title: Introduction
lead: How the course is organised, how to run and edit the examples, and how to read a compiler error.
minutes: 10
sources:
- The Rust Programming Language, Foreword and Introduction <https://doc.rust-lang.org/book/ch00-00-introduction.html>
- Rust in the Browser, the compiler this site uses <https://github.com/ryancbuckley/rust-playground-inbrowser>
---
This course teaches Rust to programmers who already know C++. It assumes that you understand pointers, destructors, RAII and templates. Each chapter introduces a topic by comparing it with the C++ equivalent, and then covers the Rust rules in detail.

## Running the examples

Press **Run** to see the output of this program. The output of every unmodified example is stored in the page, so nothing is downloaded.

```rust
fn main() {
    let languages = ["C++", "Rust"];
    for (i, name) in languages.iter().enumerate() {
        println!("{i}: {name}");
    }
}
```

Press **Edit** to change the program. Modified code has to be compiled, so the page asks for permission to download the Rust compiler. This is `rustc` built for WebAssembly. The download is about 58 MB and happens once. Compilation takes place in your browser, and your code is not sent to a server.

Some differences from C++ are already visible:

- `fn main()` needs no headers and returns nothing.
- `let` declares a variable. The compiler infers its type.
- `println!` ends in `!` because it is a macro. The format string is checked at compile time.

## Reading compiler errors

The Rust compiler rejects many programs that a C++ compiler would accept. Its error messages describe the cause and often suggest a correction. The following program contains a deliberate error.

```rust fails=E0384 title="Assigning twice to an immutable variable"
fn main() {
    let tries = 1;
    println!("try {tries}");
    tries = 2;
    println!("try {tries}");
}
```

The message gives an error code, the location and a suggested fix. Press **Edit**, apply the suggestion, and run the program again.

:::cpp
C++ variables are mutable unless declared `const`. Rust variables are immutable unless declared `mut`.
:::

## Structure of a chapter

- **Comparison with C++** notes relate a Rust feature to its C++ counterpart.
- **Ownership diagrams** show the lifetime of each value and borrow next to the code. They are introduced in Part 2.
- **Precise definition** notes state the rule as the Rust Reference defines it.
- **Exercises** are checked by unit tests that run in your browser.
- **Review questions** close each chapter. One of them refers to an earlier chapter.

Your progress and your edits are stored in this browser. You can export them to a file from the [progress page](/progress/).

## Exercise

A function returns the value of its final expression, provided that expression is not followed by a semicolon.

```rust exercise title="Double it"
fn double(n: i32) -> i32 {
    0
}
--- hint
Replace the `0` with an expression. No `return` and no semicolon needed.
--- solution
fn double(n: i32) -> i32 {
    n * 2
}
--- tests
    #[test]
    fn doubles() {
        assert_eq!(double(4), 8);
        assert_eq!(double(-3), -6);
    }
```

```quiz
Why does `println!` end in an exclamation mark?
- It prints to standard error
+ It is a macro
- It can fail
> A macro runs while compiling. That is how it can check the format string against its arguments.
What must you write to be able to change a variable?
- `var` instead of `let`
+ `let mut`
- Nothing, variables can always change
> Variables stay the same unless you ask for `mut`.
Where is code that you edit in this course compiled?
- On a Ferrust server
- On the Rust Playground
+ In your browser
> The compiler is a WebAssembly build of `rustc` that runs locally.
```
