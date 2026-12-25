# How Rust runs in the page

The compiler is [Rust in the Browser](https://github.com/ryancbuckley/rust-playground-inbrowser): `rustc` and a linker,
built for WebAssembly. `npm run toolchain` fetches it at a fixed commit into `public/toolchain`, which is not in git.

1. **Run, unedited:** the page shows the output that `npm run record` saved. Nothing is downloaded.
2. **Run, edited, the first time:** the page asks before downloading about 58 MB.
3. The compiler needs threads, which browsers only allow on isolated pages. GitHub Pages cannot send the headers for
   that, so `public/sw.js` adds them. The page reloads once and goes on by itself.
4. A worker compiles, links and runs the program. Programs are stopped after 10 seconds.
5. If any of this fails, the page links to the official Rust Playground, which uses a server.

`src/runner/runner.ts` is the only file that knows about the compiler.

## Two compilers

Examples are recorded with the stable compiler on your machine, and edited code runs on the nightly build in the page.
`npm run check:browser` runs every example in the page's compiler and compares. Update the page's compiler by changing
the commit in `tools/toolchain.ts`.

## Bandwidth

GitHub Pages has a soft limit of 100 GB a month: about 1,700 first-time downloads of the compiler. Before that becomes a
problem, put `toolchain/` on another host and change the two addresses in `runner.ts`. That host must send
`Cross-Origin-Resource-Policy: cross-origin` and allow cross-origin requests.
