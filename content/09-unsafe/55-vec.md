---
title: Implementing Vec
lead: A growable array with allocation, iteration and correct behaviour in the event of a panic.
minutes: 35
sources:
- The Rustonomicon, Implementing Vec <https://doc.rust-lang.org/nomicon/vec/vec.html>
- std::alloc <https://doc.rust-lang.org/std/alloc/index.html>
- The Rustonomicon, Exception Safety <https://doc.rust-lang.org/nomicon/exception-safety.html>
---
This chapter combines layout, raw pointers, uninitialised memory and variance in one type. The result corresponds to the core of `std::vec::Vec`.

## The structure

```rust show
pub struct MyVec<T> {
    ptr: NonNull<T>,
    cap: usize,
    len: usize,
    _owns: PhantomData<T>,
}
```

The invariants are:

1. `ptr` refers to an allocation for `cap` elements, or is dangling but aligned if `cap` is 0.
2. The first `len` elements are initialised, and `len <= cap`.
3. No other pointer is used to access the allocation.

The third invariant justifies `unsafe impl<T: Send> Send` and the corresponding implementation of `Sync`.

```memory title="Growth when the capacity is exhausted"
> The vector is full: `len` equals `cap`.
stack: ptr -> heap | len 2 | cap 2
heap: [A] [B]
===
> `push` allocates twice the capacity. `realloc` can often extend the allocation in place.
stack: ptr -> heap | len 2 | cap 2
~heap: [A] [B]
+new: [A] [B] [ ] [ ]
===
> The new element is written to the free position, and `len` is increased afterwards.
stack: ptr -> new | len +3 | cap +4
new: [A] [B] [+C] [ ]
```

Doubling the capacity results in amortised constant time for `push`.

## The implementation

```rust
use std::alloc::{self, Layout};
use std::marker::PhantomData;
use std::ops::{Deref, DerefMut};
use std::ptr::{self, NonNull};

pub struct MyVec<T> {
    ptr: NonNull<T>,
    cap: usize,
    len: usize,
    _owns: PhantomData<T>,
}

// SAFETY: MyVec has exclusive access to its allocation, like Vec.
unsafe impl<T: Send> Send for MyVec<T> {}
unsafe impl<T: Sync> Sync for MyVec<T> {}

impl<T> MyVec<T> {
    pub const fn new() -> Self {
        // Zero-sized types never need an allocation.
        let cap = if size_of::<T>() == 0 { usize::MAX } else { 0 };
        MyVec { ptr: NonNull::dangling(), cap, len: 0, _owns: PhantomData }
    }

    fn grow(&mut self) {
        assert!(size_of::<T>() != 0, "capacity overflow");
        let new_cap = if self.cap == 0 { 4 } else { self.cap * 2 };
        // Fails if the size exceeds isize::MAX bytes.
        let new_layout = Layout::array::<T>(new_cap).expect("capacity overflow");
        let raw = if self.cap == 0 {
            // SAFETY: the size of the layout is not zero.
            unsafe { alloc::alloc(new_layout) }
        } else {
            let old_layout = Layout::array::<T>(self.cap).unwrap();
            // SAFETY: `ptr` was allocated with `old_layout`.
            unsafe { alloc::realloc(self.ptr.as_ptr().cast(), old_layout, new_layout.size()) }
        };
        self.ptr = NonNull::new(raw.cast()).unwrap_or_else(|| alloc::handle_alloc_error(new_layout));
        self.cap = new_cap;
    }

    pub fn push(&mut self, value: T) {
        if self.len == self.cap {
            self.grow();
        }
        // SAFETY: `len < cap`, so the position is allocated. `write` does not
        // drop the uninitialised content.
        unsafe { self.ptr.add(self.len).write(value) };
        self.len += 1;
    }

    pub fn pop(&mut self) -> Option<T> {
        self.len = self.len.checked_sub(1)?;
        // SAFETY: the element was initialised and is no longer included in `len`.
        Some(unsafe { self.ptr.add(self.len).read() })
    }

    pub fn insert(&mut self, index: usize, value: T) {
        assert!(index <= self.len, "index {index} out of bounds");
        if self.len == self.cap {
            self.grow();
        }
        // SAFETY: the range [index, len] is within the allocation.
        unsafe {
            let p = self.ptr.add(index);
            p.copy_to(p.add(1), self.len - index);
            p.write(value);
        }
        self.len += 1;
    }
}

impl<T> Drop for MyVec<T> {
    fn drop(&mut self) {
        // SAFETY: the slice contains exactly the initialised elements.
        unsafe { ptr::drop_in_place(&raw mut **self) };
        if self.cap != 0 && size_of::<T>() != 0 {
            // SAFETY: the allocation was created with this layout.
            unsafe { alloc::dealloc(self.ptr.as_ptr().cast(), Layout::array::<T>(self.cap).unwrap()) };
        }
    }
}

impl<T> Deref for MyVec<T> {
    type Target = [T];
    fn deref(&self) -> &[T] {
        // SAFETY: the first `len` elements are initialised.
        unsafe { std::slice::from_raw_parts(self.ptr.as_ptr(), self.len) }
    }
}

impl<T> DerefMut for MyVec<T> {
    fn deref_mut(&mut self) -> &mut [T] {
        // SAFETY: as above, and `&mut self` guarantees exclusive access.
        unsafe { std::slice::from_raw_parts_mut(self.ptr.as_ptr(), self.len) }
    }
}

fn main() {
    let mut v = MyVec::new();
    for word in ["oxide", "iron", "steel"] {
        v.push(word.to_string());
    }
    v.insert(1, "zinc".to_string());
    v.sort();
    println!("{:?}", &v[..]);
    println!("{:?}", v.pop());

    let mut units = MyVec::new();
    for _ in 0..1000 {
        units.push(());
    }
    println!("{} {}", units.len(), units.cap == usize::MAX);
}
```

Through `Deref` to a slice, all slice methods such as `sort`, `iter` and indexing are available.

## Panic safety

Every call of code supplied by the user, such as `Clone`, `Drop` or a closure, can panic. The invariants must hold at that point, because the destructor of the vector runs during unwinding.

```rust show title="An incorrect implementation of retain()"
pub fn retain(&mut self, mut keep: impl FnMut(&T) -> bool) {
    let mut kept = 0;
    for i in 0..self.len {
        unsafe {
            let p = self.ptr.add(i);
            if keep(p.as_ref()) {          // A panic here ...
                self.ptr.add(kept).write(p.read()); // ... after an element was duplicated here
                kept += 1;
            } else {
                p.drop_in_place();         // ... or dropped here
            }
        }
    }
    self.len = kept;
}
```

If `keep` panics, `len` still includes elements that have been dropped or duplicated. The destructor drops them again.

The usual solution is to set `len` to 0 at the beginning and restore it at the end. If a panic occurs, the remaining elements are leaked, which is safe. This is called **leak amplification**. The standard library uses a guard whose destructor restores a correct state without leaks.

:::cpp
`std::vector` has to decide at compile time whether it can move elements during reallocation: if the move constructor may throw, it copies them (`std::move_if_noexcept`). In Rust, moving copies bytes and cannot fail. `realloc` can therefore be used for all types.
:::

:::rule
`alloc` must not be called with a layout of size zero. `dealloc` and `realloc` require the same layout that was used for the allocation. An allocation must not exceed `isize::MAX` bytes, because pointer offsets are signed.
:::

```rust exercise title="Leave the vector valid after an error"
/// Keeps the elements for which `keep` returns Ok(true), in their order.
/// If `keep` returns an error, stops and returns it. The vector then contains
/// the elements kept so far, followed by all elements not yet checked.
///
/// This version leaves the vector invalid after an error.
pub fn try_retain<T, E>(v: &mut Vec<T>, mut keep: impl FnMut(&T) -> Result<bool, E>) -> Result<(), E> {
    let len = v.len();
    let p = v.as_mut_ptr();
    let mut kept = 0;
    for i in 0..len {
        unsafe {
            if keep(&*p.add(i))? {
                p.add(kept).write(p.add(i).read());
                kept += 1;
            } else {
                p.add(i).drop_in_place();
            }
        }
    }
    unsafe { v.set_len(kept) };
    Ok(())
}
--- hint
Call `v.set_len(0)` before the loop, so that a panic in `keep` is harmless as well. After an error at position `i`, move the remaining `len - i` elements to position `kept` with `ptr::copy`, and set the length to `kept + len - i`.
--- solution
use std::ptr;

/// Keeps the elements for which `keep` returns Ok(true), in their order.
/// If `keep` returns an error, stops and returns it. The vector then contains
/// the elements kept so far, followed by all elements not yet checked.
/// If `keep` panics, the elements are leaked.
pub fn try_retain<T, E>(v: &mut Vec<T>, mut keep: impl FnMut(&T) -> Result<bool, E>) -> Result<(), E> {
    let len = v.len();
    // SAFETY: 0 is always a valid length. The function owns the elements now.
    unsafe { v.set_len(0) };
    let p = v.as_mut_ptr();
    let mut kept = 0;
    let mut result = Ok(());
    let mut i = 0;
    while i < len {
        // SAFETY: `kept <= i < len`, and element `i` has not been moved or dropped.
        match keep(unsafe { &*p.add(i) }) {
            // SAFETY: as above. The element is moved once, and its old place is not read again.
            Ok(true) => unsafe {
                p.add(kept).write(p.add(i).read());
                kept += 1;
            },
            // SAFETY: as above. The element is dropped once.
            Ok(false) => unsafe { p.add(i).drop_in_place() },
            Err(e) => {
                result = Err(e);
                break;
            }
        }
        i += 1;
    }
    // SAFETY: the elements from `i` on are initialised, and both ranges are in the allocation.
    // Afterwards, the first `kept + len - i` elements are initialised.
    unsafe {
        ptr::copy(p.add(i), p.add(kept), len - i);
        v.set_len(kept + len - i);
    }
    result
}
--- tests
    #[test]
    fn keeps_matching_elements() {
        let mut v: Vec<String> = (1..=6).map(|n| n.to_string()).collect();
        assert_eq!(try_retain(&mut v, |s| Ok::<_, ()>(s != "2" && s != "5")), Ok(()));
        assert_eq!(v, ["1", "3", "4", "6"]);
    }
    #[test]
    fn stays_valid_after_an_error() {
        let mut v = vec![1, 2, 3, 4, 5];
        let result = try_retain(&mut v, |&n| if n == 4 { Err("stop") } else { Ok(n % 2 == 1) });
        assert_eq!(result, Err("stop"));
        assert_eq!(v, [1, 3, 4, 5]);
    }
```

```quiz
Why is `len` increased only after the element has been written?
- For performance
+ `len` must never include uninitialised elements
- The compiler requires this order
> The invariant has to hold whenever other code can observe the vector, including during unwinding.
How does the vector handle zero-sized types?
- It allocates one byte per element
+ It never allocates and uses a dangling, aligned pointer
- They are not permitted
> `alloc` with size zero is undefined behaviour.
Why does the vector use `NonNull<T>` and not `*mut T`? (from chapter 54)
- `*mut T` cannot be null
+ `NonNull<T>` is covariant and provides a niche
- `NonNull<T>` implements `Send`
> `MyVec<&'static str>` can therefore be used as `MyVec<&'a str>`.
```
