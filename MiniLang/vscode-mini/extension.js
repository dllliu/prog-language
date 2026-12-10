// Mini language support for VS Code.
// Runs `minic check` on a .mini file shortly after it is opened, edited or
// saved. A compile error is shown three ways: a red underline, the message
// written at the end of the line, and a status bar entry that shows how far
// through its stages the compiler got. The end-of-line message waits for a
// longer pause than the other two, so it stays out of the way while typing.
// Optionally (mini.speakErrors) the error is also read aloud after a longer pause.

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
// A check that takes longer than this is stopped.
const COMPILER_TIMEOUT_MS = 5000;
// How long to wait after the last keystroke before reading the error aloud.
const SPEAK_PAUSE_MS = 5000;

// Symbols that appear in messages, as words a voice can say.
const SPOKEN_SYMBOLS = {
  __proto__: null,
  ';': 'semicolon', ',': 'comma', '=': 'equals sign',
  '(': 'opening parenthesis', ')': 'closing parenthesis',
  '{': 'opening brace', '}': 'closing brace',
};

// The stages `minic check` runs, in order, and the symbol shown for each.
const PHASES = ['lex', 'parse', 'resolve'];
const EMOJI = { lex: '🔤', parse: '🧩', resolve: '🔍' };

let diagnostics; // red underlines and the Problems panel
let inlineMessage; // the text at the end of the line
let statusBar;
const timers = new Map(); // one pending check per open document
const problems = new Map(); // latest result per document: a problem, or null if it compiled
const typing = new Map(); // documents edited in the last INLINE_PAUSE_MS, with the timer that ends that
const speakTimers = new Map(); // one pending read-aloud per open document
const lastSpoken = new Map(); // what was last read aloud per document, so it is not repeated
let speech; // the process currently speaking, if any
let askedForPath = false; // the compiler-path prompt is shown once, until the setting changes
let tempDir; // a private folder for the copies the compiler checks, made on first use
const latestRun = new Map(); // number of the newest check per document; older results are dropped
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
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (contentChanges.length > 0) {
        checkAfterPause(document);
        hideInlineWhileTyping(document);
      }
    }),
    vscode.workspace.onDidSaveTextDocument(checkAfterPause),
    vscode.workspace.onDidCloseTextDocument((document) => {
      const key = document.uri.toString();
      for (const map of [timers, typing, speakTimers]) {
        clearTimeout(map.get(key));
        map.delete(key);
      }
      problems.delete(key);
      lastSpoken.delete(key);
      latestRun.delete(key);
      diagnostics.delete(document.uri);
      render();
    }),
    // Inline text belongs to an editor tab, so redraw when tabs change.
    vscode.window.onDidChangeVisibleTextEditors(render),
    vscode.window.onDidChangeActiveTextEditor(render),
    // A new compiler path means every open file needs checking again;
    // any other setting, such as mini.emojiMessages, only needs a redraw.
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('mini.compilerPath')) {
        askedForPath = false;
        vscode.workspace.textDocuments.forEach(checkAfterPause);
      }
      render();
    })
  );
  vscode.workspace.textDocuments.forEach(checkAfterPause);
}

// Cancels the timer stored under key, if any, and starts a new one.
function restartTimer(timerMap, key, delay, callback) {
  clearTimeout(timerMap.get(key));
  timerMap.set(key, setTimeout(callback, delay));
}

// Restarts the document's timer, so a check only runs once typing has stopped.
function checkAfterPause(document) {
  if (document.languageId !== 'mini' || !['file', 'untitled'].includes(document.uri.scheme)) {
    return;
  }
  restartTimer(timers, document.uri.toString(), PAUSE_MS, () => check(document));
  restartTimer(speakTimers, document.uri.toString(), SPEAK_PAUSE_MS, () => speakProblem(document));
}

// Reads the document's error aloud, if mini.speakErrors is on, the document is
// the one being edited, and that exact error has not already been read.
// In emoji mode it reads the emoji, which the system voice names one by one.
function speakProblem(document) {
  const settings = vscode.workspace.getConfiguration('mini', document.uri);
  const problem = problems.get(document.uri.toString());
  const active = vscode.window.activeTextEditor;
  if (!settings.get('speakErrors') || !problem || !problem.phase || !active || active.document !== document) {
    return;
  }
  const line = problem.range.start.line + 1;
  const text = settings.get('emojiMessages')
    ? `📍 ${toEmoji(String(line))} ${inlineLabel(problem, settings)}`
        .split(' ')
        .map((piece) => SPOKEN_SYMBOLS[piece] || piece)
        .join(' ')
    : `Line ${line}. ${problem.phase} error. ${problem.message.replace(
        /'([^\w\s])'/g,
        (quoted, symbol) => SPOKEN_SYMBOLS[symbol] || quoted
      )}.`;
  if (lastSpoken.get(document.uri.toString()) === text) {
    return;
  }
  lastSpoken.set(document.uri.toString(), text);
  speak(text, settings.get('speakVoice'));
}

// Speaks text with the operating system's own voice, stopping any earlier speech.
// The text is passed as an argument or variable, never through a shell.
function speak(text, voice) {
  if (speech) {
    speech.kill();
  }
  if (process.platform === 'darwin') {
    speech = execFile('say', voice ? ['-v', voice, text] : [text], () => {});
  } else if (process.platform === 'win32') {
    const script =
      'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
      'if ($env:MINI_VOICE) { $s.SelectVoice($env:MINI_VOICE) }; $s.Speak($env:MINI_SPEECH)';
    const env = { ...process.env, MINI_SPEECH: text, MINI_VOICE: voice || '' };
    speech = execFile('powershell', ['-NoProfile', '-Command', script], { env }, () => {});
  } else {
    speech = execFile('spd-say', voice ? ['-y', voice, text] : [text], () => {});
  }
}

// Marks the document as being typed in, which hides its end-of-line message
// until INLINE_PAUSE_MS has passed without another edit.
function hideInlineWhileTyping(document) {
  if (document.languageId !== 'mini') {
    return;
  }
  const key = document.uri.toString();
  restartTimer(typing, key, INLINE_PAUSE_MS, () => {
    typing.delete(key);
    render();
  });
  render();
}

// Where to find the compiler. A path set in mini.compilerPath is used on its own.
// Otherwise the nearest build of it at or above the file's folder (build/, or
// build/Debug/ and build/Release/ as Visual Studio makes them), and failing
// that, minic on PATH. Each course folder has its own build, so the nearest
// one is the one that matches the file.
function compilerCandidates(document) {
  // An unsaved "Untitled" file belongs to no folder, so it uses the first workspace folder's.
  const workspaceFolder =
    vscode.workspace.getWorkspaceFolder(document.uri) || (vscode.workspace.workspaceFolders || [])[0];
  const root = workspaceFolder && workspaceFolder.uri.fsPath;
  const setting = vscode.workspace
    .getConfiguration('mini', workspaceFolder ? workspaceFolder.uri : document.uri)
    .get('compilerPath');
  if (setting) {
    return { paths: [resolveSetting(setting, root)], fromSetting: true };
  }
  const program = process.platform === 'win32' ? 'minic.exe' : 'minic';
  let folder = document.uri.scheme === 'file' ? path.dirname(document.uri.fsPath) : root;
  while (folder) {
    for (const buildFolder of ['build', 'build/Debug', 'build/Release']) {
      const candidate = path.join(folder, buildFolder, program);
      if (fs.existsSync(candidate)) {
        return { paths: [candidate], fromSetting: false };
      }
    }
    // Stop at the workspace folder, or at the top of the disk for loose files.
    const parent = path.dirname(folder);
    folder = folder === root || parent === folder ? undefined : parent;
  }
  return { paths: ['minic'], fromSetting: false };
}

// A bare name such as "minic" is looked up on PATH; a relative path such as
// "build/minic" starts at the workspace folder.
function resolveSetting(setting, root) {
  const isRelativePath = /[\\/]/.test(setting) && !path.isAbsolute(setting);
  return root && isRelativePath ? path.join(root, setting) : setting;
}

// Runs `check` with each candidate in turn until one exists. The compiler runs
// inside the temporary folder and is given only the file's plain name, because
// on Windows it cannot open paths with characters outside the system code page.
function runCheck(paths, fileName, callback) {
  const [compiler, ...rest] = paths;
  const options = { cwd: tempDir, timeout: COMPILER_TIMEOUT_MS };
  execFile(compiler, ['check', fileName], options, (error, _stdout, stderr) => {
    if (error && error.code === 'ENOENT' && rest.length > 0) {
      runCheck(rest, fileName, callback);
    } else {
      callback(error, stderr);
    }
  });
}

// Asks once for the compiler's location and saves it as mini.compilerPath for
// this workspace folder only, which re-checks every open file.
async function askForCompilerPath(document) {
  if (askedForPath) {
    return;
  }
  askedForPath = true;
  const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
  const root = workspaceFolder && workspaceFolder.uri.fsPath;
  const answer = await vscode.window.showInputBox({
    title: 'Mini: compiler not found',
    prompt: 'Path to the minic program. A relative path such as build/minic starts at the open folder.',
    placeHolder: 'build/minic',
    ignoreFocusOut: true,
    validateInput: (value) => {
      const resolved = resolveSetting(value.trim(), root);
      if (!/[\\/]/.test(value)) {
        return undefined; // a bare name is looked up on PATH, so it cannot be checked here
      }
      return fs.existsSync(resolved) && fs.statSync(resolved).isFile() ? undefined : `There is no file at ${resolved}`;
    },
  });
  if (answer && answer.trim()) {
    const target = workspaceFolder ? vscode.ConfigurationTarget.WorkspaceFolder : vscode.ConfigurationTarget.Global;
    await vscode.workspace.getConfiguration('mini', document.uri).update('compilerPath', answer.trim(), target);
  }
}

function check(document) {
  const key = document.uri.toString();
  const candidates = compilerCandidates(document);
  const version = document.version;
  const run = ++checkCount;
  latestRun.set(key, run);
  // Only the newest check of the current text may show its result.
  const isCurrent = () => !document.isClosed && document.version === version && latestRun.get(key) === run;
  const cannotCopy = (error) => ({
    range: new vscode.Range(0, 0, 0, 1),
    phase: undefined,
    message: `Could not save a copy of this file for the compiler to check: ${error.message}`,
  });

  // The compiler only reads files, so give it a copy of the text as it is in
  // the editor right now, which may not be saved yet.
  try {
    tempDir = tempDir || fs.mkdtempSync(path.join(os.tmpdir(), 'mini-'));
  } catch (error) {
    publish(document, cannotCopy(error));
    return;
  }
  const fileName = `check-${run}.mini`;
  fs.writeFile(path.join(tempDir, fileName), document.getText(), { flag: 'wx' }, (writeError) => {
    if (writeError) {
      if (writeError.code === 'ENOENT') {
        tempDir = undefined; // the system cleared the temporary folder; make a new one next time
      }
      if (isCurrent()) {
        publish(document, cannotCopy(writeError));
      }
      return;
    }
    runCheck(candidates.paths, fileName, (error, stderr) => {
      fs.unlink(path.join(tempDir, fileName), () => {});
      if (!isCurrent()) {
        return; // the text changed, or a newer check started, while the compiler ran
      }
      if (error && error.code === 'ENOENT') {
        askForCompilerPath(document);
      }
      publish(document, error ? readProblem(document, candidates, error, stderr) : null);
    });
  });
}

// Records a check's result and shows it.
function publish(document, problem) {
  problems.set(document.uri.toString(), problem);
  if (!problem) {
    lastSpoken.delete(document.uri.toString()); // the same error coming back is read again
  }
  diagnostics.set(document.uri, problem ? [toDiagnostic(problem)] : []);
  render();
}

// Turns the compiler's error output into { range, phase, message }.
// phase is undefined when the compiler gave no position, or could not be run.
function readProblem(document, candidates, error, stderr) {
  const found = ERROR_LINE.exec(stderr);
  const start = document.validatePosition(
    found ? new vscode.Position(found[1] - 1, found[2] - 1) : new vscode.Position(0, 0)
  );
  // Underline the whole word when the error starts on one, otherwise one character.
  const word = document.getWordRangeAtPosition(start);
  const range =
    (found && found[3] === 'parse' && lastTokenOnEarlierLine(document, start, found[4])) ||
    (word && word.start.isEqual(start) ? word : new vscode.Range(start, start.translate(0, 1)));

  if (found) {
    return { range, phase: found[3], message: found[4] };
  }
  const compiler = candidates.paths[candidates.paths.length - 1];
  let message = stderr.trim() || `The Mini compiler "${compiler}" failed without a message.`;
  if (error.code === 'ENOENT') {
    message = candidates.fromSetting
      ? `There is no Mini compiler at "${compiler}". Fix mini.compilerPath in Settings.`
      : 'Could not find the Mini compiler: no build/minic in this file\'s folder or the folders above it, ' +
        'and no minic on PATH. Build it (see the README) or set mini.compilerPath in Settings.';
  } else if (error.code === 'EACCES') {
    message = `The Mini compiler "${compiler}" exists but cannot be run. Is it a folder, or does it need chmod +x?`;
  } else if (error.killed) {
    message = `The Mini compiler "${compiler}" took longer than ${COMPILER_TIMEOUT_MS / 1000} seconds and was stopped.`;
  }
  return { range, phase: undefined, message };
}

// The parser reports a missing piece, such as a ';', at the next token it finds.
// When that token starts its line, the piece was really missing at the end of
// the code before it, so this returns the range of that earlier code's last
// token. It returns undefined when the error should stay where it is.
function lastTokenOnEarlierLine(document, start, message) {
  if (document.lineAt(start.line).text.slice(0, start.character).trim()) {
    return undefined; // code before the error on its own line: the line is right
  }
  for (let line = start.line - 1; line >= 0; line--) {
    const code = withoutComment(document.lineAt(line).text).trimEnd();
    if (code) {
      // Code ending in ';', '{' or '}' is complete, so the token starting the
      // error's line is itself the mistake, such as a stray ')'. A missing '}'
      // is the exception: the compiler can only report it at the end of the file.
      if (/[;{}]$/.test(code) && !message.startsWith("expected '}'")) {
        return undefined;
      }
      const end = new vscode.Position(line, code.length);
      const word = document.getWordRangeAtPosition(end.translate(0, -1));
      return word && word.end.isEqual(end) ? word : new vscode.Range(end.translate(0, -1), end);
    }
  }
  return undefined;
}

// A line without its // comment. Mini strings have no escapes, so quote marks
// simply alternate between inside and outside a string.
function withoutComment(text) {
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '"') {
      inString = !inString;
    } else if (!inString && text.startsWith('//', index)) {
      return text.slice(0, index);
    }
  }
  return text;
}

function toDiagnostic(problem) {
  const diagnostic = new vscode.Diagnostic(problem.range, problem.message, vscode.DiagnosticSeverity.Error);
  diagnostic.source = problem.phase ? `minic ${problem.phase}` : 'minic';
  return diagnostic;
}

// The end-of-line text: the message in words or in emoji, with the stage's
// symbol in front when mini.showPhaseSymbol is on.
function inlineLabel(problem, settings) {
  if (!EMOJI[problem.phase]) {
    return `⚠️ ${problem.message}`;
  }
  const symbol = settings.get('showPhaseSymbol') ? `${EMOJI[problem.phase]} ` : '';
  return settings.get('emojiMessages')
    ? `${symbol}${toEmoji(problem.message)}`
    : `${symbol}${problem.phase}: ${problem.message}`;
}

// Redraws the inline messages in every visible editor and updates the status bar.
function render() {
  const settings = vscode.workspace.getConfiguration('mini');
  for (const editor of vscode.window.visibleTextEditors) {
    const key = editor.document.uri.toString();
    const problem = problems.get(key);
    if (!problem || typing.has(key)) {
      editor.setDecorations(inlineMessage, []);
      continue;
    }
    const line = Math.min(problem.range.start.line, editor.document.lineCount - 1);
    editor.setDecorations(inlineMessage, [
      {
        // A decoration's "after" text is drawn where its range ends: the end of the line.
        range: editor.document.lineAt(line).range,
        renderOptions: {
          after: {
            contentText: inlineLabel(problem, settings),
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

// Stops pending checks and speech and removes the temporary folder when VS Code
// closes or the extension is turned off.
function deactivate() {
  for (const timerMap of [timers, typing, speakTimers]) {
    timerMap.forEach(clearTimeout);
    timerMap.clear();
  }
  if (speech) {
    speech.kill();
  }
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

module.exports = { activate, deactivate };
