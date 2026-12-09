# Mini for VS Code

A small VS Code extension for the Mini language: syntax colouring, and compile
errors shown in the editor as you type. It has no dependencies and no build step.

## What it does

- **Colouring** for keywords, strings, numbers, comments, operators and function names.
- **Comment toggle**, bracket matching for `{` and `(`, and auto-closing for `{`, `(` and `"`.
- **Red underline** on the compiler's error, 0.3 seconds after you stop typing. Saving is not needed.
- **Inline message** at the end of the line. It waits 2 seconds, so it stays out of the way
  while you type. Turn on `mini.showPhaseSymbol` to add a symbol for the stage that failed
  (🔤 lex, 🧩 parse, 🔍 resolve).
- **Status bar** showing how far the compiler got, for example `lex ✅ parse ❌ resolve ⚪`.
  Click it to jump to the error.
- **Emoji mode**, for fun: turn on `mini.emojiMessages` and the inline message is written
  entirely in emoji. Hover over the underline for the words.
- **Spoken errors**, also for fun: turn on `mini.speakErrors` and the error is read aloud
  after 5 seconds without typing, once per error, in the voice set by `mini.speakVoice`.
  In emoji mode the emoji are read out by name.
  Uses the system's own speech: `say` on macOS, Windows' built-in voices, `spd-say` on Linux.

## Requirements

The extension runs the real compiler, so build `minic` first:

```
cd MiniLang/language-extension
cmake -S . -B build
cmake --build build
```

## Try it

1. Open the `MiniLang/vscode-mini` folder in VS Code and press F5. A second window opens
   with the extension loaded.
2. In that window, open the `MiniLang/language-extension` folder (or the whole repository).
   If VS Code asks whether you trust the folder, choose yes: in Restricted Mode only the
   colouring works.
3. Open any `.mini` file from the `broken` folder. 24 of them have one compile error each.
   `runtime-not-flagged.mini` shows no error on purpose: it only fails when run.
   `while-works.mini` is correct.

The same thing from a terminal, at the repository root (on macOS, first run
"Shell Command: Install 'code' command in PATH" from VS Code's Command Palette):

```
code --extensionDevelopmentPath="$PWD/MiniLang/vscode-mini" MiniLang/language-extension
```

The extension finds the compiler by itself. It uses the nearest `build/minic` at or above
the file's folder (also `build/Debug` and `build/Release`, where Visual Studio puts it), so
each week's folder uses its own build. Failing that it tries `minic` on your `PATH`. If there
is none, it asks for the path once and saves it as `mini.compilerPath` for that folder.

## Install it permanently

Packaging needs Node.js 20 or newer.

```
cd MiniLang/vscode-mini
npx @vscode/vsce package --allow-missing-repository --skip-license
code --install-extension vscode-mini-0.1.0.vsix
```

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `mini.compilerPath` | empty | Where the compiler is. A bare name is looked up on `PATH`; a relative path such as `build/minic` starts at the folder open in VS Code. Empty means search as described above. Can be set per folder. |
| `mini.emojiMessages` | `false` | Write the inline message in emoji. |
| `mini.showPhaseSymbol` | `false` | Put 🔤, 🧩 or 🔍 in front of the inline message. |
| `mini.speakErrors` | `false` | Read the error aloud after 5 seconds without typing. |
| `mini.speakVoice` | empty | Voice to use, for example `Jamie (Premium)` on macOS. Empty means the system voice. |

## Testing

`npm test` checks that emoji mode can translate every error message in the compiler's
lexer, parser and resolver. It fails if a new message uses a word the dictionary lacks.

## Limits

- Only the first error is shown, because the compiler stops there.
- Runtime errors such as `1 + true` are not shown. They only exist when the program runs.
- The compiler reports a missing piece, such as a `;`, at the next token it finds, which can be
  lines later. The extension moves those parse errors back to the end of the code where the piece
  is missing. A missing `main` is still reported at the end of the file.
- The keyword list in the colouring rules is written by hand and must be updated when the
  language gains a keyword.
