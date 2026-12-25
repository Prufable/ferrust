---
title: How the borrow checker works
lead: The analysis behind borrowing errors - control flow, loans, reborrows and two-phase borrows - and the correct programs it still rejects.
minutes: 25
sources:
- RFC 2094, Non-lexical lifetimes <https://rust-lang.github.io/rfcs/2094-nll.html>
- RFC 2025, Two-phase borrows <https://rust-lang.github.io/rfcs/2025-nested-method-calls.html>
- rustc development guide, MIR borrow check <https://rustc-dev-guide.rust-lang.org/borrow_check.html>
- Weiss et al., Oxide, The Essence of Rust, 2019 <https://arxiv.org/abs/1903.00982>
---
The borrow checker does not analyse source text. It works on the **mid-level intermediate representation** (MIR), in which a function is a graph of simple statements. Knowing the terms it uses makes its errors easier to interpret.

## Loans

Every `&` or `&mut` expression creates a **loan**: a record of which place was borrowed, and how. A loan is **live** as long as a reference derived from it may still be used later. An error is reported when a statement accesses a place in a way that conflicts with a live loan.

| Live loan | Conflicting access |
|---|---|
| Shared | Writing, moving, `&mut`, dropping |
| Mutable | Any access, including reading |

Liveness is calculated along the control-flow graph. This is called **non-lexical lifetimes** (NLL), because a borrow can end before the end of its block and can differ between branches.

```life
map own 3 12
found shared 4 5
---
use std::collections::HashMap;
fn main() {
    let mut map = HashMap::from([("a", 1)]);
    if let Some(found) = map.get("a") {
        println!("found {found}");
    } else {
        map.insert("a", 0);
    }

    map.insert("b", 2);
    println!("{}", map.len());
}
---
4: `get` creates a shared loan of `map`. `found` keeps it live.
5: The last use of `found`. The loan ends on this branch.
7: On this branch `found` does not exist, so the loan is not live and `map` can be modified.
10: No loan is live here.
```

## Reborrowing

A `&mut T` is not `Copy`, yet it can be passed to a function several times:

```rust
fn push_two(v: &mut Vec<i32>) {
    push_one(v);
    push_one(v);
}

fn push_one(v: &mut Vec<i32>) {
    v.push(1);
}

fn main() {
    let mut v = Vec::new();
    push_two(&mut v);
    println!("{v:?}");
}
```

The compiler does not move `v` into the first call. It inserts `&mut *v`, a new mutable borrow of the value behind `v`, called a **reborrow**. The original reference cannot be used while the reborrow is live, and becomes usable again afterwards.

Implicit reborrowing takes place where the expected type is known to be a mutable reference. In a generic function the parameter type is `T`, so the reference is moved:

```rust predict fails=E0382
fn consume<T>(_value: T) {}

fn main() {
    let mut n = 1;
    let r = &mut n;
    consume(r);
    *r += 1;
}
```

Writing `consume(&mut *r)` makes the reborrow explicit and resolves the error.

## Two-phase borrows

In the expression `v.push(v.len())`, the receiver `&mut v` is evaluated before the argument `v.len()`. A strict interpretation would reject it. The compiler treats automatic mutable borrows of a method receiver as **two-phase borrows**: the loan is first *reserved*, which still permits reads, and is *activated* when the call begins.

```rust predict
fn main() {
    let mut v = vec![10, 20];
    v.push(v.len());
    println!("{v:?}");
}
```

This applies to method receivers, compound assignment operators and explicit autoref, but not to a `&mut` that you write yourself.

## Correct programs that are rejected

The analysis is conservative: some valid programs are rejected. Two cases are common.

**A borrow that is returned on only one path.** The following function is sound, but the current stable checker assumes that the loan lasts for the whole function, because it may be returned.

```rust fails=E0499
use std::collections::HashMap;

fn get_or_insert<'m>(map: &'m mut HashMap<u32, String>, key: u32) -> &'m mut String {
    if let Some(value) = map.get_mut(&key) {
        return value;
    }
    map.insert(key, String::new());
    map.get_mut(&key).unwrap()
}

fn main() {
    let mut map = HashMap::new();
    get_or_insert(&mut map, 1).push('x');
    println!("{map:?}");
}
```

This is known as *problem case 3* in the NLL design. **Polonius**, a more precise analysis that tracks loans per control-flow point, accepts it. Until it is stable, use an interface that performs a single lookup, such as `map.entry(key).or_default()`.

**A method that borrows the complete struct.** Signatures are not refined by looking at the body, as shown in chapter 12. Solutions are covered in chapter 16.

:::rule
At each point in the control-flow graph, a loan is in scope if a region that contains the loan is live at that point. An access to a place is an error if a conflicting loan of the same place, one of its prefixes or one of its extensions is in scope. `Drop` counts as a use for types whose destructor may access the reference.
:::

:::deep
*Oxide* gives a formal account of the checker on a language close to surface Rust. It represents lifetimes as sets of loans, which it calls provenances. This is also the basis of Polonius.
:::

```rust exercise title="Use a single lookup"
use std::collections::HashMap;

/// Counts how often each word occurs, and returns the count of `word` after adding it.
pub fn count<'m>(counts: &'m mut HashMap<String, u32>, word: &str) -> &'m mut u32 {
    if let Some(n) = counts.get_mut(word) {
        *n += 1;
        return n;
    }
    counts.insert(word.to_string(), 1);
    counts.get_mut(word).unwrap()
}
--- hint
`counts.entry(word.to_string()).or_insert(0)` returns a `&mut u32`.
--- solution
use std::collections::HashMap;

/// Counts how often each word occurs, and returns the count of `word` after adding it.
pub fn count<'m>(counts: &'m mut HashMap<String, u32>, word: &str) -> &'m mut u32 {
    let n = counts.entry(word.to_string()).or_insert(0);
    *n += 1;
    n
}
--- tests
    #[test]
    fn counts_words() {
        let mut counts = HashMap::new();
        assert_eq!(*count(&mut counts, "a"), 1);
        assert_eq!(*count(&mut counts, "a"), 2);
        assert_eq!(*count(&mut counts, "b"), 1);
        assert_eq!(counts.len(), 2);
    }
```

```quiz
When does a borrow end under non-lexical lifetimes?
- At the end of the enclosing block
+ After the last possible use of a reference derived from it
- When the function returns
> Liveness is calculated separately for each path through the function.
What does the compiler insert when a `&mut T` variable is passed to a function that expects `&mut T`?
- A clone
- A move
+ A reborrow, `&mut *r`
> This is why the variable can be used again after the call.
What does the third elision rule state? (from chapter 14)
+ Output references receive the lifetime of `self`
- Output references are `'static`
- Every output needs an annotation
> It applies to methods that take `&self` or `&mut self`.
```
