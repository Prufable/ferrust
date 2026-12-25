---
title: Interoperability with C and C++
lead: Calling C from Rust and Rust from C, ownership across the boundary, strings, callbacks and tools for C++.
minutes: 25
sources:
- The Rustonomicon, Foreign Function Interface <https://doc.rust-lang.org/nomicon/ffi.html>
- The Reference, External blocks <https://doc.rust-lang.org/reference/items/external-blocks.html>
- bindgen user guide <https://rust-lang.github.io/rust-bindgen/>
- cxx <https://cxx.rs/>
---
Rust uses the C ABI to communicate with other languages. Structs that cross the boundary use `#[repr(C)]`, functions use `extern "C"`.

## Calling C

```rust
use std::ffi::{CStr, CString, c_char, c_int};

unsafe extern "C" {
    // `safe` declares that every call is correct, for all arguments.
    safe fn abs(n: c_int) -> c_int;
    fn strlen(s: *const c_char) -> usize;
}

fn length(text: &CStr) -> usize {
    // SAFETY: a CStr points to a valid string that ends with a zero byte.
    unsafe { strlen(text.as_ptr()) }
}

fn main() {
    println!("{} {}", abs(-5), length(c"oxide"));

    let owned = CString::new("created at run time").unwrap();
    println!("{}", length(&owned));
}
```

The compiler cannot verify the declarations. If a signature differs from the C function, each call is undefined behaviour. For this reason, the block itself is marked `unsafe extern` in edition 2024. The tool `bindgen` generates declarations from header files.

## Types

| C | Rust |
|---|---|
| `int`, `long`, `char` | `c_int`, `c_long`, `c_char` |
| `size_t` | `usize` |
| `int32_t` | `i32` |
| `const T*`, `T*` | `*const T`, `*mut T` |
| Pointer that may be null | `Option<&T>`, `Option<NonNull<T>>` |
| `void (*)(int)` | `Option<extern "C" fn(c_int)>` |
| `struct` | `#[repr(C)] struct` |
| `enum` | Integer constants, or `#[repr(C)] enum` if the values are trusted |

An unknown value in a Rust enum is undefined behaviour. If C code can return other values, declare an integer and convert it with `match`.

## Strings

`&str` has a length and no terminating zero byte. `CString` owns a C string, `CStr` borrows one, and `c"text"` is a literal.

```rust show title="A frequent error"
let p = CString::new("text").unwrap().as_ptr(); // The CString is dropped here.
unsafe { strlen(p) };                             // `p` is dangling.
```

The compiler reports this with the lint `dangling_pointers_from_temporaries`. Assign the `CString` to a variable first.

## Calling Rust from C

```rust
use std::ffi::c_int;
use std::panic::catch_unwind;

pub struct Counter {
    total: i64,
}

#[unsafe(no_mangle)]
pub extern "C" fn counter_new() -> *mut Counter {
    Box::into_raw(Box::new(Counter { total: 0 }))
}

/// # Safety
/// `counter` must come from `counter_new` and must not have been freed.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn counter_add(counter: *mut Counter, n: c_int) -> i64 {
    // SAFETY: guaranteed by the caller, except for null.
    let Some(counter) = (unsafe { counter.as_mut() }) else { return -1 };
    catch_unwind(std::panic::AssertUnwindSafe(|| {
        counter.total += i64::from(n);
        counter.total
    }))
    .unwrap_or(-1)
}

/// # Safety
/// As for `counter_add`. The pointer must not be used afterwards.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn counter_free(counter: *mut Counter) {
    if !counter.is_null() {
        // SAFETY: the pointer was created by Box::into_raw.
        drop(unsafe { Box::from_raw(counter) });
    }
}

fn main() {
    // Used here in the same way as from C.
    let c = counter_new();
    unsafe {
        counter_add(c, 40);
        println!("{}", counter_add(c, 2));
        println!("{}", counter_add(std::ptr::null_mut(), 1));
        counter_free(c);
    }
}
```

- `#[unsafe(no_mangle)]` keeps the name of the function. It is unsafe, because two functions with the same name would conflict.
- The crate type is `cdylib` for a shared library and `staticlib` for a static one. `cbindgen` generates the header file.
- A panic must not leave an `extern "C"` function. The program is aborted in this case. Use `catch_unwind` to return an error code, or `extern "C-unwind"` if the caller supports unwinding.

## Ownership across the boundary

```order title="Order the life of an object that is passed to C"
Rust creates the object with `Box::new`
`Box::into_raw` returns a pointer, and Rust no longer frees the object
C stores the pointer and passes it to Rust functions
C calls the function of the library that frees the object
`Box::from_raw` restores the box, which is dropped
```

Memory must be freed by the allocator that created it. A pointer from `Box::into_raw` must not be passed to `free`, and a pointer from `malloc` must not be passed to `Box::from_raw`. For each side that allocates, provide a function that frees.

In the opposite direction, wrap a C object in a struct whose `Drop` implementation calls the C function to free it.

## Callbacks

C interfaces usually accept a function pointer and a `void*` for user data. A closure can be passed through this pointer.

```rust
use std::ffi::{c_int, c_void};

// Represents a C library: calls `f` for each number less than `n`.
unsafe extern "C" fn for_each(n: c_int, f: extern "C" fn(c_int, *mut c_void), data: *mut c_void) {
    for i in 0..n {
        f(i, data);
    }
}

fn each<F: FnMut(i32)>(n: i32, mut f: F) {
    extern "C" fn call<F: FnMut(i32)>(i: c_int, data: *mut c_void) {
        // SAFETY: `data` points to the closure `f` of type F, see below.
        let f = unsafe { &mut *data.cast::<F>() };
        f(i);
    }
    // SAFETY: `for_each` calls `call::<F>` only while `f` exists.
    unsafe { for_each(n, call::<F>, (&raw mut f).cast()) };
}

fn main() {
    let mut sum = 0;
    each(5, |i| sum += i);
    println!("{sum}");
}
```

`call::<F>` is instantiated for each closure type and restores the type from the untyped pointer.

## C++

C++ has no stable ABI, and templates, overloads and exceptions cannot be represented in C. There are three approaches:

| Approach | Suitable for |
|---|---|
| A C interface around the C++ code | Small, stable interfaces |
| `cxx` | Interfaces defined in one place, with safe types for `unique_ptr`, `string` and `vector` on both sides |
| `autocxx`, `bindgen` | Existing large C++ headers |

```rust show title="With cxx"
#[cxx::bridge]
mod ffi {
    extern "Rust" {
        fn checksum(data: &[u8]) -> u32;
    }
    unsafe extern "C++" {
        include!("store.h");
        type Store;
        fn open(path: &str) -> Result<UniquePtr<Store>>;
        fn count(self: &Store) -> usize;
    }
}
```

`cxx` generates code for both languages and checks the signatures at compile time. A C++ exception becomes an `Err`.

:::rule
A Rust reference passed to foreign code is subject to the aliasing rules: C must not modify memory behind `&T`, and must not access memory behind `&mut T` in another way during the call. If this cannot be guaranteed, pass a raw pointer. Types without `repr(C)` or `repr(transparent)` must be passed only as opaque pointers.
:::

```rust exercise title="Wrap a C interface"
use std::ffi::c_int;

/// Represents a C library for a list of integers.
pub mod c {
    use std::ffi::c_int;
    use std::sync::atomic::{AtomicI32, Ordering::Relaxed};
    pub static LIVE: AtomicI32 = AtomicI32::new(0);

    #[repr(C)]
    pub struct List(Vec<c_int>);

    /// Creates a list. Returns null if `capacity` is negative.
    pub extern "C" fn list_new(capacity: c_int) -> *mut List {
        let Ok(n) = usize::try_from(capacity) else { return std::ptr::null_mut() };
        LIVE.fetch_add(1, Relaxed);
        Box::into_raw(Box::new(List(Vec::with_capacity(n))))
    }
    /// Returns 0 on success, or -1 if the list is full.
    pub unsafe extern "C" fn list_push(list: *mut List, value: c_int) -> c_int {
        let v = unsafe { &mut (*list).0 };
        if v.len() == v.capacity() {
            return -1;
        }
        v.push(value);
        0
    }
    /// Stores the number of elements in `len` and returns the data.
    pub unsafe extern "C" fn list_data(list: *const List, len: *mut usize) -> *const c_int {
        let v = unsafe { &(*list).0 };
        unsafe { *len = v.len() };
        v.as_ptr()
    }
    pub unsafe extern "C" fn list_free(list: *mut List) {
        LIVE.fetch_sub(1, Relaxed);
        drop(unsafe { Box::from_raw(list) });
    }
}

/// A safe wrapper. It must free the list exactly once.
pub struct List {
    raw: *mut c::List,
}

impl List {
    pub fn new(capacity: i32) -> Option<List> {
        todo!()
    }
    /// Returns false if the list is full.
    pub fn push(&mut self, value: c_int) -> bool {
        todo!()
    }
    pub fn as_slice(&self) -> &[c_int] {
        todo!()
    }
}
--- hint
Store `NonNull<c::List>`, which you obtain with `NonNull::new(ptr)?`. In `as_slice`, pass `&raw mut len` and build the slice with `slice::from_raw_parts`. Implement `Drop` with `list_free`.
--- solution
use std::ffi::c_int;
use std::ptr::NonNull;

/// Represents a C library for a list of integers.
pub mod c {
    use std::ffi::c_int;
    use std::sync::atomic::{AtomicI32, Ordering::Relaxed};
    pub static LIVE: AtomicI32 = AtomicI32::new(0);

    #[repr(C)]
    pub struct List(Vec<c_int>);

    /// Creates a list. Returns null if `capacity` is negative.
    pub extern "C" fn list_new(capacity: c_int) -> *mut List {
        let Ok(n) = usize::try_from(capacity) else { return std::ptr::null_mut() };
        LIVE.fetch_add(1, Relaxed);
        Box::into_raw(Box::new(List(Vec::with_capacity(n))))
    }
    /// Returns 0 on success, or -1 if the list is full.
    pub unsafe extern "C" fn list_push(list: *mut List, value: c_int) -> c_int {
        let v = unsafe { &mut (*list).0 };
        if v.len() == v.capacity() {
            return -1;
        }
        v.push(value);
        0
    }
    /// Stores the number of elements in `len` and returns the data.
    pub unsafe extern "C" fn list_data(list: *const List, len: *mut usize) -> *const c_int {
        let v = unsafe { &(*list).0 };
        unsafe { *len = v.len() };
        v.as_ptr()
    }
    pub unsafe extern "C" fn list_free(list: *mut List) {
        LIVE.fetch_sub(1, Relaxed);
        drop(unsafe { Box::from_raw(list) });
    }
}

/// A safe wrapper that owns the C list.
pub struct List {
    /// Invariant: created by `list_new` and not yet freed.
    raw: NonNull<c::List>,
}

impl List {
    pub fn new(capacity: i32) -> Option<List> {
        Some(List { raw: NonNull::new(c::list_new(capacity))? })
    }
    /// Returns false if the list is full.
    pub fn push(&mut self, value: c_int) -> bool {
        // SAFETY: `raw` is valid, and `&mut self` gives exclusive access.
        unsafe { c::list_push(self.raw.as_ptr(), value) == 0 }
    }
    pub fn as_slice(&self) -> &[c_int] {
        let mut len = 0;
        // SAFETY: `raw` is valid. The data stays unchanged while `self` is borrowed.
        unsafe {
            let data = c::list_data(self.raw.as_ptr(), &raw mut len);
            std::slice::from_raw_parts(data, len)
        }
    }
}

impl Drop for List {
    fn drop(&mut self) {
        // SAFETY: `raw` is valid and is not used afterwards.
        unsafe { c::list_free(self.raw.as_ptr()) }
    }
}
--- tests
    #[test]
    fn wraps_the_library() {
        assert!(List::new(-1).is_none());
        {
            let mut list = List::new(2).unwrap();
            assert!(list.push(3) && list.push(4));
            assert!(!list.push(5));
            assert_eq!(list.as_slice(), [3, 4]);
            assert_eq!(c::LIVE.load(std::sync::atomic::Ordering::Relaxed), 1);
        }
        assert_eq!(c::LIVE.load(std::sync::atomic::Ordering::Relaxed), 0);
    }
```

```quiz
What happens if a panic reaches the end of an `extern "C"` function?
- It becomes a C++ exception
+ The program is aborted
- It is ignored
> Use `catch_unwind` to convert it into an error code.
How is memory from `Box::into_raw` freed?
- With `free`
+ With `Box::from_raw`
- Automatically at the end of the scope
> C code must call a function of the Rust library for this purpose.
What should `retain` do so that a panic in the closure is harmless? (from chapter 55)
- Catch the panic
+ Set the length to 0 while it works
- Clone all elements first
> The destructor then drops no elements that were already moved or dropped.
```
