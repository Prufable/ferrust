---
title: Shared and mutable borrows
lead: References give temporary access without ownership. At any time a value has either any number of shared borrows or one mutable borrow.
minutes: 25
sources:
- The Rust Programming Language, 4.2 <https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html>
- The Reference, Pointer types <https://doc.rust-lang.org/reference/types/pointer.html>
- Crichton, Gray and Krishnamurthi, A Grounded Conceptual Model for Ownership Types in Rust, 2023 <https://cs.brown.edu/~sk/Publications/Papers/Published/cgk-grounded-model-rust-ownership/>
---
Memory errors in C++ usually need two conditions at the same time: **aliasing**, where two paths lead to the same value, and **mutation**, where one of them changes it.

```cpp title="C++"
std::vector<int> v{1, 2, 3};
for (int x : v)
    if (x == 2) v.push_back(4);   // may invalidate the loop's iterators
```

Either condition alone is harmless. Rust prevents both from occurring together.

## The rule

- `&T` is a **shared** reference. Any number may exist. The value cannot be modified while they are in use.
- `&mut T` is a **mutable** reference. While it is in use, no other access to the value is possible, not even through the owner.

```life
v own 2 9
first shared 3 4
m mut 6 7
---
fn main() {
    let mut v = vec![1, 2, 3];
    let first = &v[0];
    println!("{first}");

    let m = &mut v;
    m.push(4);
    println!("{v:?}");
}
---
2: `v` owns the vector.
3: `first` is a shared borrow of an element, and therefore of `v`.
4: The last use of `first`. The borrow ends here.
6: `m` is a mutable borrow. It is allowed because no other borrow is in use.
7: `push` may reallocate the buffer. No reference into the old buffer exists.
8: The mutable borrow has ended, so `v` can be used again.
```

A borrow lasts until its last use, not until the end of the block. If the use of `first` is moved below the `push`, the two borrows overlap and the program is rejected:

```rust predict fails=E0502
fn main() {
    let mut v = vec![1, 2, 3];
    let first = &v[0];
    v.push(4);
    println!("{first}");
}
```

The memory diagram shows the error that this prevents.

```memory title="The equivalent program in C++"
> `first` points to the first element of the buffer.
v: -> A | len 3 | cap 3
first: -> A
[A] 1 | 2 | 3
===
> `push` needs a larger buffer. It allocates one, moves the elements and frees the old buffer.
+v: -> B | len 4 | cap 6
first: -> A
~[A] 1 | 2 | 3
+[B] 1 | 2 | 3 | 4
===
> `first` still points to the freed buffer. Reading through it is undefined behaviour.
v: -> B | len 4 | cap 6
~first: -> A
[B] 1 | 2 | 3 | 4
```

## Comparison with C++ references

```compare
void add(std::vector<int>& v);
int sum(const std::vector<int>& v);

add(values);
sum(values);
---
fn add(v: &mut Vec<i32>);
fn sum(v: &[i32]) -> i32;

add(&mut values);
sum(&values);
```

- A borrow is written at the call. A reader can see that `add` may modify `values`.
- `const T&` prevents modification through that reference only. The object may still change through another path. `&T` guarantees that the value does not change while the reference is in use.
- References are ordinary values. They can be reassigned, stored in structs and collected in a `Vec`.

:::cpp
`&mut T` corresponds to a pointer declared with the C keyword `restrict`, but it is verified by the compiler. The optimiser uses this guarantee in every function that takes a mutable reference.
:::

## Borrowing parts of a value

The compiler tracks the fields of a struct separately, so two different fields can be borrowed mutably at the same time.

```rust
struct Player {
    name: String,
    scores: Vec<u32>,
}

fn main() {
    let mut p = Player { name: "Ada".into(), scores: vec![3] };
    let name = &p.name;
    let scores = &mut p.scores;
    scores.push(5);
    println!("{name}: {scores:?}");
}
```

This does not work through a method call, because the signature `fn name(&self)` borrows the complete struct. It also does not work for vector elements, because the compiler does not evaluate indices.

```rust fails=E0499
fn main() {
    let mut v = vec![1, 2, 3, 4];
    let a = &mut v[0];
    let b = &mut v[3];
    std::mem::swap(a, b);
}
```

The standard library provides methods that split a slice safely, such as `split_at_mut`, `iter_mut`, `chunks_mut` and `get_disjoint_mut`.

```rust
fn main() {
    let mut v = vec![1, 2, 3, 4];
    let (left, right) = v.split_at_mut(2);
    std::mem::swap(&mut left[0], &mut right[1]);
    println!("{v:?}");

    if let Ok([a, b]) = v.get_disjoint_mut([1, 2]) {
        std::mem::swap(a, b);
    }
    println!("{v:?}");
}
```

## Dereferencing

`*r` accesses the referenced value. It is rarely required, because method calls, field access and comparisons between references dereference automatically. It is needed to assign through a mutable reference.

```rust
fn increase(n: &mut i32) {
    *n += 1;
}

fn main() {
    let mut n = 41;
    increase(&mut n);
    println!("{n}");
}
```

:::rule
References are always aligned, non-null, and point to a valid value of their type. Breaking this in unsafe code is undefined behaviour, even if the reference is never read. While a `&mut T` is live, its value must not be accessed through any pointer that is not derived from it. While a `&T` is live, its value must not be modified, except inside an `UnsafeCell`.
:::

```rust exercise title="Separate the borrows"
/// Appends to `log` every entry of `log` that starts with "error".
pub fn repeat_errors(log: &mut Vec<String>) {
    for line in log.iter() {
        if line.starts_with("error") {
            log.push(line.clone());
        }
    }
}
--- hint
The loop borrows `log` until it ends. Collect the matching lines into a new vector first, and append them afterwards.
--- solution
/// Appends to `log` every entry of `log` that starts with "error".
pub fn repeat_errors(log: &mut Vec<String>) {
    let errors: Vec<String> = log.iter().filter(|l| l.starts_with("error")).cloned().collect();
    log.extend(errors);
}
--- tests
    #[test]
    fn repeats() {
        let mut log = vec!["error 1".to_string(), "ok".to_string(), "error 2".to_string()];
        repeat_errors(&mut log);
        assert_eq!(log, ["error 1", "ok", "error 2", "error 1", "error 2"]);
    }
```

```rust exercise title="Swap the largest and smallest elements"
/// Swaps the smallest and the largest element. Does nothing if there are fewer than two.
pub fn swap_extremes(values: &mut [i32]) {
    let min = values.iter_mut().min().unwrap();
    let max = values.iter_mut().max().unwrap();
    std::mem::swap(min, max);
}
--- hint
Find the two positions first. Positions are plain numbers and borrow nothing. Slices have a method `swap(i, j)`.
--- solution
/// Swaps the smallest and the largest element. Does nothing if there are fewer than two.
pub fn swap_extremes(values: &mut [i32]) {
    if values.len() < 2 {
        return;
    }
    let mut min = 0;
    let mut max = 0;
    for i in 1..values.len() {
        if values[i] < values[min] {
            min = i;
        }
        if values[i] > values[max] {
            max = i;
        }
    }
    values.swap(min, max);
}
--- tests
    #[test]
    fn swaps() {
        let mut v = [3, 9, 1, 5];
        swap_extremes(&mut v);
        assert_eq!(v, [3, 1, 9, 5]);
    }
    #[test]
    fn short_slices() {
        swap_extremes(&mut []);
        let mut one = [7];
        swap_extremes(&mut one);
        assert_eq!(one, [7]);
    }
```

```quiz
Which combination of borrows can be in use at the same time?
- One mutable and one shared borrow
+ Several shared borrows
- Two mutable borrows of the same value
> Shared borrows only allow reading, so any number of them is safe.
What does `&T` guarantee that `const T&` does not?
- That the reference cannot be copied
+ That the value does not change while the reference is in use
- That the value is stored in read-only memory
> `const T&` only prevents modification through that particular reference.
When is a temporary value dropped? (from chapter 11)
+ At the end of the statement that contains it
- At the end of the block
- At the end of the function
> Binding it to a named variable extends its life to the end of the block.
```
