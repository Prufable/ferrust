# Ferrust design

Values live in `src/styles/site.css`. Ferrust is Ticksharp's sibling: light, calm and exact.

## In one line

One large, light number per page, one black button per block, and lines that show the lifetime of each value.

## Principles

1. **Lines are ours, and they are always data.** Beside code, one line per value. On the course map, one per chapter.
2. **Colour means ownership.** `own`, `shared` and `mut` appear only where something is owned or borrowed. Code is
   highlighted with weight and grey, never colour.
3. **Colour never works alone.** An owner is one thick line, a shared borrow two thin lines, a mutable borrow is dashed.
4. **One black button per block.**
5. **Professional text.** Follow the writing rules in `docs/writing.md`, on every page and button.
6. **Nothing moves unless the reader presses something.**
7. No Ferris, no Rust gear, no emoji.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `ink` | `#12161D` | `#F2F5F8` | Text, main button |
| `soft` | `#465060` | `#AEB8C5` | Secondary text |
| `page` | `#FFFFFF` | `#0E1218` | Page |
| `code` | `#F4F6F8` | `#161C25` | Blocks |
| `raised` | `#FFFFFF` | `#232C39` | Things on a block: buttons, output, choices |
| `faint` | `#CDD5DD` | `#343E4B` | Rules, chapters not finished |
| `own` | `#A8431F` | `#F0936B` | An owner |
| `shared` | `#1F5FA8` | `#7DB4F0` | `&T`, and the focus ring |
| `mut` | `#7A3E9D` | `#C79BEA` | `&mut T` |
| `moved` | `#5D6875` | `#97A3B1` | Moved out or dropped |
| `good` | `#0B6B43` | `#72D8A9` | Right, tests pass |
| `bad` | `#B4233C` | `#FF8A9B` | Compiler errors, wrong |

## Type

**SN Pro** for reading, **Google Sans Code** for code, with ligatures off. Both under the SIL Open Font License. Text is
18 px, about 65 characters a line. Code is 13 px on phones and 16 px on wide screens.

## Shape and size

- Blocks: radius 24. Buttons: full pill, at least 44 high.
- Works from 360 px wide. Only a code block may scroll sideways.
- The main button is full width on phones.

## UX principles

Based on [Laws of UX](https://lawsofux.com/). Check a new screen against this table.

| Principle | What it means here |
|---|---|
| Hick's Law, Choice Overload | One main action per block and at most three others. Five links in the main menu |
| Miller's Law, Chunking | 62 chapters are shown as 12 parts. A chapter is divided into short sections |
| Goal-Gradient, Zeigarnik Effect | Progress is always visible, and Continue leads to the unfinished chapter |
| Doherty Threshold | Stored results appear at once. Anything slower than 400 ms shows its status immediately |
| Fitts's Law | Targets are at least 44 px high, and the main button is full width on phones |
| Jakob's Law | Editor keys, search and links behave as they do elsewhere. No custom scrolling or gestures |
| Common Region, Proximity | Code, its output and its buttons share one block |
| Von Restorff Effect | Black is reserved for the main action, and colour for ownership |
| Tesler's Law | The site handles the difficult parts, such as the reload for the compiler, not the reader |
| Postel's Law | Exercises accept any solution that passes the tests |
| Peak-End Rule | A chapter ends with review questions and one clear next step |
| Active User | Every control works without instructions. Nothing has to be read first |
