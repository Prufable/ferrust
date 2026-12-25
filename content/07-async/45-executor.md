---
title: Implementing an executor
lead: A single-threaded executor with a task queue, wakers and a timer, in about one hundred lines of safe code.
minutes: 30
sources:
- Asynchronous Programming in Rust, Build an Executor <https://rust-lang.github.io/async-book/02_execution/04_executor.html>
- std::task::Wake <https://doc.rust-lang.org/std/task/trait.Wake.html>
- Tokio, Making the Tokio scheduler 10x faster <https://tokio.rs/blog/2019-10-scheduler>
---
The standard library defines futures and wakers but contains no executor. This chapter builds one. It has three components:

- **Tasks**: futures that have been spawned
- **A ready queue**: the identifiers of tasks that should be polled
- **A timer**: the first event source

## Tasks and wakers

When a waker is called, the task has to be placed in the ready queue. The waker therefore contains the identifier of the task and a handle to the queue. The trait `Wake` creates a `Waker` from an `Arc`, without unsafe code.

```rust
use std::cell::RefCell;
use std::collections::{BTreeMap, BinaryHeap, HashMap};
use std::cmp::Reverse;
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll, Wake, Waker};
use std::time::{Duration, Instant};

type Task = Pin<Box<dyn Future<Output = ()>>>;

/// Shared with wakers, which may be called from any thread.
#[derive(Default)]
struct ReadyQueue(Mutex<Vec<usize>>);

struct TaskWaker {
    id: usize,
    queue: Arc<ReadyQueue>,
}

impl Wake for TaskWaker {
    fn wake(self: Arc<Self>) {
        self.queue.0.lock().unwrap().push(self.id);
    }
}

#[derive(Default)]
struct Timers {
    deadlines: BinaryHeap<Reverse<(Instant, usize)>>,
    wakers: BTreeMap<usize, Waker>,
    next: usize,
}

/// A handle to the executor. Cloning it is inexpensive.
#[derive(Clone, Default)]
pub struct Executor {
    new_tasks: Rc<RefCell<Vec<Task>>>,
    timers: Rc<RefCell<Timers>>,
}

impl Executor {
    pub fn spawn(&self, future: impl Future<Output = ()> + 'static) {
        self.new_tasks.borrow_mut().push(Box::pin(future));
    }

    pub fn sleep(&self, time: Duration) -> Sleep {
        Sleep { deadline: Instant::now() + time, timers: Rc::clone(&self.timers), registered: false }
    }

    /// Runs until all tasks have finished.
    pub fn run(&self) {
        let queue = Arc::new(ReadyQueue::default());
        let mut tasks: HashMap<usize, (Task, Waker)> = HashMap::new();
        let mut next_id = 0;
        loop {
            for task in self.new_tasks.borrow_mut().drain(..) {
                let waker = Waker::from(Arc::new(TaskWaker { id: next_id, queue: Arc::clone(&queue) }));
                waker.wake_by_ref();
                tasks.insert(next_id, (task, waker));
                next_id += 1;
            }

            let ready = std::mem::take(&mut *queue.0.lock().unwrap());
            for id in &ready {
                // A task may have been woken twice, or have finished already.
                let Some((task, waker)) = tasks.get_mut(id) else { continue };
                if task.as_mut().poll(&mut Context::from_waker(waker)).is_ready() {
                    tasks.remove(id);
                }
            }

            if tasks.is_empty() && self.new_tasks.borrow().is_empty() {
                return;
            }
            if ready.is_empty() {
                self.timers.borrow_mut().wait_for_next();
            }
        }
    }
}

impl Timers {
    /// Suspends the thread until the next deadline and wakes its task.
    fn wait_for_next(&mut self) {
        let Some(Reverse((deadline, id))) = self.deadlines.pop() else {
            panic!("all tasks are waiting, and no timer is active");
        };
        // `sleep` may end slightly early on some systems.
        while Instant::now() < deadline {
            std::thread::sleep(deadline.saturating_duration_since(Instant::now()));
        }
        if let Some(waker) = self.wakers.remove(&id) {
            waker.wake();
        }
    }
}

pub struct Sleep {
    deadline: Instant,
    timers: Rc<RefCell<Timers>>,
    registered: bool,
}

impl Future for Sleep {
    type Output = ();
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        if Instant::now() >= self.deadline {
            return Poll::Ready(());
        }
        if !self.registered {
            self.registered = true;
            let deadline = self.deadline;
            let mut timers = self.timers.borrow_mut();
            let id = timers.next;
            timers.next += 1;
            timers.deadlines.push(Reverse((deadline, id)));
            timers.wakers.insert(id, cx.waker().clone());
        }
        Poll::Pending
    }
}

fn main() {
    let ex = Executor::default();
    for (name, ms) in [("slow", 60), ("fast", 20)] {
        let ex2 = ex.clone();
        ex.spawn(async move {
            for step in 1..=2 {
                ex2.sleep(Duration::from_millis(ms)).await;
                println!("{name} {step}");
            }
        });
    }
    let start = Instant::now();
    ex.run();
    println!("less than the sum of all waits: {}", start.elapsed() < Duration::from_millis(155));
}
```

Two tasks run on one thread. Their waiting times overlap, so the total time is that of the slowest task.

```order title="Order the events for one task in this executor"
`spawn` places the future in `new_tasks`
`run` creates a waker for the task and wakes it once
The task is polled, and `Sleep` registers its deadline and waker
The ready queue is empty, so the thread sleeps until the next deadline
The timer calls `wake`, which adds the identifier to the ready queue
The task is polled again and continues after the `await`
```

## Limitations

A production executor adds the following:

| Aspect | This executor | Tokio |
|---|---|---|
| Event sources | Timer | Timer, sockets, signals, processes |
| Waiting | `thread::sleep` | `epoll`, `kqueue` or IOCP |
| Threads | One | One queue per thread, with work stealing |
| Results of tasks | Not available | `JoinHandle` |
| Fairness | None | Each task has a budget, after which it must yield |
| Panics | End the program | Contained in the task |

The executor polls a task only after it was woken. If a future returns `Pending` without registering its waker, the task is never polled again. In this executor, that leads to the panic in `wait_for_next`. In Tokio the task would wait indefinitely.

:::rule
An executor may poll a task even if it has not been woken, and it may combine several wake-ups into one poll. A future must therefore check its condition in every call of `poll` and must not count its polls.
:::

```rust exercise title="Return results from tasks"
use std::cell::RefCell;
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};

struct State<T> {
    value: Option<T>,
    waker: Option<Waker>,
}

/// A future that completes when the task has finished.
pub struct JoinHandle<T>(Rc<RefCell<State<T>>>);

/// Wraps `future` in a future without a result, which can be spawned,
/// and returns a handle that provides the result.
pub fn with_handle<T: 'static>(
    future: impl Future<Output = T> + 'static,
) -> (Pin<Box<dyn Future<Output = ()>>>, JoinHandle<T>) {
    todo!()
}

impl<T> Future for JoinHandle<T> {
    type Output = T;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<T> {
        todo!()
    }
}
--- hint
The wrapper awaits `future`, stores the value, and then calls `waker.take()` and wakes it. `JoinHandle::poll` takes the value if present, and otherwise stores a clone of its waker. Do not hold the `RefCell` borrow while calling `wake`.
--- solution
use std::cell::RefCell;
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};

struct State<T> {
    value: Option<T>,
    waker: Option<Waker>,
}

/// A future that completes when the task has finished.
pub struct JoinHandle<T>(Rc<RefCell<State<T>>>);

/// Wraps `future` in a future without a result, which can be spawned,
/// and returns a handle that provides the result.
pub fn with_handle<T: 'static>(
    future: impl Future<Output = T> + 'static,
) -> (Pin<Box<dyn Future<Output = ()>>>, JoinHandle<T>) {
    let state = Rc::new(RefCell::new(State { value: None, waker: None }));
    let shared = Rc::clone(&state);
    let task = async move {
        let value = future.await;
        shared.borrow_mut().value = Some(value);
        let waker = shared.borrow_mut().waker.take();
        if let Some(waker) = waker {
            waker.wake();
        }
    };
    (Box::pin(task), JoinHandle(state))
}

impl<T> Future for JoinHandle<T> {
    type Output = T;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<T> {
        let mut state = self.0.borrow_mut();
        match state.value.take() {
            Some(value) => Poll::Ready(value),
            None => {
                state.waker = Some(cx.waker().clone());
                Poll::Pending
            }
        }
    }
}
--- tests
    use std::sync::Arc;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::task::Wake;

    #[derive(Default)]
    struct Count(AtomicU32);
    impl Wake for Count {
        fn wake(self: Arc<Self>) {
            self.0.fetch_add(1, Ordering::Relaxed);
        }
    }

    #[test]
    fn delivers_the_result_and_wakes() {
        let count = Arc::new(Count::default());
        let waker = Waker::from(Arc::clone(&count));
        let mut cx = Context::from_waker(&waker);
        let (mut task, mut handle) = with_handle(async { "done" });
        assert_eq!(Pin::new(&mut handle).poll(&mut cx), Poll::Pending);
        assert_eq!(count.0.load(Ordering::Relaxed), 0);
        assert_eq!(task.as_mut().poll(&mut cx), Poll::Ready(()));
        assert_eq!(count.0.load(Ordering::Relaxed), 1);
        assert_eq!(Pin::new(&mut handle).poll(&mut cx), Poll::Ready("done"));
    }
```

```quiz
What does the waker of this executor do?
- It polls the task
+ It adds the identifier of the task to the ready queue
- It starts a new thread
> The task is polled later by the main loop.
Why must a future check its condition in every poll?
+ It may be polled without having been woken
- The waker may be invalid
- The executor may skip polls
> Wake-ups can also be combined, so the number of polls has no meaning.
What does `pin!` do? (from chapter 44)
- It allocates the value on the heap
+ It fixes the value in the current stack frame
- It makes the value immutable
> `Box::pin` uses the heap instead.
```
