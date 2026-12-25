---
title: Futures and polling
lead: A future is a value that describes a computation. It makes progress only when it is polled, and a waker reports when polling is useful again.
minutes: 25
sources:
- The Rust Programming Language, 17 <https://doc.rust-lang.org/book/ch17-00-async-await.html>
- Asynchronous Programming in Rust <https://rust-lang.github.io/async-book/>
- std::future::Future <https://doc.rust-lang.org/std/future/trait.Future.html>
- std::task <https://doc.rust-lang.org/std/task/index.html>
---
A thread that waits for a network response occupies memory for its stack and requires a context switch to resume. A server with many thousands of connections needs a cheaper representation of waiting. In Rust this is the **future**:

```rust show
pub trait Future {
    type Output;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}

pub enum Poll<T> {
    Ready(T),
    Pending,
}
```

`poll` asks the future to make progress. It returns `Ready` with the result, or `Pending` if it has to wait. It must not block. (`Pin` is explained in chapter 44 and can be ignored for now.)

## Futures are lazy

Calling an `async fn` creates a future and executes none of its body.

```rust
use std::pin::pin;
use std::task::{Context, Poll, Waker};

async fn answer() -> u32 {
    println!("running");
    42
}

fn main() {
    let future = answer();
    println!("created");

    let mut future = pin!(future);
    let mut cx = Context::from_waker(Waker::noop());
    if let Poll::Ready(n) = future.as_mut().poll(&mut cx) {
        println!("result {n}");
    }
}
```

The compiler warns if a future is created and never used. `std::async` in C++ and promises in JavaScript start immediately; Rust futures do not. As a consequence, a future can be cancelled at any time by dropping it, and combining futures requires no allocation.

## Writing a future

The following future becomes ready after it has been polled a given number of times.

```rust
use std::future::Future;
use std::pin::{Pin, pin};
use std::task::{Context, Poll, Waker};

struct AfterPolls {
    remaining: u32,
}

impl Future for AfterPolls {
    type Output = &'static str;

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.remaining == 0 {
            return Poll::Ready("done");
        }
        self.remaining -= 1;
        // Request another call. Without this, an executor may never poll again.
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

fn main() {
    let mut future = pin!(AfterPolls { remaining: 2 });
    let mut cx = Context::from_waker(Waker::noop());
    let mut polls = 0;
    loop {
        polls += 1;
        match future.as_mut().poll(&mut cx) {
            Poll::Ready(text) => break println!("{text} after {polls} polls"),
            Poll::Pending => println!("pending"),
        }
    }
}
```

## Wakers

Polling in a loop, as above, wastes processor time. An **executor** therefore polls a future only when it is likely to make progress. It passes a `Waker` in the `Context`. A future that returns `Pending` must ensure that `wake` is called on this waker when its condition is met, for example by a timer or by the event queue of the operating system.

```order title="Order the events when a task waits for a socket"
The executor polls the task
The future tries to read from the socket, and no data is available
The future registers its waker with the I/O driver and returns `Pending`
The executor runs other tasks, or suspends its thread
The operating system reports that the socket is readable
The I/O driver calls `wake`, which places the task in the ready queue
The executor polls the task again, and the read succeeds
```

The following future is completed by another thread and shows the complete contract.

```rust
use std::future::Future;
use std::pin::{Pin, pin};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};
use std::time::Duration;

#[derive(Default)]
struct Shared {
    done: bool,
    waker: Option<Waker>,
}

struct Sleep(Arc<Mutex<Shared>>);

fn sleep(time: Duration) -> Sleep {
    let shared = Arc::new(Mutex::new(Shared::default()));
    let timer = Arc::clone(&shared);
    thread::spawn(move || {
        thread::sleep(time);
        let mut shared = timer.lock().unwrap();
        shared.done = true;
        if let Some(waker) = shared.waker.take() {
            waker.wake();
        }
    });
    Sleep(shared)
}

impl Future for Sleep {
    type Output = ();
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        let mut shared = self.0.lock().unwrap();
        if shared.done {
            return Poll::Ready(());
        }
        // Store the waker of the most recent poll: the task may have moved.
        shared.waker = Some(cx.waker().clone());
        Poll::Pending
    }
}

struct Unpark(Thread);
impl Wake for Unpark {
    fn wake(self: Arc<Self>) {
        self.0.unpark();
    }
}

/// Runs one future on the current thread.
fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let waker = Waker::from(Arc::new(Unpark(thread::current())));
    let mut cx = Context::from_waker(&waker);
    loop {
        match future.as_mut().poll(&mut cx) {
            Poll::Ready(value) => return value,
            Poll::Pending => thread::park(),
        }
    }
}

fn main() {
    block_on(async {
        println!("waiting");
        sleep(Duration::from_millis(20)).await;
        println!("finished");
    });
}
```

`block_on` is a complete executor for a single future.

:::cpp
C++20 coroutines are similar in purpose. A C++ coroutine is resumed through its handle by whoever completes the operation. A Rust future is polled from the outside, and the waker only requests a poll. The size of a Rust future is known at compile time, so it needs no heap allocation of its own.
:::

:::rule
After `poll` has returned `Ready`, the future must not be polled again; the result is unspecified but not undefined behaviour. When `Pending` is returned, only the waker of the most recent call has to be notified. Wakers are `Send` and `Sync`, and calling `wake` more often than necessary is permitted.
:::

```rust exercise title="Wait for two futures"
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};

type Boxed<T> = Pin<Box<dyn Future<Output = T>>>;

/// Completes with both results when both futures have finished.
pub struct Join<A, B> {
    a: Boxed<A>,
    b: Boxed<B>,
    a_done: Option<A>,
    b_done: Option<B>,
}

pub fn join<A, B>(a: impl Future<Output = A> + 'static, b: impl Future<Output = B> + 'static) -> Join<A, B> {
    Join { a: Box::pin(a), b: Box::pin(b), a_done: None, b_done: None }
}

impl<A: Unpin, B: Unpin> Future for Join<A, B> {
    type Output = (A, B);
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<(A, B)> {
        todo!()
    }
}
--- hint
`let this = &mut *self;`. For each future whose result is still `None`, call `this.a.as_mut().poll(cx)` and store a `Ready` value. A finished future must not be polled again.
--- solution
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};

type Boxed<T> = Pin<Box<dyn Future<Output = T>>>;

/// Completes with both results when both futures have finished.
pub struct Join<A, B> {
    a: Boxed<A>,
    b: Boxed<B>,
    a_done: Option<A>,
    b_done: Option<B>,
}

pub fn join<A, B>(a: impl Future<Output = A> + 'static, b: impl Future<Output = B> + 'static) -> Join<A, B> {
    Join { a: Box::pin(a), b: Box::pin(b), a_done: None, b_done: None }
}

impl<A: Unpin, B: Unpin> Future for Join<A, B> {
    type Output = (A, B);
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<(A, B)> {
        let this = &mut *self;
        if this.a_done.is_none()
            && let Poll::Ready(value) = this.a.as_mut().poll(cx)
        {
            this.a_done = Some(value);
        }
        if this.b_done.is_none()
            && let Poll::Ready(value) = this.b.as_mut().poll(cx)
        {
            this.b_done = Some(value);
        }
        match (this.a_done.take(), this.b_done.take()) {
            (Some(a), Some(b)) => Poll::Ready((a, b)),
            (a, b) => {
                this.a_done = a;
                this.b_done = b;
                Poll::Pending
            }
        }
    }
}
--- tests
    use std::task::Waker;

    /// Pending `n` times, then ready. Panics if it is polled again.
    struct Later(u32, bool);
    impl Future for Later {
        type Output = u32;
        fn poll(mut self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<u32> {
            assert!(!self.1, "polled after completion");
            if self.0 == 0 {
                self.1 = true;
                return Poll::Ready(7);
            }
            self.0 -= 1;
            Poll::Pending
        }
    }

    #[test]
    fn waits_for_both() {
        let mut joined = join(Later(0, false), Later(2, false));
        let mut cx = Context::from_waker(Waker::noop());
        assert_eq!(Pin::new(&mut joined).poll(&mut cx), Poll::Pending);
        assert_eq!(Pin::new(&mut joined).poll(&mut cx), Poll::Pending);
        assert_eq!(Pin::new(&mut joined).poll(&mut cx), Poll::Ready((7, 7)));
    }
```

```quiz
What happens when an `async fn` is called?
- Its body runs up to the first `await`
+ A future is created, and none of the body runs
- A new thread is started
> Execution begins with the first call of `poll`.
What must a future do before it returns `Pending`?
- Store its result
+ Arrange for the waker to be notified
- Block until progress is possible
> Otherwise the executor has no reason to poll it again.
What does Loom test? (from chapter 41)
- The speed of concurrent code
+ All relevant schedules of a small concurrent test
- Random schedules on real hardware
> It also explores the results that weak memory orderings permit.
```
