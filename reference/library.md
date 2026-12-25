## Books and official documentation

### [The Rust Programming Language](https://doc.rust-lang.org/book/)

Klabnik, Nichols and Krycho. The official introduction. It covers the material of parts 1 to 7 in more detail and at a slower pace.

### [The Rust Reference](https://doc.rust-lang.org/reference/)

The description of the language. Consult it for precise rules. It states that it is not yet complete.

### [The Rustonomicon](https://doc.rust-lang.org/nomicon/)

The guide to unsafe Rust: layout, variance, uninitialised memory, and complete implementations of `Vec` and `Arc`. Relevant for [part 9](/learn/unsafe/).

### [Standard library documentation](https://doc.rust-lang.org/std/)

Many module pages, such as those of `std::pin`, `std::ptr` and `std::collections`, are independent introductions to their topic.

### [The Cargo Book](https://doc.rust-lang.org/cargo/)

Complete documentation of manifests, features, profiles, workspaces and build scripts. Relevant for [chapter 30](/learn/cargo/).

### [Asynchronous Programming in Rust](https://rust-lang.github.io/async-book/)

The official book about futures and executors. Relevant for [part 7](/learn/futures/).

### [Rust Atomics and Locks](https://marabos.nl/atomics/)

Mara Bos, 2023. Memory ordering, and the implementation of locks, channels and `Arc`. Available online without charge. Recommended with [part 6](/learn/atomics/).

### [Rust for Rustaceans](https://rust-for-rustaceans.com/)

Jon Gjengset, 2021. An advanced text about types, interfaces, unsafe code and concurrency.

### [The Little Book of Rust Macros](https://veykril.github.io/tlborm/)

Techniques for declarative and procedural macros. Relevant for [chapter 47](/learn/macro-rules/).

### [The Rust Performance Book](https://nnethercote.github.io/perf-book/)

Nicholas Nethercote. Measured techniques for run time, memory and compile time. Relevant for [chapter 59](/learn/performance/).

### [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/)

A checklist for public interfaces. Relevant for [chapter 34](/learn/api/).

### [The rustc development guide](https://rustc-dev-guide.rust-lang.org/)

The architecture of the compiler. Relevant for [chapter 57](/learn/compiler/).

## Foundations of ownership

### [Region-Based Memory Management in Cyclone](https://www.cs.umd.edu/projects/cyclone/papers/cyclone-regions.pdf)

Grossman et al., PLDI 2002. Cyclone was a safe dialect of C that tracked the lifetime of memory regions in types. Rust's lifetimes are based on this idea.

### [Oxide: The Essence of Rust](https://arxiv.org/abs/1903.00982)

Weiss, Gierczak, Patterson and Ahmed, 2019. A formal language close to surface Rust with a type system for borrow checking, and a proof of its type safety. Related to [chapter 15](/learn/borrow-checker/).

### [RustBelt: Securing the Foundations of the Rust Programming Language](https://plv.mpi-sws.org/rustbelt/popl18/paper.pdf)

Jung, Jourdan, Krebbers and Dreyer, POPL 2018. The first machine-checked safety proof for a realistic subset of Rust. It defines what a library with unsafe code must prove in order to be safe. Related to [chapter 61](/learn/proofs/).

### [RustBelt Meets Relaxed Memory](https://plv.mpi-sws.org/rustbelt/rbrlx/)

Dang, Jourdan, Kaiser and Dreyer, POPL 2020. Extends RustBelt to weak memory orderings. The authors found a data race in the implementation of `Arc`. Related to [chapter 38](/learn/atomics/).

### [GhostCell: Separating Permissions from Data in Rust](https://plv.mpi-sws.org/rustbelt/ghostcell/)

Yanovski, Dang, Jung and Dreyer, ICFP 2021. One permission token controls access to a whole collection of cells. This permits linked structures with shared nodes without a cost at run time.

## Unsafe code and aliasing

### [Stacked Borrows: An Aliasing Model for Rust](https://plv.mpi-sws.org/rustbelt/stacked-borrows/paper.pdf)

Jung, Dang, Kang and Dreyer, POPL 2020. The first operational rule for which pointer accesses are permitted. Related to [chapter 58](/learn/ub/).

### [Tree Borrows](https://iris-project.org/pdfs/2025-pldi-treeborrows.pdf)

Villani, Hostert, Dreyer and Jung, PLDI 2025. Replaces the stack by a tree. In an evaluation of the 30,000 most widely used crates, it rejected 54 per cent fewer tests than Stacked Borrows. Related to [chapter 58](/learn/ub/).

### [Miri: Practical Undefined Behavior Detection for Rust](https://research.ralfj.de/papers/2026-popl-miri.pdf)

Jung, Kimock, Poveda, Sánchez Muñoz, Scherer and Wang, POPL 2026. The design of Miri, with an evaluation on more than 100,000 libraries. Related to [chapter 58](/learn/ub/).

### [Understanding Memory and Thread Safety Practices and Issues in Real-World Rust Programs](https://songlh.github.io/paper/rust-study.pdf)

Qin, Chen, Yu, Song and Zhang, PLDI 2020. A manual analysis of 850 uses of unsafe code, 70 memory bugs and 100 concurrency bugs. Related to [chapter 37](/learn/locks/).

### [How Do Programmers Use Unsafe Rust?](https://www.cs.ubc.ca/~alexsumm/papers/AstrauskasMathejaPoliMuellerSummers20.pdf)

Astrauskas, Matheja, Poli, Müller and Summers, OOPSLA 2020. An evaluation of over 31,000 crates. About three quarters contain no unsafe code. Related to [chapter 51](/learn/unsafe/).

### [Rudra: Finding Memory Safety Bugs in Rust at the Ecosystem Scale](https://github.com/sslab-gatech/Rudra)

Bae et al., SOSP 2021. A static analyser that scanned 43,000 packages in 6.5 hours and found 264 previously unknown memory safety bugs. The typical patterns are panic safety and incorrect `Send` or `Sync` implementations. Related to [chapter 55](/learn/vec/).

## Concurrency

### [Repairing Sequential Consistency in C/C++11](https://plv.mpi-sws.org/scfix/)

Lahav, Vafeiadis, Kang, Hur and Dreyer, PLDI 2017. Corrects the definition of sequentially consistent accesses in the memory model that Rust shares with C++. Related to [chapter 38](/learn/atomics/).

### [Futexes Are Tricky](https://www.akkadia.org/drepper/futex.pdf)

Ulrich Drepper, 2011. The step-by-step development of a correct mutex, including several incorrect versions. Related to [chapter 39](/learn/build-lock/).

### [Hazard Pointers: Safe Memory Reclamation for Lock-Free Objects](https://dl.acm.org/doi/10.1109/TPDS.2004.8)

Maged Michael, 2004. A method to determine when memory in a lock-free structure can be freed. Related to [chapter 41](/learn/lock-free/).

### [Scheduling Multithreaded Computations by Work Stealing](https://dl.acm.org/doi/10.1145/324133.324234)

Blumofe and Leiserson, 1999. The algorithm on which Rayon and Tokio are based, with bounds for time and memory. Related to [chapter 40](/learn/parallel/).

### [CDSChecker: Checking Concurrent Data Structures Written with C/C++ Atomics](https://dl.acm.org/doi/10.1145/2509136.2509514)

Norris and Demsky, OOPSLA 2013. Exhaustive testing of small concurrent programs under a weak memory model. The basis of Loom. Related to [chapter 41](/learn/lock-free/).

## Verification

### [Verifying the Rust Standard Library](https://arxiv.org/abs/2606.17374)

Cook et al., 2026. A report about the joint effort to verify the standard library with several tools: scope, results and open problems. Related to [chapter 61](/learn/proofs/).

### [Surveying the Rust Verification Landscape](https://arxiv.org/abs/2410.01981)

Le Blanc and Lam, 2024. A comparison of Kani, Prusti, Creusot and other tools using common examples. A suitable starting point. Related to [chapter 61](/learn/proofs/).

### [Leveraging Rust Types for Modular Specification and Verification](https://www.cs.ubc.ca/~alexsumm/papers/AstrauskasMuellerPoliSummers19.pdf)

Astrauskas, Müller, Poli and Summers, OOPSLA 2019. The paper that introduced Prusti. Type information from the compiler is used to generate the memory-related part of the proof.

### [Creusot: A Foundry for the Deductive Verification of Rust Programs](https://hal-centralesupelec.archives-ouvertes.fr/LMF/hal-03737878v1)

Denis, Jourdan and Marché, ICFEM 2022. Specifications of mutable borrows by means of prophecies.

### [RustHornBelt](https://people.mpi-sws.org/~dreyer/papers/rusthornbelt/paper.pdf)

Matsushita, Denis, Jourdan and Dreyer, PLDI 2022. Proves that verification with prophecies is sound, including for libraries with unsafe code.

### [Aeneas: Rust Verification by Functional Translation](https://arxiv.org/abs/2206.07185)

Ho and Protzenko, ICFP 2022. Translates safe Rust into a pure functional program, so that proofs require no reasoning about memory.

### [Verus: Verifying Rust Programs using Linear Ghost Types](https://arxiv.org/abs/2303.05491)

Lattuada et al., OOPSLA 2023. Uses the borrow checker for the proofs as well.

### [Verus: A Practical Foundation for Systems Verification](https://www.andrew.cmu.edu/user/chanheec/verus-sys.pdf)

Lattuada et al., SOSP 2024. An evaluation with larger systems, among them distributed systems and a page table of an operating system.

## Practice and learning

### [A Grounded Conceptual Model for Ownership Types in Rust](https://arxiv.org/abs/2309.04134)

Crichton, Gray and Krishnamurthi, OOPSLA 2023. An empirical study of misconceptions about ownership, and a model that explains borrow checking through permissions on paths. The authors revised a chapter of the Rust Book accordingly. Related to [chapter 12](/learn/borrowing/).

### [Multiprogramming a 64 kB Computer Safely and Efficiently](https://web.eecs.umich.edu/~prabal/pubs/papers/levy17tock.pdf)

Levy et al., SOSP 2017. The design of Tock, an operating system for microcontrollers, which uses the type system to isolate drivers. Related to [chapter 60](/learn/no-std/).

### [Translating C to Rust: Lessons from a User Study](https://arxiv.org/abs/2411.14174)

Li, Wang, Li, Saxena and Kundu, NDSS 2025. Compares the strategies of human translators with those of automatic tools. Related to [chapter 56](/learn/ffi/).

### [Rust in Android: move fast and fix things](https://blog.google/security/rust-in-android-move-fast-fix-things/)

Google, 2025. Data from the Android project. The share of memory safety vulnerabilities fell below 20 per cent, and changes in Rust were reverted less frequently than changes in C++.

### [QuickCheck: A Lightweight Tool for Random Testing of Haskell Programs](https://www.cs.tufts.edu/~nr/cs257/archive/john-hughes/quick.pdf)

Claessen and Hughes, ICFP 2000. The origin of property testing, which `proptest` provides for Rust. Related to [chapter 31](/learn/testing/).
