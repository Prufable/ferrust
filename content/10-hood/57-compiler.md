---
title: From source code to machine code
lead: The phases of the compiler, reading MIR and LLVM IR, and how aliasing information reaches the optimiser.
minutes: 25
sources:
- rustc development guide, Overview <https://rustc-dev-guide.rust-lang.org/overview.html>
- rustc development guide, The MIR <https://rustc-dev-guide.rust-lang.org/mir/index.html>
- RFC 1211, MIR <https://rust-lang.github.io/rfcs/1211-mir.html>
- LLVM Language Reference, noalias <https://llvm.org/docs/LangRef.html#parameter-attributes>
---
Knowledge of the compiler's phases helps to interpret error messages, compile times and generated code. Each phase works on its own representation of the program.

```order title="Order the phases of rustc"
Lexing and parsing create the syntax tree (AST)
Macros are expanded, and names are resolved
The AST is lowered to HIR, a simplified form without syntactic sugar
Types are inferred and traits are resolved
MIR is built, a control-flow graph with explicit drops
The borrow checker analyses the MIR
MIR optimisations are applied
Generic functions are instantiated, and LLVM IR is generated
LLVM optimises the code and generates machine code
```

| Error | Phase |
|---|---|
| Missing parenthesis | Parsing |
| `E0425`, unknown name | Name resolution |
| `E0308`, mismatched types | Type checking |
| `E0277`, trait not implemented | Trait resolution |
| `E0382`, `E0499`, `E0505` | Borrow checking on MIR |
| `E0080`, failed const assertion in a generic function | Instantiation |

This explains why the borrow checker often reports errors only after all type errors have been corrected.

## MIR

The **mid-level intermediate representation** consists of basic blocks. Each block is a sequence of simple statements and ends with a terminator, such as a jump, a call or a return.

```rust show title="Source"
pub fn half(n: Option<u32>) -> u32 {
    match n {
        Some(n) => n / 2,
        None => 0,
    }
}
```

```text title="MIR, shortened"
fn half(_1: Option<u32>) -> u32 {
    let mut _0: u32;
    let mut _2: isize;
    let _3: u32;

    bb0: {
        _2 = discriminant(_1);
        switchInt(move _2) -> [0: bb2, 1: bb3, otherwise: bb1];
    }
    bb1: { unreachable; }
    bb2: { _0 = const 0_u32; goto -> bb4; }
    bb3: {
        _3 = copy ((_1 as Some).0: u32);
        _0 = Div(copy _3, const 2_u32);
        goto -> bb4;
    }
    bb4: { return; }
}
```

`_0` is the return value and `_1` the parameter. A `match` has become a `switchInt` on the discriminant.

MIR also makes drops visible. The following function takes ownership of a `String`:

```rust show title="Source"
pub fn first_char(s: String) -> Option<char> {
    s.chars().next()
}
```

```text title="MIR, shortened: the end of the function"
    bb2: {
        _0 = <Chars<'_> as Iterator>::next(move _2) -> [return: bb3, unwind: bb5];
    }
    bb3: { drop(_1) -> [return: bb4, unwind continue]; }
    bb4: { return; }
    bb5 (cleanup): { drop(_1) -> [return: bb6, unwind terminate(cleanup)]; }
    bb6 (cleanup): { resume; }
```

There are two paths: the normal one, and one for unwinding, which also drops `_1`. This is the reason why code compiled with `panic = "abort"` is smaller.

You can generate these forms with `rustc --emit mir,llvm-ir,asm -O file.rs`. The Rust Playground displays them through its menu, and Compiler Explorer supports Rust as well.

## Monomorphisation

As with C++ templates, a separate version of a generic function is generated for each combination of types. This affects compile time and code size. The functions are distributed over **codegen units**, which LLVM processes in parallel. More units shorten the compilation, while fewer units permit more optimisation across functions.

Queries are the basis of **incremental compilation**. The compiler is organised as a set of functions such as "type of this item", whose results and dependencies are stored. After a change, only the affected queries run again.

## Aliasing information for LLVM

The rules for references are not only used for checking. They are passed to LLVM as attributes.

```rust show title="Source"
pub fn swap_sum(a: &mut i32, b: &i32) -> i32 {
    *a = 1;
    let x = *b;
    *a = 2;
    x + *b
}
```

```text title="LLVM IR, shortened"
define i32 @swap_sum(ptr noalias ... dereferenceable(4) %a,
                     ptr noalias readonly ... dereferenceable(4) %b) {
  %x = load i32, ptr %b, align 4
  store i32 2, ptr %a, align 4
  %_0 = shl i32 %x, 1
  ret i32 %_0
}
```

`noalias` states that no other pointer accesses the same memory. The compiler therefore removes the first store, reads `*b` only once, and calculates `x + x` as a shift. In C++, the same function with `int&` and `const int&` must read `b` a second time, because `a` could refer to the same object. C has `restrict` for this purpose, which is a promise by the programmer. In Rust, the borrow checker verifies it.

This is also the reason why violating the aliasing rules in unsafe code is dangerous: the optimiser relies on them.

:::cpp
Clang compiles C++ directly to LLVM IR and performs its analyses on the syntax tree. Rust uses the same back end, so the generated machine code for comparable functions is often identical. ClangIR is a project to introduce a comparable intermediate level for C++.
:::

:::rule
The order in which the compiler reports errors is not specified, and MIR has no stability guarantee. The options `--emit mir` and `-Z` flags are intended for analysis, and their output format changes between versions.
:::

```rust exercise title="Interpret a control-flow graph"
use std::collections::HashMap;

/// A much simplified form of MIR for one integer parameter `_1`
/// and one return value `_0`.
#[derive(Debug, Clone)]
pub enum Statement {
    /// _0 = constant
    Set(i64),
    /// _0 = _0 + _1
    Add,
    /// _1 = _1 - 1
    Decrement,
}

#[derive(Debug, Clone)]
pub enum Terminator {
    Goto(usize),
    /// Jumps to the first block if `_1` is zero, otherwise to the second.
    Switch(usize, usize),
    Return,
}

pub type Block = (Vec<Statement>, Terminator);

/// Executes the blocks, starting with block 0.
/// Returns None if a block does not exist or more than `limit` blocks are executed.
pub fn run(blocks: &HashMap<usize, Block>, argument: i64, limit: usize) -> Option<i64> {
    todo!()
}
--- hint
Keep the current block number and both variables in local variables. Use `for _ in 0..limit`, and `blocks.get(&current)?`.
--- solution
use std::collections::HashMap;

/// A much simplified form of MIR for one integer parameter `_1`
/// and one return value `_0`.
#[derive(Debug, Clone)]
pub enum Statement {
    /// _0 = constant
    Set(i64),
    /// _0 = _0 + _1
    Add,
    /// _1 = _1 - 1
    Decrement,
}

#[derive(Debug, Clone)]
pub enum Terminator {
    Goto(usize),
    /// Jumps to the first block if `_1` is zero, otherwise to the second.
    Switch(usize, usize),
    Return,
}

pub type Block = (Vec<Statement>, Terminator);

/// Executes the blocks, starting with block 0.
/// Returns None if a block does not exist or more than `limit` blocks are executed.
pub fn run(blocks: &HashMap<usize, Block>, argument: i64, limit: usize) -> Option<i64> {
    let (mut result, mut arg, mut current) = (0, argument, 0);
    for _ in 0..limit {
        let (statements, terminator) = blocks.get(&current)?;
        for s in statements {
            match s {
                Statement::Set(n) => result = *n,
                Statement::Add => result += arg,
                Statement::Decrement => arg -= 1,
            }
        }
        current = match terminator {
            Terminator::Goto(b) => *b,
            Terminator::Switch(zero, _) if arg == 0 => *zero,
            Terminator::Switch(_, other) => *other,
            Terminator::Return => return Some(result),
        };
    }
    None
}
--- tests
    use Statement::*;
    use Terminator::*;
    fn sum() -> HashMap<usize, Block> {
        // let mut s = 0; while n != 0 { s += n; n -= 1; } s
        HashMap::from([
            (0, (vec![Set(0)], Goto(1))),
            (1, (vec![], Switch(3, 2))),
            (2, (vec![Add, Decrement], Goto(1))),
            (3, (vec![], Return)),
        ])
    }
    #[test]
    fn executes_a_loop() {
        assert_eq!(run(&sum(), 4, 100), Some(10));
        assert_eq!(run(&sum(), 0, 100), Some(0));
    }
    #[test]
    fn stops() {
        assert_eq!(run(&sum(), -1, 100), None);
        assert_eq!(run(&HashMap::from([(0, (vec![], Goto(9)))]), 1, 100), None);
    }
```

```quiz
On which representation does the borrow checker work?
- The syntax tree
- HIR
+ MIR
> MIR is a control-flow graph with explicit moves and drops.
Why can `swap_sum` read `*b` only once?
- LLVM guesses that the values are equal
+ `&mut` and `&` never refer to the same memory at the same time
- Reading an `i32` is atomic
> The guarantee is passed to LLVM as `noalias`.
Why must `#[repr(C)]` be used for structs in FFI? (from chapter 56)
+ The default layout is unspecified
- The struct would otherwise be private
- C cannot read Rust integers
> The compiler may reorder the fields of a default struct.
```
