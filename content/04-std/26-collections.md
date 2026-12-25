---
title: Collections
lead: `Vec`, `VecDeque`, `HashMap`, `BTreeMap` and the set types - their representation, their costs, and the entry API.
minutes: 20
sources:
- std::collections <https://doc.rust-lang.org/std/collections/index.html>
- The Rust Programming Language, 8 <https://doc.rust-lang.org/book/ch08-00-common-collections.html>
- std::vec::Vec, Guarantees <https://doc.rust-lang.org/std/vec/struct.Vec.html#guarantees>
---
| Collection | C++ equivalent | Representation |
|---|---|---|
| `Vec<T>` | `std::vector` | Contiguous buffer |
| `VecDeque<T>` | `std::deque` | Ring buffer in one allocation |
| `HashMap<K, V>` | `std::unordered_map` | Open addressing with SIMD lookup |
| `BTreeMap<K, V>` | `std::map` | B-tree with several keys per node |
| `HashSet<T>`, `BTreeSet<T>` | `std::unordered_set`, `std::set` | The maps without values |
| `BinaryHeap<T>` | `std::priority_queue` | Binary heap in a `Vec` |

`std::unordered_map` guarantees stable addresses for its elements, which requires a separate allocation for each of them. Rust's `HashMap` gives no such guarantee and does not need one, because no reference to an element can exist while the map is modified.

## Vec

```memory title="Growth of a vector"
> `Vec::new()` does not allocate.
v: -> none | len 0 | cap 0
===
> The first `push` allocates space for four elements (for types of this size).
+v: -> A | len 1 | cap 4
+[A] 1 | - | - | -
===
> Three more elements fit into the buffer.
v: -> A | len 4 | cap 4
[A] 1 | 2 | 3 | 4
===
> The fifth `push` doubles the capacity. The elements are moved with a single copy of the bytes, and the old buffer is freed.
+v: -> B | len 5 | cap 8
~[A] 1 | 2 | 3 | 4
+[B] 1 | 2 | 3 | 4 | 5 | - | - | -
```

`Vec::with_capacity(n)` avoids repeated growth if the size is known. `std::vector` must call a move constructor per element unless the type is trivially relocatable. In Rust every type can be moved by copying its bytes.

```rust
fn main() {
    let mut v = vec![5, 3, 8, 1, 3];
    v.sort_unstable();
    v.dedup();
    println!("{v:?} {:?}", v.binary_search(&8));

    v.retain(|n| n % 2 == 1);
    v.insert(1, 4);
    println!("{v:?}");

    let removed = v.swap_remove(0);
    println!("{removed} {v:?}");

    let tail: Vec<i32> = v.drain(1..).collect();
    println!("{v:?} {tail:?}");
}
```

`remove` preserves the order and moves all later elements. `swap_remove` takes constant time by replacing the element with the last one.

## HashMap and the entry API

A lookup followed by an insertion requires two searches. `entry` performs one search and returns an enum that represents an occupied or a vacant position.

```rust
use std::collections::HashMap;

fn main() {
    let text = "iron ore iron oxide ore iron";
    let mut counts: HashMap<&str, u32> = HashMap::new();
    for word in text.split(' ') {
        *counts.entry(word).or_insert(0) += 1;
    }

    let mut sorted: Vec<_> = counts.into_iter().collect();
    sorted.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    println!("{sorted:?}");

    let mut groups: HashMap<usize, Vec<&str>> = HashMap::new();
    for word in ["iron", "ore", "rust"] {
        groups.entry(word.len()).or_default().push(word);
    }
    println!("{:?}", groups[&4]);
}
```

`map[&key]` panics if the key is missing, and unlike `operator[]` in C++ it never inserts an element. `get` returns an `Option`.

The iteration order is unspecified and differs between runs, because each map uses a random key for its hash function. This protects against inputs that are constructed to cause collisions. The default hash function, SipHash, is not the fastest. If the keys are trusted, a faster function can be selected through the third type parameter, for example from the crate `rustc-hash`.

## Keys

Keys require `Eq` and `Hash`, and equal keys must have equal hashes. Deriving both traits ensures this. Lookups accept any borrowed form of the key: a `HashMap<String, V>` can be queried with a `&str`, without creating a `String`.

```rust
use std::collections::HashMap;

#[derive(Debug, PartialEq, Eq, Hash, Clone, Copy)]
struct Cell {
    row: u16,
    col: u16,
}

fn main() {
    let mut board = HashMap::new();
    board.insert(Cell { row: 1, col: 2 }, 'x');
    println!("{:?}", board.get(&Cell { row: 1, col: 2 }));

    let mut ages: HashMap<String, u8> = HashMap::new();
    ages.insert("Ada".to_string(), 36);
    println!("{:?}", ages.get("Ada"));
}
```

A key must not be modified while it is in the map. The interface prevents this, because it provides no mutable access to keys.

## BTreeMap

`BTreeMap` keeps its keys sorted and supports range queries. Nodes contain up to 11 keys, which uses the processor cache better than a binary tree.

```rust
use std::collections::BTreeMap;

fn main() {
    let grades = BTreeMap::from([(0, "F"), (60, "C"), (75, "B"), (90, "A")]);
    for score in [42, 75, 99] {
        let (_, grade) = grades.range(..=score).next_back().unwrap();
        println!("{score}: {grade}");
    }
    println!("{:?}", grades.first_key_value());
}
```

## Choosing a collection

- Use `Vec` unless there is a reason not to. For small sizes, a linear search is often faster than a hash lookup.
- Use `HashMap` for lookups by key, and `BTreeMap` if the order or ranges matter, or if the output must be deterministic.
- Use `VecDeque` for queues.
- `LinkedList` exists, but is rarely the best choice.

:::rule
If the implementation of `Hash`, `Eq` or `Ord` of a key is inconsistent, or changes while the key is stored, the behaviour is unspecified: panics, wrong results, leaks and non-termination are possible, but not undefined behaviour.
:::

```rust exercise title="An index of words"
use std::collections::BTreeMap;

/// For each word, the numbers of the lines that contain it, starting at 1.
/// Words are separated by white space and compared in lower case.
/// Each line number occurs at most once per word.
pub fn index(text: &str) -> BTreeMap<String, Vec<usize>> {
    todo!()
}
--- hint
Loop over `text.lines().enumerate()`. Use `entry(word.to_lowercase()).or_default()`, and add the number only if `last()` differs from it.
--- solution
use std::collections::BTreeMap;

/// For each word, the numbers of the lines that contain it, starting at 1.
/// Words are separated by white space and compared in lower case.
/// Each line number occurs at most once per word.
pub fn index(text: &str) -> BTreeMap<String, Vec<usize>> {
    let mut index: BTreeMap<String, Vec<usize>> = BTreeMap::new();
    for (i, line) in text.lines().enumerate() {
        for word in line.split_whitespace() {
            let lines = index.entry(word.to_lowercase()).or_default();
            if lines.last() != Some(&(i + 1)) {
                lines.push(i + 1);
            }
        }
    }
    index
}
--- tests
    #[test]
    fn indexes() {
        let i = index("Iron ore\nore and Ore\niron");
        assert_eq!(i["iron"], [1, 3]);
        assert_eq!(i["ore"], [1, 2]);
        assert_eq!(i.keys().collect::<Vec<_>>(), ["and", "iron", "ore"]);
    }
```

```quiz
What does `map.entry(k).or_default()` avoid?
- An allocation
+ A second search for the key
- Hashing the key
> The entry remembers the position at which the key belongs.
Why does the iteration order of a `HashMap` differ between runs?
+ The hash function uses a random key
- Elements are moved when the map is read
- The map is sorted by address
> This prevents attacks that rely on predictable collisions.
What does poisoning indicate? (from chapter 25)
- That a lock was never released
+ That a thread panicked while holding the lock
- That memory was corrupted
> The protected data may be in an incomplete state.
```
