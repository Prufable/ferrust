---
title: Scoped threads and data parallelism
lead: Threads that borrow local data, dividing work, Rayon's parallel iterators, and the limits of parallel speed-up.
minutes: 20
sources:
- std::thread::scope <https://doc.rust-lang.org/std/thread/fn.scope.html>
- Rayon <https://docs.rs/rayon>
- Blumofe and Leiserson, Scheduling Multithreaded Computations by Work Stealing, 1999 <https://dl.acm.org/doi/10.1145/324133.324234>
---
`thread::spawn` cannot borrow local variables. **Scoped threads** can, because the scope waits for all of its threads before it returns.

```rust
use std::thread;

fn main() {
    let mut values = vec![5, 1, 4, 2, 3, 6];
    let (left, right) = values.split_at_mut(3);

    thread::scope(|s| {
        s.spawn(|| left.sort());
        s.spawn(|| right.sort());
    });
    println!("{values:?}");
}
```

Two threads modify different parts of the same vector without a lock. `split_at_mut` establishes that the parts do not overlap, and the scope establishes that the borrows end before `values` is used again. Both conditions are checked at compile time.

```rust predict fails=E0499
use std::thread;

fn main() {
    let mut total = 0;
    thread::scope(|s| {
        s.spawn(|| total += 1);
        s.spawn(|| total += 1);
    });
    println!("{total}");
}
```

## Dividing work

```rust
use std::thread;

fn parallel_sum(values: &[u64]) -> u64 {
    let threads = thread::available_parallelism().map_or(1, |n| n.get());
    let size = values.len().div_ceil(threads).max(1);
    thread::scope(|s| {
        let parts: Vec<_> = values.chunks(size).map(|c| s.spawn(move || c.iter().sum::<u64>())).collect();
        parts.into_iter().map(|p| p.join().unwrap()).sum()
    })
}

fn main() {
    let values: Vec<u64> = (1..=100_000).collect();
    println!("{}", parallel_sum(&values));
}
```

Equal parts are inefficient if the elements require different amounts of work, because the slowest part determines the total time.

## Rayon

Rayon provides parallel versions of iterators. In many cases replacing `iter` with `par_iter` is sufficient.

```rust crates=rayon
use rayon::prelude::*;

fn is_prime(n: u32) -> bool {
    n > 1 && (2..).take_while(|d| d * d <= n).all(|d| n % d != 0)
}

fn main() {
    let count = (0..50_000u32).into_par_iter().filter(|&n| is_prime(n)).count();
    println!("{count}");

    let mut words = vec!["oxide", "iron", "rust", "ferrite"];
    words.par_sort();
    println!("{words:?}");

    let total: usize = words.par_iter().map(|w| w.len()).reduce(|| 0, |a, b| a + b);
    println!("{total}");
}
```

Rayon divides the work recursively and distributes it by **work stealing**: each thread has its own queue, and an idle thread takes tasks from the queue of another. Uneven work is balanced automatically.

Correctness is ensured by the bounds of the interface: closures must be `Fn + Send + Sync`. A closure that modifies captured state does not compile, so a sequential program with hidden dependencies cannot be converted by accident.

`reduce` requires an **associative** operation, because the grouping of the elements is not specified. Addition of floating-point numbers is not associative, so results may differ slightly between runs.

`rayon::join` runs two closures, potentially in parallel. It suits recursive algorithms:

```rust crates=rayon
fn quick_sort<T: Ord + Send>(v: &mut [T]) {
    if v.len() <= 1 {
        return;
    }
    let last = v.len() - 1;
    let mut store = 0;
    for i in 0..last {
        if v[i] <= v[last] {
            v.swap(i, store);
            store += 1;
        }
    }
    v.swap(store, last);
    let (left, right) = v.split_at_mut(store);
    rayon::join(|| quick_sort(left), || quick_sort(&mut right[1..]));
}

fn main() {
    let mut v = vec![5, 9, 2, 7, 1, 8, 3];
    quick_sort(&mut v);
    println!("{v:?}");
}
```

## Limits

- **Amdahl's law.** If a share *s* of the work is sequential, the speed-up is limited to 1/*s*. With 10% sequential work it cannot exceed 10.
- **Overhead.** Creating a thread takes tens of microseconds. Small tasks should be combined.
- **False sharing.** Two threads that write to different variables in the same cache line slow each other down. Accumulate results in local variables, or separate the values with `#[repr(align(128))]`.
- **Memory bandwidth.** If the processor is waiting for memory, additional cores do not help.

:::cpp
`std::execution::par` offers parallel algorithms, but the absence of data races in the function objects is the responsibility of the programmer. OpenMP requires variables to be declared `shared` or `private`; an incorrect declaration is not diagnosed.
:::

:::rule
`thread::scope` joins all threads that were not joined explicitly and panics if one of them panicked. Its soundness depends on the closure interface: an earlier design that relied on the destructor of a guard was unsound, because a guard can be leaked with `mem::forget`.
:::

```rust exercise title="Parallel search"
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;

/// Whether any value satisfies `test`. Uses `threads` threads, and lets
/// them stop early when one of them has found a match.
pub fn parallel_any<T: Sync>(values: &[T], threads: usize, test: impl Fn(&T) -> bool + Sync) -> bool {
    todo!()
}
--- hint
Create an `AtomicBool` before the scope. Each thread iterates over one chunk, returns if the flag is set, and sets it on a match. `chunks` panics for a size of 0, so use `.max(1)`. The threads need `move` closures that capture references to the flag and to `test`.
--- solution
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;

/// Whether any value satisfies `test`. Uses `threads` threads, and lets
/// them stop early when one of them has found a match.
pub fn parallel_any<T: Sync>(values: &[T], threads: usize, test: impl Fn(&T) -> bool + Sync) -> bool {
    let found = AtomicBool::new(false);
    let size = values.len().div_ceil(threads.max(1)).max(1);
    thread::scope(|s| {
        for chunk in values.chunks(size) {
            let (found, test) = (&found, &test);
            s.spawn(move || {
                for v in chunk {
                    if found.load(Ordering::Relaxed) {
                        return;
                    }
                    if test(v) {
                        found.store(true, Ordering::Relaxed);
                        return;
                    }
                }
            });
        }
    });
    found.into_inner()
}
--- tests
    #[test]
    fn finds() {
        let v: Vec<u32> = (0..1000).collect();
        assert!(parallel_any(&v, 3, |&n| n == 999));
        assert!(!parallel_any(&v, 3, |&n| n == 1000));
        assert!(!parallel_any(&[] as &[u32], 3, |_| true));
    }
    #[test]
    fn borrows_local_data() {
        let limit = 5;
        assert!(parallel_any(&["iron", "oxides"], 2, |w| w.len() > limit));
    }
```

```quiz
Why may scoped threads borrow local variables?
+ The scope does not return before all its threads have finished
- They run on the same stack
- They copy the variables
> The borrows are therefore known to end before the variables are dropped.
Which property must the operation passed to `reduce` have?
- It must be commutative
+ It must be associative
- It must be pure
> The grouping of elements is unspecified, but their order is preserved.
What provides mutable access to the value in the spin lock of chapter 39? (from chapter 39)
- `RefCell`
+ `UnsafeCell`
- `Cell`
> It is the basis of all types with interior mutability.
```
