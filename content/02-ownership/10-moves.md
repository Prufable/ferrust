---
title: Ownership and moves
lead: Each value has one owner. Assignment transfers ownership, and the compiler rejects any later use of the previous owner.
minutes: 20
sources:
- The Rust Programming Language, 4.1 <https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html>
- The Reference, Moved and copied types <https://doc.rust-lang.org/reference/expressions.html#moved-and-copied-types>
- Crichton, Gray and Krishnamurthi, A Grounded Conceptual Model for Ownership Types in Rust, 2023 <https://cs.brown.edu/~sk/Publications/Papers/Published/cgk-grounded-model-rust-ownership/>
---
The following C++ code compiles without warnings by default, and reads a string after it has been moved from.

```cpp title="C++"
std::string a = "oxide";
std::string b = std::move(a);
std::cout << a.size();   // allowed: valid but unspecified
```

`std::move` is a cast that allows the move constructor to be selected. The move constructor must leave `a` in a state that its destructor can handle, so a moved-from object still exists and can still be used.

## Ownership

Every value has exactly one **owner**. Assigning a value, passing it to a function or returning it transfers ownership. The previous owner can then no longer be used.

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
2: `a` owns the string. Its line begins here.
3: `b` borrows it. Two thin lines indicate a shared borrow: `a` remains the owner, and `b` has read-only access.
4: This is the last use of `b`, so the borrow ends here, before the closing brace.
5: The string moves to `c`. The line for `a` ends, because `a` no longer holds a value.
6: `c` is the only owner. Using `a` here would not compile.
7: `c` goes out of scope and the buffer is freed, once.
```

In memory, a move does the same work as an efficient C++ move constructor: three words are copied, and the heap buffer stays where it is. The difference is in the treatment of the source.

```memory title="Moving a String"
> `a` is three words on the stack: a pointer, a length and a capacity. The text is on the heap.
a: -> A | len 5 | cap 5
[A] o | x | i | d | e
===
> `let c = a` copies the three words. The text is not touched. `a` is not reset to an empty state. It is treated as uninitialised, and no destructor runs for it.
~a: -> A | len 5 | cap 5
+c: -> A | len 5 | cap 5
[A] o | x | i | d | e
```

```compare
// Written by the class author, who must
// leave `other` in a valid state.
Buffer(Buffer&& other) noexcept
    : ptr(other.ptr) {
    other.ptr = nullptr;
}
---
// No code is required. A move is always
// a bitwise copy. It cannot fail, and it
// runs no user-defined code.
struct Buffer {
    ptr: Box<[u8]>,
}
```

Because a move runs no user-defined code, it cannot panic. `Vec` therefore needs no equivalent of the `noexcept` check that `std::vector` performs before it reallocates.

## Use after move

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

Passing `name` to `shout` moves it. The error message shows where the value was moved and where it was used afterwards. There are three ways to correct the program:

- If `shout` only reads the string, change its parameter to `&str` and call `shout(&name)`. This is the most common solution.
- If two independent strings are required, call `shout(name.clone())`. The cost of the copy is then visible in the code.
- If `name` is no longer required, remove the later use.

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

Remove `Copy` from the `derive` line and run it again. A type does not implement `Copy` automatically, because adding or removing it affects all code that uses the type.

```rust predict fails=E0204
#[derive(Clone, Copy)]
struct Label {
    text: String,
}

fn main() {}
```

A type can only be `Copy` if all its parts are, and never if it has a destructor. Otherwise two owners would free the same memory.

## Moving out of borrowed values

A value can be moved out of a local variable, because the compiler tracks whether the variable is initialised. It cannot be moved out of a borrowed place, because the owner requires the value to be complete when the borrow ends.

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

The solution is to store a replacement at the same time. `std::mem::replace(&mut job.name, new)` stores a new value and returns the old one. `std::mem::take(&mut job.name)` stores the default value of the type, in this case an empty string.

:::rule
Using a **place expression** (a variable, a field, a dereference) where a value is needed either copies or moves it: it copies if the type is `Copy`, and moves otherwise. After a move the place is uninitialised until it is assigned again. Only locals, temporaries, and fields of those that do not implement `Drop` can be moved out of, plus the contents of a `Box`.
:::

## Exercises

```rust exercise title="Borrow instead of moving"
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

```rust exercise title="Move a field out of a borrowed struct"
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
Which function in `std::mem` leaves the default value in place?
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
The paper by Crichton, Gray and Krishnamurthi listed below studies common misconceptions about ownership. It proposes a model based on **permissions** that change from line to line. The diagrams in this course use a simplified form of that idea.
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
