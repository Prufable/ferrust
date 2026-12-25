---
title: Iterators
lead: The iterator protocol, lazy adapters, consuming methods, and what the optimiser makes of them.
minutes: 25
sources:
- The Rust Programming Language, 13.2 to 13.4 <https://doc.rust-lang.org/book/ch13-02-iterators.html>
- std::iter <https://doc.rust-lang.org/std/iter/index.html>
- The Reference, Iterator loops <https://doc.rust-lang.org/reference/expressions/loop-expr.html#iterator-loops>
---
A C++ iterator is a generalised pointer, and a range is a pair of them. A Rust iterator is a single object with one required method:

```rust show
trait Iterator {
    type Item;
    fn next(&mut self) -> Option<Self::Item>;
    // More than 70 provided methods
}
```

`next` advances and returns the element in one step. There is no end iterator, so an iterator cannot be paired with the end of a different container or dereferenced past the end. The iterator borrows the container, which excludes iterator invalidation.

## The for loop

A `for` loop calls `IntoIterator::into_iter` and then `next` until it returns `None`. Collections provide three forms:

| Loop | Element type | Collection afterwards |
|---|---|---|
| `for x in &v` | `&T` | Unchanged |
| `for x in &mut v` | `&mut T` | Usable |
| `for x in v` | `T` | Consumed |

```rust predict fails=E0382
fn main() {
    let names = vec!["iron".to_string(), "oxide".to_string()];
    for name in names {
        println!("{name}");
    }
    println!("{} names", names.len());
}
```

## Adapters and consumers

**Adapters** take an iterator and return another one. They perform no work until elements are requested. **Consumers** request the elements and produce a result.

```rust
fn main() {
    let words = ["iron", "oxide", "rust", "ferrite", "ore"];

    let long: Vec<String> = words
        .iter()
        .filter(|w| w.len() > 3)
        .map(|w| w.to_uppercase())
        .collect();
    println!("{long:?}");

    let total: usize = words.iter().map(|w| w.len()).sum();
    let longest = words.iter().max_by_key(|w| w.len());
    println!("{total} {longest:?}");

    println!("{}", words.iter().any(|w| w.starts_with('o')));
    println!("{:?}", words.iter().position(|w| *w == "rust"));
}
```

An adapter that is never consumed has no effect. The compiler warns about it with `unused_must_use`.

```order title="Order the calls that `[1, 2].iter().map(f).filter(g).count()` performs"
`map` requests the first element from the slice
`f` is called with the first element
`g` is called with the first result
`map` requests the second element from the slice
`f` is called with the second element
`g` is called with the second result
`count` returns
```

Elements pass through the complete chain one at a time. No intermediate collection is created.

## Frequently used methods

| Purpose | Methods |
|---|---|
| Combine | `zip`, `chain`, `enumerate`, `flat_map`, `flatten` |
| Limit | `take`, `skip`, `take_while`, `skip_while`, `step_by` |
| Look ahead | `peekable`, and `windows` or `chunks` on slices |
| Reduce | `sum`, `product`, `fold`, `reduce`, `min_by`, `count` |
| Search | `find`, `find_map`, `position`, `any`, `all` |
| Collect | `collect`, `partition`, `unzip` |

`collect` can build any type that implements `FromIterator`, including `String`, `HashMap` and `Result`:

```rust
use std::collections::HashMap;

fn main() {
    let lengths: HashMap<&str, usize> = ["a", "bcd"].into_iter().map(|w| (w, w.len())).collect();
    println!("{:?}", lengths["bcd"]);

    // Stops at the first error.
    let good: Result<Vec<i32>, _> = "1 2 3".split(' ').map(str::parse::<i32>).collect();
    let bad: Result<Vec<i32>, _> = "1 x 3".split(' ').map(str::parse::<i32>).collect();
    println!("{good:?}\n{bad:?}");
}
```

## Writing an iterator

Implementing `next` provides all other methods.

```rust
struct Fibonacci {
    now: u64,
    next: u64,
}

impl Iterator for Fibonacci {
    type Item = u64;

    fn next(&mut self) -> Option<u64> {
        let value = self.now;
        let after = self.now.checked_add(self.next)?;
        self.now = self.next;
        self.next = after;
        Some(value)
    }
}

fn main() {
    let even: Vec<u64> = Fibonacci { now: 0, next: 1 }
        .filter(|n| n % 2 == 0)
        .take_while(|n| *n < 1000)
        .collect();
    println!("{even:?}");

    // For simple cases a closure is sufficient.
    let powers: Vec<u32> = std::iter::successors(Some(1u32), |n| n.checked_mul(10)).collect();
    println!("{powers:?}");
}
```

## Performance

After optimisation, a chain of adapters normally compiles to the same machine code as a manual loop. It can be faster than a loop with indices, because no bounds checks are required. There are two limitations:

- `chain` and `flatten` check in each step which part is active. `for_each` and `fold` can avoid this check for some adapters.
- Debug builds do not inline the calls, so iterator code is considerably slower there.

:::rule
After `next` has returned `None`, a further call may return anything, unless the iterator implements `FusedIterator` or is wrapped by `fuse()`. `size_hint` is only a hint: unsafe code must not rely on it, except through the unsafe trait `TrustedLen`.
:::

```rust exercise title="Analyse a log"
use std::collections::BTreeMap;

/// Lines have the form "LEVEL message". Counts the lines of each level.
/// Lines without a space are ignored.
pub fn count_levels(log: &str) -> BTreeMap<&str, usize> {
    todo!()
}

/// The differences between neighbouring values.
pub fn differences(values: &[i64]) -> Vec<i64> {
    todo!()
}
--- hint
`log.lines().filter_map(|l| l.split_once(' '))` yields pairs. For the second function use `values.windows(2)`.
--- solution
use std::collections::BTreeMap;

/// Lines have the form "LEVEL message". Counts the lines of each level.
/// Lines without a space are ignored.
pub fn count_levels(log: &str) -> BTreeMap<&str, usize> {
    log.lines().filter_map(|l| l.split_once(' ')).fold(BTreeMap::new(), |mut counts, (level, _)| {
        *counts.entry(level).or_default() += 1;
        counts
    })
}

/// The differences between neighbouring values.
pub fn differences(values: &[i64]) -> Vec<i64> {
    values.windows(2).map(|w| w[1] - w[0]).collect()
}
--- tests
    #[test]
    fn levels() {
        let log = "INFO started\nWARN low disk\nINFO done\nbroken";
        let counts = count_levels(log);
        assert_eq!(counts.into_iter().collect::<Vec<_>>(), [("INFO", 2), ("WARN", 1)]);
    }
    #[test]
    fn steps() {
        assert_eq!(differences(&[1, 4, 2]), [3, -2]);
        assert!(differences(&[1]).is_empty());
    }
```

```quiz
What does `v.iter().map(f);` do on its own?
- It calls `f` for every element
+ Nothing, and the compiler warns
- It modifies `v`
> Adapters are lazy. A consumer such as `collect` or `for_each` is required.
Which loop leaves a `Vec<String>` usable and allows its elements to be modified?
- `for s in v`
- `for s in &v`
+ `for s in &mut v`
> The loop borrows the vector mutably and yields `&mut String`.
Which closure trait does `Iterator::map` require? (from chapter 21)
+ `FnMut`
- `Fn`
- `FnOnce`
> The closure is called once per element, in sequence, so it may modify its captured state.
```
