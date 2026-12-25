---
title: Embedded systems, no_std and WebAssembly
lead: Programs without an operating system or allocator, safe access to hardware, and compiling Rust for the browser.
minutes: 25
sources:
- The Embedded Rust Book <https://docs.rust-embedded.org/book/>
- The Reference, The no_std attribute <https://doc.rust-lang.org/reference/names/preludes.html#the-no_std-attribute>
- Embassy <https://embassy.dev/>
- The wasm-bindgen Guide <https://wasm-bindgen.github.io/wasm-bindgen/>
---
The standard library consists of three layers:

| Crate | Requires | Contains |
|---|---|---|
| `core` | Nothing | Primitive types, `Option`, iterators, slices, `fmt`, atomics, futures |
| `alloc` | An allocator | `Box`, `Vec`, `String`, `Rc`, `Arc`, `BTreeMap` |
| `std` | An operating system | Files, network, threads, time, `HashMap` |

With `#![no_std]`, a crate is linked with `core` only. It can use `alloc` with `extern crate alloc;`. In C++, the corresponding term is a freestanding implementation.

## Libraries without std

Many libraries can support both environments:

```rust show title="src/lib.rs"
#![cfg_attr(not(feature = "std"), no_std)]
extern crate alloc;

use alloc::vec::Vec;
use core::fmt;
```

Import from `core` and `alloc` instead of `std` wherever possible. The Clippy lints `std_instead_of_core` and `std_instead_of_alloc` assist with this. `core::error::Error` is available, so error types do not require `std`.

## A program for a microcontroller

```rust show
#![no_std]
#![no_main]

use cortex_m_rt::entry;
use panic_halt as _; // Defines the behaviour in case of a panic.

#[entry]
fn main() -> ! {
    let peripherals = pac::Peripherals::take().unwrap();
    let mut led = peripherals.GPIOA.split().pa5.into_push_pull_output();
    loop {
        led.toggle();
        cortex_m::asm::delay(8_000_000);
    }
}
```

Without an operating system, three elements are missing: the start-up code, the panic handler and the memory layout. The crates `cortex-m-rt` and `panic-halt` and a linker script provide them. The tool `probe-rs` transfers the program and displays its output.

## Hardware as types

Hardware is controlled through registers at fixed addresses. The accesses must be **volatile**, because the compiler would otherwise combine or remove them.

```rust
use std::ptr::{read_volatile, write_volatile};

/// A register that must be accessed with volatile operations.
struct Register(*mut u32);

impl Register {
    fn modify(&mut self, f: impl FnOnce(u32) -> u32) {
        // SAFETY: the creator guarantees that the address is valid.
        unsafe { write_volatile(self.0, f(read_volatile(self.0))) }
    }
}

fn main() {
    let mut memory = 0b0001u32; // Represents a hardware register.
    let mut r = Register(&raw mut memory);
    r.modify(|v| v | 0b1000);
    println!("{memory:04b}");
}
```

Embedded libraries represent the configuration in the type. A pin that is configured as an input has no method to set its level:

```rust predict fails=E0599
use std::marker::PhantomData;

struct Input;
struct Output;

struct Pin<Mode> {
    high: bool,
    _mode: PhantomData<Mode>,
}

impl Pin<Input> {
    fn new() -> Self {
        Pin { high: false, _mode: PhantomData }
    }
    fn into_output(self) -> Pin<Output> {
        Pin { high: false, _mode: PhantomData }
    }
}

impl Pin<Output> {
    fn set_high(&mut self) {
        self.high = true;
    }
}

fn main() {
    let mut pin = Pin::new();
    pin.set_high();
    let mut pin = pin.into_output();
    pin.set_high();
}
```

This is the **typestate** pattern from chapter 34. Ownership also ensures that two parts of a program cannot configure the same peripheral, because `Peripherals::take` returns the value only once.

The traits of the crate `embedded-hal`, such as `OutputPin` and `SpiDevice`, are a common interface. A driver written for these traits works with all microcontrollers that implement them.

## Concurrency without an operating system

Interrupts can occur at any time and access the same data as the main program. A `static` requires `Sync`, so the compiler rejects unprotected access. `critical_section::Mutex` disables interrupts during the access.

**Embassy** is an async runtime for microcontrollers. Tasks are stored in static memory, and the processor sleeps while no task is ready. This is possible because futures need no allocator and no threads (chapter 43).

## WebAssembly

This page runs Rust as WebAssembly. The most common target for libraries in the browser is `wasm32-unknown-unknown`. The tool `wasm-bindgen` generates the connection between Rust and JavaScript.

```rust show
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn count_words(text: &str) -> usize {
    text.split_whitespace().count()
}
```

```sh
wasm-pack build --target web
```

- WebAssembly has linear memory. A `&str` argument is copied from JavaScript into this memory. Transfer large data rarely, and in one piece.
- The target has no operating system: `std::fs` returns errors, and starting a thread fails. The target `wasm32-wasip1` and its successors provide files and time through an interface of the host.
- For small files, use `opt-level = "z"`, `lto = true` and `panic = "abort"`, followed by `wasm-opt`.

:::cpp
Emscripten provides an environment for C++ that is similar to POSIX. `wasm-bindgen` pursues a different approach: it exposes the interfaces of the browser directly as Rust types.
:::

:::rule
A `no_std` executable requires exactly one `#[panic_handler]` with the type `fn(&PanicInfo) -> !`. If `alloc` is used, it also requires a `#[global_allocator]`. A library should define neither.
:::

```rust exercise title="Format a number without an allocator"
/// Text with a maximum length, stored without an allocation.
/// Use only items that are also available in `core`.
pub struct Text<const N: usize> {
    bytes: [u8; N],
    len: usize,
}

impl<const N: usize> Text<N> {
    pub const fn new() -> Self {
        Text { bytes: [0; N], len: 0 }
    }
    pub fn as_str(&self) -> &str {
        core::str::from_utf8(&self.bytes[..self.len]).unwrap_or("")
    }
}

// Implement core::fmt::Write, so that write!(text, "{}", n) works.
// If the text does not fit completely, return an error and add nothing.
--- hint
The trait requires `fn write_str(&mut self, s: &str) -> fmt::Result`. `self.bytes.get_mut(self.len..self.len + s.len())` returns `None` if there is not enough space.
--- solution
use core::fmt;

/// Text with a maximum length, stored without an allocation.
pub struct Text<const N: usize> {
    bytes: [u8; N],
    len: usize,
}

impl<const N: usize> Text<N> {
    pub const fn new() -> Self {
        Text { bytes: [0; N], len: 0 }
    }
    pub fn as_str(&self) -> &str {
        core::str::from_utf8(&self.bytes[..self.len]).unwrap_or("")
    }
}

impl<const N: usize> fmt::Write for Text<N> {
    fn write_str(&mut self, s: &str) -> fmt::Result {
        let end = self.len + s.len();
        let target = self.bytes.get_mut(self.len..end).ok_or(fmt::Error)?;
        target.copy_from_slice(s.as_bytes());
        self.len = end;
        Ok(())
    }
}
--- tests
    use core::fmt::Write;
    #[test]
    fn formats() {
        let mut t = Text::<12>::new();
        write!(t, "{} °C", 21.5).unwrap();
        assert_eq!(t.as_str(), "21.5 °C");
    }
    #[test]
    fn reports_missing_space() {
        let mut t = Text::<4>::new();
        assert!(t.write_str("abc").is_ok());
        assert!(t.write_str("de").is_err());
        assert_eq!(t.as_str(), "abc");
    }
```

```quiz
Which crate contains `Vec`?
- `core`
+ `alloc`
- Only `std`
> `std` re-exports it. It requires an allocator but no operating system.
Why are accesses to hardware registers volatile?
- They are faster
+ The compiler must not remove, combine or reorder them with other volatile accesses
- They are atomic
> Volatile accesses are not a mechanism for synchronising threads.
Why does an unnecessary `format!` in a loop cost time? (from chapter 59)
+ It allocates a new string in each iteration
- It acquires a lock
- It is evaluated at run time
> `write!` into an existing buffer avoids the allocation.
```
