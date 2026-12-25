---
title: How Ferrust works
lead: Run Rust in this page, meet the compiler, and see what a chapter asks of you.
minutes: 10
sources:
- The Rust Programming Language, Foreword and Introduction <https://doc.rust-lang.org/book/ch00-00-introduction.html>
- Rust in the Browser, the compiler this site uses <https://github.com/ryancbuckley/rust-playground-inbrowser>
---
You already know how to program. You know what a pointer is, why `delete` matters, and what a template error looks like. This course uses that. It starts each topic from what C++ does, shows where that goes wrong or costs something, and then shows what Rust does instead.

## Run something

Press **Run**. Nothing is downloaded: the output was saved when this page was made.

```rust
fn main() {
    let languages = ["C++", "Rust"];
    for (i, name) in languages.iter().enumerate() {
        println!("{i}: {name}");
    }
}
```

Now press **Edit**, change something, and run it again. This time your code has to be compiled, so the page offers to load the Rust compiler. That is the real `rustc`, built for the browser. It is a big download, once, and then it stays. Your code never leaves your machine.

A few things to notice, coming from C++:

- `fn main()` needs no headers and returns nothing.
- `let` creates a variable, and its type is worked out for you.
- `println!` ends in `!` because it is a macro. It checks its arguments while compiling, so a wrong format is a compile error.

## Let the compiler talk

Rust's compiler refuses far more programs than a C++ compiler does. Its messages are written to be read, so read them. This one is broken on purpose.

```rust fails=E0384 title="A program with a mistake"
fn main() {
    let tries = 1;
    println!("try {tries}");
    tries = 2;
    println!("try {tries}");
}
```

It says what is wrong, where, and usually how to fix it. Press **Edit**, follow its advice, and run it.

:::cpp
Variables in C++ change unless you write `const`. In Rust they stay the same unless you write `mut`. Most variables never change, so the shorter form is the common case.
:::

## What a chapter looks like

- **You know this from C++** notes connect a new idea to an old one.
- **Lines beside the code** show who owns a value and who only borrows it. You will meet them in Part 2.
- **The exact rule** gives the precise version, once you have the idea.
- **Exercises** are checked by tests, in the page.
- **Three questions** at the end, one of them from earlier.

Your progress and your code are kept in this browser. You can save them to a file from [your progress](/progress/).

## Your first exercise

An expression without a semicolon at the end of a function is what it returns. That is all you need here.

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
Where is code that you edit on this page compiled?
- On a Ferrust server
- On the Rust Playground
+ In your browser
> The compiler is WebAssembly, running on your machine.
```
