---
title: Slices, str and String
lead: A slice borrows part of a sequence as a pointer and a length. `&str` is a slice of UTF-8 text, and `String` is its owner.
minutes: 20
sources:
- The Rust Programming Language, 4.3 and 8.2 <https://doc.rust-lang.org/book/ch04-03-slices.html>
- The Reference, Slice types and Textual types <https://doc.rust-lang.org/reference/types/slice.html>
- std::str <https://doc.rust-lang.org/std/primitive.str.html>
---
`std::span` and `std::string_view` avoid copies, but they do not keep their data alive.

```cpp title="C++"
std::string_view name = std::string("ferrust") + ".dev";
std::cout << name;   // the string has already been destroyed
```

Rust slices have the same representation, a pointer and a length, and they are references. The compiler applies the rules of chapter 12 to them.

```rust predict fails=E0716
fn main() {
    let name: &str = (String::from("ferrust") + ".dev").as_str();
    println!("{name}");
}
```

## Slices of arrays and vectors

`&[T]` refers to a sequence of `T` values owned by an array, a `Vec` or another container. A range selects a part of it.

```rust native="The output was recorded on a 64-bit computer. The compiler in this page uses 32-bit pointers."
fn sum(values: &[i32]) -> i32 {
    values.iter().sum()
}

fn main() {
    let array = [1, 2, 3, 4];
    let vector = vec![10, 20, 30];

    println!("{} {}", sum(&array), sum(&vector));
    println!("{} {}", sum(&array[1..3]), sum(&vector[..2]));
    println!("{:?}", &array[2..]);
    println!("{} bytes", size_of::<&[i32]>());
}
```

A function that only reads a sequence should take `&[T]` and not `&Vec<T>`. The slice accepts more argument types and avoids one level of indirection.

```memory title="A slice of a vector"
> `v` owns three elements on the heap.
v: -> A | len 3 | cap 4
[A] 10 | 20 | 30 | unused
===
> `&v[1..3]` is a pointer to the second element and a length. Nothing is copied.
v: -> A | len 3 | cap 4
+part: -> A + 1 | len 2
[A] 10 | 20 | 30 | unused
```

Indexing is checked at run time. An index or range outside the slice causes a panic. `get` returns an `Option` instead.

```rust panics
fn main() {
    let v = vec![10, 20, 30];
    println!("{:?} {:?}", v.get(1), v.get(7));
    println!("{}", v[7]);
}
```

:::cpp
`operator[]` on `std::vector` is unchecked, and `at()` is checked. In Rust the default is checked. The optimiser removes many checks, in particular when iterators are used instead of indices.
:::

## Strings

| Type | Content | C++ equivalent |
|---|---|---|
| `String` | Owned, growable UTF-8 text on the heap | `std::string` |
| `&str` | Borrowed UTF-8 text | `std::string_view` |
| `&'static str` | Text that is part of the program, such as a literal | `const char*` to a literal |

Both types are guaranteed to contain valid UTF-8. A character takes one to four bytes, so indexing by position is not supported.

```rust predict fails=E0277
fn main() {
    let word = String::from("नमस्ते");
    let first = word[0];
    println!("{first}");
}
```

The question "what is the first element?" has several answers, and each one has its own method:

```rust
fn main() {
    let word = "नमस्ते";
    println!("{} bytes", word.len());
    println!("{} chars", word.chars().count());
    println!("{:?}", word.chars().next());
    println!("{:?}", &word[0..3]);
    println!("{:?}", word.bytes().take(3).collect::<Vec<u8>>());
}
```

Ranges are measured in bytes. A range that divides a character causes a panic. A `char` is a Unicode scalar value, which is not always what a reader perceives as one character: here the vowel sign is a separate `char`. Splitting text into perceived characters requires a crate such as `unicode-segmentation`.

## Function parameters

Take `&str` to read text, and `String` to store it. A `&String` converts to `&str` automatically.

```rust
fn initials(name: &str) -> String {
    name.split_whitespace().filter_map(|w| w.chars().next()).collect()
}

fn main() {
    let owned = String::from("Grace Brewster Hopper");
    println!("{} {}", initials(&owned), initials("Ada Lovelace"));
}
```

This conversion is called **deref coercion**. `String` implements `Deref<Target = str>`, and `Vec<T>` implements `Deref<Target = [T]>`. All methods of `str` and slices are therefore available on the owning types.

## Building strings

```rust
fn main() {
    let mut s = String::with_capacity(32);
    s.push_str("iron");
    s.push(' ');
    s += "oxide";
    let line = format!("{s}, {} bytes", s.len());
    println!("{line}");

    let words = ["a", "b", "c"].join("-");
    println!("{words}");
}
```

`a + b` consumes `a` and appends to its buffer. `format!` allocates a new string and leaves its arguments unchanged.

:::rule
`[T]` and `str` are **dynamically sized types**: their size is not known at compile time. They can only be used behind a pointer such as `&`, `&mut`, `Box` or `Rc`, which then stores the length as well. Creating a `str` that is not valid UTF-8 breaks a library invariant and may lead to undefined behaviour in later calls.
:::

```rust exercise title="First word"
/// The text before the first space, or all of it if there is no space.
/// Must not allocate.
pub fn first_word(text: &str) -> &str {
    todo!()
}

/// Whether the text reads the same in both directions. Compares characters.
pub fn is_palindrome(text: &str) -> bool {
    todo!()
}
--- hint
`text.find(' ')` returns the byte position as an `Option<usize>`. `chars()` can be reversed with `rev()`, and iterators can be compared with `eq`.
--- solution
/// The text before the first space, or all of it if there is no space.
/// Must not allocate.
pub fn first_word(text: &str) -> &str {
    match text.find(' ') {
        Some(at) => &text[..at],
        None => text,
    }
}

/// Whether the text reads the same in both directions. Compares characters.
pub fn is_palindrome(text: &str) -> bool {
    text.chars().eq(text.chars().rev())
}
--- tests
    #[test]
    fn words() {
        assert_eq!(first_word("hello world"), "hello");
        assert_eq!(first_word("hello"), "hello");
        assert_eq!(first_word(""), "");
        assert_eq!(first_word("été chaud"), "été");
    }
    #[test]
    fn palindromes() {
        assert!(is_palindrome("été"));
        assert!(!is_palindrome("rust"));
    }
```

```quiz
What does `"é".len()` return?
- 1
+ 2
- 4
> `len` counts bytes, and é takes two bytes in UTF-8.
Which parameter type suits a function that reads a list of numbers?
- `&Vec<i32>`
+ `&[i32]`
- `Vec<i32>`
> A slice accepts arrays, vectors and parts of both.
Why does `v.push(4)` conflict with an existing reference to `v[0]`? (from chapter 12)
+ `push` needs a mutable borrow while a shared borrow is in use
- `push` takes ownership of `v`
- Elements cannot be borrowed
> `push` may reallocate the buffer, which would invalidate the reference.
```
