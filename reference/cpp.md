## Basics

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| `int`, `long long`, `size_t` | `i32`, `i64`, `usize` | The size is part of the name. Conversions are explicit | [4](/learn/values/) |
| `const auto x = 1;` | `let x = 1;` | Immutable by default | [4](/learn/values/) |
| `auto x = 1;` | `let mut x = 1;` | `mut` is a property of the variable | [4](/learn/values/) |
| `constexpr int N = 4;` | `const N: i32 = 4;` | Copied to each use | [49](/learn/const/) |
| `static_cast<int>(x)` | `i32::from(x)`, `i32::try_from(x)?`, `x as i32` | `as` truncates | [4](/learn/values/) |
| `c ? a : b` | `if c { a } else { b }` | `if` is an expression | [5](/learn/expressions/) |
| `for (int i = 0; i < n; ++i)` | `for i in 0..n` | | [5](/learn/expressions/) |
| `for (auto& x : v)` | `for x in &mut v` | `&v` for read access, `v` to consume | [22](/learn/iterators/) |
| `while (true)` | `loop` | Can return a value with `break` | [5](/learn/expressions/) |
| `switch` | `match` | Exhaustive, no fall-through | [8](/learn/patterns/) |
| `void` | `()` | An ordinary type with one value | [5](/learn/expressions/) |
| `[[noreturn]]` | `-> !` | | [25](/learn/panics/) |
| `auto [a, b] = pair;` | `let (a, b) = pair;` | Works for structs and enums as well | [8](/learn/patterns/) |
| `namespace` | `mod` | Also controls visibility | [9](/learn/modules/) |
| `#include "x.h"` | `mod x;`, `use crate::x::Item;` | No header files | [9](/learn/modules/) |

## Types

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| `struct`, `class` | `struct` with `impl` | Private by default, for structs too | [6](/learn/structs/) |
| `enum class` | `enum` | Variants can contain data | [7](/learn/enums/) |
| `std::variant<A, B>` | `enum E { A(A), B(B) }` | | [7](/learn/enums/) |
| `std::visit` | `match` | | [8](/learn/patterns/) |
| `std::optional<T>` | `Option<T>` | Access only after a check | [7](/learn/enums/) |
| `std::expected<T, E>` | `Result<T, E>` | `?` propagates errors | [24](/learn/errors/) |
| `std::tuple<A, B>` | `(A, B)` | | [4](/learn/values/) |
| `std::any` | `Box<dyn Any>` | | [20](/learn/dyn/) |
| `union` | `union`, usually an `enum` | Reading a field is unsafe | [51](/learn/unsafe/) |
| Constructor | `fn new(...) -> Self` | An ordinary function by convention | [6](/learn/structs/) |
| Default member initialisers | `impl Default` | `Point { x: 1, ..Default::default() }` | [6](/learn/structs/) |
| `this` | `self`, `&self`, `&mut self` | Always explicit | [6](/learn/structs/) |
| `using T = X;` | `type T = X;` | | [6](/learn/structs/) |

## Ownership and pointers

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| `std::move(x)` | `x` | Moving is the default. The source cannot be used again | [10](/learn/moves/) |
| Copy constructor | `.clone()`, or `Copy` for simple types | Never implicit, except for `Copy` | [10](/learn/moves/) |
| Move constructor | Not available | A move copies the bytes | [10](/learn/moves/) |
| Destructor | `impl Drop` | Not called for moved values | [11](/learn/drop/) |
| `const T&` | `&T` | Not null, no modification by others | [12](/learn/borrowing/) |
| `T&` | `&mut T` | Exclusive | [12](/learn/borrowing/) |
| `T*` | `Option<&T>`, `*const T` | Raw pointers only in unsafe code | [53](/learn/raw-pointers/) |
| `std::unique_ptr<T>` | `Box<T>` | Never null | [27](/learn/smart-pointers/) |
| `std::shared_ptr<T>` | `Arc<T>`, or `Rc<T>` in one thread | Read access only | [27](/learn/smart-pointers/) |
| `std::weak_ptr<T>` | `Weak<T>` | | [27](/learn/smart-pointers/) |
| `mutable` | `Cell<T>`, `RefCell<T>` | | [27](/learn/smart-pointers/) |
| `std::span<T>` | `&[T]`, `&mut [T]` | | [13](/learn/slices/) |
| `std::exchange(x, v)` | `std::mem::replace(&mut x, v)` | `mem::take` uses the default value | [16](/learn/repairs/) |

## Templates and polymorphism

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| `template <typename T>` | `fn f<T>(...)` | Checked at the definition | [17](/learn/generics/) |
| `concept` | `trait` | Implemented explicitly with `impl` | [18](/learn/traits/) |
| `requires C<T>` | `where T: C` | | [18](/learn/traits/) |
| Abstract class | `dyn Trait` | The vtable pointer is in the reference | [20](/learn/dyn/) |
| Inheritance | Composition, traits | No inheritance of data | [18](/learn/traits/) |
| `template <int N>` | `<const N: usize>` | | [19](/learn/associated/) |
| Member type `T::value_type` | Associated type `T::Item` | | [19](/learn/associated/) |
| Specialisation | Not available in stable Rust | | [17](/learn/generics/) |
| Function overloading | Traits, or different names | | [18](/learn/traits/) |
| Default arguments | `Option`, a builder, or `Default` | | [34](/learn/api/) |
| `operator+` | `impl Add` | | [23](/learn/operators/) |
| `operator<=>` | `#[derive(PartialOrd, Ord)]` | | [23](/learn/operators/) |
| `auto f = [&](int x) { ... };` | `let f = \|x: i32\| { ... };` | Captures are inferred, `move` captures by value | [21](/learn/closures/) |
| `std::function<int(int)>` | `Box<dyn Fn(i32) -> i32>` | | [21](/learn/closures/) |
| `#define` | `macro_rules!` | Operates on syntax, hygienic | [47](/learn/macro-rules/) |

## Standard library

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| `std::vector<T>` | `Vec<T>` | | [26](/learn/collections/) |
| `std::array<T, N>` | `[T; N]` | | [4](/learn/values/) |
| `std::string` | `String` | Always valid UTF-8 | [28](/learn/text/) |
| `std::string_view` | `&str` | | [13](/learn/slices/) |
| `std::map` | `BTreeMap` | | [26](/learn/collections/) |
| `std::unordered_map` | `HashMap` | | [26](/learn/collections/) |
| `m[key] += 1` | `*m.entry(key).or_default() += 1` | One lookup | [26](/learn/collections/) |
| `std::priority_queue` | `BinaryHeap` | `Reverse` for a minimum heap | [26](/learn/collections/) |
| `std::deque` | `VecDeque` | A ring buffer | [26](/learn/collections/) |
| `std::sort(v.begin(), v.end())` | `v.sort()`, `v.sort_unstable()` | `sort` is stable | [26](/learn/collections/) |
| `std::ranges::views::filter` | `.iter().filter(...)` | | [22](/learn/iterators/) |
| `std::accumulate` | `.sum()`, `.fold(...)` | | [22](/learn/iterators/) |
| `std::format("{:.2f}", x)` | `format!("{x:.2}")` | Checked at compile time | [28](/learn/text/) |
| `std::cout << x` | `println!("{x}")` | Requires `Display` | [28](/learn/text/) |
| `std::ifstream` | `BufReader::new(File::open(path)?)` | | [29](/learn/io/) |

## Errors and concurrency

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| `throw`, `catch` | `Result` and `?` | Errors are part of the signature | [24](/learn/errors/) |
| `noexcept` | No counterpart | Any function may panic | [25](/learn/panics/) |
| `assert(c)` | `debug_assert!(c)`, `assert!(c)` | `assert!` remains in release builds | [25](/learn/panics/) |
| `static_assert(c)` | `const _: () = assert!(c);` | | [49](/learn/const/) |
| `std::jthread` | `std::thread::scope`, `thread::spawn` | | [36](/learn/threads/) |
| `std::mutex` with `lock_guard` | `Mutex<T>` | The data is inside the lock | [37](/learn/locks/) |
| `std::shared_mutex` | `RwLock<T>` | | [37](/learn/locks/) |
| `std::condition_variable` | `Condvar` | | [37](/learn/locks/) |
| `std::atomic<int>` | `AtomicI32` | The ordering is always stated | [38](/learn/atomics/) |
| `std::call_once` | `OnceLock`, `LazyLock` | | [49](/learn/const/) |
| `co_await x` | `x.await` | Futures are lazy | [43](/learn/async-await/) |
| `extern "C"` | `extern "C"` | `cxx` for C++ types | [56](/learn/ffi/) |
| `reinterpret_cast` | `transmute`, pointer casts | Safe alternatives exist for most uses | [52](/learn/layout/) |

## Tools

| C++ | Rust | Notes | Chapter |
|---|---|---|---|
| CMake, vcpkg, Conan | `cargo` | Build, dependencies and tests | [30](/learn/cargo/) |
| GoogleTest, Catch2 | `#[test]`, `cargo test` | Built in | [31](/learn/testing/) |
| Doxygen | `cargo doc` | Examples are compiled and tested | [32](/learn/rustdoc/) |
| clang-tidy | `cargo clippy` | | [33](/learn/lints/) |
| clang-format | `cargo fmt` | | [33](/learn/lints/) |
| UBSan, ASan | Miri, and the same sanitisers on nightly | | [58](/learn/ub/) |
| libFuzzer | `cargo fuzz` | | [31](/learn/testing/) |
