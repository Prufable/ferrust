---
title: Atomics and memory ordering
lead: Atomic types, the happens-before relation, and the meaning of `Relaxed`, `Acquire`, `Release` and `SeqCst`.
minutes: 30
sources:
- Bos, Rust Atomics and Locks, chapters 2 and 3, 2023 <https://marabos.nl/atomics/memory-ordering.html>
- std::sync::atomic <https://doc.rust-lang.org/std/sync/atomic/index.html>
- The Rustonomicon, Atomics <https://doc.rust-lang.org/nomicon/atomics.html>
- Lahav et al., Repairing Sequential Consistency in C/C++11, PLDI 2017 <https://plv.mpi-sws.org/scfix/>
---
Rust uses the C++20 memory model for atomics, except for `consume` ordering. Knowledge of `std::atomic` transfers directly.

## Why ordinary operations are insufficient

`counter += 1` consists of a read, an addition and a write. Two threads can interleave these steps.

```interleave title="Lose an update"
shared x=0
thread 1
r1 = x :: r1 = x
r1 += 1 :: r1 = r1 + 1
x = r1 :: x = r1
thread 2
r2 = x :: r2 = x
r2 += 1 :: r2 = r2 + 1
x = r2 :: x = r2
bug: x == 1
won: Both threads read the same value, so one of the two increments is lost. `fetch_add` performs all three steps as one operation.
```

```rust
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

static HITS: AtomicUsize = AtomicUsize::new(0);

fn main() {
    thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| {
                for _ in 0..1000 {
                    HITS.fetch_add(1, Ordering::Relaxed);
                }
            });
        }
    });
    println!("{}", HITS.load(Ordering::Relaxed));
}
```

Atomic types are modified through `&self`, because their operations are safe from several threads. They have interior mutability.

## Compare and exchange

`compare_exchange(current, new, success, failure)` stores `new` only if the value equals `current`. All other read-modify-write operations can be built from it.

```rust
use std::sync::atomic::{AtomicU32, Ordering};

/// Adds, but never exceeds `max`. Returns whether the value was changed.
fn add_up_to(value: &AtomicU32, n: u32, max: u32) -> bool {
    let mut now = value.load(Ordering::Relaxed);
    loop {
        let Some(next) = now.checked_add(n).filter(|&v| v <= max) else {
            return false;
        };
        match value.compare_exchange_weak(now, next, Ordering::Relaxed, Ordering::Relaxed) {
            Ok(_) => return true,
            Err(actual) => now = actual,
        }
    }
}

fn main() {
    let v = AtomicU32::new(90);
    println!("{} {} {:?}", add_up_to(&v, 5, 100), add_up_to(&v, 9, 100), v);
}
```

The `weak` version may fail even if the values are equal. It is more efficient in loops on processors such as ARM. `fetch_update` contains this loop.

## Ordering

Compilers and processors reorder memory operations if the result is the same for a single thread. Another thread may observe the difference. The following example publishes data through a flag. The writing thread may perform its two writes in either order.

```interleave title="Read data before it is published"
shared data=0 ready=0
thread 1 reorder
data = 42 :: data = 42
ready = true (Relaxed) :: ready = 1
thread 2
wait until ready (Relaxed) :: wait ready == 1
value = data :: value = data
bug: value == 0
won: With `Relaxed`, nothing prevents the flag from becoming visible before the data. A `Release` store of the flag and an `Acquire` load exclude this result.
```

An `Acquire` load that reads a value written by a `Release` store creates a **happens-before** relation: everything before the store is visible after the load.

```rust
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::{Acquire, Relaxed, Release}};
use std::thread;

static DATA: AtomicU64 = AtomicU64::new(0);
static READY: AtomicBool = AtomicBool::new(false);

fn main() {
    thread::spawn(|| {
        DATA.store(42, Relaxed);
        READY.store(true, Release);
    });
    while !READY.load(Acquire) {
        std::hint::spin_loop();
    }
    println!("{}", DATA.load(Relaxed));
}
```

| Ordering | Guarantee | Typical use |
|---|---|---|
| `Relaxed` | The operation is atomic. No order relative to other variables | Counters, statistics |
| `Release` (store) | Earlier operations are visible to a thread that acquires the value | Publish data, unlock |
| `Acquire` (load) | Later operations see everything before the matching release | Read published data, lock |
| `AcqRel` | Both, for read-modify-write operations | Reference counts, state changes |
| `SeqCst` | Additionally, one total order of all `SeqCst` operations | Algorithms with several flags |

The orderings do not make an operation "faster" or more up to date. They only define which other operations become visible together with it.

## When SeqCst is required

Two threads each set their own flag and then read the flag of the other. With `Acquire` and `Release`, both may read `false`, because the store can be delayed in the store buffer of the processor. `SeqCst` on all four operations excludes this. The situation is rare. If an algorithm seems to need it, the reason should be documented.

Using `SeqCst` everywhere is not a substitute for analysis: it hides which operations are intended to synchronise, and it does not correct an algorithm whose interleavings are wrong.

:::cpp
In C++, `memory_order_seq_cst` is the default argument. In Rust the ordering must always be given.
:::

:::rule
A data race on non-atomic memory is undefined behaviour, even if the values are never used. A `Release` store synchronises with every `Acquire` load that reads the stored value or a value from the **release sequence** headed by it, which includes subsequent read-modify-write operations by any thread.
:::

```rust exercise title="Initialise once"
use std::sync::atomic::{AtomicU64, Ordering};

/// Returns a process-wide identifier. The first caller creates it with `make`.
/// All callers must receive the same value. `make` never returns 0, and may be
/// called by several threads at the same time.
pub fn id(cell: &AtomicU64, make: impl Fn() -> u64) -> u64 {
    let now = cell.load(Ordering::Relaxed);
    if now != 0 {
        return now;
    }
    let new = make();
    cell.store(new, Ordering::Relaxed);
    new
}
--- hint
Two threads can both see 0. Replace the store with `compare_exchange(0, new, ...)`. On failure, another thread was first, and the `Err` contains its value.
--- solution
use std::sync::atomic::{AtomicU64, Ordering};

/// Returns a process-wide identifier. The first caller creates it with `make`.
/// All callers must receive the same value. `make` never returns 0, and may be
/// called by several threads at the same time.
pub fn id(cell: &AtomicU64, make: impl Fn() -> u64) -> u64 {
    let now = cell.load(Ordering::Relaxed);
    if now != 0 {
        return now;
    }
    let new = make();
    match cell.compare_exchange(0, new, Ordering::Relaxed, Ordering::Relaxed) {
        Ok(_) => new,
        Err(first) => first,
    }
}
--- tests
    #[test]
    fn a_second_caller_during_creation() {
        let cell = AtomicU64::new(0);
        // While the first caller creates its value, another thread finishes first.
        let first = id(&cell, || {
            cell.store(7, Ordering::Relaxed);
            9
        });
        assert_eq!(first, 7);
        assert_eq!(id(&cell, || 11), 7);
    }
    #[test]
    fn creates_a_value() {
        let cell = AtomicU64::new(0);
        assert_eq!(id(&cell, || 5), 5);
        assert_eq!(id(&cell, || 6), 5);
    }
```

```quiz
What does `Relaxed` guarantee?
- Nothing
+ That the operation itself is atomic
- That other threads see the value immediately
> It gives no order relative to operations on other variables.
Which pair of orderings publishes data through a flag?
+ `Release` for the store and `Acquire` for the load
- `Acquire` for the store and `Release` for the load
- `Relaxed` for both
> The load that reads the released value sees all writes before the store.
Why does calling `lock` in an arm of `match m.lock().unwrap().pop()` cause a deadlock? (from chapter 37)
+ The temporary guard lives until the end of the `match`
- `pop` acquires a second lock
- `match` locks its arms
> Store the result in a variable first.
```
