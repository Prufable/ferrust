---
title: Pin and self-referential values
lead: Why some values must not move, what `Pin` guarantees, and how to use pinned values in practice.
minutes: 25
sources:
- std::pin <https://doc.rust-lang.org/std/pin/index.html>
- RFC 2349, Pin <https://rust-lang.github.io/rfcs/2349-pin.html>
- Asynchronous Programming in Rust, Pinning <https://rust-lang.github.io/async-book/part-reference/pinning.html>
---
Chapter 10 stated that every Rust value can be moved by copying its bytes. This is a problem for values that contain pointers to themselves, and async functions create such values:

```rust show
async fn parse(socket: Socket) -> usize {
    let mut buffer = [0u8; 256];
    let text = read_into(&mut buffer).await; // borrows `buffer`
    log(text).await;
    text.len()
}
```

While the future is suspended at the second `await`, it contains both `buffer` and `text`, a reference to `buffer`.

```memory title="Moving a self-referential future"
> The future is stored at address 0x100. Its field `text` points to its own field `buffer`.
future at 0x100: buffer "GET /" | text -> 0x100
===
> If the bytes are copied to 0x900, `text` still points to the old location, which may be reused.
~future at 0x100: buffer "GET /" | text -> 0x100
+future at 0x900: buffer "GET /" | ~text -> 0x100
```

In C++, a type in this situation defines or deletes its move constructor. Rust has no move constructors, so it needs a different mechanism: once such a value has been polled, it must not be moved again.

## The guarantee

`Pin<P>` wraps a pointer type `P`, such as `&mut T` or `Box<T>`. It guarantees that the value it points to stays at its address until it is dropped. The guarantee applies to the value and not to the pointer: a `Pin<Box<T>>` can be moved freely.

`Pin` works by restricting access. A `Pin<&mut T>` does not provide a `&mut T` in safe code, because `std::mem::swap` or `replace` could then move the value.

## Unpin

Most types have no pointers to themselves, and moving them is always harmless. They implement the auto trait `Unpin`, and for them `Pin` has no effect: `Pin::new` and `get_mut` are available.

```rust predict fails=E0277
use std::pin::Pin;

async fn work() {}

fn main() {
    let mut number = 5;
    let pinned = Pin::new(&mut number);
    println!("{pinned}");

    let mut future = work();
    let pinned = Pin::new(&mut future);
}
```

Futures of async functions do not implement `Unpin`. The marker `PhantomPinned` removes `Unpin` from a type that you define.

## Pinning a value

| Method | Location | Use |
|---|---|---|
| `pin!(future)` | The current stack frame | Polling a future locally |
| `Box::pin(future)` | The heap | Storing or returning a future |
| `future.await` | Inside the surrounding future | The usual case, handled by the compiler |

```rust
use std::future::Future;
use std::pin::{Pin, pin};
use std::task::{Context, Poll, Waker};

async fn value(n: u32) -> u32 {
    n
}

fn poll_once<F: Future>(future: Pin<&mut F>) -> Option<F::Output> {
    match future.poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(v) => Some(v),
        Poll::Pending => None,
    }
}

fn main() {
    let on_stack = pin!(value(1));
    println!("{:?}", poll_once(on_stack));

    // Different futures in one collection.
    let mut tasks: Vec<Pin<Box<dyn Future<Output = u32>>>> = vec![Box::pin(value(2)), Box::pin(async { 3 })];
    for task in &mut tasks {
        let mut cx = Context::from_waker(Waker::noop());
        println!("{:?}", task.as_mut().poll(&mut cx));
    }
}
```

`pin!` takes ownership of the value, so it cannot be moved afterwards by accident. `as_mut()` reborrows a pinned pointer, because `poll` takes `Pin<&mut Self>` by value.

In application code, `Pin` appears in three situations: polling a future repeatedly in a loop with `select!`, storing boxed futures, and implementing `Future` or `Stream` manually.

## Projection

A manual implementation of `Future` for a wrapper needs access to its fields. For each field a decision is required: **structural** pinning, where `Pin<&mut Wrapper>` gives `Pin<&mut Field>`, or no pinning, where it gives `&mut Field`. The crate `pin-project-lite` generates this code safely:

```rust show title="With pin-project-lite"
pin_project! {
    pub struct Counted<F> {
        #[pin]
        inner: F,
        polls: u32,
    }
}

impl<F: Future> Future for Counted<F> {
    type Output = (F::Output, u32);
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        let this = self.project();
        *this.polls += 1;                       // &mut u32
        this.inner.poll(cx).map(|v| (v, *this.polls)) // Pin<&mut F>
    }
}
```

If all fields are `Unpin`, no projection is needed, and `Pin::get_mut` or `&mut *self` is sufficient. This is why the exercises in the previous chapters worked without it.

:::cpp
A type with `Foo(Foo&&) = delete` can never be moved. Pinning is more flexible: a future can be moved freely until it is first polled, so it can be returned from functions and stored in containers without additional allocations.
:::

:::rule
A value is **pinned** once a `Pin` pointer to it has been created, unless its type is `Unpin`. From then on, its memory must not be invalidated or reused before its destructor has run. This **drop guarantee** makes intrusive lists possible, in which other objects hold pointers to a pinned element and are updated in its destructor.
:::

```rust exercise title="Limit the number of polls"
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};

/// Polls `inner` at most `limit` times. Completes with Some(output),
/// or with None if the limit is reached first.
/// Must work for futures that are not `Unpin`.
pub struct Limited<F> {
    inner: F,
    limit: u32,
}

pub fn limited<F: Future>(inner: F, limit: u32) -> Limited<F> {
    Limited { inner, limit }
}

impl<F: Future + Unpin> Future for Limited<F> {
    type Output = Option<F::Output>;
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.limit == 0 {
            return Poll::Ready(None);
        }
        self.limit -= 1;
        Pin::new(&mut self.inner).poll(cx).map(Some)
    }
}
--- hint
Store `Pin<Box<F>>` instead of `F`. A pinned box is always `Unpin`, so `Limited` is as well, and the bound `Unpin` can be removed. Poll it with `self.inner.as_mut().poll(cx)`.
--- solution
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};

/// Polls `inner` at most `limit` times. Completes with Some(output),
/// or with None if the limit is reached first.
/// Must work for futures that are not `Unpin`.
pub struct Limited<F> {
    inner: Pin<Box<F>>,
    limit: u32,
}

pub fn limited<F: Future>(inner: F, limit: u32) -> Limited<F> {
    Limited { inner: Box::pin(inner), limit }
}

impl<F: Future> Future for Limited<F> {
    type Output = Option<F::Output>;
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.limit == 0 {
            return Poll::Ready(None);
        }
        self.limit -= 1;
        self.inner.as_mut().poll(cx).map(Some)
    }
}
--- tests
    use std::task::Waker;
    #[test]
    fn stops_at_the_limit() {
        let mut cx = Context::from_waker(Waker::noop());
        let mut f = limited(async { std::future::pending::<()>().await }, 2);
        assert_eq!(Pin::new(&mut f).poll(&mut cx), Poll::Pending);
        assert_eq!(Pin::new(&mut f).poll(&mut cx), Poll::Pending);
        assert_eq!(Pin::new(&mut f).poll(&mut cx), Poll::Ready(None));
    }
    #[test]
    fn passes_the_result() {
        let mut cx = Context::from_waker(Waker::noop());
        let mut f = limited(async { 5 }, 1);
        assert_eq!(Pin::new(&mut f).poll(&mut cx), Poll::Ready(Some(5)));
    }
```

```quiz
What does `Pin<Box<T>>` prevent?
- Moving the box
+ Moving the value inside the box
- Reading the value
> The box is only a pointer, and moving it does not change the address of the value.
Which types implement `Unpin`?
+ Almost all types, except futures of async functions and types that opt out
- Only types stored on the heap
- Only `Copy` types
> For these types, pinning imposes no restriction.
Why does recursion in an async function require a box? (from chapter 43)
+ The generated type would otherwise contain itself and have infinite size
- The stack would overflow
- The compiler cannot call async functions recursively
> A pointer has a fixed size and ends the recursion of the type.
```
