# Mini for VS Code

A small VS Code extension for the Mini language: syntax colouring, and compile
errors shown in the editor as you type. It has no dependencies and no build step.

## What it does

- **Colouring** for keywords, strings, numbers, comments, operators and function names.
- **Comment toggle, bracket matching and auto-closing** for `{`, `(` and `"`.
- **Red underline** on the compiler's error, 0.3 seconds after you stop typing. Saving is not needed.
- **Inline message** at the end of the line, with a symbol for the stage that failed
  (🔤 lex, 🧩 parse, 🔍 resolve). It waits 2 seconds, so it stays out of the way while you type.
- **Status bar** showing how far the compiler got, for example `lex ✅ parse ❌ resolve ⚪`.
  Click it to jump to the error.
- **Emoji mode**, for fun: turn on `mini.emojiMessages` and the inline message is written
  entirely in emoji. Hover over the underline for the words.

## Requirements

The extension runs the real compiler, so build `minic` first. `while` loops are coloured
by the extension, but only the compiler in `MiniLang/language-extension` (pull request #1)
accepts them; the week 9 compiler below reports them as errors.

```
cd MiniLang/week09-start
cmake -S . -B build
cmake --build build
```

## Try it

1. Open the `MiniLang/vscode-mini` folder in VS Code and press F5. A second window opens
   with the extension loaded.
2. In that window, open the `MiniLang/week09-start` folder.
3. In Settings, set `mini.compilerPath` to `build/minic`.
4. Open any `.mini` file. The `broken` folder has 26 files with one mistake each, plus `while-works.mini`.

The same thing from a terminal, at the repository root:

```
code --extensionDevelopmentPath="$PWD/MiniLang/vscode-mini" MiniLang/week09-start
```

## Install it permanently

```
cd MiniLang/vscode-mini
npx @vscode/vsce package --allow-missing-repository --skip-license
code --install-extension vscode-mini-0.1.0.vsix
```

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `mini.compilerPath` | `minic` | Where the compiler is. A bare name is looked up on `PATH`; a relative path such as `build/minic` starts at the folder open in VS Code. |
| `mini.emojiMessages` | `false` | Write the inline message in emoji. |

## Files

| File | Purpose |
|---|---|
| `package.json` | Declares the language, the `.mini` file type and the settings |
| `language-configuration.json` | Comment style and bracket pairs |
| `syntaxes/mini.tmLanguage.json` | Colouring rules |
| `extension.js` | Runs `minic check` and displays the result |
| `emoji.js` | Word-to-emoji dictionary for emoji mode |
| `.vscode/launch.json` | Makes F5 work |

## Limits

- Only the first error is shown, because the compiler stops there.
- Runtime errors such as `1 + true` are not shown. They only exist when the program runs.
- An error is reported where the compiler noticed it. A missing `;` is underlined on the next line.
- The keyword list in the colouring rules is written by hand and must be updated when the
  language gains a keyword.
