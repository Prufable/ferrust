---
title: Text, Unicode and formatting
lead: Working with UTF-8 text, the formatting macros and their options, and strings for paths and other operating system data.
minutes: 15
sources:
- std::fmt <https://doc.rust-lang.org/std/fmt/index.html>
- std::string::String <https://doc.rust-lang.org/std/string/struct.String.html>
- std::ffi, Conversions <https://doc.rust-lang.org/std/ffi/index.html>
- Unicode Standard Annex 29 <https://www.unicode.org/reports/tr29/>
---
Chapter 13 introduced `String` and `&str`. This chapter covers the operations on them.

## Levels of text

```rust
fn main() {
    let text = "e\u{301}🇮🇳";
    println!("{text}");
    println!("{} bytes, {} chars", text.len(), text.chars().count());
    for (at, c) in text.char_indices() {
        println!("{at:>2}  U+{:04X}", c as u32);
    }
}
```

A reader sees two characters, but the text has four `char` values and eleven bytes. Text that looks identical can consist of different sequences: "é" can be one `char` or two. Comparing user input may therefore require normalisation, which the crate `unicode-normalization` provides. The standard library contains only the parts of Unicode that need little data, such as `to_uppercase` and `is_alphabetic`.

```rust
fn main() {
    println!("{} {}", "straße".to_uppercase(), "ΌΣΟΣ".to_lowercase());
    println!("{:?}", "  a, b ,c ".split(',').map(str::trim).collect::<Vec<_>>());
    println!("{:?}", "key = value = x".split_once(" = "));
    println!("{:?}", "v1.2.3".trim_start_matches('v').rsplit('.').next());
    println!("{}", "a-b_c".replace(['-', '_'], " "));
    println!("{}", "RUST".eq_ignore_ascii_case("rust"));
}
```

`to_uppercase` returns a new string, because its length can change.

## Formatting

`format!`, `print!`, `write!` and `panic!` use the same syntax. The format string is checked at compile time, and the arguments are passed by reference.

```rust
fn main() {
    let (name, share) = ("iron", 0.35084);
    println!("{name:<8}|{name:>8}|{name:^8}|{name:*^8}");
    println!("{share:.2} {share:8.3} {:.1}%", share * 100.0);
    println!("{:05} {:+} {:#x} {:#010b} {:e}", 42, 42, 255, 5, 1234.5);
    let (width, digits) = (10, 1);
    println!("[{share:>width$.digits$}]");
    println!("{:?} {:#?}", "tab\t", (1, "a"));
}
```

| Trait | Placeholder | Purpose |
|---|---|---|
| `Display` | `{}` | Output for users |
| `Debug` | `{:?}`, `{:#?}` | Output for developers, usually derived |
| `LowerHex`, `Binary`, `LowerExp` | `{:x}`, `{:b}`, `{:e}` | Number formats |

`Display` cannot be derived, because only the author of a type can decide how it should be presented. An implementation should respect the options of the caller. `f.pad` applies width and alignment to a string.

```rust
use std::fmt;

struct Money {
    paise: i64,
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let sign = if self.paise < 0 { "-" } else { "" };
        let n = self.paise.unsigned_abs();
        f.pad(&format!("{sign}₹{}.{:02}", n / 100, n % 100))
    }
}

fn main() {
    println!("[{}] [{:>10}]", Money { paise: 12_345 }, Money { paise: -50 });
}
```

`write!` appends to an existing buffer without an intermediate string, if `std::fmt::Write` is in scope.

:::cpp
`std::format` uses a similar syntax. The difference is in user-defined types: C++ requires a specialisation of `std::formatter`, and Rust an implementation of `Display`. `printf` is not checked by the language.
:::

## Bytes and invalid text

Data from files and networks may not be valid UTF-8.

```rust
fn main() {
    let good = [0x72, 0x75, 0x73, 0x74];
    let bad = [0x72, 0xff, 0x74];
    println!("{:?}", std::str::from_utf8(&good));
    println!("{:?}", std::str::from_utf8(&bad));
    println!("{}", String::from_utf8_lossy(&bad));
    println!("{:?} {}", b"raw", r"C:\new");
}
```

`from_utf8` checks the data and does not copy it. `from_utf8_lossy` replaces invalid sequences with U+FFFD and returns a `Cow<str>`: borrowed if the input was valid, and owned otherwise.

## Text of the operating system

| Type | Content |
|---|---|
| `OsString`, `&OsStr` | Text in the form of the platform, possibly not valid Unicode |
| `PathBuf`, `&Path` | A path, with methods such as `join` and `extension` |
| `CString`, `&CStr` | Zero-terminated bytes for C functions |

These types are separate because file names on Unix are arbitrary bytes, and on Windows arbitrary 16-bit values. Converting a path to `&str` returns an `Option`, because it can fail.

:::rule
A `char` is a Unicode scalar value: 0 to 0xD7FF or 0xE000 to 0x10FFFF. Any other bit pattern in a `char` is undefined behaviour. Slicing a `str` at a position that is not a character boundary panics; `is_char_boundary` and `get` allow a check.
:::

```rust exercise title="Shorten text safely"
/// Shortens `text` to at most `max` bytes without dividing a character.
pub fn truncate(text: &str, max: usize) -> &str {
    &text[..max]
}

/// Converts "some_snake_name" to "someSnakeName".
pub fn camel_case(name: &str) -> String {
    todo!()
}
--- hint
In `truncate`, decrease the end while `!text.is_char_boundary(end)`. In `camel_case`, remember whether the previous character was an underscore. `char::to_uppercase` returns an iterator, which `String::extend` accepts.
--- solution
/// Shortens `text` to at most `max` bytes without dividing a character.
pub fn truncate(text: &str, max: usize) -> &str {
    if text.len() <= max {
        return text;
    }
    let mut end = max;
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    &text[..end]
}

/// Converts "some_snake_name" to "someSnakeName".
pub fn camel_case(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut upper = false;
    for c in name.chars() {
        if c == '_' {
            upper = true;
        } else if upper {
            out.extend(c.to_uppercase());
            upper = false;
        } else {
            out.push(c);
        }
    }
    out
}
--- tests
    #[test]
    fn truncates_at_a_boundary() {
        assert_eq!(truncate("oxide", 3), "oxi");
        assert_eq!(truncate("oxide", 9), "oxide");
        assert_eq!(truncate("naïve", 3), "na");
        assert_eq!(truncate("é", 1), "");
    }
    #[test]
    fn converts_names() {
        assert_eq!(camel_case("some_snake_name"), "someSnakeName");
        assert_eq!(camel_case("été_à"), "étéÀ");
    }
```

```quiz
Which trait does `{:?}` use?
- `Display`
+ `Debug`
- `ToString`
> `Debug` is intended for developers and can be derived.
Why does `Path::to_str` return an `Option`?
+ A path need not be valid Unicode
- A path may be empty
- The file may not exist
> File names on Unix are arbitrary bytes.
Which pointer type breaks a reference cycle? (from chapter 27)
- `Rc`
+ `Weak`
- `Box`
> A weak pointer does not keep its target alive.
```
