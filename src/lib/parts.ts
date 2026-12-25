export interface Part {
  number: number;
  name: string;
  about: string;
}

const part = (number: number, name: string, about: string): Part => ({ number, name, about });

export const PARTS: Part[] = [
  part(0, 'Start here', 'Course organisation, a comparison with C++, and the toolchain.'),
  part(1, 'Core language', 'Types, functions, structs, enums, patterns and modules.'),
  part(2, 'Ownership', 'Moves, destructors, borrowing, slices and lifetimes.'),
  part(3, 'Abstraction', 'Generics, traits, closures and iterators.'),
  part(4, 'Standard library', 'Error handling, collections, smart pointers, text and I/O.'),
  part(5, 'Working in Rust', 'Cargo, testing, documentation, linting and API design.'),
  part(6, 'Concurrency', 'Threads, locks, channels, atomics and lock-free structures.'),
  part(7, 'Async', 'Futures, async and await, pinning, executors and Tokio.'),
  part(8, 'Macros', 'Declarative and procedural macros, const evaluation and build scripts.'),
  part(9, 'Unsafe Rust', 'Memory layout, raw pointers, variance, containers and FFI.'),
  part(10, 'Under the hood', 'Compiler internals, aliasing models and performance.'),
  part(11, 'Frontiers', 'Embedded targets, formal verification and nightly features.'),
];
