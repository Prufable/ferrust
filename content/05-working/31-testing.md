---
title: Testing
lead: Unit, integration and documentation tests, property-based testing, and fuzzing.
minutes: 20
sources:
- The Rust Programming Language, 11 <https://doc.rust-lang.org/book/ch11-00-testing.html>
- The rustc Book, Tests <https://doc.rust-lang.org/rustc/tests/index.html>
- Rust Fuzz Book <https://rust-fuzz.github.io/book/>
- Claessen and Hughes, QuickCheck, ICFP 2000 <https://www.cs.tufts.edu/~nr/cs257/archive/john-hughes/quick.pdf>
---
The test framework is part of the toolchain. A function with the attribute `#[test]` is a test, and `cargo test` runs all of them in parallel.

```rust test
fn median(values: &mut [i32]) -> Option<i32> {
    if values.is_empty() {
        return None;
    }
    values.sort_unstable();
    Some(values[values.len() / 2])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn odd_length() {
        assert_eq!(median(&mut [9, 1, 5]), Some(5));
    }

    #[test]
    fn empty() {
        assert_eq!(median(&mut []), None);
    }

    #[test]
    #[should_panic(expected = "out of bounds")]
    fn panics() {
        let v: Vec<i32> = vec![];
        let _ = v[0];
    }

    #[test]
    fn with_result() -> Result<(), std::num::ParseIntError> {
        let n: i32 = "5".parse()?;
        assert_eq!(n, 5);
        Ok(())
    }
}

fn main() {}
```

- `#[cfg(test)]` excludes the module from normal builds.
- Unit tests are placed in the same file and can access private items.
- A test fails if it panics or returns `Err`.
- `assert_eq!` shows both values, so they must implement `Debug`.

## Kinds of tests

| Kind | Location | Can access |
|---|---|---|
| Unit test | `#[cfg(test)] mod tests` in each file | Private items |
| Integration test | `tests/*.rs`, each file a separate crate | The public interface |
| Documentation test | Code examples in `///` comments | The public interface |
| Benchmark | `benches/`, usually with `criterion` | The public interface |

Useful options:

```sh
cargo test median           # only tests whose name contains "median"
cargo test -- --nocapture   # show the output of passing tests
cargo test -- --ignored     # run tests marked #[ignore]
cargo test --doc            # only documentation tests
```

Tests run in threads of one process and share global state such as environment variables and the current directory. `cargo nextest` runs each test in its own process.

## Testing effects

Code is easier to test if its dependencies are parameters. The functions in chapter 29 accept `impl BufRead` and can therefore be tested with a byte slice. The same method applies to clocks, random numbers and network access.

```rust
trait Clock {
    fn hour(&self) -> u32;
}

struct Fixed(u32);
impl Clock for Fixed {
    fn hour(&self) -> u32 {
        self.0
    }
}

fn greeting(clock: &impl Clock) -> &'static str {
    match clock.hour() {
        5..12 => "good morning",
        12..18 => "good afternoon",
        _ => "good evening",
    }
}

fn main() {
    assert_eq!(greeting(&Fixed(9)), "good morning");
    assert_eq!(greeting(&Fixed(23)), "good evening");
    println!("passed");
}
```

## Property-based testing

An example-based test checks selected inputs. A property-based test states a condition that must hold for all inputs, and generates many of them. When it finds a failure, it reduces the input to a minimal one. The method originates from QuickCheck for Haskell. In Rust it is provided by `proptest` and `quickcheck`.

```rust show title="With proptest"
proptest! {
    #[test]
    fn decode_reverses_encode(text in ".*") {
        prop_assert_eq!(decode(&encode(&text)), text);
    }
}
```

The principle can be shown without a library:

```rust
fn encode(text: &str) -> Vec<(char, u32)> {
    let mut runs: Vec<(char, u32)> = Vec::new();
    for c in text.chars() {
        match runs.last_mut() {
            Some((last, n)) if *last == c => *n += 1,
            _ => runs.push((c, 1)),
        }
    }
    runs
}

fn decode(runs: &[(char, u32)]) -> String {
    runs.iter().flat_map(|&(c, n)| std::iter::repeat_n(c, n as usize)).collect()
}

fn main() {
    // A small generator of reproducible pseudo-random numbers.
    let mut state = 1u64;
    let mut random = move |limit: u64| {
        state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (state >> 33) % limit
    };
    for _ in 0..1000 {
        let text: String = (0..random(20)).map(|_| ['a', 'b', 'é'][random(3) as usize]).collect();
        assert_eq!(decode(&encode(&text)), text);
    }
    println!("1000 inputs passed");
}
```

Properties that are often useful: a pair of functions reverses each other, two implementations agree, an operation is idempotent, an invariant holds after any sequence of operations.

## Fuzzing

A fuzzer generates inputs and uses coverage information to reach new code paths. `cargo fuzz` uses libFuzzer and works well for parsers and other code that processes untrusted data.

```sh
cargo install cargo-fuzz
cargo fuzz init
cargo +nightly fuzz run parse
```

The `arbitrary` crate converts the bytes of the fuzzer into structured values. A panic, an overflow in a debug build or an error reported by AddressSanitizer counts as a failure.

:::rule
`rustc --test` compiles a crate with a generated `main` that runs its tests. `#[should_panic]` tests pass only if the test panics and, if `expected` is given, the message contains that text. With `panic = "abort"`, each test requires its own process.
:::

```rust exercise title="Find the defect with a property"
/// Merges two sorted lists into one sorted list. Contains a defect.
pub fn merge(a: &[i32], b: &[i32]) -> Vec<i32> {
    let (mut i, mut j) = (0, 0);
    let mut out = Vec::with_capacity(a.len() + b.len());
    while i < a.len() && j < b.len() {
        if a[i] < b[j] {
            out.push(a[i]);
            i += 1;
        } else if b[j] < a[i] {
            out.push(b[j]);
            j += 1;
        } else {
            out.push(a[i]);
            i += 1;
            j += 1;
        }
    }
    out.extend(&a[i..]);
    out.extend(&b[j..]);
    out
}
--- hint
The test compares the result with an obviously correct implementation. Consider what happens to equal elements.
--- solution
/// Merges two sorted lists into one sorted list.
pub fn merge(a: &[i32], b: &[i32]) -> Vec<i32> {
    let (mut i, mut j) = (0, 0);
    let mut out = Vec::with_capacity(a.len() + b.len());
    while i < a.len() && j < b.len() {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    out.extend(&a[i..]);
    out.extend(&b[j..]);
    out
}
--- tests
    #[test]
    fn agrees_with_sorting() {
        let mut seed = 7u32;
        let mut list = || {
            let mut v: Vec<i32> = (0..6)
                .map(|_| {
                    seed = seed.wrapping_mul(1103515245).wrapping_add(12345);
                    (seed >> 16) as i32 % 10
                })
                .collect();
            v.sort();
            v
        };
        for _ in 0..200 {
            let (a, b) = (list(), list());
            let mut expected = [a.clone(), b.clone()].concat();
            expected.sort();
            assert_eq!(merge(&a, &b), expected, "merging {a:?} and {b:?}");
        }
    }
```

```quiz
What can a test in the `tests/` directory access?
- All items of the crate
+ Only the public interface
- Items marked `pub(crate)`
> Each file in that directory is a separate crate.
What does a property-based testing library do after it finds a failing input?
- It stops immediately
+ It searches for a smaller input that also fails
- It repeats the same input
> This step is called shrinking.
Why must Cargo features be additive? (from chapter 30)
+ A crate is compiled once with the union of all requested features
- Features cannot be disabled
- The compiler checks it
> A feature that removes functionality could break another crate in the same build.
```
