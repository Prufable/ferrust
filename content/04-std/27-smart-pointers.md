---
title: Smart pointers and interior mutability
lead: `Box`, `Rc`, `Weak`, `Cell` and `RefCell` - ownership on the heap, shared ownership, and mutation through shared references.
minutes: 25
sources:
- The Rust Programming Language, 15 <https://doc.rust-lang.org/book/ch15-00-smart-pointers.html>
- std::cell <https://doc.rust-lang.org/std/cell/index.html>
- std::rc <https://doc.rust-lang.org/std/rc/index.html>
- The Reference, Interior mutability <https://doc.rust-lang.org/reference/interior-mutability.html>
---
| Type | Purpose | C++ equivalent |
|---|---|---|
| `Box<T>` | One owner, value on the heap | `std::unique_ptr` |
| `Rc<T>` | Several owners in one thread | None; `std::shared_ptr` is always atomic |
| `Arc<T>` | Several owners in several threads | `std::shared_ptr` |
| `Weak<T>` | Reference without ownership | `std::weak_ptr` |
| `Cell<T>`, `RefCell<T>` | Mutation through `&T` | `mutable` members |

## Box

Values are stored on the stack unless they are placed on the heap explicitly. `Box` is needed for recursive types, for trait objects and to move large values cheaply.

```rust predict fails=E0072
enum List {
    Empty,
    Node(i32, List),
}

fn main() {}
```

The size of `List` would be infinite. A `Box` has a fixed size:

```rust
enum List {
    Empty,
    Node(i32, Box<List>),
}
use List::{Empty, Node};

fn sum(list: &List) -> i32 {
    match list {
        Empty => 0,
        Node(value, rest) => value + sum(rest),
    }
}

fn main() {
    let list = Node(1, Box::new(Node(2, Box::new(Empty))));
    println!("{}", sum(&list));
}
```

## Rc

`Rc::clone` increases a counter and does not copy the value. The value is dropped together with its last owner.

```memory title="Two owners of one value"
> `let a = Rc::new(String::from("iron"))`. The counters are stored next to the value.
a: -> A
[A] strong 1 | weak 0 | "iron"
===
> `let b = Rc::clone(&a)` copies the pointer and increases the strong count.
a: -> A
+b: -> A
[A] strong 2 | weak 0 | "iron"
===
> `drop(a)`. One owner remains, so the value stays alive.
~a: -> A
b: -> A
[A] strong 1 | weak 0 | "iron"
```

By convention the call is written `Rc::clone(&a)` and not `a.clone()`, which shows the reader that it is inexpensive.

`Rc` provides only shared access to its value, because other owners may be reading it. `Rc::get_mut` returns a mutable reference if there is exactly one owner, and `Rc::make_mut` clones the value first if there are several.

## Interior mutability

Some designs require mutation through a shared reference, for example caches, observers and shared graph nodes. The **cell** types provide it and move the borrowing rule from compile time to run time, or restrict what can be done.

**`Cell<T>`** never hands out references to its content. Values are only copied or moved in and out, so aliasing cannot cause errors. It has no run-time cost.

**`RefCell<T>`** counts its active borrows. `borrow()` and `borrow_mut()` return guards, and a violation of the rule causes a panic.

```rust
use std::cell::{Cell, RefCell};

struct Document {
    text: String,
    reads: Cell<u32>,
    word_count: RefCell<Option<usize>>,
}

impl Document {
    /// Takes `&self`, although it updates the statistics and the cache.
    fn words(&self) -> usize {
        self.reads.set(self.reads.get() + 1);
        *self.word_count.borrow_mut().get_or_insert_with(|| self.text.split_whitespace().count())
    }
}

fn main() {
    let d = Document { text: "iron and oxide".into(), reads: Cell::new(0), word_count: RefCell::new(None) };
    println!("{} {} after {} reads", d.words(), d.words(), d.reads.get());
}
```

```rust panics
use std::cell::RefCell;

fn main() {
    let list = RefCell::new(vec![1, 2, 3]);
    let first = list.borrow();
    list.borrow_mut().push(4);
    println!("{}", first[0]);
}
```

This program compiles, because the check takes place at run time. Keep the guards short-lived, and prefer `try_borrow_mut` where a conflict is possible.

For a value that is initialised once and then only read, `OnceCell` and `LazyCell` are more precise, and `OnceLock` and `LazyLock` do the same across threads.

## Cycles and Weak

Two `Rc` values that refer to each other are never freed. A `Weak` pointer does not keep the value alive. It must be converted with `upgrade`, which returns `None` if the value has been dropped.

```rust
use std::cell::RefCell;
use std::rc::{Rc, Weak};

struct Node {
    name: &'static str,
    parent: RefCell<Weak<Node>>,
    children: RefCell<Vec<Rc<Node>>>,
}

fn node(name: &'static str) -> Rc<Node> {
    Rc::new(Node { name, parent: RefCell::new(Weak::new()), children: RefCell::new(vec![]) })
}

impl Drop for Node {
    fn drop(&mut self) {
        println!("drop {}", self.name);
    }
}

fn main() {
    let root = node("root");
    let leaf = node("leaf");
    *leaf.parent.borrow_mut() = Rc::downgrade(&root);
    root.children.borrow_mut().push(Rc::clone(&leaf));

    println!("{:?}", leaf.parent.borrow().upgrade().map(|p| p.name));
    println!("strong {} weak {}", Rc::strong_count(&leaf), Rc::weak_count(&root));
    drop(root);
    println!("{}", leaf.parent.borrow().upgrade().is_none());
}
```

The usual structure is ownership in one direction and `Weak` in the other. An arena with indices, as in chapter 16, is often simpler and faster.

:::rule
`UnsafeCell<T>` is the only type whose content may be modified through a shared reference. All other types with interior mutability are built on it. Modifying the target of a `&T` in any other way is undefined behaviour.
:::

```rust exercise title="Observers"
use std::cell::RefCell;
use std::rc::{Rc, Weak};

pub struct Listener {
    pub received: RefCell<Vec<String>>,
}

/// Sends messages to its listeners, but does not keep them alive.
#[derive(Default)]
pub struct Channel {
    listeners: RefCell<Vec<Rc<Listener>>>,
}

impl Channel {
    pub fn subscribe(&self, l: &Rc<Listener>) {
        self.listeners.borrow_mut().push(Rc::clone(l));
    }

    /// Delivers the message, removes listeners that no longer exist,
    /// and returns the number of listeners reached.
    pub fn send(&self, message: &str) -> usize {
        todo!()
    }
}
--- hint
Store `Weak<Listener>` and create it with `Rc::downgrade`. In `send`, use `retain` and return whether `upgrade()` gave a listener.
--- solution
use std::cell::RefCell;
use std::rc::{Rc, Weak};

pub struct Listener {
    pub received: RefCell<Vec<String>>,
}

/// Sends messages to its listeners, but does not keep them alive.
#[derive(Default)]
pub struct Channel {
    listeners: RefCell<Vec<Weak<Listener>>>,
}

impl Channel {
    pub fn subscribe(&self, l: &Rc<Listener>) {
        self.listeners.borrow_mut().push(Rc::downgrade(l));
    }

    /// Delivers the message, removes listeners that no longer exist,
    /// and returns the number of listeners reached.
    pub fn send(&self, message: &str) -> usize {
        let mut listeners = self.listeners.borrow_mut();
        listeners.retain(|l| match l.upgrade() {
            Some(l) => {
                l.received.borrow_mut().push(message.to_string());
                true
            }
            None => false,
        });
        listeners.len()
    }
}
--- tests
    #[test]
    fn delivers_to_living_listeners() {
        let channel = Channel::default();
        let a = Rc::new(Listener { received: RefCell::default() });
        let b = Rc::new(Listener { received: RefCell::default() });
        channel.subscribe(&a);
        channel.subscribe(&b);
        assert_eq!(channel.send("one"), 2);
        assert_eq!(Rc::strong_count(&b), 1);
        drop(b);
        assert_eq!(channel.send("two"), 1);
        assert_eq!(*a.received.borrow(), ["one", "two"]);
    }
```

```quiz
What does `RefCell` do when the borrowing rule is violated?
- It fails to compile
+ It panics
- The behaviour is undefined
> The check has been moved from compile time to run time.
Why can `Rc` not be sent to another thread?
+ Its counters are not updated atomically
- Its value is on the heap
- It has no `Drop` implementation
> `Arc` uses atomic operations and can be sent.
What happens when `map[&key]` is evaluated for a missing key? (from chapter 26)
- A default value is inserted
+ It panics
- It returns `None`
> `get` returns an `Option`, and `entry` allows insertion.
```
