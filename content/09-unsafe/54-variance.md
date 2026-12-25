---
title: Variance, PhantomData and the drop check
lead: How lifetimes in generic types relate to each other, and which information a type with raw pointers has to provide to the compiler.
minutes: 20
sources:
- The Rustonomicon, Subtyping and Variance <https://doc.rust-lang.org/nomicon/subtyping.html>
- The Rustonomicon, PhantomData <https://doc.rust-lang.org/nomicon/phantom-data.html>
- The Reference, Subtyping and Variance <https://doc.rust-lang.org/reference/subtyping.html>
- RFC 1238, Nonparametric dropck <https://rust-lang.github.io/rfcs/1238-nonparametric-dropck.html>
---
Rust has subtyping only for lifetimes. If `'long` outlives `'short`, then `&'long T` can be used where `&'short T` is expected. **Variance** describes whether this relation carries over to a type that contains the lifetime.

| Kind | Meaning | Example |
|---|---|---|
| Covariant | `F<'long>` can be used as `F<'short>` | `&'a T`, `Box<T>`, `Vec<T>` |
| Invariant | No conversion | `&mut T` in `T`, `Cell<T>`, `*mut T` |
| Contravariant | The reverse direction | Function parameters: `fn(T)` |

## Why mutable references are invariant

```rust fails=E0597
fn assign<'a>(target: &mut &'a str, value: &'a str) {
    *target = value;
}

fn main() {
    let mut text: &'static str = "static";
    {
        let local = String::from("local");
        assign(&mut text, &local);
    }
    println!("{text}");
}
```

If `&mut &'static str` could be converted to `&mut &'short str`, `assign` would store a short-lived reference in `text`, and the last line would read freed memory. The same argument applies to `Cell<T>` and `Mutex<T>`, because they permit writing through a shared reference.

The version below compiles. The literal is converted once, when `text` is created, to a reference with the shorter lifetime. This is permitted because `&'a T` is covariant.

```life title="A correct call of assign()"
local String 2 6
text &str 3 6
&local loan 4 5
---
fn main() {
    let local = String::from("local");
    let mut text = "static";
    assign(&mut text, &local);
    println!("{text}");
}

fn assign<'a>(target: &mut &'a str, value: &'a str) {
    *target = value;
}
---
2: `local` is declared first and therefore dropped last.
3: The literal has the type `&'static str`. It is converted to `&'a str`, where `'a` ends after the last use of `text`.
4: `target` has the type `&mut &'a str`. Its lifetime matches exactly, so invariance is not a problem.
5: `text` refers to `local`, which still exists.
```

:::cpp
C++ has comparable rules for `const`: `T**` does not convert to `const T**`, because a pointer to a constant object could otherwise be stored in a location for non-constant pointers.
:::

## Variance of your own types

The variance of a struct is derived from its fields. If one field is invariant in `'a`, the struct is as well. This is usually noticed only when a type contains a raw pointer:

- `*const T` and `NonNull<T>` are covariant.
- `*mut T` is invariant.

A collection that owns its elements should be covariant like `Vec<T>`, and therefore uses `NonNull<T>`. A type that permits writing through a shared reference must be invariant. If it uses `NonNull` internally, it must state this with `PhantomData<Cell<T>>`.

## PhantomData

Every type and lifetime parameter must be used in a field, because the compiler could otherwise not determine its variance.

```rust fails=E0392
struct Iter<'a, T> {
    current: *const T,
    end: *const T,
}

fn main() {
    let _ = size_of::<Iter<'static, u8>>();
}
```

`PhantomData<X>` is a zero-sized field that instructs the compiler to treat the type as if it contained an `X`.

| Field | Variance in T | Effect |
|---|---|---|
| `PhantomData<T>` | Covariant | Owns a `T` |
| `PhantomData<&'a T>` | Covariant | Borrows a `T` for `'a` |
| `PhantomData<&'a mut T>` | Invariant | Borrows a `T` exclusively |
| `PhantomData<fn(T) -> T>` | Invariant | Neither owns nor borrows; always `Send` and `Sync` |
| `PhantomData<*const T>` | Covariant | Not `Send` and not `Sync` |

```rust
use std::marker::PhantomData;

/// Iterates over a slice. Two pointers represent the remaining range.
struct Iter<'a, T> {
    current: *const T,
    end: *const T,
    _borrow: PhantomData<&'a T>,
}

impl<'a, T> Iter<'a, T> {
    fn new(data: &'a [T]) -> Self {
        assert!(size_of::<T>() != 0, "zero-sized types need a counter instead");
        let range = data.as_ptr_range();
        Iter { current: range.start, end: range.end, _borrow: PhantomData }
    }
}

impl<'a, T> Iterator for Iter<'a, T> {
    type Item = &'a T;
    fn next(&mut self) -> Option<&'a T> {
        if self.current == self.end {
            return None;
        }
        // SAFETY: `current` is before `end`, and the slice is borrowed for 'a.
        unsafe {
            let item = &*self.current;
            self.current = self.current.add(1);
            Some(item)
        }
    }
}

fn main() {
    let data = vec![1, 2, 3];
    println!("{:?}", Iter::new(&data).map(|n| n * 2).collect::<Vec<_>>());
}
```

Without the lifetime in `PhantomData`, the iterator could outlive the vector.

Another use is **typed identifiers**: `struct Id<T> { raw: u32, _type: PhantomData<fn() -> T> }` distinguishes `Id<User>` from `Id<Order>` at compile time without additional memory.

## The drop check

If a generic type implements `Drop`, the compiler assumes that the destructor accesses all generic data. References inside it must therefore be valid when it is dropped.

```rust predict fails=E0597
struct Inspector<'a>(&'a str);

impl Drop for Inspector<'_> {
    fn drop(&mut self) {
        println!("last seen: {}", self.0);
    }
}

fn main() {
    let inspector;
    let text = String::from("temporary");
    inspector = Inspector(&text);
}
```

Variables are dropped in reverse order of declaration, so `text` is dropped before `inspector`. Without the `Drop` implementation, the program compiles. `Vec<&str>` is accepted in this situation although it implements `Drop`, because the standard library uses the unstable attribute `may_dangle`: it promises that the destructor does not access the elements beyond dropping them.

:::rule
A type parameter is covariant if it appears only in covariant positions, contravariant if it appears only in contravariant positions, and invariant if it appears in both or in an invariant position. Associated types and trait objects such as `dyn Trait<T>` are invariant in `T`.
:::

```rust exercise title="Typed identifiers"
use std::marker::PhantomData;

/// An index into an `Arena<T>`. Identifiers for different element types
/// must be different types. `Id<T>` must be Copy and Send for every T.
pub struct Id<T> {
    index: usize,
    // Complete this.
    _type: PhantomData<T>,
}

pub struct Arena<T> {
    items: Vec<T>,
}

impl<T> Arena<T> {
    pub fn new() -> Self {
        Arena { items: Vec::new() }
    }
    pub fn add(&mut self, item: T) -> Id<T> {
        todo!()
    }
    pub fn get(&self, id: Id<T>) -> &T {
        todo!()
    }
}
--- hint
Use `PhantomData<fn() -> T>`, which is `Send` for every `T`. `#[derive(Clone, Copy)]` would add the bound `T: Copy`, so implement both traits manually.
--- solution
use std::marker::PhantomData;

/// An index into an `Arena<T>`. Identifiers for different element types
/// are different types. `Id<T>` is Copy and Send for every T.
pub struct Id<T> {
    index: usize,
    _type: PhantomData<fn() -> T>,
}

impl<T> Clone for Id<T> {
    fn clone(&self) -> Self {
        *self
    }
}
impl<T> Copy for Id<T> {}

pub struct Arena<T> {
    items: Vec<T>,
}

impl<T> Arena<T> {
    pub fn new() -> Self {
        Arena { items: Vec::new() }
    }
    pub fn add(&mut self, item: T) -> Id<T> {
        self.items.push(item);
        Id { index: self.items.len() - 1, _type: PhantomData }
    }
    pub fn get(&self, id: Id<T>) -> &T {
        &self.items[id.index]
    }
}
--- tests
    use std::rc::Rc;
    fn is_send_and_copy<T: Send + Copy>(_: T) {}

    #[test]
    fn identifies_items() {
        let mut arena = Arena::new();
        let a = arena.add(String::from("a"));
        let b = arena.add(String::from("b"));
        assert_eq!((arena.get(a).as_str(), arena.get(b).as_str()), ("a", "b"));
        assert_eq!(arena.get(a), "a");
    }
    #[test]
    fn has_no_bounds() {
        let mut arena = Arena::new();
        let id = arena.add(Rc::new(1));
        is_send_and_copy(id);
        assert_eq!(size_of::<Id<Rc<i32>>>(), size_of::<usize>());
    }
```

```quiz
Why is `&mut T` invariant in `T`?
+ A value with a shorter lifetime could otherwise be stored through it
- It cannot be copied
- For performance reasons
> Shared references do not have this problem, because they do not permit writing.
What does `PhantomData<&'a T>` express?
- The type owns a `T`
+ The type behaves as if it contained a reference `&'a T`
- The type is unused
> The compiler derives lifetimes, variance and auto traits from it.
Which type represents memory that may not contain a valid value? (from chapter 53)
- `Option<T>`
- `ManuallyDrop<T>`
+ `MaybeUninit<T>`
> `ManuallyDrop` contains a valid value and only prevents its destructor from running.
```
