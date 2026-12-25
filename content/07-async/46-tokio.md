---
title: Tokio, cancellation and streams
lead: Tasks, concurrency within a task, cancellation safety, back pressure, and the mistakes that occur most often in async programs.
minutes: 30
sources:
- Tokio tutorial <https://tokio.rs/tokio/tutorial>
- tokio::select, Cancellation safety <https://docs.rs/tokio/latest/tokio/macro.select.html#cancellation-safety>
- Tokio, Reducing tail latencies with automatic cooperative task yielding <https://tokio.rs/blog/2020-04-preemption>
---
Tokio is the most widely used async runtime. It provides an executor with several threads, timers, network I/O, and synchronisation primitives for tasks.

```rust crates=tokio
use std::time::Duration;
use tokio::time::sleep;

async fn fetch(name: &str, ms: u64) -> String {
    sleep(Duration::from_millis(ms)).await;
    format!("{name} loaded")
}

#[tokio::main]
async fn main() {
    // One after the other.
    println!("{}", fetch("a", 10).await);

    // Concurrently, in the same task.
    let (b, c) = tokio::join!(fetch("b", 20), fetch("c", 10));
    println!("{b}, {c}");

    // As a separate task, possibly on another thread.
    let task = tokio::spawn(async { fetch("d", 10).await });
    println!("{}", task.await.unwrap());
}
```

| | `join!` | `tokio::spawn` |
|---|---|---|
| Parallelism | None: one task on one thread at a time | Possible |
| Borrowing local data | Allowed | Requires `'static` |
| `Send` | Not required | Required |
| Effect of a panic | Ends the surrounding task | `JoinHandle` returns an error |

`JoinSet` manages a variable number of tasks and cancels the remaining ones when it is dropped.

## Do not block the executor

A task runs until the next `await` that returns `Pending`. A long calculation or a blocking call prevents all other tasks on that thread from running. As a guideline, no more than about 100 microseconds should pass between two `await` points.

| Blocking operation | Replacement |
|---|---|
| `std::thread::sleep` | `tokio::time::sleep` |
| `std::fs`, blocking libraries | `tokio::task::spawn_blocking` |
| Long calculations | `spawn_blocking` or Rayon |
| `std::sync::Mutex` across an `await` | Restructure the code, or `tokio::sync::Mutex` |

A `std::sync::Mutex` is appropriate if the lock is held only briefly and not across an `await`. The async version is slower and is needed only if the lock must be held while waiting.

## Cancellation

Dropping a future cancels it. `select!` waits for the first of several futures and drops the others.

```rust crates=tokio
use std::time::Duration;
use tokio::time::{sleep, timeout};

struct Guard;
impl Drop for Guard {
    fn drop(&mut self) {
        println!("cancelled, resources released");
    }
}

async fn slow() -> u32 {
    let _guard = Guard;
    sleep(Duration::from_secs(60)).await;
    7
}

#[tokio::main(flavor = "current_thread")] // One thread is sufficient here.
async fn main() {
    tokio::select! {
        n = slow() => println!("finished with {n}"),
        _ = sleep(Duration::from_millis(10)) => println!("time limit reached"),
    }
    println!("{}", timeout(Duration::from_millis(10), slow()).await.is_err());
}
```

Cancellation can occur at every `await`. Code after it may never run, but destructors do. A function is **cancellation safe** if it can be dropped at any `await` without losing data. The documentation of Tokio states this for each method.

```rust show title="Not cancellation safe in a loop"
loop {
    tokio::select! {
        // If the timer fires while part of a line has been read, that part is lost.
        _ = reader.read_line(&mut line) => handle(&line),
        _ = interval.tick() => report(),
    }
}
```

Solutions are to create the future once outside the loop and poll `&mut future` in `select!`, or to move the operation into its own task that sends complete results through a channel.

## Channels

| Channel | Producers | Consumers | Use |
|---|---|---|---|
| `mpsc` | Many | One | Work queues |
| `oneshot` | One | One | A single response |
| `broadcast` | Many | Many, each receives all messages | Events |
| `watch` | Many | Many, only the latest value | Configuration, state |

A common structure assigns a resource to one task, which receives commands through an `mpsc` channel. Each command contains a `oneshot` sender for the response. No lock is required.

```rust crates=tokio
use std::collections::HashMap;
use tokio::sync::{mpsc, oneshot};

enum Command {
    Set(String, i32),
    Get(String, oneshot::Sender<Option<i32>>),
}

async fn store(mut commands: mpsc::Receiver<Command>) {
    let mut data = HashMap::new();
    while let Some(command) = commands.recv().await {
        match command {
            Command::Set(key, value) => {
                data.insert(key, value);
            }
            Command::Get(key, reply) => {
                // The requester may have been cancelled in the meantime.
                let _ = reply.send(data.get(&key).copied());
            }
        }
    }
}

#[tokio::main]
async fn main() {
    let (tx, rx) = mpsc::channel(16);
    let task = tokio::spawn(store(rx));

    tx.send(Command::Set("limit".into(), 10)).await.unwrap();
    let (reply, answer) = oneshot::channel();
    tx.send(Command::Get("limit".into(), reply)).await.unwrap();
    println!("{:?}", answer.await.unwrap());

    drop(tx);
    task.await.unwrap();
}
```

## Back pressure

A program that accepts work faster than it can process it will eventually exhaust its memory. Bounded channels transfer the delay to the producer, because `send` waits while the channel is full. A `Semaphore` limits the number of concurrent operations.

```rust crates=tokio
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

#[tokio::main]
async fn main() {
    let permits = Arc::new(Semaphore::new(3));
    let active = Arc::new(AtomicUsize::new(0));
    let most = Arc::new(AtomicUsize::new(0));
    let mut tasks = JoinSet::new();
    for _ in 0..12 {
        let (permits, active, most) = (permits.clone(), active.clone(), most.clone());
        tasks.spawn(async move {
            let _permit = permits.acquire().await.unwrap();
            most.fetch_max(active.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
            tokio::time::sleep(Duration::from_millis(5)).await;
            active.fetch_sub(1, Ordering::SeqCst);
        });
    }
    while tasks.join_next().await.is_some() {}
    println!("at most {} at the same time", most.load(Ordering::SeqCst));
}
```

## Streams

A `Stream` is the async counterpart of `Iterator`: `poll_next` returns `Poll<Option<Item>>`. The trait is not yet part of the stable standard library and is provided by `futures-core`. The extension trait `StreamExt` contains the adapters.

```rust crates=tokio,tokio-stream
use tokio_stream::{self as stream, StreamExt};

#[tokio::main]
async fn main() {
    let mut even = stream::iter(1..=10).filter(|n| n % 2 == 0).map(|n| n * n);
    let mut total = 0;
    while let Some(n) = even.next().await {
        total += n;
    }
    println!("{total}");
}
```

:::rule
Dropping a `JoinHandle` detaches the task and does not cancel it. `abort` requests cancellation, which takes effect at the next `await`. A closure passed to `spawn_blocking` cannot be cancelled once it has started.
:::

```rust exercise crates=tokio title="Retry with a time limit"
use std::future::Future;
use std::time::Duration;

#[derive(Debug, PartialEq)]
pub enum Failure<E> {
    /// Every attempt failed. Contains the last error.
    Error(E),
    /// The last attempt exceeded the limit.
    TimedOut,
}

/// Calls `attempt` up to `tries` times. Each attempt may take at most `limit`.
/// Returns the first success, or the failure of the last attempt.
pub async fn retry<T, E, F>(tries: u32, limit: Duration, mut attempt: impl FnMut() -> F) -> Result<T, Failure<E>>
where
    F: Future<Output = Result<T, E>>,
{
    todo!()
}
--- hint
`tokio::time::timeout(limit, attempt()).await` returns `Ok(result)` or an error when the limit is exceeded. Keep the last failure in a variable, initialised with `Failure::TimedOut`.
--- solution
use std::future::Future;
use std::time::Duration;

#[derive(Debug, PartialEq)]
pub enum Failure<E> {
    /// Every attempt failed. Contains the last error.
    Error(E),
    /// The last attempt exceeded the limit.
    TimedOut,
}

/// Calls `attempt` up to `tries` times. Each attempt may take at most `limit`.
/// Returns the first success, or the failure of the last attempt.
pub async fn retry<T, E, F>(tries: u32, limit: Duration, mut attempt: impl FnMut() -> F) -> Result<T, Failure<E>>
where
    F: Future<Output = Result<T, E>>,
{
    let mut last = Failure::TimedOut;
    for _ in 0..tries {
        match tokio::time::timeout(limit, attempt()).await {
            Ok(Ok(value)) => return Ok(value),
            Ok(Err(e)) => last = Failure::Error(e),
            Err(_) => last = Failure::TimedOut,
        }
    }
    Err(last)
}
--- tests
    use std::cell::Cell;
    const LIMIT: Duration = Duration::from_millis(30);

    #[tokio::test]
    async fn succeeds_at_the_third_attempt() {
        let calls = Cell::new(0);
        let result = retry(5, LIMIT, || {
            calls.set(calls.get() + 1);
            let n = calls.get();
            async move { if n == 3 { Ok("ok") } else { Err("busy") } }
        })
        .await;
        assert_eq!(result, Ok("ok"));
        assert_eq!(calls.get(), 3);
    }
    #[tokio::test]
    async fn reports_the_last_failure() {
        let failed: Result<(), _> = retry(2, LIMIT, || async { Err("busy") }).await;
        assert_eq!(failed, Err(Failure::Error("busy")));
        let slow: Result<(), Failure<()>> = retry(2, LIMIT, || async {
            tokio::time::sleep(Duration::from_secs(5)).await;
            Ok(())
        })
        .await;
        assert_eq!(slow, Err(Failure::TimedOut));
    }
```

```quiz
What does cancellation safety mean?
- A function cannot be cancelled
+ A future can be dropped at any `await` without loss of data
- Destructors run after cancellation
> It matters mainly for futures used in `select!` inside a loop.
When is `std::sync::Mutex` appropriate in async code?
- Never
+ When the lock is held briefly and not across an `await`
- Only with a single-threaded runtime
> It is faster than the async mutex in this case.
What happens to a task whose future returns `Pending` without registering its waker? (from chapter 45)
- It is polled repeatedly
+ It is never polled again
- It is cancelled
> The executor receives no notification for it.
```
