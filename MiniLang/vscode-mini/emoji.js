// For fun: rewrites a compiler error message in emoji, one word at a time.
// Used only when the mini.emojiMessages setting is on.

// Words the compiler uses in its messages. An empty entry drops the word.
// Both tables start with __proto__: null so that names every JavaScript object
// has built in, such as 'constructor' or 'toString', are not found by mistake.
const WORDS = {
  __proto__: null,
  a: '', an: '', the: '', is: '', its: '',
  expected: '🙏', expects: '🙏', unexpected: '😱', unknown: '❓', duplicate: '👯',
  invalid: '🚫', not: '🚫', cannot: '🚫', allowed: '🆗', unterminated: '♾️', unsupported: '🙅',
  after: '⏭️', before: '⏮️', in: '📍', but: '😬', got: '🤲', must: '❗', have: '🫴', no: '0️⃣',
  exactly: '👌', one: '1️⃣', same: '🟰', own: '🪞', read: '👀', declare: '📣', named: '🏷️',
  variable: '📦', function: '⚙️', parameter: '📥', parameters: '📥', arguments: '🎁',
  name: '🏷️', expression: '🧮', statement: '📜', assignment: '✍️', target: '🎯',
  declaration: '📣', body: '🧱', block: '🧊', condition: '🚦', clauses: '📑',
  initializer: '🌱', value: '💎', print: '🖨️', return: '↩️', for: '🔁',
  character: '🔣', string: '🧵', number: '🔢', literal: '📝', backslash: '↖️',
  scope: '🔭', program: '💾', comparison: '⚖️', token: '🪙',
  reached: '🏁', resolution: '🔍', lowering: '⬇️', node: '🌳',
};

// Language keywords the compiler mentions inside quotes, such as 'for'.
// Any other quoted text is the programmer's own, so it is left as written.
const QUOTED = { __proto__: null, fun: '🎉', var: '📦', for: '🔁', while: '🔄', if: '🤔', else: '🙃', main: '🏠' };

const KEYCAP = String.fromCodePoint(0xfe0f, 0x20e3); // turns a digit into its keycap emoji, e.g. 2 into 2️⃣

function toEmoji(message) {
  // Split into quoted pieces, words, numbers and single symbols.
  const pieces = message.match(/'.'|'[^']*'|[A-Za-z]+|\d+|\S/g) || [];
  return pieces
    .map((piece) => {
      if (piece.length > 1 && piece.startsWith("'")) {
        const inside = piece.slice(1, -1);
        return QUOTED[inside] || inside;
      }
      // No word in the table contains a digit, so numbers fall through to keycaps.
      const emoji = WORDS[piece.toLowerCase()];
      return emoji === undefined ? piece.replace(/\d/g, '$&' + KEYCAP) : emoji;
    })
    .filter((piece) => piece !== '')
    .join(' ');
}

module.exports = { toEmoji };
