---
title: Panics and unwinding
lead: What happens during a panic, how it can be contained, and how to keep data structures consistent when code panics.
minutes: 15
sources:
- The Rust Programming Language, 9.1 <https://doc.rust-lang.org/book/ch09-01-unrecoverable-errors-with-panic.html>
- The Reference, Panic <https://doc.rust-lang.org/reference/panic.html>
- The Rustonomicon, Unwinding and Exception safety <https://doc.rust-lang.org/nomicon/unwinding.html>
- std::panic <https://doc.rust-lang.org/std/panic/index.html>
---
A panic signals a defect from which the current operation cannot continue: an index out of bounds, a failed assertion, `unwrap` on `None`, division by zero.

```rust panics
struct Guard;

impl Drop for Guard {
    fn drop(&mut self) {
        println!("cleaned up");
    }
}

fn average(values: &[u32]) -> u32 {
    assert!(!values.is_empty(), "average of no values");
    values.iter().sum::<u32>() / values.len() as u32
}

fn main() {
    let _guard = Guard;
    println!("{}", average(&[2, 4]));
    println!("{}", average(&[]));
}
```

By default a panic **unwinds** the stack: it leaves each function in turn and drops its local variables, like a C++ exception. When it reaches the start of the thread, that thread ends. If it is the main thread, the process exits with status 101.

(In this page programs are compiled with `panic=abort`, so an edited version of this example stops without running destructors. The stored output shows the default behaviour.)

## Unwind or abort

```toml title="Cargo.toml"
[profile.release]
panic = "abort"
```

With `panic = "abort"` the process ends immediately. Executables become smaller, because no unwinding information is needed, but destructors do not run and panics cannot be caught.

A library must not assume either setting, because the application selects it.

## Containing a panic

`std::panic::catch_unwind` returns `Err` if the closure panics. `JoinHandle::join` does the same for a thread.

```rust native="The compiler in this page ends the program at the first panic, so nothing can be caught there. The output was recorded on a computer."
use std::panic;

fn main() {
    panic::set_hook(Box::new(|info| {
        println!("hook: {info}");
    }));

    let result = panic::catch_unwind(|| {
        let v: Vec<i32> = Vec::new();
        v[0]
    });
    println!("caught: {}", result.is_err());

    let thread = std::thread::spawn(|| panic!("in a thread"));
    println!("thread failed: {}", thread.join().is_err());
}
```

These are intended for boundaries: a server that isolates one request, a thread pool, a test runner, or an FFI function. A panic must not leave an `extern "C"` function. The compiler therefore aborts the process if this happens.

`catch_unwind` is not a replacement for `Result`. It does not work with `panic = "abort"`, and it catches every defect without distinction.

## Panic safety

If a panic occurs halfway through an update, other code may observe the incomplete state. In safe code this can lead to wrong results but not to undefined behaviour. In unsafe code it can lead to undefined behaviour, which makes the concept more important there.

`std::sync::Mutex` addresses the problem by **poisoning**: if a thread panics while holding the lock, later calls to `lock` return an error.

```rust native="The compiler in this page ends the program at the first panic, so nothing can be caught there. The output was recorded on a computer."
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    std::panic::set_hook(Box::new(|_| {}));
    let shared = Arc::new(Mutex::new(vec![1, 2, 3]));

    let other = Arc::clone(&shared);
    let _ = thread::spawn(move || {
        let mut data = other.lock().unwrap();
        data.clear();
        panic!("before the new values were stored");
    })
    .join();

    match shared.lock() {
        Ok(data) => println!("consistent: {data:?}"),
        Err(poisoned) => println!("possibly inconsistent: {:?}", poisoned.into_inner()),
    }
}
```

A general technique is to calculate the new state first and to store it in a single assignment. The assignment is a move, which cannot panic.

`catch_unwind` requires its closure to implement `UnwindSafe`. This marker trait indicates that a type cannot expose an incomplete state easily. `&mut T` and `RefCell` do not implement it. It is a reminder and not a guarantee of memory safety: `AssertUnwindSafe` overrides it without `unsafe`.

## Macros that panic

| Macro | Purpose |
|---|---|
| `panic!` | General failure |
| `assert!`, `assert_eq!`, `assert_ne!` | Check a condition in all builds |
| `debug_assert!` | Check a condition in debug builds only |
| `unreachable!` | Mark a path that should not occur |
| `todo!`, `unimplemented!` | Mark missing code |

Document the conditions under which a public function panics in a section with the heading `# Panics`.

:::rule
Unwinding runs the destructors of all live values in each frame. If a destructor panics during unwinding, the process aborts. A foreign exception that enters Rust through the `"C"` ABI is undefined behaviour or an abort, depending on the settings. The `"C-unwind"` ABI permits unwinding across the boundary.
:::

```rust exercise title="Update without an incomplete state"
/// Applies `f` to every value. If `f` returns None for any value, `values` must stay unchanged.
/// Returns whether the update was applied.
pub fn update_all(values: &mut Vec<i32>, f: impl Fn(i32) -> Option<i32>) -> bool {
    for v in values.iter_mut() {
        match f(*v) {
            Some(new) => *v = new,
            None => return false,
        }
    }
    true
}
--- hint
Collect the results into an `Option<Vec<i32>>` first. Assign to `*values` only when all of them are present.
--- solution
/// Applies `f` to every value. If `f` returns None for any value, `values` must stay unchanged.
/// Returns whether the update was applied.
pub fn update_all(values: &mut Vec<i32>, f: impl Fn(i32) -> Option<i32>) -> bool {
    match values.iter().map(|&v| f(v)).collect::<Option<Vec<i32>>>() {
        Some(new) => {
            *values = new;
            true
        }
        None => false,
    }
}
--- tests
    #[test]
    fn applies_all() {
        let mut v = vec![1, 2, 3];
        assert!(update_all(&mut v, |n| n.checked_mul(2)));
        assert_eq!(v, [2, 4, 6]);
    }
    #[test]
    fn applies_none() {
        let mut v = vec![1, 2, i32::MAX];
        assert!(!update_all(&mut v, |n| n.checked_add(1)));
        assert_eq!(v, [1, 2, i32::MAX]);
    }
```

```quiz
What happens if a destructor panics while the stack is already unwinding?
- The second panic replaces the first
+ The process aborts
- The second panic is ignored
> Two active panics cannot be represented.
Why does `Mutex::lock` return a `Result`?
+ A thread may have panicked while it held the lock
- The lock may be held by another thread
- The operating system may refuse the lock
> This is called poisoning. It indicates that the data may be inconsistent.
When is `Result` preferable to a panic? (from chapter 24)
- When the program contains a defect
+ When the failure is caused by something outside the program's control
- In library code only
> Panics indicate defects. Expected failures belong in the return type.
```
