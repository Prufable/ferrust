---
title: Memory layout
lead: Size, alignment, field order, niches, zero-sized types, and the `repr` attributes that make a layout predictable.
minutes: 20
sources:
- The Reference, Type layout <https://doc.rust-lang.org/reference/type-layout.html>
- The Rustonomicon, Data Representation <https://doc.rust-lang.org/nomicon/data.html>
- Unsafe Code Guidelines <https://rust-lang.github.io/unsafe-code-guidelines/>
---
Each sized type has a **size** and an **alignment**. The address of a value is a multiple of its alignment, and the size is a multiple of the alignment as well.

## Field order

C++ stores members in the order of their declaration. Rust does not specify the order and reorders fields to reduce padding.

```rust
struct Default1 {
    a: u8,
    b: u32,
    c: u8,
}

#[repr(C)]
struct Declared {
    a: u8,
    b: u32,
    c: u8,
}

fn main() {
    println!("Rust: {}  C: {}", size_of::<Default1>(), size_of::<Declared>());
    println!("alignment {}", align_of::<Default1>());
}
```

```memory title="The same fields in two layouts"
> `#[repr(C)]`: the fields are stored in the order of declaration. Six of the twelve bytes are padding.
bytes: [a] [~pad] [~pad] [~pad] [b] [b] [b] [b] [c] [~pad] [~pad] [~pad]
===
> Default layout: the compiler places the largest field first. The struct has eight bytes.
bytes: [b] [b] [b] [b] [a] [c] [~pad] [~pad]
```

The default layout is not only unspecified but may also differ between two types with identical fields, for example `Wrapper<u32>` and `Wrapper<i32>`. Unsafe code must not make assumptions about it.

## repr

| Attribute | Effect |
|---|---|
| `#[repr(C)]` | Layout of a C struct, for FFI and defined file formats |
| `#[repr(transparent)]` | Same layout and ABI as the single field that is not zero-sized |
| `#[repr(u8)]`, `#[repr(i32)]`, ... | Type of the discriminant of an enum |
| `#[repr(align(64))]` | Increase the alignment, for example to a cache line |
| `#[repr(packed)]` | Remove padding. References to unaligned fields are not permitted |

```rust fails=E0793
#[repr(C, packed)]
struct Header {
    kind: u8,
    length: u32,
}

fn main() {
    let h = Header { kind: 1, length: 9 };
    println!("{} {}", h.kind, size_of::<Header>());
    let r = &h.length;
    println!("{r}");
}
```

A field of a packed struct can be copied, as in `let n = h.length;`, but it cannot be borrowed, because a reference must be aligned.

## Niches

If a type has bit patterns that are not valid values, an enum can use them for its other variants. Such a pattern is called a **niche**.

```rust native="The output was recorded on a 64-bit computer. The compiler in this page uses 32-bit pointers."
use std::num::NonZeroU32;

enum Status {
    Ready(bool),
    Waiting,
    Failed,
}

fn main() {
    println!("&u8 {}, Option<&u8> {}", size_of::<&u8>(), size_of::<Option<&u8>>());
    println!("u32 {}, Option<u32> {}", size_of::<u32>(), size_of::<Option<u32>>());
    println!("Option<NonZeroU32> {}", size_of::<Option<NonZeroU32>>());
    println!("Option<char> {}", size_of::<Option<char>>());
    println!("Status {}", size_of::<Status>());
}
```

For references, `Box`, `NonNull`, function pointers and the `NonZero` types, this optimisation is guaranteed: `Option<&T>` has the size of a pointer, and `None` is the null pointer. This makes such types suitable for FFI. For other types it is an implementation detail. A `bool` uses the values 0 and 1, so `Status` stores its other variants as 2 and 3.

## Zero-sized types

A type without data has the size zero. `()`, empty structs, `PhantomData<T>`, `[T; 0]` and most function items are examples. In C++ an empty class has at least one byte, except as a base class or with `[[no_unique_address]]`.

```rust
struct Marker;

fn main() {
    let v = vec![Marker; 1_000_000];
    println!("{} elements, {} bytes", v.len(), size_of_val(v.as_slice()));
}

impl Clone for Marker {
    fn clone(&self) -> Self {
        Marker
    }
}
```

`HashSet<T>` is implemented as `HashMap<T, ()>`, and the value requires no memory. Unsafe code must treat this case separately: allocating zero bytes with `alloc` is undefined behaviour.

## Reinterpreting memory

`std::mem::transmute` interprets the bytes of a value as a different type of the same size. It is rarely necessary, because safe alternatives exist for most uses.

| Purpose | Use |
|---|---|
| Bits of a float | `f32::to_bits`, `from_bits` |
| Bytes of an integer | `to_ne_bytes`, `from_be_bytes` |
| Integer to enum | `match`, or a derive macro |
| Slices of plain data | The crates `bytemuck` and `zerocopy` |

:::cpp
Rust has no strict aliasing rule based on types. Reading memory through a pointer to a different type is permitted if the pointer is aligned and the bytes are valid for that type. In C++, `memcpy` or `std::bit_cast` is required.
:::

:::rule
Two types have a compatible layout only if this is guaranteed: through `repr(C)`, `repr(transparent)`, or documented guarantees such as those for `[T; N]`, `&T` and `*const T`, or `u32` and `i32`. The bytes used as padding are uninitialised and must not be read as integers.
:::

```rust exercise title="A binary header"
/// The header of a file format. All numbers are stored in big-endian order:
/// magic (4 bytes, "FERR"), version (u16), flags (u8), one unused byte, length (u32).
#[derive(Debug, PartialEq, Clone, Copy)]
pub struct Header {
    pub version: u16,
    pub flags: u8,
    pub length: u32,
}

impl Header {
    pub const SIZE: usize = 12;

    /// Returns None if the data is too short or the magic number is incorrect.
    pub fn read(data: &[u8]) -> Option<Header> {
        todo!()
    }

    pub fn write(&self) -> [u8; Self::SIZE] {
        todo!()
    }
}
--- hint
No unsafe code is needed. `data.first_chunk::<12>()?` gives an array, and `u32::from_be_bytes([b[8], b[9], b[10], b[11]])` reads a number.
--- solution
/// The header of a file format. All numbers are stored in big-endian order:
/// magic (4 bytes, "FERR"), version (u16), flags (u8), one unused byte, length (u32).
#[derive(Debug, PartialEq, Clone, Copy)]
pub struct Header {
    pub version: u16,
    pub flags: u8,
    pub length: u32,
}

impl Header {
    pub const SIZE: usize = 12;

    /// Returns None if the data is too short or the magic number is incorrect.
    pub fn read(data: &[u8]) -> Option<Header> {
        let &[b'F', b'E', b'R', b'R', v0, v1, flags, _, l0, l1, l2, l3] = data.first_chunk::<{ Self::SIZE }>()? else {
            return None;
        };
        Some(Header {
            version: u16::from_be_bytes([v0, v1]),
            flags,
            length: u32::from_be_bytes([l0, l1, l2, l3]),
        })
    }

    pub fn write(&self) -> [u8; Self::SIZE] {
        let mut out = [0; Self::SIZE];
        out[..4].copy_from_slice(b"FERR");
        out[4..6].copy_from_slice(&self.version.to_be_bytes());
        out[6] = self.flags;
        out[8..].copy_from_slice(&self.length.to_be_bytes());
        out
    }
}
--- tests
    #[test]
    fn reads_and_writes() {
        let h = Header { version: 2, flags: 5, length: 258 };
        assert_eq!(h.write(), *b"FERR\0\x02\x05\0\0\0\x01\x02");
        assert_eq!(Header::read(&h.write()), Some(h));
    }
    #[test]
    fn rejects_invalid_data() {
        assert_eq!(Header::read(b"FERR"), None);
        assert_eq!(Header::read(b"FARR\0\x02\x05\0\0\0\x01\x02"), None);
    }
```

```quiz
Why does the default struct layout differ from the declaration order?
- To simplify debugging
+ To reduce padding
- To hide private fields
> Use `#[repr(C)]` if the order matters.
How is `None` represented in `Option<Box<T>>`?
- By an additional byte
+ By a null pointer
- By a pointer to a static value
> `Box` is never null, so the null pointer is available as a niche.
Which comment should precede an unsafe block? (from chapter 51)
- `// TODO: remove unsafe`
+ `// SAFETY:` with the reason why all conditions hold
- `# Safety` with the conditions
> The section `# Safety` belongs in the documentation of unsafe functions.
```
