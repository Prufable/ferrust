---
title: Formal verification
lead: What has been proven about Rust itself, and which tools can prove properties of your own programs.
minutes: 30
sources:
- Jung et al., "RustBelt: Securing the Foundations of the Rust Programming Language", POPL 2018 <https://plv.mpi-sws.org/rustbelt/popl18/paper.pdf>
- Cook et al., "Verifying the Rust Standard Library", 2026 <https://arxiv.org/abs/2606.17374>
- Le Blanc and Lam, "Surveying the Rust Verification Landscape", 2024 <https://arxiv.org/abs/2410.01981>
- Lattuada et al., "Verus: A Practical Foundation for Systems Verification", SOSP 2024 <https://www.andrew.cmu.edu/user/chanheec/verus-sys.pdf>
- Microsoft Research, Verifying Rust cryptography in SymCrypt, 2026 <https://www.microsoft.com/en-us/research/blog/verifying-rust-cryptography-in-symcrypt-from-standards-to-code/>
- Kani documentation <https://model-checking.github.io/kani/>
- Creusot <https://github.com/creusot-rs/creusot>
- Aeneas <https://github.com/AeneasVerif/aeneas>
---
Tests show the presence of errors for selected inputs. **Formal verification** proves that a property holds for all inputs. Ownership makes this considerably easier for Rust than for C or C++, because a `&mut` guarantees that no other part of the program modifies the value.

## Is Rust itself sound?

Safe Rust promises the absence of undefined behaviour, but libraries such as `Vec`, `Cell` and `Mutex` contain unsafe code. Why is their combination safe?

**RustBelt** (2018) answered this question with a machine-checked proof for a model of the language, λRust, in the proof assistant Coq, now called Rocq. Its central idea is a **semantic** interpretation of types. A type is not defined by rules for its syntax, but by a statement about the memory that a value owns:

- `Box<T>` owns a location that contains a valid `T`.
- `&mut T` owns the location for the duration of its lifetime.
- `Mutex<T>` states that the location may be accessed by whoever holds the lock.

A library with unsafe code is sound if its functions fulfil the statements of their types. This can be proven for each library separately. The proofs then apply to every combination in safe programs. During this work, the authors discovered an error in the standard library: `MutexGuard<Cell<i32>>` was incorrectly `Sync`.

Related work covers further aspects:

| Project | Subject |
|---|---|
| Stacked Borrows, Tree Borrows | Rules for pointers in unsafe code, chapter 58 |
| Oxide | A type system close to surface Rust |
| RustHornBelt | Correctness of specifications for unsafe libraries |
| a-mir-formality | A model of the trait system and borrow checker, developed by the Rust project |

## Tools for your own programs

| Tool | Method | Result |
|---|---|---|
| **Kani** | Bounded model checking | No panics, overflows or certain undefined behaviour, for all inputs up to a bound |
| **Verus** | SMT solver, with specifications in extended Rust | Functional correctness, including concurrent and low-level code |
| **Creusot** | Translation to Why3 | Functional correctness, mainly for safe code |
| **Prusti** | Translation to Viper | Functional correctness of safe code |
| **Aeneas** | Translation into a pure functional program | Proofs in Lean, Rocq, F* or HOL4 |
| **VeriFast** | Separation logic, with annotations | Safety and correctness of unsafe code |

### Kani

Kani resembles a unit test in which a value represents all possible values of its type.

```rust show title="A proof with Kani"
fn midpoint(a: u32, b: u32) -> u32 {
    (a + b) / 2
}

#[cfg(kani)]
#[kani::proof]
fn midpoint_is_between() {
    let a: u32 = kani::any();
    let b: u32 = kani::any();
    kani::assume(a <= b);
    let m = midpoint(a, b);
    assert!(a <= m && m <= b);
}
```

`cargo kani` would refute this proof, because `a + b` can overflow. For small types, the idea can be reproduced by testing all values:

```rust panics
fn midpoint(a: u8, b: u8) -> u8 {
    (a + b) / 2
}

fn main() {
    for a in 0..=u8::MAX {
        for b in a..=u8::MAX {
            let m = midpoint(a, b);
            assert!(a <= m && m <= b);
        }
    }
}
```

For `u32`, there are 2⁶⁴ combinations. Kani translates the program into a logical formula and passes it to a solver, instead of executing it for each input. Loops must be limited with `#[kani::unwind(n)]` or described by a contract.

### Contracts

Deductive tools require a **precondition**, a **postcondition** and an **invariant** for each loop. The invariant holds before the first iteration and after each one. Together with the end of the loop, it implies the postcondition.

```rust show title="A specification in the style of Creusot"
#[requires(v@.len() > 0)]
#[ensures(forall<i> 0 <= i && i < v@.len() ==> v[i] <= result)]
fn maximum(v: &[u32]) -> u32 {
    let mut best = v[0];
    let mut k = 1;
    #[invariant(1 <= k@ && k@ <= v@.len())]
    #[invariant(forall<i> 0 <= i && i < k@ ==> v[i] <= best)]
    while k < v.len() {
        if v[k] > best {
            best = v[k];
        }
        k += 1;
    }
    best
}
```

```memory title="The invariant during maximum(&[3, 9, 4])"
> Before the loop: `k` is 1, and `best` is the maximum of the first element.
checked: [3]
remaining: [9] [4]
state: k 1 | best 3
===
> After the first iteration, `best` is the maximum of the first two elements.
checked: [3] [+9]
remaining: [4]
state: k 2 | best 9
===
> At the end, `k` equals the length. The invariant now makes a statement about all elements.
checked: [3] [9] [+4]
remaining: -
state: k 3 | best 9
```

A mutable reference in a specification needs two values: the one at the beginning and the one at the end of the borrow. Creusot uses a **prophecy** for this, a variable for the final value, which is written `^x`. This technique originates from RustHorn.

### Extraction

Aeneas uses ownership to convert safe Rust into a purely functional program. A function `fn(&mut T)` becomes a function that returns the new value. Proofs then no longer refer to memory. Microsoft uses this approach for new algorithms in its cryptographic library SymCrypt. The proofs for SHA-3 and ML-KEM were published in 2026.

## The standard library

Since 2024, a project supported by the Rust Foundation and AWS has been verifying the standard library with several tools. According to a report from 2026, about 34,000 functions are in scope. Automatically generated checks for undefined behaviour passed for 11,970 of them, and 989 were verified against formal contracts. The project found no previously unknown memory-safety vulnerabilities. It found errors in specifications and in the documentation.

## What a proof means

A proof is always relative to its assumptions:

- The specification must describe what is intended.
- The tool, the solver and the compiler must be correct.
- The model of the environment, for example of the operating system, must be adequate.

:::cpp
For C, comparable tools exist: CBMC, on which Kani is based, Frama-C and VeriFast. A large part of the effort for C consists in specifying which pointers do not overlap. In Rust, this follows from the types.
:::

:::rule
A practical order for increasing assurance: types that exclude invalid states, unit tests, property tests, fuzzing, Miri for unsafe code, Kani for small critical functions, and deductive verification where an error would have serious consequences.
:::

```rust exercise title="Check an invariant at run time"
/// Returns the position of `x` in the sorted slice `v`.
///
/// The invariant of the loop is: if `x` is in `v`, its position is in `lo..hi`.
/// Therefore all elements before `lo` are less than `x`,
/// and all elements from `hi` on are greater than `x`.
///
/// 1. Correct the function.
/// 2. Call `check(v, x, lo, hi)` at the start of each iteration and after the loop.
pub fn search(v: &[i32], x: i32) -> Option<usize> {
    let (mut lo, mut hi) = (0, v.len());
    while lo < hi {
        let mid = lo + (hi - lo) / 2;
        if v[mid] == x {
            return Some(mid);
        }
        if v[mid] < x {
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }
    None
}

/// Panics if the invariant does not hold.
pub fn check(v: &[i32], x: i32, lo: usize, hi: usize) {
    todo!()
}
--- hint
If `v[mid] < x`, all elements up to and including `mid` are too small, so `lo = mid + 1`. If `v[mid] > x`, then `hi = mid`, because `hi` is exclusive.
--- solution
/// Returns the position of `x` in the sorted slice `v`.
///
/// Invariant: all elements before `lo` are less than `x`,
/// and all elements from `hi` on are greater than `x`.
pub fn search(v: &[i32], x: i32) -> Option<usize> {
    let (mut lo, mut hi) = (0, v.len());
    while lo < hi {
        check(v, x, lo, hi);
        let mid = lo + (hi - lo) / 2;
        if v[mid] == x {
            return Some(mid);
        }
        if v[mid] < x {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    check(v, x, lo, hi);
    None
}

/// Panics if the invariant does not hold.
pub fn check(v: &[i32], x: i32, lo: usize, hi: usize) {
    assert!(lo <= hi && hi <= v.len());
    assert!(v[..lo].iter().all(|&n| n < x));
    assert!(v[hi..].iter().all(|&n| n > x));
}
--- tests
    #[test]
    fn correct_for_all_small_slices() {
        // All sorted slices with distinct elements from 0 to 7.
        for bits in 0u32..256 {
            let v: Vec<i32> = (0..8).filter(|n| bits >> n & 1 == 1).collect();
            for x in -1..9 {
                assert_eq!(search(&v, x), v.iter().position(|&n| n == x), "{v:?} {x}");
            }
        }
    }
    #[test]
    #[should_panic]
    fn detects_a_violation() {
        check(&[1, 2, 3], 2, 2, 3);
    }
```

```quiz
What is the central idea of RustBelt?
- All unsafe code is rejected
+ Each type is a statement about ownership of memory, which unsafe libraries must fulfil
- The compiler is verified
> The proof covers a model of the language and not the implementation of the compiler.
What does Kani guarantee for a successful proof?
- Correctness of the complete program
+ That the stated assertions hold for all inputs within the bounds
- Termination
> The bound for loops is part of the assumptions.
Which layer of the library is available without an operating system and allocator? (from chapter 60)
+ `core`
- `alloc`
- `std`
> `alloc` additionally requires an allocator.
```
