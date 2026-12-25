---
title: Drop and RAII
lead: When destructors run, in which order, how to release a value early, and how partial moves affect dropping.
minutes: 20
sources:
- The Rust Programming Language, 15.3 <https://doc.rust-lang.org/book/ch15-03-drop.html>
- The Reference, Destructors <https://doc.rust-lang.org/reference/destructors.html>
- The Rustonomicon, Drop Flags <https://doc.rust-lang.org/nomicon/drop-flags.html>
---
RAII works in Rust as it does in C++: a resource is released when its owner goes out of scope. The destructor is the `drop` method of the `Drop` trait.

```rust
struct Tracer(&'static str);

impl Drop for Tracer {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn main() {
    let _a = Tracer("a");
    let _b = Tracer("b");
    {
        let _c = Tracer("c");
        println!("end of inner scope");
    }
    println!("end of main");
}
```

Local variables are dropped in reverse order of declaration, as in C++. Most types need no `Drop` implementation, because the compiler drops every field automatically after the `drop` method has run.

## Order of destruction

| Values | Order |
|---|---|
| Local variables | Reverse order of declaration |
| Struct fields | Order of declaration (C++ uses the reverse) |
| Elements of an array or `Vec` | First to last |
| Function parameters | After the local variables, in reverse order |

Field order matters when one field depends on another. A field that uses another field must be declared before it.

```order title="Order the output of this program: `struct Pair { x: Tracer, y: Tracer }`, a local `t`, then a local `p: Pair`, where `Pair` also implements `Drop`"
`Pair::drop` runs
The field `x` is dropped
The field `y` is dropped
The local variable `t` is dropped
```

## Releasing a value early

`Drop::drop` cannot be called directly, because the value would then be dropped a second time at the end of its scope.

```rust predict fails=E0040
struct File;

impl Drop for File {
    fn drop(&mut self) {
        println!("closed");
    }
}

fn main() {
    let f = File;
    f.drop();
}
```

The function `std::mem::drop` is in the prelude and solves this by taking ownership. Its body is empty: the parameter goes out of scope and is dropped.

```rust
struct File;

impl Drop for File {
    fn drop(&mut self) {
        println!("closed");
    }
}

fn main() {
    let f = File;
    drop(f);
    println!("after drop");
}
```

This is the usual way to release a lock before the end of a block.

## Temporaries and underscores

A temporary value is dropped at the end of the statement that contains it. The pattern `_` does not bind a value, so `let _ = value;` does not keep it alive. The name `_guard` is an ordinary variable.

```rust
struct Guard(&'static str);

impl Drop for Guard {
    fn drop(&mut self) {
        println!("release {}", self.0);
    }
}

fn lock(name: &'static str) -> Guard {
    println!("lock {name}");
    Guard(name)
}

fn main() {
    let _ = lock("first");
    println!("the first lock is no longer held");
    let _guard = lock("second");
    println!("the second lock is still held");
}
```

`let _ = mutex.lock()` is therefore a defect. The compiler reports it for standard library guards through the `let_underscore_lock` lint.

## Moves and drop flags

A value that has been moved out is not dropped by its previous owner. If a move happens only on some paths, the compiler stores a hidden boolean on the stack, called a **drop flag**, and tests it at the end of the scope.

```life
job own 2 6
queue own 1 7
---
fn send(job: String, now: bool, queue: &mut Vec<String>) {
    if now {
        queue.push(job);
    } else {
        println!("discarded {job}");
    }
}
fn main() {
    let mut queue = Vec::new();
    send("a".to_string(), true, &mut queue);
    send("b".to_string(), false, &mut queue);
    println!("{queue:?}");
}
---
1: `job` is owned by the function. `queue` belongs to the caller and is only borrowed here.
3: On this path the string moves into the vector.
5: On this path the string is not moved, so `job` must be dropped by this function.
6: Both paths meet. The drop flag records whether `job` still holds a value.
```

C++ has no equivalent, because a moved-from object always runs its destructor and must check its own state.

Fields can be moved out of a struct one at a time, and the remaining fields are still dropped. This **partial move** is not allowed if the struct itself implements `Drop`, because `drop` receives a reference to the complete value.

```rust predict fails=E0509
struct Session {
    user: String,
    token: String,
}

impl Drop for Session {
    fn drop(&mut self) {
        println!("logging out {}", self.user);
    }
}

fn main() {
    let s = Session { user: "ada".into(), token: "t0k3n".into() };
    let token = s.token;
    println!("{token}");
}
```

Possible solutions are to clone the field, to store it in an `Option` and call `take`, or to move the resource that needs `Drop` into a smaller type.

## Leaks are safe

Destructors are not guaranteed to run. `std::mem::forget` takes ownership without dropping, reference cycles are never freed, and `std::process::exit` ends the process immediately. All of these are safe, because a leak cannot cause a read of invalid memory. For this reason, unsafe code must not rely on a destructor for memory safety.

:::rule
When an initialised variable or temporary goes out of scope, its **destructor** is run: first `Drop::drop`, if implemented, and then the destructors of all fields. `Drop` and `Copy` are mutually exclusive. If a destructor panics while another panic is unwinding, the process aborts.
:::

```rust exercise title="A scope timer"
use std::cell::RefCell;
use std::rc::Rc;

pub type Log = Rc<RefCell<Vec<String>>>;

/// Writes "start NAME" to the log when created, and "end NAME" when dropped.
pub struct Span {
    name: String,
    log: Log,
}

impl Span {
    pub fn new(name: &str, log: &Log) -> Span {
        Span { name: name.to_string(), log: Rc::clone(log) }
    }
}
--- hint
Use `self.log.borrow_mut().push(...)`. The start message belongs in `new`, the end message in an implementation of `Drop`.
--- solution
use std::cell::RefCell;
use std::rc::Rc;

pub type Log = Rc<RefCell<Vec<String>>>;

/// Writes "start NAME" to the log when created, and "end NAME" when dropped.
pub struct Span {
    name: String,
    log: Log,
}

impl Span {
    pub fn new(name: &str, log: &Log) -> Span {
        log.borrow_mut().push(format!("start {name}"));
        Span { name: name.to_string(), log: Rc::clone(log) }
    }
}

impl Drop for Span {
    fn drop(&mut self) {
        self.log.borrow_mut().push(format!("end {}", self.name));
    }
}
--- tests
    #[test]
    fn nested_spans_end_in_reverse() {
        let log = Log::default();
        {
            let _outer = Span::new("outer", &log);
            let _inner = Span::new("inner", &log);
        }
        assert_eq!(*log.borrow(), ["start outer", "start inner", "end inner", "end outer"]);
    }
    #[test]
    fn can_end_early() {
        let log = Log::default();
        let a = Span::new("a", &log);
        drop(a);
        let _b = Span::new("b", &log);
        assert_eq!(*log.borrow(), ["start a", "end a", "start b"]);
    }
```

```quiz
In which order are the fields of a struct dropped?
+ In the order of their declaration
- In the reverse order of their declaration
- In an unspecified order
> This is the opposite of C++.
What does `let _ = lock();` do?
- It holds the lock until the end of the block
+ It releases the lock immediately
- It does not compile
> The pattern `_` does not bind the value, so the temporary is dropped at the end of the statement.
After `let b = a;` moves a `String`, what runs for `a` at the end of its scope? (from chapter 10)
+ Nothing
- Its destructor
- `Drop::drop`, with an empty string
> `a` is uninitialised after the move.
```
