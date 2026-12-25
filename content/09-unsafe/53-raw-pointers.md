---
title: Raw pointers, provenance and uninitialised memory
lead: Working with `*const T` and `*mut T`, why a pointer is more than an address, and handling memory that contains no valid value yet.
minutes: 25
sources:
- std::ptr, Safety and Provenance <https://doc.rust-lang.org/std/ptr/index.html>
- std::mem::MaybeUninit <https://doc.rust-lang.org/std/mem/union.MaybeUninit.html>
- RFC 3559, Rust has provenance <https://rust-lang.github.io/rfcs/3559-rust-has-provenance.html>
- Ralf Jung, Pointers Are Complicated <https://www.ralfj.de/blog/2018/07/24/pointers-and-bytes.html>
---
| | `&T`, `&mut T` | `*const T`, `*mut T` | `NonNull<T>` |
|---|---|---|---|
| May be null | No | Yes | No |
| May dangle | No | Yes | Yes |
| Aliasing rules | Yes | None of its own | None of its own |
| Lifetime | Checked | None | None |
| `Send`, `Sync` | Depends on `T` | No | No |

Raw pointers are created with `&raw const x` and `&raw mut x`, by converting a reference, with `Box::into_raw`, or by an allocation. Unlike `&mut x as *mut _`, the operator `&raw` does not create a reference in between. This matters if the memory is uninitialised or not aligned.

## Operations

```rust
fn main() {
    let mut data = [10, 20, 30, 40];
    let p = data.as_mut_ptr();
    // SAFETY: all offsets are within the array, which is not accessed otherwise.
    unsafe {
        *p.add(1) += 1;
        p.add(3).write(99);
        std::ptr::swap(p, p.add(2));
        println!("{} {}", p.read(), p.add(1).read());
    }
    println!("{data:?}");
}
```

| Function | Meaning |
|---|---|
| `p.add(n)`, `p.sub(n)` | Pointer arithmetic in elements. The result must stay within the allocation |
| `p.read()` | Copies the value out, without regard to ownership |
| `p.write(v)` | Overwrites the memory without dropping the old value |
| `ptr::copy`, `copy_nonoverlapping` | `memmove` and `memcpy`, with source first |
| `p.drop_in_place()` | Calls the destructor without freeing the memory |

`*p = v` drops the previous value, and `p.write(v)` does not. For uninitialised memory, only `write` is correct.

`p.read()` creates a second copy of a value that is not `Copy`. Afterwards there are two owners, and one of them must not be dropped:

```rust
use std::mem::ManuallyDrop;

fn main() {
    let original = ManuallyDrop::new(String::from("iron"));
    // SAFETY: `original` is not used or dropped again.
    let moved = unsafe { std::ptr::read(&*original) };
    println!("{moved}");
}
```

## Provenance

A pointer consists of an address and its **provenance**: the allocation it was derived from and the permission to access it. Provenance exists only in the abstract machine and requires no memory, but the optimiser relies on it.

```rust show title="Undefined behaviour, although the address is correct"
let a = [1, 2];
let b = [3, 4];
let end_of_a = a.as_ptr().wrapping_add(2);
if end_of_a == b.as_ptr() {
    // The addresses are equal, but `end_of_a` has no permission to access `b`.
    unsafe { println!("{}", *end_of_a) };
}
```

C and C++ have the same concept, although their standards describe it incompletely. The Rust documentation defines it explicitly and provides functions to work with addresses without losing the provenance:

```rust
fn main() {
    let value = Box::into_raw(Box::new(7u64));
    // The lowest three bits of the address are zero because of the alignment.
    let tagged = value.map_addr(|a| a | 1);
    println!("tag {}", tagged.addr() & 1);

    let original = tagged.map_addr(|a| a & !7);
    // SAFETY: `original` has the address and provenance of the box.
    println!("value {}", unsafe { *Box::from_raw(original) });
}
```

`addr()` returns the address only. Converting an integer back into a pointer with `as` uses **exposed provenance**, which is less precisely defined and not fully supported by Miri. Use `with_addr` or `map_addr` instead.

## Uninitialised memory

Reading uninitialised memory is undefined behaviour, even for an integer. `MaybeUninit<T>` has the layout of `T` but makes no claim about its content.

```rust
use std::mem::MaybeUninit;

fn squares<const N: usize>() -> [u32; N] {
    let mut out = [const { MaybeUninit::<u32>::uninit() }; N];
    for (i, slot) in out.iter_mut().enumerate() {
        slot.write((i * i) as u32);
    }
    // SAFETY: the loop has initialised all N elements.
    out.map(|slot| unsafe { slot.assume_init() })
}

fn main() {
    println!("{:?}", squares::<6>());
}
```

- `MaybeUninit` never drops its content. If a panic occurs during initialisation, elements that have been written are leaked, which is safe.
- `mem::uninitialized` is deprecated, because it creates an invalid value immediately.
- `mem::zeroed` is correct only if all bytes zero form a valid value. This is not the case for references.

The safe function `std::array::from_fn` provides the same result as this example.

## NonNull

`NonNull<T>` is a raw pointer that is never null. It provides a niche for `Option` and is covariant in `T` (chapter 54). It is the usual choice for the fields of data structures.

:::rule
Accessing memory through a pointer requires that the pointer is not null, is aligned, has provenance for the whole range, and that the memory is still allocated. For accesses of size zero, any non-null aligned pointer is sufficient. A reference must additionally point to a valid value and comply with the aliasing rules for as long as it is in use.
:::

```rust exercise title="A fixed-capacity vector"
use std::mem::MaybeUninit;

/// Stores up to N elements without an allocation.
pub struct ArrayVec<T, const N: usize> {
    items: [MaybeUninit<T>; N],
    /// Invariant: the first `len` elements are initialised, and `len <= N`.
    len: usize,
}

impl<T, const N: usize> ArrayVec<T, N> {
    pub fn new() -> Self {
        ArrayVec { items: [const { MaybeUninit::uninit() }; N], len: 0 }
    }

    /// Returns the value as an error if there is no space.
    pub fn push(&mut self, value: T) -> Result<(), T> {
        todo!()
    }

    pub fn pop(&mut self) -> Option<T> {
        todo!()
    }

    pub fn as_slice(&self) -> &[T] {
        todo!()
    }
}

// Also required: a destructor for the remaining elements.
--- hint
`pop` reduces `len` first and then calls `assume_init_read` on that element. For `as_slice`, use `std::slice::from_raw_parts(self.items.as_ptr().cast::<T>(), self.len)`. The destructor can call `pop` until it returns `None`.
--- solution
use std::mem::MaybeUninit;

/// Stores up to N elements without an allocation.
pub struct ArrayVec<T, const N: usize> {
    items: [MaybeUninit<T>; N],
    /// Invariant: the first `len` elements are initialised, and `len <= N`.
    len: usize,
}

impl<T, const N: usize> ArrayVec<T, N> {
    pub fn new() -> Self {
        ArrayVec { items: [const { MaybeUninit::uninit() }; N], len: 0 }
    }

    /// Returns the value as an error if there is no space.
    pub fn push(&mut self, value: T) -> Result<(), T> {
        if self.len == N {
            return Err(value);
        }
        self.items[self.len].write(value);
        self.len += 1;
        Ok(())
    }

    pub fn pop(&mut self) -> Option<T> {
        self.len = self.len.checked_sub(1)?;
        // SAFETY: the element was initialised, and `len` no longer includes it,
        // so it is not read again.
        Some(unsafe { self.items[self.len].assume_init_read() })
    }

    pub fn as_slice(&self) -> &[T] {
        // SAFETY: `MaybeUninit<T>` has the layout of `T`, and the first `len`
        // elements are initialised.
        unsafe { std::slice::from_raw_parts(self.items.as_ptr().cast::<T>(), self.len) }
    }
}

impl<T, const N: usize> Drop for ArrayVec<T, N> {
    fn drop(&mut self) {
        while self.pop().is_some() {}
    }
}
--- tests
    use std::rc::Rc;
    #[test]
    fn stores_values() {
        let mut v = ArrayVec::<String, 2>::new();
        assert!(v.push("a".into()).is_ok());
        assert!(v.push("b".into()).is_ok());
        assert_eq!(v.push("c".into()), Err("c".into()));
        assert_eq!(v.as_slice(), ["a", "b"]);
        assert_eq!(v.pop().as_deref(), Some("b"));
        assert_eq!(v.as_slice(), ["a"]);
    }
    #[test]
    fn drops_each_value_once() {
        let r = Rc::new(());
        let mut v = ArrayVec::<Rc<()>, 4>::new();
        for _ in 0..3 {
            v.push(Rc::clone(&r)).unwrap();
        }
        drop(v.pop());
        assert_eq!(Rc::strong_count(&r), 3);
        drop(v);
        assert_eq!(Rc::strong_count(&r), 1);
    }
```

```quiz
What is the provenance of a pointer?
- Its address
+ The allocation it is derived from and its permission to access it
- The function that created it
> Two pointers with equal addresses can have different provenance.
What is the difference between `*p = v` and `p.write(v)`?
+ `write` does not drop the previous value
- `write` checks the alignment
- There is none
> For uninitialised memory, dropping the previous content is undefined behaviour.
What does `#[repr(transparent)]` guarantee? (from chapter 52)
- That the fields are public
+ The same layout as the single field that has a size
- That there is no padding
> It is used for wrapper types in FFI.
```
