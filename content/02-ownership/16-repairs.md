---
title: Resolving ownership errors
lead: A systematic approach to the most frequent ownership errors, and the designs that avoid them.
minutes: 25
sources:
- Rust error codes index <https://doc.rust-lang.org/error_codes/error-index.html>
- Rust Design Patterns, Clone to satisfy the borrow checker <https://rust-unofficial.github.io/patterns/anti_patterns/borrow_clone.html>
- The Rust Programming Language, 4 and 15 <https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html>
---
Most ownership errors fall into a small number of categories. The error code identifies the category.

| Code | Meaning | First thing to check |
|---|---|---|
| E0382 | Use of a moved value | Should the callee borrow? |
| E0499 | Two mutable borrows | Can the first one end earlier? |
| E0502 | Mutable and shared borrow | Can the shared one end earlier, or be a copy? |
| E0505 | Move out while borrowed | Is the borrow still needed? |
| E0507 | Move out of borrowed content | `take`, `replace`, `clone` or a pattern on a reference |
| E0515 | Return a reference to a local | Return an owned value |
| E0597 | Value does not live long enough | Declare the owner in an outer scope |
| E0716 | Temporary dropped while borrowed | Bind the temporary with `let` |

A useful question for each error is what would go wrong if the program were accepted. If the answer is a dangling reference, the design needs to change. If there is no such scenario, the compiler lacks information, and a local rewrite is usually sufficient.

## Shorten the borrow

Copy the required value out of the borrow before the modification.

```compare
// Rejected: `last` borrows `v`
let last = &v[v.len() - 1];
v.push(*last);
---
// Accepted: `last` is a copy
let last = v[v.len() - 1];
v.push(last);
```

For values that are not `Copy`, an index or key serves the same purpose. It borrows nothing.

## Borrow fields, not the struct

A method call with `&self` borrows all fields. There are three alternatives.

```rust fails=E0502
struct Game {
    players: Vec<String>,
    log: Vec<String>,
}

impl Game {
    fn note(&mut self, text: &str) {
        self.log.push(text.to_string());
    }

    fn greet(&mut self) {
        for p in &self.players {
            self.note(p);
        }
    }
}

fn main() {
    let mut g = Game { players: vec!["Ada".into()], log: vec![] };
    g.greet();
    println!("{:?}", g.log);
}
```

1. Access the field directly: `self.log.push(p.clone())`.
2. Make `note` a function that takes only what it needs: `fn note(log: &mut Vec<String>, text: &str)`.
3. Move the log into its own type, `Log`, and implement `note` there. This is often the better design, because it separates two responsibilities.

## Take the value out temporarily

`std::mem::take` removes a field so that it can be used independently of `self`, and it is stored again afterwards.

```rust
struct Buffer {
    lines: Vec<String>,
    total: usize,
}

impl Buffer {
    fn add(&mut self, n: usize) {
        self.total += n;
    }

    fn measure(&mut self) {
        let lines = std::mem::take(&mut self.lines);
        for line in &lines {
            self.add(line.len());
        }
        self.lines = lines;
    }
}

fn main() {
    let mut b = Buffer { lines: vec!["iron".into(), "oxide".into()], total: 0 };
    b.measure();
    println!("{} {}", b.total, b.lines.len());
}
```

This moves three words and does not allocate. If the code in between can panic, the field remains empty.

## Return owned values

A function cannot return a reference to a value that it created.

```rust predict fails=E0515
fn label(id: u32) -> &'static str {
    let text = format!("item {id}");
    &text
}

fn main() {
    println!("{}", label(3));
}
```

The correct return type is `String`. Moving it to the caller costs three words. If a function sometimes returns existing text and sometimes new text, `std::borrow::Cow<'_, str>` represents both cases.

## Replace references with indices

Graphs, trees with parent links and caches have no single owner for each node. The simplest solution stores all nodes in one `Vec` and links them by index.

```rust
#[derive(Debug)]
struct Node {
    name: &'static str,
    parent: Option<usize>,
    children: Vec<usize>,
}

#[derive(Default)]
struct Tree {
    nodes: Vec<Node>,
}

impl Tree {
    fn add(&mut self, name: &'static str, parent: Option<usize>) -> usize {
        let id = self.nodes.len();
        self.nodes.push(Node { name, parent, children: Vec::new() });
        if let Some(p) = parent {
            self.nodes[p].children.push(id);
        }
        id
    }

    fn path(&self, mut id: usize) -> String {
        let mut names = vec![self.nodes[id].name];
        while let Some(p) = self.nodes[id].parent {
            names.push(self.nodes[p].name);
            id = p;
        }
        names.reverse();
        names.join("/")
    }
}

fn main() {
    let mut t = Tree::default();
    let root = t.add("src", None);
    let app = t.add("app", Some(root));
    let page = t.add("page", Some(app));
    println!("{}", t.path(page));
}
```

This layout is also efficient, because the nodes are contiguous in memory. Its limitation is that an index can refer to the wrong node after a removal. The crates `slotmap` and `generational-arena` detect this.

## When to clone

Cloning is appropriate when two independent values are required, when the data is small, or in code that runs rarely. It is not appropriate as a general response to E0382 or E0502, because a clone can hide a design problem: later changes to one copy do not affect the other.

If several owners really must share one value, use `Rc` or `Arc`. If shared data must also be modified, use `RefCell` or `Mutex`. Chapters 27 and 37 cover these types and their costs.

```order title="Order these solutions from the most to the least preferable"
Change the callee so that it borrows instead of taking ownership
End the conflicting borrow earlier, or copy a small value out of it
Divide the struct so that each part can be borrowed separately
Share the value with `Rc` or `Arc`
Use `unsafe` code
```

```rust exercise title="Repair an inventory"
#[derive(Debug, Clone, PartialEq)]
pub struct Item {
    pub name: String,
    pub count: u32,
}

#[derive(Default)]
pub struct Inventory {
    pub items: Vec<Item>,
    pub history: Vec<String>,
}

impl Inventory {
    fn record(&mut self, text: String) {
        self.history.push(text);
    }

    /// Removes one of each item and records its name. Do not clone items or names.
    pub fn use_one_of_each(&mut self) {
        for item in &mut self.items {
            item.count -= 1;
            self.record(format!("used {}", item.name));
        }
        self.items.retain(|i| i.count > 0);
    }

    /// The name of the item with the highest count.
    pub fn most_common(&self) -> Option<&str> {
        let mut sorted = self.items.clone();
        sorted.sort_by_key(|i| i.count);
        sorted.last().map(|i| i.name.as_str())
    }
}
--- hint
In the loop, push to `self.history` directly: that borrows a different field. In `most_common`, use `self.items.iter().max_by_key(...)` so that the result borrows from `self`.
--- solution
#[derive(Debug, Clone, PartialEq)]
pub struct Item {
    pub name: String,
    pub count: u32,
}

#[derive(Default)]
pub struct Inventory {
    pub items: Vec<Item>,
    pub history: Vec<String>,
}

impl Inventory {
    /// Removes one of each item and records its name. Do not clone items or names.
    pub fn use_one_of_each(&mut self) {
        for item in &mut self.items {
            item.count -= 1;
            self.history.push(format!("used {}", item.name));
        }
        self.items.retain(|i| i.count > 0);
    }

    /// The name of the item with the highest count.
    pub fn most_common(&self) -> Option<&str> {
        self.items.iter().max_by_key(|i| i.count).map(|i| i.name.as_str())
    }
}
--- tests
    fn sample() -> Inventory {
        Inventory {
            items: vec![
                Item { name: "bolt".into(), count: 1 },
                Item { name: "nut".into(), count: 3 },
            ],
            history: vec![],
        }
    }
    #[test]
    fn uses_items() {
        let mut i = sample();
        i.use_one_of_each();
        assert_eq!(i.items, [Item { name: "nut".into(), count: 2 }]);
        assert_eq!(i.history, ["used bolt", "used nut"]);
    }
    #[test]
    fn finds_the_most_common() {
        assert_eq!(sample().most_common(), Some("nut"));
        assert_eq!(Inventory::default().most_common(), None);
    }
```

```quiz
What does error E0515 indicate?
- A value was moved twice
+ A function returns a reference to one of its local variables
- Two mutable borrows overlap
> The local variable is destroyed when the function returns, so an owned value must be returned.
Why do indices avoid borrowing errors in a graph?
+ An index is a plain number and borrows nothing
- Indices are checked at compile time
- The compiler tracks them as references
> The cost is that an index may become outdated after a removal.
What is a reborrow? (from chapter 15)
- A second owner
+ A new borrow of the value behind an existing reference
- A copy of a mutable reference
> The original reference cannot be used until the reborrow ends.
```
