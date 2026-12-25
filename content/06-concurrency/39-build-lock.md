---
title: Implementing a lock and a channel
lead: A spin lock with a guard and a one-shot channel, built from atomics and `UnsafeCell`, with the reasoning behind each unsafe operation.
minutes: 35
sources:
- Bos, Rust Atomics and Locks, chapters 4, 5 and 9, 2023 <https://marabos.nl/atomics/building-spinlock.html>
- std::cell::UnsafeCell <https://doc.rust-lang.org/std/cell/struct.UnsafeCell.html>
- Drepper, Futexes Are Tricky, 2011 <https://www.akkadia.org/drepper/futex.pdf>
---
This chapter applies the previous one. It uses a small amount of `unsafe` code, which Part 9 covers in detail. Each unsafe operation has a comment that states why it is valid.

## A spin lock

A spin lock repeats an atomic operation until it succeeds. The state is a single flag.

```rust
use std::cell::UnsafeCell;
use std::ops::{Deref, DerefMut};
use std::sync::atomic::{AtomicBool, Ordering::{Acquire, Relaxed, Release}};
use std::thread;

pub struct SpinLock<T> {
    locked: AtomicBool,
    value: UnsafeCell<T>,
}

// SAFETY: the lock gives access to one thread at a time, so sharing the lock
// only moves access to `T` between threads. This requires `T: Send`.
unsafe impl<T: Send> Sync for SpinLock<T> {}

pub struct Guard<'a, T> {
    lock: &'a SpinLock<T>,
}

impl<T> SpinLock<T> {
    pub const fn new(value: T) -> Self {
        SpinLock { locked: AtomicBool::new(false), value: UnsafeCell::new(value) }
    }

    pub fn lock(&self) -> Guard<'_, T> {
        while self.locked.compare_exchange_weak(false, true, Acquire, Relaxed).is_err() {
            // Wait with plain loads, which do not write to the cache line.
            while self.locked.load(Relaxed) {
                std::hint::spin_loop();
            }
        }
        Guard { lock: self }
    }
}

impl<T> Deref for Guard<'_, T> {
    type Target = T;
    fn deref(&self) -> &T {
        // SAFETY: a guard exists only while the lock is held.
        unsafe { &*self.lock.value.get() }
    }
}
impl<T> DerefMut for Guard<'_, T> {
    fn deref_mut(&mut self) -> &mut T {
        // SAFETY: as above, and `&mut self` excludes other references from this guard.
        unsafe { &mut *self.lock.value.get() }
    }
}
impl<T> Drop for Guard<'_, T> {
    fn drop(&mut self) {
        self.lock.locked.store(false, Release);
    }
}

fn main() {
    let lock = SpinLock::new(Vec::new());
    thread::scope(|s| {
        s.spawn(|| lock.lock().push(1));
        s.spawn(|| {
            let mut guard = lock.lock();
            guard.push(2);
            guard.push(2);
        });
    });
    let guard = lock.lock();
    println!("{}", guard.iter().sum::<i32>());
}
```

The design has four essential parts:

1. **`UnsafeCell`** permits mutation through a shared reference.
2. **`unsafe impl Sync`** allows threads to share the lock. `UnsafeCell` is not `Sync`, so the compiler does not derive it.
3. **`Acquire` and `Release`** ensure that the owner of the lock sees all writes of the previous owner.
4. **The guard** connects access to the data with possession of the lock. Its lifetime prevents it from outliving the lock.

Changing `Release` to `Relaxed` in `drop` would still pass most tests on x86-64, because that architecture does not reorder stores with earlier operations. On ARM the program could read outdated data. Tests cannot establish the correctness of memory orderings.

Spin locks are suitable for very short critical sections and for environments without an operating system. If the thread that holds the lock is suspended, all others waste processor time.

## Blocking instead of spinning

A practical mutex asks the operating system to suspend the thread. Linux, Windows and other systems provide a **futex** operation: "wait if this address still contains the expected value". `std::sync::Mutex` uses it where available. Its state has three values: 0 for unlocked, 1 for locked, 2 for locked with waiting threads. `unlock` needs a system call only in the third case.

```order title="Order the steps when a thread waits for a futex-based mutex"
The thread tries to change the state from 0 to 1 and fails
It sets the state to 2, to record that a thread is waiting
It calls `futex_wait(&state, 2)`, which returns immediately if the state is no longer 2
The owner sets the state to 0 and finds that it was 2
The owner calls `futex_wake_one(&state)`
The waiting thread resumes and tries to acquire the lock again
```

The comparison in `futex_wait` is atomic with respect to `futex_wake`. Without it, a wake-up between the check and the wait would be lost.

## A one-shot channel

A one-shot channel transfers a single value. The type system can ensure that `send` is called at most once: it takes `self` by value.

```rust
use std::cell::UnsafeCell;
use std::mem::MaybeUninit;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering::{Acquire, Release}};
use std::thread;

struct Slot<T> {
    ready: AtomicBool,
    value: UnsafeCell<MaybeUninit<T>>,
}

// SAFETY: `value` is written once before `ready` is set, and read once after.
unsafe impl<T: Send> Sync for Slot<T> {}

pub struct Sender<T>(Arc<Slot<T>>);
pub struct Receiver<T>(Arc<Slot<T>>);

pub fn oneshot<T>() -> (Sender<T>, Receiver<T>) {
    let slot = Arc::new(Slot {
        ready: AtomicBool::new(false),
        value: UnsafeCell::new(MaybeUninit::uninit()),
    });
    (Sender(Arc::clone(&slot)), Receiver(slot))
}

impl<T> Sender<T> {
    pub fn send(self, value: T) {
        // SAFETY: `ready` is false, so the receiver does not access the slot,
        // and `self` is consumed, so no second write is possible.
        unsafe { (*self.0.value.get()).write(value) };
        self.0.ready.store(true, Release);
    }
}

impl<T> Receiver<T> {
    pub fn try_receive(&mut self) -> Option<T> {
        // Resetting the flag ensures that the value is read only once.
        if self.0.ready.swap(false, Acquire) {
            // SAFETY: the flag was set, so the value is initialised.
            Some(unsafe { (*self.0.value.get()).assume_init_read() })
        } else {
            None
        }
    }
}

impl<T> Drop for Slot<T> {
    fn drop(&mut self) {
        if *self.ready.get_mut() {
            // SAFETY: a value was sent and not received.
            unsafe { self.value.get_mut().assume_init_drop() };
        }
    }
}

fn main() {
    let (tx, mut rx) = oneshot();
    thread::spawn(move || tx.send(String::from("done")));
    loop {
        if let Some(text) = rx.try_receive() {
            println!("{text}");
            break;
        }
        thread::yield_now();
    }
}
```

`Drop` for `Slot` is necessary because `MaybeUninit` never drops its content. Without it, an unreceived value would leak.

:::rule
A type that hands out `&mut T` from `&self` must guarantee exclusivity itself. The requirement `T: Send` for `Sync` on a lock is not optional: with an unconditional implementation, `SpinLock<Rc<i32>>` could be used to modify a non-atomic counter from two threads in safe code.
:::

```rust exercise title="Add try_lock"
use std::cell::UnsafeCell;
use std::sync::atomic::{AtomicBool, Ordering};

pub struct Lock<T> {
    locked: AtomicBool,
    value: UnsafeCell<T>,
}

// SAFETY: access to the value requires possession of the lock.
unsafe impl<T: Send> Sync for Lock<T> {}

impl<T> Lock<T> {
    pub fn new(value: T) -> Self {
        Lock { locked: AtomicBool::new(false), value: UnsafeCell::new(value) }
    }

    /// Calls `f` with the value and returns its result,
    /// or returns None immediately if the lock is held.
    /// The lock must be released even if `f` panics.
    pub fn try_with<R>(&self, f: impl FnOnce(&mut T) -> R) -> Option<R> {
        todo!()
    }
}
--- hint
`swap(true, Acquire)` returns the previous value. For the release, define a local struct that holds a reference to the flag and resets it in `drop`.
--- solution
use std::cell::UnsafeCell;
use std::sync::atomic::{AtomicBool, Ordering};

pub struct Lock<T> {
    locked: AtomicBool,
    value: UnsafeCell<T>,
}

// SAFETY: access to the value requires possession of the lock.
unsafe impl<T: Send> Sync for Lock<T> {}

struct Release<'a>(&'a AtomicBool);

impl Drop for Release<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

impl<T> Lock<T> {
    pub fn new(value: T) -> Self {
        Lock { locked: AtomicBool::new(false), value: UnsafeCell::new(value) }
    }

    /// Calls `f` with the value and returns its result,
    /// or returns None immediately if the lock is held.
    /// The lock must be released even if `f` panics.
    pub fn try_with<R>(&self, f: impl FnOnce(&mut T) -> R) -> Option<R> {
        if self.locked.swap(true, Ordering::Acquire) {
            return None;
        }
        let _release = Release(&self.locked);
        // SAFETY: the flag was false, so this thread now holds the lock.
        Some(f(unsafe { &mut *self.value.get() }))
    }
}
--- tests
    #[test]
    fn gives_access_once() {
        let lock = Lock::new(1);
        let inner = lock.try_with(|v| {
            *v += 1;
            lock.try_with(|_| ()).is_none()
        });
        assert_eq!(inner, Some(true));
        assert_eq!(lock.try_with(|v| *v), Some(2));
    }
    #[test]
    fn excludes_other_threads() {
        let lock = Lock::new(0);
        std::thread::scope(|s| {
            for _ in 0..4 {
                s.spawn(|| {
                    let mut done = 0;
                    while done < 500 {
                        if lock.try_with(|v| *v += 1).is_some() {
                            done += 1;
                        }
                    }
                });
            }
        });
        assert_eq!(lock.try_with(|v| *v), Some(2000));
    }
```

```quiz
Why does the implementation of `Sync` for a lock require `T: Send`?
- To allow the lock to be moved
+ Because the lock transfers access to the value between threads
- Because the lock uses atomics
> Without the bound, types such as `Rc` could be used from several threads.
What is the purpose of the inner loop with `load(Relaxed)` in the spin lock?
+ It avoids writing to the shared cache line while waiting
- It guarantees fairness
- It makes the acquired data visible
> Repeated compare-and-exchange operations would cause unnecessary traffic between processor cores.
Which ordering is used to publish data with a store? (from chapter 38)
- `Acquire`
+ `Release`
- `Relaxed`
> It makes all earlier writes visible to the thread that acquires the value.
```
