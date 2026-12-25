---
title: Performance
lead: Measuring first, the common costs in Rust programs, and techniques for allocation, bounds checks, dispatch and data layout.
minutes: 25
sources:
- The Rust Performance Book <https://nnethercote.github.io/perf-book/>
- std::hint::black_box <https://doc.rust-lang.org/std/hint/fn.black_box.html>
- Criterion.rs <https://bheisler.github.io/criterion.rs/book/>
- Announcing Rust 1.101.0 <https://blog.rust-lang.org/2026/12/24/Rust-1.101.0/>
---
Rust programs are compiled by LLVM and usually achieve the same performance as comparable C++ programs. Differences typically result from algorithms, allocation and data layout, and not from the language.

## Measure

1. **Use the release profile.** Debug builds are frequently 10 to 100 times slower, because abstractions such as iterators are not inlined.
2. **Find the relevant part** with a profiler: `perf` and `cargo flamegraph` on Linux, Instruments through `cargo instruments` on macOS. Set `debug = "line-tables-only"` in the release profile, so that the output contains function names.
3. **Compare alternatives** with a benchmark library such as Criterion or Divan, which repeats measurements and evaluates them statistically.

```rust
use std::hint::black_box;
use std::time::Instant;

fn main() {
    let words: Vec<String> = (0..20_000).map(|n| format!("item {n}")).collect();

    let start = Instant::now();
    let mut plain = String::new();
    for w in &words {
        plain = format!("{plain}{w}"); // Copies the complete text each time.
    }
    let first = start.elapsed();

    let start = Instant::now();
    let mut reserved = String::with_capacity(words.iter().map(String::len).sum());
    for w in &words {
        reserved.push_str(w);
    }
    let second = start.elapsed();

    assert_eq!(black_box(plain), black_box(reserved));
    println!("the second version is faster: {}", second < first);
}
```

`black_box` prevents the optimiser from removing a calculation whose result is not used. The compiler in this page produces unoptimised WebAssembly, so its timings are not representative.

## Allocation

Allocations are often the largest avoidable cost.

| Pattern | Alternative |
|---|---|
| `collect` into a `Vec` that is only iterated | Pass the iterator |
| A new `String` or `Vec` in each iteration | Create it once, and call `clear` |
| Growing step by step | `with_capacity`, `reserve` |
| `format!` for output | `write!` into an existing buffer |
| `clone` to satisfy the borrow checker | Borrow, `mem::take`, or `Rc` for shared data |
| `String` for text that is rarely modified | `Cow<str>`, `Arc<str>` |
| `Vec` for few elements | `SmallVec` or `ArrayVec` |
| `Vec<Box<T>>` | `Vec<T>` |

```rust
fn main() {
    let input = "3 4\n10 20\n5 5\n";
    let mut fields = Vec::new();
    let mut total = 0;
    for line in input.lines() {
        fields.clear(); // Keeps the capacity.
        fields.extend(line.split(' ').map(|n| n.parse::<u32>().unwrap()));
        total += fields[0] * fields[1];
    }
    println!("{total}");
}
```

## Bounds checks

An index operation contains a comparison and a branch. The processor predicts the branch reliably, but it can prevent vectorisation. Give the compiler the information that the index is valid:

```rust
fn slow(a: &[f32], b: &[f32], n: usize) -> f32 {
    let mut sum = 0.0;
    for i in 0..n {
        sum += a[i] * b[i]; // Two checks in each iteration.
    }
    sum
}

fn with_iterators(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

fn with_slices(a: &[f32], b: &[f32], n: usize) -> f32 {
    let (a, b) = (&a[..n], &b[..n]); // One check for each slice.
    let mut sum = 0.0;
    for i in 0..n {
        sum += a[i] * b[i];
    }
    sum
}

fn main() {
    let (a, b) = ([1.0, 2.0, 3.0], [4.0, 5.0, 6.0]);
    println!("{} {} {}", slow(&a, &b, 3), with_iterators(&a, &b), with_slices(&a, &b, 3));
}
```

`get_unchecked` should be used only if a measurement shows a relevant improvement and the other methods are not sufficient.

## Data layout

- Iterate over contiguous memory. A `Vec` is almost always faster than a linked list.
- Consider a struct of arrays if a loop uses only some fields of many elements.
- Box rarely used, large enum variants. Each value of the enum has the size of the largest variant.
- Separate data written by different threads with `#[repr(align(64))]`, or 128 on some processors.

```memory title="Array of structs and struct of arrays"
> A loop over `x` loads complete structs. Two thirds of each cache line are not used.
cache line: [x] [~y] [~z] [x] [~y] [~z] [x] [~y]
===
> With a separate array for each field, every loaded value is used, and the loop can be vectorised.
cache line: [x] [x] [x] [x] [x] [x] [x] [x]
```

## Dispatch and code size

A call through `dyn` prevents inlining, which is usually more significant than the indirect call itself. Generic functions avoid this but create a copy for each type. If a large generic function depends on its type only at the beginning, move the remaining part into a non-generic inner function:

```rust
use std::path::{Path, PathBuf};

fn extension(path: impl AsRef<Path>) -> Option<String> {
    fn inner(path: &Path) -> Option<String> {
        Some(path.extension()?.to_str()?.to_lowercase())
    }
    inner(path.as_ref())
}

fn main() {
    println!("{:?} {:?}", extension("a.RS"), extension(PathBuf::from("b")));
}
```

## Compiler options

```toml title="Cargo.toml"
[profile.release]
lto = "fat"          # Optimise across crates
codegen-units = 1    # Better optimisation, slower compilation
panic = "abort"      # Smaller code, no unwinding
```

- `RUSTFLAGS="-C target-cpu=native"` uses all instructions of the current processor. The program may then not run on older ones.
- **Profile-guided optimisation** with `cargo-pgo` uses measurements of typical executions.
- Since Rust 1.101, `#[optimize(size)]` and `#[optimize(speed)]` select the strategy for a single function.
- A different allocator, such as mimalloc or jemalloc, can be selected with `#[global_allocator]`.

## Other costs

- `HashMap` uses SipHash by default, which protects against attacks with chosen keys. For trusted keys, `rustc-hash` or `ahash` is faster.
- `println!` locks standard output for each call. Lock it once and use a `BufWriter` for large outputs.
- Files are not buffered. Use `BufReader` and `BufWriter`.

:::rule
Integer overflow is checked in debug builds only, unless `overflow-checks = true` is set. Floating-point operations are not reordered, because this would change the result, so a sum of `f32` values is usually not vectorised. Split the data with `chunks_exact` and add partial sums if a different rounding is acceptable.
:::

```rust exercise title="Avoid allocations"
/// Returns the longest line after removing surrounding whitespace.
/// If several lines have this length, returns the first.
/// This version allocates a String for each line. Return a borrowed slice
/// instead and do not allocate.
pub fn longest(text: &str) -> String {
    let lines: Vec<String> = text.lines().map(|l| l.trim().to_string()).collect();
    let mut best = String::new();
    for line in &lines {
        if line.len() > best.len() {
            best = line.clone();
        }
    }
    best
}

/// Calculates the sum of the products of adjacent elements: v[0]*v[1] + v[1]*v[2] + ...
/// Use an iterator without index operations.
pub fn adjacent(v: &[i64]) -> i64 {
    todo!()
}
--- hint
Change the return type to `&str`. `max_by_key` returns the last maximum, so use `reduce` or a `fold`. For `adjacent`, use `v.array_windows()` or `v.windows(2)`, or `zip` with `v.iter().skip(1)`.
--- solution
/// Returns the longest line after removing surrounding whitespace.
/// If several lines have this length, returns the first.
pub fn longest(text: &str) -> &str {
    text.lines()
        .map(str::trim)
        .fold("", |best, line| if line.len() > best.len() { line } else { best })
}

/// Calculates the sum of the products of adjacent elements: v[0]*v[1] + v[1]*v[2] + ...
pub fn adjacent(v: &[i64]) -> i64 {
    v.iter().zip(v.iter().skip(1)).map(|(a, b)| a * b).sum()
}
--- tests
    #[test]
    fn finds_the_longest_line() {
        let text = String::from("  one \n three\nfours  \n");
        let line = longest(&text);
        assert_eq!(line, "three");
        let range = text.as_bytes().as_ptr_range();
        assert!(range.contains(&line.as_ptr()), "the result must refer to the input");
        assert_eq!(longest(""), "");
    }
    #[test]
    fn multiplies_adjacent_elements() {
        assert_eq!(adjacent(&[1, 2, 3, 4]), 2 + 6 + 12);
        assert_eq!(adjacent(&[5]), 0);
    }
```

```quiz
What is the first step when a Rust program is slow?
- Replace index operations by `get_unchecked`
+ Build it with `--release` and measure
- Replace `HashMap` by `BTreeMap`
> Debug builds are not representative.
Why is a sum of `f32` values often not vectorised?
- SIMD does not support `f32`
+ A different order of additions could change the result
- Because of bounds checks
> The compiler preserves the exact rounding.
Which aliasing model does Miri use by default? (from chapter 58)
+ Stacked Borrows
- Tree Borrows
- Neither
> Tree Borrows is selected with `-Zmiri-tree-borrows`.
```
