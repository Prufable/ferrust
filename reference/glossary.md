## Terms

### ABI

The binary interface of functions and types: how arguments are passed and how data is stored. Rust has no stable ABI of its own and uses that of C for interoperability. [Chapter 56](/learn/ffi/)

### Aliasing

Two or more pointers refer to the same memory. Rust permits either aliasing or mutation, but not both at the same time. [Chapter 12](/learn/borrowing/)

### Arena

A container that owns many objects and frees them together. Indices into an arena often replace pointers. [Chapter 16](/learn/repairs/)

### Associated type

A type that is determined by the implementation of a trait, such as `Iterator::Item`. [Chapter 19](/learn/associated/)

### Auto trait

A trait that the compiler implements automatically if all fields implement it: `Send`, `Sync`, `Unpin`, `UnwindSafe`. [Chapter 36](/learn/threads/)

### Binding mode

Determines whether a pattern moves, copies or borrows the matched value. [Chapter 8](/learn/patterns/)

### Borrow

A temporary access to a value through a reference without taking ownership. [Chapter 12](/learn/borrowing/)

### Coherence

The rule that at most one implementation of a trait exists for each type. The orphan rule ensures this across crates. [Chapter 18](/learn/traits/)

### Crate

The unit of compilation: a library or an executable. A package contains one or more crates. [Chapter 9](/learn/modules/)

### Deref coercion

The automatic conversion of `&String` to `&str`, and similar conversions, through the trait `Deref`. [Chapter 13](/learn/slices/)

### Discriminant

The number that identifies the variant of an enum. [Chapter 7](/learn/enums/)

### Drop flag

A hidden variable that records at run time whether a value has been moved and must therefore not be dropped. [Chapter 11](/learn/drop/)

### Dyn compatible

A trait that can be used as `dyn Trait`. Formerly called object safe. [Chapter 20](/learn/dyn/)

### Edition

A version of the language surface, such as 2024, which each crate selects. Crates of different editions can be combined. [Chapter 3](/learn/tools/)

### Executor

The component that polls futures until they are complete, for example Tokio. [Chapter 45](/learn/executor/)

### Fat pointer

A pointer with additional information: the length for slices, or the vtable for trait objects. [Chapter 13](/learn/slices/)

### Future

A value that represents an asynchronous computation and makes progress when polled. [Chapter 42](/learn/futures/)

### Hygiene

The property that local variables in a macro do not conflict with those of the caller. [Chapter 47](/learn/macro-rules/)

### Interior mutability

Modification through a shared reference, as provided by `Cell`, `RefCell`, `Mutex` and atomics. Based on `UnsafeCell`. [Chapter 27](/learn/smart-pointers/)

### Lifetime

The part of the program in which a reference is valid. Written as `'a`. [Chapter 14](/learn/lifetimes/)

### Loan

The result of a borrow expression in the borrow checker: a place, a kind of access and the region in which it is active. [Chapter 15](/learn/borrow-checker/)

### MIR

The mid-level intermediate representation of the compiler, on which borrow checking takes place. [Chapter 57](/learn/compiler/)

### Monomorphisation

The generation of a separate version of a generic function for each combination of types. [Chapter 17](/learn/generics/)

### Move

The transfer of ownership. The bytes are copied, and the source can no longer be used. [Chapter 10](/learn/moves/)

### Newtype

A struct with a single field that gives a type a new meaning or new trait implementations. [Chapter 18](/learn/traits/)

### Niche

A bit pattern that is not a valid value of a type and can represent another enum variant. [Chapter 52](/learn/layout/)

### NLL

Non-lexical lifetimes: a borrow ends after its last use, and not at the end of the block. [Chapter 15](/learn/borrow-checker/)

### Panic

The controlled termination of a thread after a programming error, usually by unwinding the stack. [Chapter 25](/learn/panics/)

### Pin

A pointer wrapper that guarantees that the value it points to is not moved. [Chapter 44](/learn/pin/)

### Place

An expression that refers to a memory location, such as `x`, `x.field` or `*p`. Corresponds to an lvalue. [Chapter 5](/learn/expressions/)

### Poisoning

The state of a mutex after a panic while it was locked. [Chapter 37](/learn/locks/)

### Provenance

The part of a pointer that describes which allocation it may access. [Chapter 53](/learn/raw-pointers/)

### Reborrow

The creation of a shorter borrow from an existing reference, for example `&mut *r`. [Chapter 12](/learn/borrowing/)

### Soundness

The property that safe code cannot cause undefined behaviour through an interface. [Chapter 51](/learn/unsafe/)

### Trait object

A value of the type `dyn Trait`, accessed through a pointer with a vtable. [Chapter 20](/learn/dyn/)

### Turbofish

The syntax `::<T>` for explicit type arguments, as in `parse::<i32>()`. [Chapter 17](/learn/generics/)

### Typestate

The representation of an object's state by its type, so that invalid operations do not compile. [Chapter 34](/learn/api/)

### Undefined behaviour

An operation to which the language gives no meaning. The compiler assumes that it does not occur. [Chapter 58](/learn/ub/)

### Unwinding

The execution of destructors during a panic, from the innermost to the outermost function. [Chapter 25](/learn/panics/)

### Variance

The rule for how a relation between lifetimes carries over to types that contain them. [Chapter 54](/learn/variance/)

### Waker

The object with which a future informs its executor that it should be polled again. [Chapter 42](/learn/futures/)

### Zero-cost abstraction

An abstraction whose generated code is as efficient as an equivalent manual implementation. [Chapter 22](/learn/iterators/)

### ZST

Zero-sized type: a type without data, such as `()`. [Chapter 52](/learn/layout/)

## Common compiler errors

### E0106: missing lifetime specifier

A returned reference has no recognisable source. Name the parameter it originates from with a lifetime, or return an owned value. [Chapter 14](/learn/lifetimes/)

### E0277: the trait bound is not satisfied

A type does not implement a required trait. Implement or derive it, or convert the value. For `?`, a `From` conversion of the error type may be missing. [Chapter 18](/learn/traits/)

### E0282: type annotations needed

The compiler cannot determine a type. Add it to the variable, or use `collect::<Vec<_>>()`. [Chapter 17](/learn/generics/)

### E0308: mismatched types

An expression has a different type than expected. A frequent cause is a semicolon after the last expression of a function. [Chapter 5](/learn/expressions/)

### E0373: closure may outlive the current function

The closure borrows a local variable but may exist longer. Use `move`, or `thread::scope` for threads. [Chapter 21](/learn/closures/)

### E0382: use of moved value

A value was used after its ownership had been transferred. Borrow it at the first use, change the order, or clone it. [Chapter 10](/learn/moves/)

### E0432 and E0433: unresolved import or undeclared path

A module or crate was not found. Check `mod` declarations, `crate::` at the beginning of the path and the dependencies in `Cargo.toml`. [Chapter 9](/learn/modules/)

### E0499: cannot borrow as mutable more than once

Two `&mut` to the same value are active at the same time. End the first one earlier, split the value, or use an index. [Chapter 16](/learn/repairs/)

### E0502: cannot borrow as mutable because it is also borrowed as immutable

A value is modified while a shared reference is still in use. Typical causes are a `push` during an iteration, or a reference to an element. [Chapter 12](/learn/borrowing/)

### E0505: cannot move out because it is borrowed

A value is moved or dropped while a reference to it exists. [Chapter 12](/learn/borrowing/)

### E0506: cannot assign because it is borrowed

An assignment would change a value to which a reference is still in use. [Chapter 12](/learn/borrowing/)

### E0507: cannot move out of borrowed content

A value behind a reference cannot be moved. Use `clone`, `mem::take`, `Option::take`, or borrow it in the pattern. [Chapter 16](/learn/repairs/)

### E0515: cannot return reference to local variable

The variable is dropped at the end of the function. Return the value itself. [Chapter 14](/learn/lifetimes/)

### E0596: cannot borrow as mutable

The variable is not declared with `mut`, or the reference is a shared one. [Chapter 12](/learn/borrowing/)

### E0597: borrowed value does not live long enough

A reference is used after its target has been dropped. Declare the target earlier or in an outer scope. [Chapter 14](/learn/lifetimes/)

### E0599: no method found

The method does not exist, its trait is not in scope, or its bounds are not satisfied. [Chapter 18](/learn/traits/)

### E0716: temporary value dropped while borrowed

A temporary value is dropped at the end of the statement. Assign it to a variable. [Chapter 11](/learn/drop/)

### Future cannot be sent between threads safely

A value that is not `Send`, such as `Rc` or a `MutexGuard`, exists across an `await`. [Chapter 43](/learn/async-await/)
