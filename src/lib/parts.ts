export interface Part {
  number: number;
  name: string;
  about: string;
}

const part = (number: number, name: string, about: string): Part => ({ number, name, about });

export const PARTS: Part[] = [
  part(0, 'Start here', 'How the course works, a map of the language, and the tools.'),
  part(1, 'Core language', 'Values, functions, structs, enums and patterns.'),
  part(2, 'Ownership', 'Moves, borrows and lifetimes: the part that makes Rust Rust.'),
  part(3, 'Abstraction', 'Generics, traits, closures and iterators.'),
  part(4, 'Standard library', 'Errors, collections, smart pointers, text and files.'),
  part(5, 'Working in Rust', 'Cargo, tests, documentation and good interfaces.'),
  part(6, 'Concurrency', 'Threads, locks, atomics, and why data races do not compile.'),
  part(7, 'Async', 'What await really does, down to writing an executor.'),
  part(8, 'Macros', 'Code that writes code, and code that runs in the compiler.'),
  part(9, 'Unsafe Rust', 'Memory layout, raw pointers, and building Vec from nothing.'),
  part(10, 'Under the hood', 'The compiler, the aliasing rules, and speed.'),
  part(11, 'Frontiers', 'Tiny devices, proofs, and what comes next.'),
];
