# Writing a chapter

A chapter is one file: `content/NN-part/NN-slug.md`. The number in the file name is the chapter number, and the slug is
its address. Do not change a slug once it is online: readers' progress is stored under it.

```text
---
title: Moves
lead: One sentence that says what is surprising.
minutes: 20
sources:
- The Rust Programming Language, 4.1 <https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html>
---
```

## What a chapter has

1. The problem, as a short C++ program that goes wrong or costs something.
2. Rust's answer: the rule in one sentence, then a program.
3. Something to watch: ownership lines, memory, a schedule.
4. Something to break.
5. The exact rule.
6. Exercises with tests.
7. Three questions, one of them from an earlier chapter.

## Style

Write as a technical reference does: precise, neutral and complete.

- State facts directly. No slogans, jokes, dramatic contrasts or rhetorical questions.
- Leads and headings describe the content: "Moving out of borrowed values", not "Leaving a hole".
- Do not address the reader's feelings or abilities, and do not present the compiler as a person or an opponent.
- Use the standard term, define it at first use, and keep using it.
- Give the reason for a rule and the cost of a feature.
- Prefer full sentences to fragments.

## Blocks

Everything between fences is an activity. Run `npm run record` after changing one: it compiles and runs the examples, and
stops if one does not do what the chapter says.

| Fence | What it is |
|---|---|
| `rust` | A program to run and edit. Must compile and exit normally |
| `rust fails=E0382` | Must be refused with that error. `fails=any` if there is no code |
| `rust panics` | Must compile, then panic |
| `rust predict` | The reader guesses whether it compiles. Works with `fails=` |
| `rust test` | Runs its tests instead of `main` |
| `rust show` | Shown only, never compiled. For code that cannot run in a page |
| `rust exercise title="..."` | Starter, then `--- hint`, `--- solution`, `--- tests` |
| `compare` | C++, a line with `---`, then Rust |
| `life` | Ownership lines: `name kind from to` for each value, `---`, code, `---`, `line: note` |
| `memory` | Steps split by `===`. `> caption`, `name: cells`, `[A] cells` for the heap. `+` new, `~` dead |
| `order title="..."` | One step per line, in the right order |
| `interleave title="..."` | Threads to schedule. The step language is in `src/activities/schedule.ts` |
| `quiz` | A question, `- wrong`, `+ right`, `> why` |
| `cpp`, `toml`, `sh`, `text` | Shown only |

Add `crates=tokio` to a `rust` fence to use a crate. It must be in `tools/crates.ts` and `tools/crate-build.ts`.

Add `native="..."` where the compiler in the page gives another result, for example because of pointer sizes. The text is
shown to the reader, and `npm run check:browser` does not compare the output.

Notes start with `:::cpp`, `:::rule`, `:::deep` or `:::local` and end with `:::`.
