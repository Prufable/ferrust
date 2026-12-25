## 1. Text search tool

**After part 4.** A command-line program that searches files for a text, similar to `grep`.

### Requirements

1. `find PATTERN FILE...` prints each matching line with its file name and line number.
2. Without files, it reads standard input.
3. The option `-i` ignores case, `-c` prints only the number of matches, and `-r` searches directories recursively.
4. An unreadable file produces a message on standard error, and the search continues.
5. The exit code is 0 for at least one match, 1 for no match and 2 for an error.

### Suggested approach

- Separate the search from input and output: `fn search<'a>(text: &'a str, options: &Options) -> impl Iterator<Item = Match<'a>>`.
- Define an error type with `thiserror`, or use `anyhow` in `main`.
- Lock standard output once, and use a `BufWriter`.

### Verification

Write tests for the search function with empty input, a last line without a line break, and non-ASCII text. Compare the output with that of `grep -n` for a larger directory.

Related chapters: [24](/learn/errors/), [28](/learn/text/), [29](/learn/io/)

## 2. A tested library

**After part 5.** A small crate with a complete public interface, for example an interval set: a set of integers stored as sorted ranges that do not overlap.

### Requirements

1. `insert(range)`, `remove(range)`, `contains(n)`, `iter()` and `len()`.
2. Adjacent and overlapping ranges are merged.
3. Implementations of `FromIterator`, `Extend`, `IntoIterator`, `Debug`, `Clone`, `PartialEq` and `Default`.
4. An optional feature `serde`.
5. Documentation with a tested example for each public function.

### Suggested approach

- Store the ranges in a `Vec<Range<u64>>` and state the invariant at the field.
- Find positions with `partition_point`.

### Verification

Use `proptest` to compare all operations with a `BTreeSet<u64>` as a model. `cargo clippy -- -W clippy::pedantic`, `cargo doc` and `cargo semver-checks` should report no problems.

Related chapters: [31](/learn/testing/), [32](/learn/rustdoc/), [34](/learn/api/)

## 3. Thread pool

**After part 6.** A pool with a fixed number of threads that executes tasks and returns their results.

### Requirements

1. `Pool::new(n)` starts the threads. `pool.run(f)` returns a handle, and `handle.wait()` returns the result.
2. A panic in a task is returned by `wait` as an error and does not end the thread.
3. Dropping the pool waits for tasks that have been started.
4. `pool.scope(...)` executes tasks that borrow local data.

### Suggested approach

- Begin with `Mutex<VecDeque<Job>>` and `Condvar`, where `type Job = Box<dyn FnOnce() + Send>`.
- Implement requirement 4 last. It requires a careful argument about lifetimes and a small amount of unsafe code.
- As an extension, give each thread its own queue and implement work stealing.

### Verification

Test the scheduling part with Loom, and requirement 4 with Miri. Compare the time for many small tasks with Rayon.

Related chapters: [37](/learn/locks/), [39](/learn/build-lock/), [40](/learn/parallel/)

## 4. Chat server

**After part 7.** A server with Tokio to which several clients connect with `nc` or `telnet`.

### Requirements

1. Each client chooses a name. Messages are sent to all other clients in the same room.
2. Commands: `/join ROOM`, `/who` and `/quit`.
3. A slow client must not delay others. If its queue is full, it is disconnected.
4. A client without activity is disconnected after five minutes.
5. The server ends after Ctrl+C, once all clients have been informed.

### Suggested approach

- Use one task per connection, and one task that owns the state of all rooms and receives commands through an `mpsc` channel.
- Separate the protocol from the network: a function that parses a line into a `Command` can be tested without a connection.

### Verification

Write integration tests that open connections to a server on port 0. Use `tokio::time::pause` for the time limit. Check each `select!` for cancellation safety.

Related chapters: [45](/learn/executor/), [46](/learn/tokio/)

## 5. Derive macro

**After part 8.** `#[derive(Builder)]` generates a builder for a struct.

### Requirements

1. `Command::builder().program("ls").arg("-l").build()?` creates the struct.
2. Fields of the type `Option<T>` are optional. If another field is missing, `build` returns an error that contains its name.
3. The attribute `#[builder(each = "arg")]` on a `Vec` field generates a method that adds a single element.
4. Generic structs are supported.
5. Incorrect attributes produce an error at the correct position.

### Suggested approach

- Work in small steps, and inspect the result with `cargo expand`.
- Develop the logic as a function on `proc_macro2::TokenStream`, as in chapter 48.

### Verification

Use `trybuild` for valid and invalid inputs. The [proc macro workshop](https://github.com/dtolnay/proc-macro-workshop) contains a similar exercise with tests.

Related chapters: [47](/learn/macro-rules/), [48](/learn/proc-macros/)

## 6. Arena allocator

**After part 9.** A bump allocator that provides references to values of different types and frees all of them together.

### Requirements

1. `arena.alloc(value)` takes `&self` and returns `&mut T`.
2. `arena.alloc_slice(&[T])` copies a slice for `T: Copy`.
3. The memory consists of blocks that grow in size. Existing values are never moved.
4. The alignment of each type is respected, and zero-sized types work.
5. `arena.reset()` takes `&mut self` and makes the memory available again.

### Suggested approach

- Store the current position in `Cell<NonNull<u8>>`.
- Decide whether destructors run, and document the decision. The simplest version does not call them.
- Explain in a `SAFETY` comment why two calls of `alloc` can never return overlapping references.

### Verification

Run all tests with Miri under both aliasing models, and test types with an alignment of 16 and 64. Compare the speed with `Box` for one million small objects.

Related chapters: [52](/learn/layout/), [53](/learn/raw-pointers/), [55](/learn/vec/)
