---
title: Moves
lead: In C++ a move leaves an object behind. In Rust it leaves nothing, and the compiler holds you to that.
minutes: 20
sources:
- The Rust Programming Language, 4.1 <https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html>
- The Reference, Moved and copied types <https://doc.rust-lang.org/reference/expressions.html#moved-and-copied-types>
- Crichton, Gray and Krishnamurthi, A Grounded Conceptual Model for Ownership Types in Rust, 2023 <https://cs.brown.edu/~sk/Publications/Papers/Published/cgk-grounded-model-rust-ownership/>
---
Here is a C++ program that compiles without a warning on default settings, and reads a string it has given away.

```cpp title="C++"
std::string a = "oxide";
std::string b = std::move(a);
std::cout << a.size();   // allowed: valid but unspecified
```

`std::move` does not move anything. It is a cast that lets a move constructor run, and that constructor must leave `a` in some state that its destructor can handle. So a moved-from object is still an object. Nothing stops you from using it.

## Rust's answer

Every value has exactly one **owner**. Assigning a value, passing it to a function or returning it hands ownership over. After that, the old name cannot be used.

```life
a own 2 5
b shared 3 4
c own 5 7
---
fn main() {
    let a = String::from("oxide");
    let b = &a;
    println!("{b}");
    let c = a;
    println!("{c}");
}
---
2: `a` owns the string. Its line starts here.
3: `b` borrows it. Two thin lines mean a shared borrow: `a` still owns, and `b` may only look.
4: This is the last use of `b`, so the borrow ends here, before the closing brace.
5: The string moves to `c`. The line for `a` ends, and nothing is left behind to destroy.
6: `c` is the only owner. Using `a` here would not compile.
7: `c` goes out of scope and the buffer is freed, once.
```

What happens in memory is what a good C++ move constructor does: three words are copied and the buffer stays put. The difference is what happens to the source.

```memory title="Moving a String"
> `a` is three words on the stack: a pointer, a length and a capacity. The text is on the heap.
a: -> A | len 5 | cap 5
[A] o | x | i | d | e
===
> `let c = a` copies the three words. The text is not touched. `a` is not reset to null or empty: it is simply no longer a value, and no destructor will run for it.
~a: -> A | len 5 | cap 5
+c: -> A | len 5 | cap 5
[A] o | x | i | d | e
```

```compare
// The class author writes this,
// and must leave `other` usable.
Buffer(Buffer&& other) noexcept
    : ptr(other.ptr) {
    other.ptr = nullptr;
}
---
// Nothing to write. A move is always
// a plain copy of the bytes, it cannot
// fail, and it runs no code of yours.
struct Buffer {
    ptr: Box<[u8]>,
}
```

Because no code runs, a Rust move cannot throw. `Vec` never needs to ask whether a type is `noexcept` movable before it grows.

## Break it

```rust predict fails=E0382
fn shout(s: String) -> String {
    s.to_uppercase()
}

fn main() {
    let name = String::from("ferris");
    let loud = shout(name);
    println!("{name} {loud}");
}
```

Passing `name` to `shout` moved it. Read the message: it names the line that moved the value, and the line that used it afterwards. There are three honest repairs, and which one is right depends on what you mean.

- `shout` only needs to look: take `&str` and call `shout(&name)`. This is usually the answer.
- You need two independent strings: call `shout(name.clone())`, and pay for a copy that everyone can see.
- You are finished with `name`: do not use it again.

## Copy types

Integers, floats, `bool`, `char` and shared references are different. Copying their bytes makes a complete second value, so assignment leaves the original usable. These types implement `Copy`.

```rust
#[derive(Clone, Copy, Debug)]
struct Point {
    x: i32,
    y: i32,
}

fn main() {
    let a = Point { x: 1, y: 2 };
    let b = a;
    println!("{a:?} {b:?}");
}
```

Remove `Copy` from the `derive` line and run it again. A type has to opt in, because adding `Copy` is a promise to everyone who uses it.

```rust predict fails=E0204
#[derive(Clone, Copy)]
struct Label {
    text: String,
}

fn main() {}
```

A type can only be `Copy` if all its parts are, and never if it has a destructor. Otherwise two owners would free the same memory.

## Moving out of a place

A move needs somewhere it can leave a hole. A local variable is fine: the compiler tracks it. A place behind a reference is not, because whoever lent it expects it back whole.

```rust fails=E0507
struct Job {
    name: String,
}

fn take_name(job: &mut Job) -> String {
    job.name
}

fn main() {
    let mut job = Job { name: "build".to_string() };
    println!("{}", take_name(&mut job));
}
```

The fix is to put something back at the same time. `std::mem::replace(&mut job.name, new)` swaps a value in and gives you the old one. `std::mem::take(&mut job.name)` does the same with the type's default, here an empty string. That is the C++ moved-from state, but asked for in the open.

:::rule
Using a **place expression** (a variable, a field, a dereference) where a value is needed either copies or moves it: it copies if the type is `Copy`, and moves otherwise. After a move the place is uninitialised until it is assigned again. Only locals, temporaries, and fields of those that do not implement `Drop` can be moved out of, plus the contents of a `Box`.
:::

## Practice

```rust exercise title="Print both without cloning"
fn describe(name: String) -> String {
    format!("{} has {} letters", name, name.len())
}

pub fn both() -> (String, String) {
    let name = String::from("ferrust");
    let text = describe(name);
    (name, text)
}
--- hint
`describe` only looks at the name. What should its parameter be?
--- solution
fn describe(name: &str) -> String {
    format!("{} has {} letters", name, name.len())
}

pub fn both() -> (String, String) {
    let name = String::from("ferrust");
    let text = describe(&name);
    (name, text)
}
--- tests
    #[test]
    fn keeps_the_name() {
        assert_eq!(both(), ("ferrust".to_string(), "ferrust has 7 letters".to_string()));
    }
```

```rust exercise title="Take the finished jobs"
pub struct Queue {
    done: Vec<String>,
}

impl Queue {
    pub fn new(done: Vec<String>) -> Self {
        Queue { done }
    }

    /// Hands over every finished job and leaves the queue empty.
    pub fn collect(&mut self) -> Vec<String> {
        self.done
    }

    pub fn waiting(&self) -> usize {
        self.done.len()
    }
}
--- hint
You cannot leave a hole in `self`. Which function in `std::mem` leaves the default value behind?
--- solution
pub struct Queue {
    done: Vec<String>,
}

impl Queue {
    pub fn new(done: Vec<String>) -> Self {
        Queue { done }
    }

    /// Hands over every finished job and leaves the queue empty.
    pub fn collect(&mut self) -> Vec<String> {
        std::mem::take(&mut self.done)
    }

    pub fn waiting(&self) -> usize {
        self.done.len()
    }
}
--- tests
    #[test]
    fn empties_the_queue() {
        let mut q = Queue::new(vec!["a".into(), "b".into()]);
        assert_eq!(q.collect(), ["a", "b"]);
        assert_eq!(q.waiting(), 0);
        assert!(q.collect().is_empty());
    }
```

:::deep
The paper listed below studied where learners' mental models of ownership go wrong, and found that seeing **permissions** change line by line helps. The lines on this page are a simpler relative of its drawings.
:::

```quiz
After `let b = a;` moves a `String`, what runs for `a` at the end of the scope?
- Its destructor, on an empty string
+ Nothing
- Its destructor, unless `b` was used
> `a` is uninitialised after the move, so there is nothing to destroy.
Why can a Rust move never fail?
+ It copies bytes and runs no code
- The compiler removes it
- It happens inside a transaction
> There are no move constructors, so there is nothing that could throw.
What did you need to write in chapter 1 to be able to change a variable?
- `var`
+ `mut`
- `&`
> Variables stay the same unless you write `let mut`.
```
