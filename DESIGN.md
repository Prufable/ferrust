# Ferrust design

Values live in `src/styles/site.css`. Ferrust is Ticksharp's sibling: light, calm and exact.

## In one line

One large thin number, black for the thing to press, and lines that show how long a value lives.

## Principles

1. **Lines are ours, and they are always data.** Beside code, one line per value. On the course map, one per chapter.
2. **Colour means ownership.** `own`, `shared` and `mut` appear only where something is owned or borrowed. Code is
   highlighted with weight and grey, never colour.
3. **Colour never works alone.** An owner is one thick line, a shared borrow two thin lines, a mutable borrow is dashed.
4. **One black button per block.**
5. **Exact words.** Use the real term, and explain it the first time. No exclamation marks, "Oops" or "Great job".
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
