---
title: What unsafe permits
lead: The five additional operations, safety contracts and their documentation, and how a safe interface encloses unsafe code.
minutes: 20
sources:
- The Rustonomicon, Meet Safe and Unsafe <https://doc.rust-lang.org/nomicon/meet-safe-and-unsafe.html>
- The Reference, Behavior considered undefined <https://doc.rust-lang.org/reference/behavior-considered-undefined.html>
- The Rust Programming Language, 20.1 <https://doc.rust-lang.org/book/ch20-01-unsafe-rust.html>
---
Safe Rust excludes undefined behaviour. Some programs cannot be verified by the compiler, for example those that access hardware, call C functions or implement `Vec`. The keyword `unsafe` marks the places where the programmer, and not the compiler, is responsible for correctness.

## The five operations

Inside an `unsafe` block, five additional operations are permitted:

1. Dereferencing a raw pointer
2. Calling an `unsafe` function
3. Reading or writing a `static mut`
4. Implementing an `unsafe` trait
5. Accessing the fields of a `union`

All other rules remain in force. The borrow checker, type checking and bounds checks work in the same way inside an `unsafe` block.

```rust
fn main() {
    let mut n = 5;
    let p = &raw mut n; // Creating a raw pointer is safe.
    unsafe {
        *p += 1; // Dereferencing it is not.
    }
    println!("{n}");
}
```

```rust predict fails=E0499
fn main() {
    let mut n = 5;
    unsafe {
        let a = &mut n;
        let b = &mut n;
        *a += 1;
        *b += 1;
    }
}
```

## Two meanings of the keyword

- `unsafe fn` and `unsafe trait` **declare** a condition that the compiler cannot check.
- `unsafe { }` and `unsafe impl` **state** that the programmer has verified this condition.

```rust
/// Returns the sum of the elements at `i` and `j`.
///
/// # Safety
///
/// `i` and `j` must be less than `data.len()`.
unsafe fn add_unchecked(data: &[i32], i: usize, j: usize) -> i32 {
    // SAFETY: the caller guarantees that both indices are in bounds.
    unsafe { data.get_unchecked(i) + data.get_unchecked(j) }
}

fn ends(data: &[i32]) -> Option<i32> {
    let last = data.len().checked_sub(1)?;
    // SAFETY: `data` is not empty, so 0 and `last` are in bounds.
    Some(unsafe { add_unchecked(data, 0, last) })
}

fn main() {
    println!("{:?} {:?}", ends(&[1, 2, 3]), ends(&[]));
}
```

The convention has two parts. The documentation of an unsafe function contains a section `# Safety` with its conditions. Each unsafe block has a comment `// SAFETY:` that explains why the conditions hold. The Clippy lints `missing_safety_doc` and `undocumented_unsafe_blocks` check this. In edition 2024, the body of an `unsafe fn` also requires explicit blocks.

## Undefined behaviour

The following always causes undefined behaviour, including in code that is never observed to fail:

- A data race
- Dereferencing a pointer that is dangling, null or not aligned
- Creating an invalid value: a `bool` other than 0 or 1, an invalid enum discriminant, a null reference, a `str` that is not UTF-8 (a library requirement), uninitialised integers
- Violating the aliasing rules of references, for example by two active `&mut` to the same memory
- Calling a function with an incorrect signature or ABI
- Unwinding through a function that does not permit it

It is sufficient to create an invalid value. `let b: bool = transmute(2u8);` is undefined behaviour even if `b` is never used.

## Soundness

A safe function is **sound** if no safe code can use it to cause undefined behaviour. This is a stricter requirement than correctness for sensible inputs.

```rust show title="An unsound function"
pub fn first(data: &[u8]) -> u8 {
    unsafe { *data.get_unchecked(0) } // Undefined behaviour for an empty slice.
}
```

This function must either check the length or be declared `unsafe`. In C++, the documentation of a function would state that the argument must not be empty. In Rust, a safe signature promises that there are no such conditions.

The boundary of the responsibility is the **module**, and not the unsafe block. Consider a `Vec` with a private field `len`. The safe statement `self.len = 1000` in the same module would make later unsafe code incorrect. Private fields ensure that only code in this module has to be reviewed.

```interleave title="Unsound: Sync for a type without synchronisation" 
shared value=0
thread A
read value :: a = value
write value + 1 :: value = a + 1
thread B
read value :: b = value
write value + 1 :: value = b + 1
bug: value == 1
won: An `unsafe impl Sync` for this counter compiles, but safe code can now lose updates. With plain memory accesses this is a data race and therefore undefined behaviour.
```

## Guidelines

- Look for a safe alternative first. `split_at_mut`, `chunks_exact`, `Cell`, `OnceLock` and crates such as `bytemuck` cover many cases.
- Keep unsafe code in a small module with a safe interface.
- State the invariants of a type at its private fields.
- Run the tests with Miri (chapter 58).
- Do not use `unsafe` to satisfy the borrow checker. If two `&mut` overlap, the code is incorrect regardless of the keyword.

:::cpp
All C++ code has the permissions of an `unsafe` block, and additional ones. C++ has no counterpart to the declaration `unsafe fn`: whether a function has preconditions is stated in its documentation only. Contracts in C++26 describe conditions that can be tested at run time.
:::

:::rule
An unsafe block does not change the meaning of the code inside it. If a condition that is stated for an operation does not hold, the behaviour of the whole program is undefined, including the parts that were executed earlier.
:::

```rust exercise title="Make the interface sound"
/// A fixed-size stack. The first `len` elements of `items` are in use.
pub struct Stack {
    pub items: [u32; 4],
    pub len: usize,
}

impl Stack {
    pub fn new() -> Self {
        Stack { items: [0; 4], len: 0 }
    }

    /// Returns false if the stack is full.
    pub fn push(&mut self, value: u32) -> bool {
        unsafe { *self.items.get_unchecked_mut(self.len) = value };
        self.len += 1;
        true
    }

    /// Returns the top element, or None if the stack is empty.
    pub fn top(&self) -> Option<u32> {
        Some(unsafe { *self.items.get_unchecked(self.len - 1) })
    }

    pub fn len(&self) -> usize {
        self.len
    }
}
--- hint
Two functions need a check before the unchecked access. The fields must be private, because safe code could otherwise set `len` to any value.
--- solution
/// A fixed-size stack.
pub struct Stack {
    items: [u32; 4],
    /// Invariant: `len <= items.len()`.
    len: usize,
}

impl Stack {
    pub fn new() -> Self {
        Stack { items: [0; 4], len: 0 }
    }

    /// Returns false if the stack is full.
    pub fn push(&mut self, value: u32) -> bool {
        if self.len == self.items.len() {
            return false;
        }
        // SAFETY: `len` is less than the length of the array.
        unsafe { *self.items.get_unchecked_mut(self.len) = value };
        self.len += 1;
        true
    }

    /// Returns the top element, or None if the stack is empty.
    pub fn top(&self) -> Option<u32> {
        let i = self.len.checked_sub(1)?;
        // SAFETY: `i < len`, and `len <= items.len()` by the invariant.
        Some(unsafe { *self.items.get_unchecked(i) })
    }

    pub fn len(&self) -> usize {
        self.len
    }
}
--- tests
    #[test]
    fn has_limits() {
        let mut s = Stack::new();
        assert_eq!(s.top(), None);
        for n in 1..=4 {
            assert!(s.push(n));
        }
        assert!(!s.push(5));
        assert_eq!((s.top(), s.len()), (Some(4), 4));
    }
```

```quiz
Which checks does an `unsafe` block disable?
- The borrow checker
- All checks
+ None. It permits additional operations
> References inside the block are checked as usual.
When is a safe function sound?
- If it contains no unsafe block
+ If no safe caller can cause undefined behaviour through it
- If its tests pass
> The condition includes unusual and incorrect arguments.
What does `cfg_attr` do? (from chapter 50)
+ It applies an attribute if a condition holds
- It removes an attribute
- It defines a new condition
> A typical use is `derive` for an optional dependency.
```
