---
title: Threads, Send and Sync
lead: Starting threads, the two marker traits that prevent data races, and how the compiler derives them.
minutes: 20
sources:
- The Rust Programming Language, 16 <https://doc.rust-lang.org/book/ch16-00-concurrency.html>
- The Rustonomicon, Send and Sync <https://doc.rust-lang.org/nomicon/send-and-sync.html>
- Bos, Rust Atomics and Locks, chapter 1, 2023 <https://marabos.nl/atomics/basics.html>
- Qin et al., Understanding Memory and Thread Safety Practices and Issues in Real-World Rust Programs, PLDI 2020 <https://dl.acm.org/doi/10.1145/3385412.3386036>
---
A **data race** occurs when two threads access the same memory without synchronisation and at least one of them writes. In both C++ and Rust it is undefined behaviour. In C++ the programmer must avoid it. Safe Rust rejects programs that contain one.

```rust
use std::thread;

fn main() {
    let data = vec![1, 2, 3];
    let worker = thread::spawn(move || data.iter().sum::<i32>());
    let sum = worker.join().unwrap();
    println!("{sum}");
}
```

`thread::spawn` corresponds to `std::thread`, with three differences:

- The closure must be `'static`: it cannot borrow local variables, because the thread may outlive the function. `move` transfers ownership of `data`.
- `join` returns the result of the closure, or an `Err` if the thread panicked.
- Dropping a `JoinHandle` detaches the thread. In C++, destroying a joinable `std::thread` calls `std::terminate`.

## Send and Sync

Two marker traits describe how a type may be used by several threads.

- `T: Send` means that ownership of a `T` may be transferred to another thread.
- `T: Sync` means that a `&T` may be shared with other threads. Formally, `T: Sync` if and only if `&T: Send`.

`thread::spawn` requires that its closure and its result are `Send`. `Rc` is not, because its counters are not atomic:

```rust predict fails=E0277
use std::rc::Rc;
use std::thread;

fn main() {
    let shared = Rc::new(5);
    let copy = Rc::clone(&shared);
    thread::spawn(move || println!("{copy}")).join().unwrap();
    println!("{shared}");
}
```

Replacing `Rc` with `Arc` corrects the program. In C++, the equivalent error, a non-atomic shared counter, compiles and fails occasionally at run time.

| Type | `Send` | `Sync` | Reason |
|---|---|---|---|
| `i32`, `String`, `Vec<T>` | Yes | Yes | No hidden shared state |
| `Rc<T>` | No | No | Counter without synchronisation |
| `Arc<T>` | If `T: Send + Sync` | If `T: Send + Sync` | Atomic counter |
| `Cell<T>`, `RefCell<T>` | If `T: Send` | No | Mutation through `&T` without synchronisation |
| `Mutex<T>` | If `T: Send` | If `T: Send` | Provides exclusive access |
| `MutexGuard<T>` | No | If `T: Sync` | Some systems require unlocking on the same thread |
| `*const T`, `*mut T` | No | No | Precaution: raw pointers have no known owner |

## Auto traits

`Send` and `Sync` are **auto traits**. The compiler implements them for a type if all its fields implement them. No annotation is needed, and the property extends through arbitrarily nested types and closures.

```rust
fn assert_send<T: Send>() {}
fn assert_sync<T: Sync>() {}

struct Config {
    name: String,
    limits: Vec<u32>,
}

fn main() {
    assert_send::<Config>();
    assert_sync::<Config>();
    assert_send::<std::cell::RefCell<Config>>();
    println!("checked at compile time");
}
```

Types that contain raw pointers can implement the traits manually with `unsafe impl Send for T {}`. The author then guarantees that the type is used correctly. Chapter 39 contains an example.

## What is not prevented

The type system excludes data races. It does not exclude **race conditions** in general, in which the result depends on the order of correctly synchronised operations, and it does not exclude deadlocks. A study of real Rust programs found that most of the blocking errors were caused by locks that were held longer than intended, often because of the lifetime of a temporary guard.

:::cpp
C++ has no way to state in the type system that a class is thread-safe. ThreadSanitizer detects data races only on executed paths.
:::

:::rule
`Send` and `Sync` are `unsafe` traits: an incorrect manual implementation can cause undefined behaviour in safe code. Negative implementations such as `impl !Send for T` are unstable. In stable code, a field of type `PhantomData<*const ()>` removes both traits from a type.
:::

```rust exercise title="Count words in parallel"
use std::thread;

/// Counts the words in each text on a separate thread and returns the total.
pub fn count_words(texts: Vec<String>) -> usize {
    let mut handles = Vec::new();
    for text in &texts {
        handles.push(thread::spawn(|| text.split_whitespace().count()));
    }
    handles.len()
}
--- hint
Iterate over `texts` by value and use a `move` closure. Then sum `handle.join().unwrap()` over all handles.
--- solution
use std::thread;

/// Counts the words in each text on a separate thread and returns the total.
pub fn count_words(texts: Vec<String>) -> usize {
    let handles: Vec<_> = texts
        .into_iter()
        .map(|text| thread::spawn(move || text.split_whitespace().count()))
        .collect();
    handles.into_iter().map(|h| h.join().unwrap()).sum()
}
--- tests
    #[test]
    fn counts() {
        let texts = vec!["iron and ore".to_string(), "".to_string(), "oxide".to_string()];
        assert_eq!(count_words(texts), 4);
        assert_eq!(count_words(vec![]), 0);
    }
```

```quiz
What does `T: Sync` mean?
- `T` can be moved to another thread
+ `&T` can be sent to another thread
- `T` contains a lock
> It describes shared access, and `Send` describes transfer of ownership.
Why must the closure passed to `thread::spawn` be `'static`?
+ The thread may outlive the function that started it
- Threads cannot access the heap
- The closure is stored in a static variable
> Scoped threads, covered in chapter 40, remove this restriction.
When may a crate raise the version of a dependency whose types appear in its public interface? (from chapter 35)
- In a patch release
+ In a major release, if the major version of the dependency changes
- At any time
> The types of different major versions are different types.
```
