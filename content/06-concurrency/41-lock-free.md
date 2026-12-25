---
title: Lock-free data structures
lead: The Treiber stack, the ABA problem, safe memory reclamation, and testing with a model checker.
minutes: 30
sources:
- crossbeam-epoch <https://docs.rs/crossbeam-epoch>
- Loom <https://docs.rs/loom>
- Michael, Hazard Pointers, Safe Memory Reclamation for Lock-Free Objects, 2004 <https://dl.acm.org/doi/10.1109/TPDS.2004.8>
- Norris and Demsky, CDSChecker, OOPSLA 2013 <https://dl.acm.org/doi/10.1145/2509136.2509514>
---
A data structure is **lock-free** if some thread always makes progress, even if other threads are suspended. This matters for real-time systems, interrupt handlers and very high contention. It does not mean faster in general: a `Mutex` without contention costs about as much as one atomic operation.

## The Treiber stack

The simplest lock-free structure is a linked list whose head is replaced with a compare-and-exchange operation.

```rust
use std::ptr;
use std::sync::atomic::{AtomicPtr, Ordering::{Acquire, Relaxed, Release}};
use std::thread;

struct Node<T> {
    value: T,
    next: *mut Node<T>,
}

/// Supports concurrent `push`. Values are removed all at once.
pub struct Stack<T> {
    head: AtomicPtr<Node<T>>,
}

// SAFETY: nodes are owned by the stack, and values move between threads.
unsafe impl<T: Send> Sync for Stack<T> {}
unsafe impl<T: Send> Send for Stack<T> {}

impl<T> Stack<T> {
    pub const fn new() -> Self {
        Stack { head: AtomicPtr::new(ptr::null_mut()) }
    }

    pub fn push(&self, value: T) {
        let node = Box::into_raw(Box::new(Node { value, next: ptr::null_mut() }));
        let mut head = self.head.load(Relaxed);
        loop {
            // SAFETY: the node has not been published, so this thread owns it.
            unsafe { (*node).next = head };
            match self.head.compare_exchange_weak(head, node, Release, Relaxed) {
                Ok(_) => return,
                Err(now) => head = now,
            }
        }
    }

    /// Removes all values, the most recent first.
    pub fn take_all(&self) -> Vec<T> {
        let mut node = self.head.swap(ptr::null_mut(), Acquire);
        let mut out = Vec::new();
        while !node.is_null() {
            // SAFETY: the list was detached, so this thread is its only owner.
            let boxed = unsafe { Box::from_raw(node) };
            node = boxed.next;
            out.push(boxed.value);
        }
        out
    }
}

impl<T> Drop for Stack<T> {
    fn drop(&mut self) {
        self.take_all();
    }
}

fn main() {
    let stack = Stack::new();
    thread::scope(|s| {
        for t in 0..4 {
            let stack = &stack;
            s.spawn(move || (0..100).for_each(|n| stack.push(t * 100 + n)));
        }
    });
    let mut all = stack.take_all();
    all.sort();
    println!("{} values, consistent: {}", all.len(), all == (0..400).collect::<Vec<_>>());
}
```

This version is correct because nodes are never freed while another thread may access them. `take_all` detaches the complete list in one step.

## Why pop is difficult

A `pop` of a single element reads the head, then its `next` pointer, and then replaces the head:

```interleave title="Read a node that has been freed"
shared head=1 freed=0
thread A
h = head :: h = head
read (*h).next :: bad = freed + 0
cas(head, h, next) :: cas head h 2 ok
thread B
pop node 1: head = 2 :: cas head 1 2 okb
free node 1 :: freed = 1
bug: bad == 1 && okb == 1
won: Thread A reads the `next` field of a node that thread B has already freed. This is a use after free, although every access to `head` is atomic.
```

There is a second problem. If node 1 is freed and a new node is allocated at the same address, the comparison succeeds although the list has changed. This is the **ABA problem**: the value changed from A to B and back to A.

In languages with a garbage collector neither problem occurs, because a node is not reused while a thread still refers to it. C++ and Rust need an explicit method of **memory reclamation**.

| Method | Principle | Cost |
|---|---|---|
| Epoch-based | Threads announce that they are reading. Memory is freed two epochs later | Low per operation. A stalled thread delays all reclamation |
| Hazard pointers | Threads publish the addresses that they are reading | A store and a fence per pointer. Bounded memory use |
| Reference counting | Counters for each node | High contention |
| Tagged pointers | A version number is stored next to the pointer | Solves ABA only |

The crate `crossbeam` provides epoch-based reclamation and structures that use it:

```rust crates=crossbeam
use crossbeam::queue::{ArrayQueue, SegQueue};
use std::thread;

fn main() {
    let queue = SegQueue::new();
    thread::scope(|s| {
        for t in 0..3 {
            let queue = &queue;
            s.spawn(move || queue.push(t));
        }
    });
    let mut got: Vec<i32> = std::iter::from_fn(|| queue.pop()).collect();
    got.sort();
    println!("{got:?}");

    let bounded = ArrayQueue::new(1);
    println!("{:?} {:?}", bounded.push("a"), bounded.push("b"));
}
```

Use these implementations instead of writing your own. Lock-free code is difficult to verify, and errors may appear only on certain processors.

## Model checking with Loom

A stress test runs a few of the possible schedules. **Loom** runs a test with all relevant schedules and all results that the memory model permits. It replaces the types in `std::sync` and `std::thread` with its own versions.

```rust show title="A test with Loom"
#[test]
fn publishes_data() {
    loom::model(|| {
        let data = Arc::new(AtomicUsize::new(0));
        let ready = Arc::new(AtomicBool::new(false));
        let (d, r) = (data.clone(), ready.clone());
        thread::spawn(move || {
            d.store(42, Relaxed);
            r.store(true, Relaxed); // should be Release
        });
        if ready.load(Acquire) {
            assert_eq!(data.load(Relaxed), 42);
        }
    });
}
```

Loom reports a schedule in which the assertion fails, on any hardware. The number of schedules grows exponentially, so tests must use few threads and operations. `shuttle` selects schedules at random and suits larger tests.

:::local
Loom replaces the standard library types and needs `RUSTFLAGS="--cfg loom" cargo test --release`. It cannot run in the browser.
:::

:::rule
Progress guarantees, from weakest to strongest: **obstruction-free** - a thread that runs alone finishes; **lock-free** - some thread finishes in a bounded number of steps of the system; **wait-free** - every thread finishes in a bounded number of its own steps.
:::

```rust exercise title="A lock-free bit set"
use std::sync::atomic::{AtomicU64, Ordering};

/// Allocates numbers from 0 to 63 without a lock.
#[derive(Default)]
pub struct Slots(AtomicU64);

impl Slots {
    /// Claims the lowest free number, or returns None if all are in use.
    pub fn claim(&self) -> Option<u32> {
        todo!()
    }

    /// Returns a number so that it can be claimed again.
    pub fn release(&self, n: u32) {
        todo!()
    }
}
--- hint
Bit n is set if number n is in use. `(!bits).trailing_zeros()` is the lowest clear bit, and 64 if there is none. Use a loop with `compare_exchange_weak`. `release` needs a single `fetch_and`.
--- solution
use std::sync::atomic::{AtomicU64, Ordering};

/// Allocates numbers from 0 to 63 without a lock.
#[derive(Default)]
pub struct Slots(AtomicU64);

impl Slots {
    /// Claims the lowest free number, or returns None if all are in use.
    pub fn claim(&self) -> Option<u32> {
        let mut bits = self.0.load(Ordering::Relaxed);
        loop {
            let n = (!bits).trailing_zeros();
            if n == 64 {
                return None;
            }
            match self.0.compare_exchange_weak(bits, bits | 1 << n, Ordering::Acquire, Ordering::Relaxed) {
                Ok(_) => return Some(n),
                Err(now) => bits = now,
            }
        }
    }

    /// Returns a number so that it can be claimed again.
    pub fn release(&self, n: u32) {
        self.0.fetch_and(!(1 << n), Ordering::Release);
    }
}
--- tests
    #[test]
    fn claims_the_lowest() {
        let s = Slots::default();
        assert_eq!((s.claim(), s.claim(), s.claim()), (Some(0), Some(1), Some(2)));
        s.release(1);
        assert_eq!(s.claim(), Some(1));
        assert_eq!(s.claim(), Some(3));
    }
    #[test]
    fn gives_each_number_once() {
        let s = Slots::default();
        let mut all: Vec<u32> = std::thread::scope(|scope| {
            let threads: Vec<_> =
                (0..4).map(|_| scope.spawn(|| (0..16).filter_map(|_| s.claim()).collect::<Vec<_>>())).collect();
            threads.into_iter().flat_map(|t| t.join().unwrap()).collect()
        });
        all.sort();
        assert_eq!(all, (0..64).collect::<Vec<_>>());
        assert_eq!(s.claim(), None);
    }
```

```quiz
What is the ABA problem?
+ A comparison succeeds although the value was changed and changed back
- Two threads write the same value
- An atomic operation is interrupted
> With pointers it occurs when memory is freed and allocated again at the same address.
What does lock-free guarantee?
- Every operation is faster than with a lock
- Every thread finishes in a bounded number of steps
+ Some thread always makes progress
> The second statement describes wait-free algorithms.
What does work stealing achieve? (from chapter 40)
+ It balances uneven work between threads
- It avoids atomic operations
- It guarantees the order of execution
> Idle threads take tasks from the queues of busy threads.
```
