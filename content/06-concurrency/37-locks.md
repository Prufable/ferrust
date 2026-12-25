---
title: Locks and channels
lead: `Mutex`, `RwLock`, `Condvar` and message passing, guard lifetimes, and the prevention of deadlocks.
minutes: 25
sources:
- The Rust Programming Language, 16.2 and 16.3 <https://doc.rust-lang.org/book/ch16-02-message-passing.html>
- std::sync <https://doc.rust-lang.org/std/sync/index.html>
- std::sync::mpsc <https://doc.rust-lang.org/std/sync/mpsc/index.html>
---
In C++, a mutex and the data it protects are separate, and only convention connects them.

```compare
std::mutex m;
std::vector<int> items;  // protected by m

{
    std::lock_guard lock(m);
    items.push_back(1);
}
items.push_back(2);      // compiles
---
let items = Mutex::new(Vec::new());

{
    let mut guard = items.lock().unwrap();
    guard.push(1);
}
// items.push(2);        // no such method
```

`Mutex<T>` contains its data. The only access is through the guard that `lock` returns, and the guard releases the lock when it is dropped.

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let handles: Vec<_> = (0..4)
        .map(|_| {
            let counter = Arc::clone(&counter);
            thread::spawn(move || {
                for _ in 0..1000 {
                    *counter.lock().unwrap() += 1;
                }
            })
        })
        .collect();
    for h in handles {
        h.join().unwrap();
    }
    println!("{}", counter.lock().unwrap());
}
```

`Arc<Mutex<T>>` combines shared ownership with exclusive access. A mutex in a `static` needs no `Arc`, because `Mutex::new` is a `const fn`.

## Lifetime of a guard

A guard that is stored in a variable lives until the end of the block. A temporary guard lives until the end of the statement, and in the scrutinee of a `match` that includes all arms.

```rust
use std::sync::Mutex;

fn main() {
    let queue = Mutex::new(vec![3, 2, 1]);

    // The guard is dropped at the end of this statement.
    let next = queue.lock().unwrap().pop();

    match next {
        Some(n) => queue.lock().unwrap().push(n * 10),
        None => println!("empty"),
    }
    println!("{:?}", queue.lock().unwrap());
}
```

If `queue.lock().unwrap().pop()` were written directly after `match`, the guard would still exist when the arm calls `lock` again, and the program would deadlock. Clippy reports this as `significant_drop_in_scrutinee`.

## Deadlocks

A deadlock requires that threads wait for each other in a cycle. The following two threads acquire the same locks in opposite order.

```interleave title="Produce a deadlock"
shared a=0 b=0
thread 1
lock a :: lock a
lock b :: lock b
transfer, then unlock both :: unlock a; unlock b
thread 2
lock b :: lock b
lock a :: lock a
transfer, then unlock both :: unlock a; unlock b
bug: stuck
won: Each thread holds one lock and waits for the other. If all threads acquire the locks in the same order, this state cannot occur.
```

Rules that prevent deadlocks: acquire locks in a fixed order, hold them for a short time, do not call unknown code such as callbacks while holding one, and do not block on a channel or thread that needs the same lock.

## RwLock

`RwLock<T>` permits several readers or one writer. It is useful if reads are frequent and take a significant amount of time. For short critical sections, a `Mutex` is usually faster, because an `RwLock` must also update shared state for each reader. Whether readers or writers have priority depends on the platform.

## Condvar

A condition variable lets a thread wait until a condition on protected data becomes true. As in C++, wake-ups can be spurious, so the condition must be checked again. `wait_while` does this.

```rust
use std::collections::VecDeque;
use std::sync::{Condvar, Mutex};
use std::thread;

#[derive(Default)]
struct Queue {
    items: Mutex<VecDeque<i32>>,
    not_empty: Condvar,
}

impl Queue {
    fn push(&self, n: i32) {
        self.items.lock().unwrap().push_back(n);
        self.not_empty.notify_one();
    }
    fn pop(&self) -> i32 {
        let guard = self.items.lock().unwrap();
        let mut guard = self.not_empty.wait_while(guard, |q| q.is_empty()).unwrap();
        guard.pop_front().unwrap()
    }
}

fn main() {
    let queue = Queue::default();
    thread::scope(|s| {
        let consumer = s.spawn(|| (0..3).map(|_| queue.pop()).sum::<i32>());
        for n in [1, 2, 3] {
            queue.push(n);
        }
        println!("{}", consumer.join().unwrap());
    });
}
```

## Channels

A channel transfers ownership of values between threads. After `send`, the sender can no longer access the value, so no lock is required.

```rust predict fails=E0382
use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let text = String::from("ready");
        tx.send(text).unwrap();
        println!("sent {text}");
    });
    println!("{}", rx.recv().unwrap());
}
```

`mpsc` stands for multiple producer, single consumer. Senders can be cloned. The receiver is an iterator that ends when all senders have been dropped.

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::sync_channel(2);
    for id in 0..3 {
        let tx = tx.clone();
        thread::spawn(move || tx.send(id * 10).unwrap());
    }
    drop(tx);

    let mut results: Vec<i32> = rx.iter().collect();
    results.sort();
    println!("{results:?}");
}
```

Without `drop(tx)`, the original sender would still exist and the loop would never end. `channel` is unbounded, while `sync_channel(n)` blocks the sender when `n` messages are waiting. Bounded channels are preferable in production, because they limit memory use if the consumer is slow.

Use a channel to transfer work or results, and a lock for shared state that several threads read and update.

:::rule
Unlocking a mutex *synchronises with* the next lock of the same mutex: all writes made before the unlock are visible after the lock. Sending a message synchronises with its reception, and the end of a thread with the return of `join`.
:::

```rust exercise title="A thread pool"
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};

type Job = Box<dyn FnOnce() + Send>;

/// Runs jobs on a fixed number of threads. Dropping the pool waits for all jobs.
pub struct Pool {
    sender: Option<mpsc::Sender<Job>>,
    workers: Vec<JoinHandle<()>>,
}

impl Pool {
    pub fn new(threads: usize) -> Pool {
        let (sender, receiver) = mpsc::channel::<Job>();
        let receiver = Arc::new(Mutex::new(receiver));
        let workers = (0..threads)
            .map(|_| {
                let receiver = Arc::clone(&receiver);
                thread::spawn(move || {
                    todo!("receive and run jobs until the channel is closed")
                })
            })
            .collect();
        Pool { sender: Some(sender), workers }
    }

    pub fn run(&self, job: impl FnOnce() + Send + 'static) {
        todo!()
    }
}

impl Drop for Pool {
    fn drop(&mut self) {
        todo!("close the channel, then join every worker")
    }
}
--- hint
In the worker, write `let job = receiver.lock().unwrap().recv();` as a separate statement, so that the lock is released before the job runs. In `drop`, use `self.sender.take()` and `self.workers.drain(..)`.
--- solution
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};

type Job = Box<dyn FnOnce() + Send>;

/// Runs jobs on a fixed number of threads. Dropping the pool waits for all jobs.
pub struct Pool {
    sender: Option<mpsc::Sender<Job>>,
    workers: Vec<JoinHandle<()>>,
}

impl Pool {
    pub fn new(threads: usize) -> Pool {
        let (sender, receiver) = mpsc::channel::<Job>();
        let receiver = Arc::new(Mutex::new(receiver));
        let workers = (0..threads)
            .map(|_| {
                let receiver = Arc::clone(&receiver);
                thread::spawn(move || {
                    loop {
                        let job = receiver.lock().unwrap().recv();
                        match job {
                            Ok(job) => job(),
                            Err(_) => break,
                        }
                    }
                })
            })
            .collect();
        Pool { sender: Some(sender), workers }
    }

    pub fn run(&self, job: impl FnOnce() + Send + 'static) {
        if let Some(sender) = &self.sender {
            sender.send(Box::new(job)).unwrap();
        }
    }
}

impl Drop for Pool {
    fn drop(&mut self) {
        drop(self.sender.take());
        for worker in self.workers.drain(..) {
            worker.join().unwrap();
        }
    }
}
--- tests
    #[test]
    fn runs_every_job() {
        let sum = Arc::new(Mutex::new(0));
        {
            let pool = Pool::new(3);
            for n in 1..=100 {
                let sum = Arc::clone(&sum);
                pool.run(move || *sum.lock().unwrap() += n);
            }
        }
        assert_eq!(*sum.lock().unwrap(), 5050);
    }
```

```quiz
How is the data in a `Mutex<T>` accessed?
- Directly, after calling `lock`
+ Through the guard that `lock` returns
- Through a raw pointer
> The guard represents the permission to access the data.
When does `for message in rx` end?
- When the channel is empty
+ When all senders have been dropped
- After a timeout
> A forgotten sender keeps the loop waiting indefinitely.
Which property does safe Rust guarantee for concurrent programs? (from chapter 36)
+ No data races
- No deadlocks
- No race conditions
> The other two are possible in safe code.
```
