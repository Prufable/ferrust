---
title: Compile-time evaluation
lead: `const fn`, constants and `const` blocks, compile-time assertions, and what the evaluator does not permit.
minutes: 20
sources:
- The Reference, Constant evaluation <https://doc.rust-lang.org/reference/const_eval.html>
- The Reference, Inline const blocks <https://doc.rust-lang.org/reference/expressions/block-expr.html#const-blocks>
- rustc development guide, Constant evaluation <https://rustc-dev-guide.rust-lang.org/const-eval.html>
---
A `const fn` can be called at compile time and at run time, like a `constexpr` function in C++. In a **const context**, evaluation at compile time is guaranteed.

```rust
const fn gcd(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

const STEP: u64 = gcd(1_071, 462);

fn main() {
    let array = [0u8; STEP as usize];
    println!("{STEP} {} {}", array.len(), gcd(48, 36));
}
```

| C++ | Rust |
|---|---|
| `constexpr` variable | `const` item |
| `constexpr` function | `const fn` |
| `consteval` function | None. Use a `const` block at the call |
| `constinit` | `static`, which is always initialised at compile time |
| `static_assert(c)` | `const _: () = assert!(c);` |
| `if constexpr` | None. `if` in generic code must compile for all types |

The const contexts are the values of `const` and `static` items, array lengths, enum discriminants, const generic arguments and `const { ... }` blocks.

## Lookup tables

```rust
const fn crc_table() -> [u32; 256] {
    let mut table = [0; 256];
    let mut i = 0;
    while i < 256 {
        let mut c = i as u32;
        let mut bit = 0;
        while bit < 8 {
            c = if c & 1 == 1 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
            bit += 1;
        }
        table[i] = c;
        i += 1;
    }
    table
}

static TABLE: [u32; 256] = crc_table();

fn crc32(data: &[u8]) -> u32 {
    !data.iter().fold(!0, |c, &b| TABLE[((c ^ b as u32) & 0xff) as usize] ^ (c >> 8))
}

fn main() {
    println!("{:08x}", crc32(b"123456789"));
}
```

The table is part of the executable, and no code runs at start-up. `while` is used because `for` calls trait methods, which are not permitted in constant evaluation in stable Rust.

## Checks at compile time

A panic during constant evaluation is a compile error. This makes assertions possible that are checked for each instantiation of a generic function.

```rust fails=E0080
struct Buffer<const N: usize>([u8; N]);

impl<const N: usize> Buffer<N> {
    const CHECK: () = assert!(N.is_power_of_two(), "the size must be a power of two");

    fn new() -> Self {
        const { Self::CHECK };
        Buffer([0; N])
    }
}

fn main() {
    let a = Buffer::<64>::new();
    println!("{}", a.0.len());
    let b = Buffer::<100>::new();
    println!("{}", b.0.len());
}
```

The error occurs after type checking, when the function is generated for `N = 100`. `cargo check` does not report it, because it does not generate code.

## const and static

A `const` has no address of its own: its value is copied to each use. A `static` is a single location. The difference is significant for types with interior mutability.

```rust
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};

const SEPARATE: AtomicU32 = AtomicU32::new(0);
static SHARED: AtomicU32 = AtomicU32::new(0);

fn main() {
    SEPARATE.fetch_add(1, Relaxed);
    SHARED.fetch_add(1, Relaxed);
    println!("{} {}", SEPARATE.load(Relaxed), SHARED.load(Relaxed));
}
```

Each use of `SEPARATE` creates a new counter. The compiler warns about this through `const_item_interior_mutations` or a Clippy lint.

For values that cannot be calculated at compile time, use `LazyLock`:

```rust
use std::sync::LazyLock;

static WORDS: LazyLock<Vec<String>> = LazyLock::new(|| {
    println!("initialising");
    "iron oxide".split(' ').map(String::from).collect()
});

fn main() {
    println!("start");
    println!("{} {}", WORDS.len(), WORDS[0]);
}
```

The initialisation takes place at the first access and is thread-safe. C++ provides this for static local variables. The order of dynamic initialisation of global variables across translation units, which is unspecified in C++, is not an issue in Rust, because no code runs before `main`.

## Restrictions

Constant evaluation in stable Rust does not permit:

- calling trait methods, including operators on user-defined types,
- heap allocations that remain in the final value,
- input, output, random numbers or any other access to the environment,
- conversion of a pointer to an integer.

The evaluator is the same interpreter that Miri is based on. It detects undefined behaviour in `unsafe` code during constant evaluation and reports it as an error.

:::rule
A `const fn` that is called outside a const context is executed at run time like any other function. The compiler may still evaluate it early as an optimisation. A `const` item is evaluated once per use of its generic instance, and a `const` that is never used may remain unevaluated.
:::

```rust exercise title="Parse at compile time"
/// Parses a decimal number. Panics if the text is empty or contains anything
/// other than digits. Must be usable in a const context.
pub fn parse_u32(text: &str) -> u32 {
    text.parse().unwrap()
}
--- hint
Declare it as `const fn`. Work with `text.as_bytes()` and a `while` loop. `bytes[i] - b'0'` is the value of a digit.
--- solution
/// Parses a decimal number. Panics if the text is empty or contains anything
/// other than digits. Must be usable in a const context.
pub const fn parse_u32(text: &str) -> u32 {
    let bytes = text.as_bytes();
    assert!(!bytes.is_empty(), "no digits");
    let mut value = 0u32;
    let mut i = 0;
    while i < bytes.len() {
        assert!(bytes[i].is_ascii_digit(), "not a digit");
        value = value * 10 + (bytes[i] - b'0') as u32;
        i += 1;
    }
    value
}
--- tests
    const PORT: u32 = parse_u32("8080");
    const _: () = assert!(PORT == 8080);

    #[test]
    fn also_at_run_time() {
        assert_eq!(parse_u32("0042"), 42);
        assert_eq!([0u8; parse_u32("3") as usize].len(), 3);
    }
```

```quiz
When is a call of a `const fn` guaranteed to be evaluated at compile time?
- Always
- If its arguments are literals
+ If it occurs in a const context
> Elsewhere it is an ordinary call, which the optimiser may evaluate.
What happens if an atomic is declared as `const` instead of `static`?
+ Each use creates a separate copy
- It does not compile
- Nothing changes
> A `const` has no fixed address.
What does `quote!` produce? (from chapter 48)
- A string
+ A sequence of tokens
- A syntax tree
> `syn` creates syntax trees from tokens, and `quote` creates tokens.
```
