---
title: Formatting and linting
lead: rustfmt, the lint levels of the compiler, and how to configure Clippy for a project.
minutes: 15
sources:
- The Clippy Book <https://doc.rust-lang.org/clippy/>
- The Rust Style Guide <https://doc.rust-lang.org/style-guide/>
- The rustc Book, Lints <https://doc.rust-lang.org/rustc/lints/index.html>
- Clippy Lints <https://rust-lang.github.io/rust-clippy/master/index.html>
---
## rustfmt

`cargo fmt` formats a project according to the official style guide. `cargo fmt --check` reports differences without changing files, which is suitable for continuous integration. Most projects use the default settings. This makes code from different sources look alike and removes formatting from code reviews.

`#[rustfmt::skip]` excludes an item whose layout carries information, such as a matrix.

The style guide also defines naming conventions, which the compiler checks:

| Item | Convention |
|---|---|
| Types, traits, enum variants | `UpperCamelCase` |
| Functions, methods, variables, modules | `snake_case` |
| Constants and statics | `SCREAMING_SNAKE_CASE` |
| Type parameters | Short, `UpperCamelCase`: `T`, `Item` |
| Lifetimes | Short, lower case: `'a`, `'input` |

## Lint levels

The compiler contains lints that report valid but questionable code. Each lint has a level:

| Level | Effect |
|---|---|
| `allow` | No report |
| `expect` | No report, but a warning if the lint does not occur |
| `warn` | Warning |
| `deny` | Error |
| `forbid` | Error that cannot be overridden |

```rust
#[expect(unused_variables, reason = "used in the next version")]
fn price(amount: u32, currency: &str) -> u32 {
    amount * 100
}

fn main() {
    println!("{}", price(3, "INR"));
}
```

`#[expect]` is preferable to `#[allow]`, because it reports when the exception is no longer required.

Do not write `#![deny(warnings)]` in the source code. New compiler versions add lints, and the project would then stop building. Set `RUSTFLAGS="-D warnings"` in continuous integration instead.

## Clippy

`cargo clippy` adds more than 700 lints. They are divided into groups:

| Group | Default | Content |
|---|---|---|
| `correctness` | Deny | Code that is almost certainly wrong |
| `suspicious` | Warn | Code that is probably wrong |
| `style`, `complexity`, `perf` | Warn | Clearer or faster alternatives |
| `pedantic` | Allow | Strict, with occasional false positives |
| `restriction` | Allow | Prohibits particular features. Select lints individually |
| `nursery` | Allow | Lints under development |

```rust title="Code that compiles, but that Clippy reports"
fn main() {
    let values = vec![3, 1, 2];

    // len_zero
    if values.len() == 0 {
        return;
    }
    // needless_range_loop
    for i in 0..values.len() {
        println!("{}", values[i]);
    }
    // eq_op
    println!("{}", values[0] == values[0]);
}
```

The corrected version uses `values.is_empty()`, iterates directly over `&values`, and compares the intended elements. `cargo clippy --fix` applies suggestions that are certain to preserve the behaviour.

## Configuration

```toml title="Cargo.toml"
[lints.rust]
unsafe_op_in_unsafe_fn = "deny"
missing_docs = "warn"

[lints.clippy]
pedantic = { level = "warn", priority = -1 }
module_name_repetitions = "allow"
unwrap_used = "warn"
dbg_macro = "warn"
```

The priority ensures that the settings of individual lints override those of the group. Thresholds, such as the maximum number of function arguments, are set in `clippy.toml`. The file can also prohibit specific functions through `disallowed-methods`.

Useful lints from the `restriction` group are `unwrap_used`, `dbg_macro`, `print_stdout`, `undocumented_unsafe_blocks` and `indexing_slicing`.

:::cpp
clang-tidy corresponds to Clippy, and clang-format to rustfmt. The difference is that both Rust tools are part of the standard distribution and have sensible defaults, so most projects use them without configuration.
:::

:::rule
Lints from dependencies are not displayed: Cargo passes `--cap-lints=allow` when it compiles them. A lint that becomes stricter can therefore not break a project through its dependencies.
:::

```rust exercise title="Apply the suggestions of Clippy"
/// Rewrite this function without `return` at the end, without indices,
/// and without comparing a `bool` with `true`. It must also accept an empty slice.
pub fn summary(names: &Vec<String>, active: &Vec<bool>) -> String {
    let mut out = String::new();
    for i in 0..names.len() {
        if active[i] == true {
            if out.len() != 0 {
                out = out + ", ";
            }
            out = out + &names[i].clone();
        }
    }
    if out == String::from("") {
        return String::from("none");
    }
    return out;
}
--- hint
Take `&[String]` and `&[bool]`. Combine `zip`, `filter` and `map`, collect into a `Vec<&str>`, and use `join(", ")`.
--- solution
/// The names of all active entries, separated by commas, or "none".
pub fn summary(names: &[String], active: &[bool]) -> String {
    let chosen: Vec<&str> =
        names.iter().zip(active).filter(|&(_, &on)| on).map(|(name, _)| name.as_str()).collect();
    if chosen.is_empty() { "none".to_string() } else { chosen.join(", ") }
}
--- tests
    #[test]
    fn joins_active_names() {
        let names = ["a".to_string(), "b".to_string(), "c".to_string()];
        assert_eq!(summary(&names, &[true, false, true]), "a, c");
        assert_eq!(summary(&names, &[false; 3]), "none");
        assert_eq!(summary(&[], &[]), "none");
    }
```

```quiz
Why is `#[expect(lint)]` preferable to `#[allow(lint)]`?
- It is faster to compile
+ It produces a warning when the lint no longer applies
- It applies to the complete crate
> Outdated exceptions are therefore noticed.
Which Clippy group should not be enabled as a whole?
- `perf`
- `style`
+ `restriction`
> Its lints prohibit ordinary features and partly contradict each other.
Which annotation verifies that an example does not compile? (from chapter 32)
- `ignore`
+ `compile_fail`
- `no_run`
> It can be used to test that an interface rejects incorrect use.
```
