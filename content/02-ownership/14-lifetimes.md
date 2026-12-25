---
title: Lifetimes
lead: Lifetime parameters describe how the references in a signature relate to each other. They are checked at compile time and have no run-time effect.
minutes: 25
sources:
- The Rust Programming Language, 10.3 <https://doc.rust-lang.org/book/ch10-03-lifetime-syntax.html>
- The Reference, Lifetime elision <https://doc.rust-lang.org/reference/lifetime-elision.html>
- The Rustonomicon, Lifetimes <https://doc.rust-lang.org/nomicon/lifetimes.html>
- Grossman et al., Region-Based Memory Management in Cyclone, PLDI 2002 <https://www.cs.umd.edu/projects/cyclone/papers/cyclone-regions.pdf>
---
Consider a C++ function that returns a reference to one of its arguments.

```cpp title="C++"
const std::string& longer(const std::string& a, const std::string& b) {
    return a.size() >= b.size() ? a : b;
}
const std::string& r = longer(name, "default");  // may dangle
```

Whether `r` is valid depends on the lifetimes of both arguments. The signature does not express this. In Rust it must:

```rust predict fails=E0106
fn longer(a: &str, b: &str) -> &str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    println!("{}", longer("iron", "oxide"));
}
```

The compiler checks each function using only the signatures of the functions it calls. It therefore needs to know from the signature which argument the result borrows from.

## Lifetime parameters

```rust
fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let name = String::from("ferrust");
    let result;
    {
        let other = String::from("iron");
        result = longer(&name, &other).len();
    }
    println!("{result}");
}
```

`'a` is a generic parameter, like `T`. The signature states: there is a lifetime `'a` during which both arguments are valid, and the result is valid for that long. At each call the compiler chooses `'a` as the overlap of the two borrows.

A lifetime annotation does not extend the life of a value. It describes a relationship, and the compiler rejects callers that violate it:

```rust fails=E0597
fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let name = String::from("iron");
    let result;
    {
        let other = String::from("oxide");
        result = longer(&name, &other);
    }
    println!("{result}");
}
```

If the result can only come from one argument, the signature should say so. The other argument then needs no lifetime.

```rust
fn trim_prefix<'a>(text: &'a str, prefix: &str) -> &'a str {
    text.strip_prefix(prefix).unwrap_or(text)
}

fn main() {
    let text = String::from("v1.2");
    let version = {
        let prefix = String::from("v");
        trim_prefix(&text, &prefix)
    };
    println!("{version}");
}
```

## Lifetime elision

Most functions need no annotations, because the compiler applies three fixed rules to references without one:

1. Each reference parameter receives its own lifetime.
2. If there is exactly one input lifetime, it is assigned to all output references.
3. If one of the parameters is `&self` or `&mut self`, its lifetime is assigned to all output references.

| Written | Meaning |
|---|---|
| `fn first(s: &str) -> &str` | `fn first<'a>(s: &'a str) -> &'a str` |
| `fn get(&self, key: &str) -> &V` | `fn get<'a, 'b>(&'a self, key: &'b str) -> &'a V` |
| `fn longer(a: &str, b: &str) -> &str` | Error: no rule applies |

These rules do not infer anything from the function body. If the third rule gives the wrong result, the lifetimes must be written explicitly.

## References in structs

A struct that contains a reference has a lifetime parameter. A value of that type cannot outlive the data it refers to.

```rust
struct Parser<'a> {
    rest: &'a str,
}

impl<'a> Parser<'a> {
    fn new(text: &'a str) -> Self {
        Parser { rest: text }
    }

    /// The word borrows from the text, not from the parser.
    fn next_word(&mut self) -> Option<&'a str> {
        let text = self.rest.trim_start();
        if text.is_empty() {
            return None;
        }
        let end = text.find(' ').unwrap_or(text.len());
        self.rest = &text[end..];
        Some(&text[..end])
    }
}

fn main() {
    let text = String::from("let x = 1");
    let mut parser = Parser::new(&text);
    let first = parser.next_word();
    let second = parser.next_word();
    println!("{first:?} {second:?}");
}
```

The return type `Option<&'a str>` is important. If it were `Option<&str>`, elision would tie the word to the borrow of `self`, and `first` could not be used after the second call. Remove `'a` from the return type and run the program to see the error.

Structs with references suit short-lived values such as parsers, iterators and views. Data that is stored for a long time should usually own its contents.

## The 'static lifetime

`'static` lasts until the end of the program. String literals have the type `&'static str`.

As a bound, `T: 'static` has a different meaning: `T` contains no borrowed data with a shorter lifetime. Owned types such as `String` satisfy it. It does not mean that the value lives until the program ends. `std::thread::spawn` requires this bound, because the new thread may outlive the function that created it.

:::rule
`'a: 'b` means that `'a` outlives `'b`. A reference with a longer lifetime can be used where a shorter one is expected. Lifetimes are erased after type checking: they have no representation at run time, and they never influence the generated code.
:::

:::deep
The idea of tracking memory regions in types comes from earlier research. The paper on Cyclone, a safe dialect of C, introduced region annotations on pointers, region subtyping and default annotations for function signatures. These correspond closely to lifetimes, outlives bounds and elision.
:::

```rust exercise title="Annotate the signatures"
/// The part of `line` before `separator`, or all of it.
pub fn before(line: &str, separator: &str) -> &str {
    line.split(separator).next().unwrap_or(line)
}

/// Keeps the longest text it has seen.
pub struct Longest {
    text: &str,
}

impl Longest {
    pub fn new() -> Self {
        Longest { text: "" }
    }
    pub fn see(&mut self, text: &str) {
        if text.len() > self.text.len() {
            self.text = text;
        }
    }
    pub fn get(&self) -> &str {
        self.text
    }
}
--- hint
The result of `before` borrows only from `line`. `Longest` needs a parameter `'a`. The text given to `see`, and the text returned by `get`, both have that lifetime.
--- solution
/// The part of `line` before `separator`, or all of it.
pub fn before<'a>(line: &'a str, separator: &str) -> &'a str {
    line.split(separator).next().unwrap_or(line)
}

/// Keeps the longest text it has seen.
pub struct Longest<'a> {
    text: &'a str,
}

impl<'a> Longest<'a> {
    pub fn new() -> Self {
        Longest { text: "" }
    }
    pub fn see(&mut self, text: &'a str) {
        if text.len() > self.text.len() {
            self.text = text;
        }
    }
    pub fn get(&self) -> &'a str {
        self.text
    }
}
--- tests
    #[test]
    fn separator_may_be_short_lived() {
        let line = String::from("key=value");
        let key = {
            let separator = String::from("=");
            before(&line, &separator)
        };
        assert_eq!(key, "key");
    }
    #[test]
    fn result_outlives_the_struct() {
        let text = String::from("oxide iron");
        let best = {
            let mut longest = Longest::new();
            for word in text.split(' ') {
                longest.see(word);
            }
            longest.get()
        };
        assert_eq!(best, "oxide");
    }
```

```quiz
What does a lifetime annotation do at run time?
- It extends the life of the value
- It inserts a check
+ Nothing
> Lifetimes describe relationships for the compiler and are erased before code generation.
In `fn get(&self, key: &str) -> &V`, from which argument does the result borrow?
+ `self`
- `key`
- Both
> The third elision rule assigns the lifetime of `self` to the output.
Which of these types satisfies `T: 'static`?
- `&'a str` for a local `'a`
+ `String`
- `Parser<'a>`
> The bound requires that no short-lived borrow is contained in the type. An owned type contains none.
```
