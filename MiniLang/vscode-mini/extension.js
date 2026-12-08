// Mini language support for VS Code.
// Runs `minic check` on a .mini file shortly after it is opened, edited or
// saved. A compile error is shown three ways: a red underline, the message
// written at the end of the line, and a status bar entry that shows how far
// through its stages the compiler got. The end-of-line message waits for a
// longer pause than the other two, so it stays out of the way while typing.

const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { toEmoji } = require('./emoji');

// The compiler prints errors as:  file:line:column: phase: message
const ERROR_LINE = /^.*:(\d+):(\d+): (\w+): (.*)$/m;

// How long to wait after the last keystroke before checking.
const PAUSE_MS = 300;
// How long to wait after the last keystroke before showing the end-of-line message.
const INLINE_PAUSE_MS = 2000;

// The stages `minic check` runs, in order, and the symbol shown for each.
const PHASES = ['lex', 'parse', 'resolve'];
const EMOJI = { lex: '🔤', parse: '🧩', resolve: '🔍' };

let diagnostics; // red underlines and the Problems panel
let inlineMessage; // the text at the end of the line
let statusBar;
const timers = new Map(); // one pending check per open document
const problems = new Map(); // latest result per document: a problem, or null if it compiled
const typing = new Map(); // documents edited in the last INLINE_PAUSE_MS, with the timer that ends that
let checkCount = 0;

function activate(context) {
  diagnostics = vscode.languages.createDiagnosticCollection('mini');
  inlineMessage = vscode.window.createTextEditorDecorationType({});
  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
  context.subscriptions.push(
    diagnostics,
    inlineMessage,
    statusBar,
    vscode.workspace.onDidOpenTextDocument(checkAfterPause),
    vscode.workspace.onDidChangeTextDocument((event) => {
      checkAfterPause(event.document);
      if (event.contentChanges.length > 0) {
        hideInlineWhileTyping(event.document);
      }
    }),
    vscode.workspace.onDidSaveTextDocument(checkAfterPause),
    vscode.workspace.onDidCloseTextDocument((document) => {
      const key = document.uri.toString();
      clearTimeout(timers.get(key));
      clearTimeout(typing.get(key));
      timers.delete(key);
      typing.delete(key);
      problems.delete(key);
      diagnostics.delete(document.uri);
      render();
    }),
    // Inline text belongs to an editor tab, so redraw when tabs change.
    vscode.window.onDidChangeVisibleTextEditors(render),
    vscode.window.onDidChangeActiveTextEditor(render),
    // Redraw when a setting changes, so mini.emojiMessages takes effect at once.
    vscode.workspace.onDidChangeConfiguration(render)
  );
  vscode.workspace.textDocuments.forEach(checkAfterPause);
}

// Restarts the document's timer, so a check only runs once typing has stopped.
function checkAfterPause(document) {
  if (document.languageId !== 'mini' || document.uri.scheme !== 'file') {
    return;
  }
  const key = document.uri.toString();
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => check(document), PAUSE_MS));
}

// Marks the document as being typed in, which hides its end-of-line message
// until INLINE_PAUSE_MS has passed without another edit.
function hideInlineWhileTyping(document) {
  if (document.languageId !== 'mini') {
    return;
  }
  const key = document.uri.toString();
  clearTimeout(typing.get(key));
  typing.set(
    key,
    setTimeout(() => {
      typing.delete(key);
      render();
    }, INLINE_PAUSE_MS)
  );
  render();
}

function compilerPath(document) {
  const setting = vscode.workspace.getConfiguration('mini', document.uri).get('compilerPath');
  const folder = vscode.workspace.getWorkspaceFolder(document.uri);
  const isRelativePath = /[\\/]/.test(setting) && !path.isAbsolute(setting);
  return folder && isRelativePath ? path.join(folder.uri.fsPath, setting) : setting;
}

function check(document) {
  const compiler = compilerPath(document);
  const version = document.version;

  // The compiler only reads files, so give it a copy of the text as it is in
  // the editor right now, which may not be saved yet.
  const copy = path.join(os.tmpdir(), `mini-check-${process.pid}-${checkCount++}.mini`);
  fs.writeFile(copy, document.getText(), () => {
    execFile(compiler, ['check', copy], (error, _stdout, stderr) => {
      fs.unlink(copy, () => {});

      // The text changed while the compiler ran; a newer check is on its way.
      if (document.isClosed || document.version !== version) {
        return;
      }
      const problem = error ? readProblem(document, compiler, stderr) : null;
      problems.set(document.uri.toString(), problem);
      diagnostics.set(document.uri, problem ? [toDiagnostic(problem)] : []);
      render();
    });
  });
}

// Turns the compiler's error output into { range, phase, message }.
// phase is undefined when the compiler gave no position, or could not be run.
function readProblem(document, compiler, stderr) {
  const found = ERROR_LINE.exec(stderr);
  const start = document.validatePosition(
    found ? new vscode.Position(found[1] - 1, found[2] - 1) : new vscode.Position(0, 0)
  );
  // Underline the whole word when the error starts on one, otherwise one character.
  const word = document.getWordRangeAtPosition(start);
  const range = word && word.start.isEqual(start) ? word : new vscode.Range(start, start.translate(0, 1));

  if (found) {
    return { range, phase: found[3], message: found[4] };
  }
  const message = stderr.trim() || `Could not run the Mini compiler "${compiler}". Set mini.compilerPath in Settings.`;
  return { range, phase: undefined, message };
}

function toDiagnostic(problem) {
  const diagnostic = new vscode.Diagnostic(problem.range, problem.message, vscode.DiagnosticSeverity.Error);
  diagnostic.source = problem.phase ? `minic ${problem.phase}` : 'minic';
  return diagnostic;
}

// Redraws the inline messages in every visible editor and updates the status bar.
function render() {
  const inEmoji = vscode.workspace.getConfiguration('mini').get('emojiMessages');
  for (const editor of vscode.window.visibleTextEditors) {
    const key = editor.document.uri.toString();
    const problem = problems.get(key);
    if (!problem || typing.has(key)) {
      editor.setDecorations(inlineMessage, []);
      continue;
    }
    const line = Math.min(problem.range.start.line, editor.document.lineCount - 1);
    let label = `⚠️ ${problem.message}`;
    if (problem.phase) {
      const badge = EMOJI[problem.phase] || '⚠️';
      label = inEmoji ? `${badge}  ${toEmoji(problem.message)}` : `${badge} ${problem.phase}: ${problem.message}`;
    }
    editor.setDecorations(inlineMessage, [
      {
        // A decoration's "after" text is drawn where its range ends: the end of the line.
        range: editor.document.lineAt(line).range,
        renderOptions: {
          after: {
            contentText: label,
            margin: '0 0 0 3em',
            color: new vscode.ThemeColor('editorError.foreground'),
          },
        },
      },
    ]);
  }

  const active = vscode.window.activeTextEditor;
  const key = active && active.document.uri.toString();
  if (!active || !problems.has(key)) {
    statusBar.hide();
    return;
  }
  const problem = problems.get(key);
  // Stages before the failing one passed; stages after it never ran.
  const failed = problem ? PHASES.indexOf(problem.phase) : PHASES.length;
  if (problem && failed < 0) {
    statusBar.text = 'Mini:  ⚠️ not checked';
  } else {
    const marks = PHASES.map((phase, index) => `${phase} ${index < failed ? '✅' : index === failed ? '❌' : '⚪'}`);
    statusBar.text = `Mini:  ${marks.join('  ')}`;
  }
  statusBar.tooltip = problem ? problem.message : 'No compile errors';
  // Clicking jumps to the error, using VS Code's own "Go to Next Problem".
  statusBar.command = problem ? 'editor.action.marker.next' : undefined;
  statusBar.show();
}

module.exports = { activate };
