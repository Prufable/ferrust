# Ferrust

A free, interactive Rust course for people who already know C++: 62 chapters, from the first move to writing a lock, an
executor and a proof. Every example can be edited and run in the page, by the real Rust compiler, with no server.

**Read it:** https://prufable.github.io/ferrust/

## Work on it

You need Node 22.18 or newer, and Rust.

```sh
npm install
npm run toolchain   # once: fetches the compiler that runs in the page
npm run dev
```

| Command | What it does |
|---|---|
| `npm run record` | Compiles and runs every new example, and saves its output |
| `npm run check` | Lint, types, tests, every example, and a full build. Run it before pushing |
| `npm run check:browser` | Runs every example in the browser's own compiler |
| `npm run deploy` | Puts the built site online |

## Where things are

| Folder | What is in it |
|---|---|
| `content/` | The chapters, one Markdown file each |
| `src/activities/` | The interactive blocks |
| `src/runner/` | Runs Rust in the page |
| `src/progress/` | What a reader has done, ready for accounts |
| `tools/` | Checks examples, fetches the compiler, puts the site online |

- [Writing a chapter](docs/writing.md)
- [Design](DESIGN.md)
- [Adding GitHub and Google sign-in](docs/accounts.md)
- [How Rust runs in the page](docs/compiler.md)

## Licence

Code: MIT or Apache-2.0, as you prefer. Text and drawings: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The compiler that runs in the page is [Rust in the Browser](https://github.com/ryancbuckley/rust-playground-inbrowser)
by Ryan Buckley, under Apache-2.0, with its own notices in `toolchain/dist/licenses.html`.

Ferrust is not an official Rust project, and is not endorsed by the Rust Foundation.
