// Checks that emoji mode can translate every error message the compiler can
// produce: after translation, no English word may be left over.
// Run from MiniLang/vscode-mini:  npm test   (or: node test/emoji-coverage.js [compiler-src-folder])

const fs = require('fs');
const path = require('path');
const { toEmoji } = require('../emoji');

const sourceFolder = process.argv[2] || path.join(__dirname, '../../language-extension/src');
const FILES = ['lexer.cpp', 'parser.cpp', 'resolver.cpp'];
// Messages for bugs inside the compiler, which no Mini program can trigger.
const IGNORED = new Set(['parser requires an EOF-terminated token list']);

// Every string literal with a space in it is an error message, or the start or
// end of one, such as "unknown variable '" which the compiler completes with a name.
// Comments and character literals such as '"' are skipped so they are not
// mistaken for the start of a string.
const LITERALS = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^'\\]|\\.)'|"((?:[^"\\]|\\.)*)"/g;
const messages = new Set();
for (const file of FILES) {
  const source = fs.readFileSync(path.join(sourceFolder, file), 'utf8');
  for (const [, text] of source.matchAll(LITERALS)) {
    if (text !== undefined && text.includes(' ') && !IGNORED.has(text)) {
      messages.add(text);
    }
  }
}

let failures = 0;
for (const message of messages) {
  const leftover = toEmoji(message).split(' ').filter((piece) => /[A-Za-z]/.test(piece));
  if (leftover.length > 0) {
    failures++;
    console.log(`not translated: "${message}" leaves ${leftover.join(', ')}`);
  }
}
console.log(`${messages.size - failures} of ${messages.size} messages fully translated`);
process.exitCode = failures > 0 ? 1 : 0;
