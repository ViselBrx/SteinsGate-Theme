import * as vscode from 'vscode';
import { currentLanguageTag } from '../i18n';
import { WorldLineManager } from '../worldLineManager';
import { randomWorldLine } from '../worldLines';
import { getArchives, getLine, getProtocols } from './lore';
import { sernText as s } from './strings';
import { getGitRepository, GitRepository } from './git';
import { LineEditor, textWidth, tokenize } from './lineEditor';

const rgb = (hex: string, layer = 38) => `\x1b[${layer};2;${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(';')}m`;
const C = { bg: rgb('#080E09', 48), green: rgb('#68D98A'), dim: rgb('#2F8B50'), muted: rgb('#9ABDA2'), fg: rgb('#D5E9D8'), warn: rgb('#D8B45A'), err: rgb('#D95C5C'), line: rgb('#1D3925') };
/** Remove caracteres de controle de textos externos (arquivos, commits, diagnósticos). */
const clean = (text: string) => text.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
const PATH_COMMAND = /^\s*(open|cd|ls|dir|tree|new file|new folder|nf|nd)\s+(.*)$/i;
const HELP: Record<string, string> = {
  help: 'helpHelp', '?': 'helpHelp', status: 'helpStatus', worldline: 'helpWorldline', wl: 'helpWorldline', divergence: 'helpDivergence', dv: 'helpDivergence',
  scan: 'helpScan', errors: 'helpErrors', warnings: 'helpWarnings', unsaved: 'helpUnsaved', save: 'helpSave', 'save all': 'helpSaveAll',
  'new file': 'helpNewFile', nf: 'helpNewFile', 'new folder': 'helpNewFolder', nd: 'helpNewFolder', tree: 'helpTree', gs: 'helpGitStatus', commit: 'helpCommit', push: 'helpPush', pull: 'helpPull', sync: 'helpSync', log: 'helpLog',
  open: 'helpOpen', find: 'helpFind', ls: 'helpLs', pwd: 'helpPwd', time: 'helpTime', timeline: 'helpTimeline', info: 'helpInfo',
  messages: 'helpMessages', archive: 'helpArchive', database: 'helpArchive', protocols: 'helpProtocols', cd: 'helpCd', history: 'helpHistory', clear: 'helpClear', about: 'helpAbout', exit: 'helpExit'
};
const setting = (key: string) => vscode.workspace.getConfiguration('sernTerminal').get<boolean>(key, true);

function codeState() {
  let errors = 0;
  let warnings = 0;
  const errorFiles: string[] = [];
  const warningFiles: string[] = [];
  for (const [uri, diagnostics] of vscode.languages.getDiagnostics()) {
    const file = vscode.workspace.asRelativePath(uri);
    for (const diagnostic of diagnostics) {
      const entry = `${file}:${diagnostic.range.start.line + 1}  ${diagnostic.message.split('\n')[0]}`;
      if (diagnostic.severity === vscode.DiagnosticSeverity.Error) {
        errors++;
        if (!errorFiles.some(value => value.startsWith(`${file}:`))) errorFiles.push(entry);
      } else if (diagnostic.severity === vscode.DiagnosticSeverity.Warning) {
        warnings++;
        if (!warningFiles.some(value => value.startsWith(`${file}:`))) warningFiles.push(entry);
      }
    }
  }
  const unsavedFiles = vscode.workspace.textDocuments.filter(document => document.isDirty).map(document => vscode.workspace.asRelativePath(document.uri));
  return { errors, warnings, errorFiles: errorFiles.map(clean), warningFiles: warningFiles.map(clean), unsavedFiles: unsavedFiles.map(clean) };
}

function parse(raw: string): { name: string; args: string[] } {
  const tokens = raw.trim().match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\S+/g) ?? [];
  const values = tokens.map(token => token.length >= 2 && ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'"))) ? token.slice(1, -1) : token);
  const first = (values.shift() ?? '').toLowerCase();
  if (first === 'save' && values[0]?.toLowerCase() === 'all') {
    values.shift();
    return { name: 'save all', args: values };
  }
  if (first === 'new' && (values[0]?.toLowerCase() === 'file' || values[0]?.toLowerCase() === 'folder')) {
    return { name: `new ${values.shift()?.toLowerCase()}`, args: values };
  }
  if (first === 'cls') return { name: 'clear', args: values };
  if (first === 'dir') return { name: 'ls', args: values };
  if (first === 'nf') return { name: 'new file', args: values };
  if (first === 'nd') return { name: 'new folder', args: values };
  return { name: first, args: values };
}

function splitCommandChain(raw: string): string[] | undefined {
  const commands: string[] = [];
  let start = 0;
  let quote = '';
  let escaped = false;
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index];
    if (escaped) { escaped = false; continue; }
    if (quote && char === '\\') { escaped = true; continue; }
    if (quote) {
      if (char === quote) quote = '';
      continue;
    }
    if ((char === '"' || char === "'") && (index === 0 || /\s/.test(raw[index - 1]))) { quote = char; continue; }
    if (char === '&' && raw[index + 1] === '&') {
      commands.push(raw.slice(start, index).trim());
      start = index + 2;
      index++;
    }
  }
  commands.push(raw.slice(start).trim());
  return quote ? undefined : commands;
}
function resolveWorkspacePath(input: string, cwd: string[]): { uri: vscode.Uri; relative: string; parts: string[] } | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  const value = input.trim().replace(/\\/g, '/');
  if (!folder || value.startsWith('/') || /^[A-Za-z]:/.test(value)) return undefined;
  const fromRoot = value === '~' || value.startsWith('~/');
  const parts = fromRoot ? [] : [...cwd];
  for (const part of value.slice(fromRoot ? 1 : 0).split('/')) {
    if (!part || part === '.') continue;
    if (part !== '..') parts.push(part);
    else if (!parts.pop()) return undefined;
  }
  return { uri: parts.length ? vscode.Uri.joinPath(folder.uri, ...parts) : folder.uri, relative: parts.join('/') || '.', parts };
}
function duration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours ? `${hours}h ${minutes}m ${seconds}s` : minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

export class SernTerminal implements vscode.Pseudoterminal {
  private readonly out = new vscode.EventEmitter<string>();
  private readonly closer = new vscode.EventEmitter<number>();
  readonly onDidWrite = this.out.event;
  readonly onDidClose = this.closer.event;
  private readonly editor = new LineEditor();
  private typeahead: string[] = [];
  private cwd: string[] = [];
  private shown = false;
  private cursorRow = 0;
  private completing = false;
  private interrupted = false;
  private cols = 80;
  private queue: Promise<void> = Promise.resolve();
  private pending = 0;
  private skip = false;
  private dead = false;
  private timers = new Set<NodeJS.Timeout>();
  private subscription?: vscode.Disposable;
  private readonly startedAt = new Date();
  private commandFailed = false;

  constructor(private readonly manager: WorldLineManager, private readonly first?: string) {}

  open(size?: vscode.TerminalDimensions): void {
    this.cols = size?.columns || 80;
    this.subscription = this.manager.onDidChange(() => this.run(() => this.steiner()));
    this.clear();
    this.run(() => this.boot());
    if (this.first) this.execute(this.first);
  }

  close(): void {
    this.dead = true;
    this.timers.forEach(clearTimeout);
    this.subscription?.dispose();
  }

  setDimensions(size: vscode.TerminalDimensions): void {
    this.cols = size.columns || 80;
    if (this.shown) this.render();
  }

  /** Usado pela Command Palette: não se mistura com o que está sendo digitado. */
  execute(command: string): void {
    this.run(() => this.write(`${C.green}${this.promptText()}${C.fg}${command}\r\n`));
    this.exec(command);
  }

  private run(task: () => Promise<void> | void): void {
    if (this.pending++ === 0) this.erase();
    this.queue = this.queue.then(task).catch(error => this.print(s('failure', clean(String(error?.stderr || error?.message || error))), C.err)).then(() => {
      if (--this.pending === 0 && !this.dead) { this.skip = false; this.interrupted = false; this.render(); this.drain(); }
    });
  }

  private sleep(ms: number): Promise<void> {
    if (this.skip || !setting('animations.enabled')) return Promise.resolve();
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.timers.delete(timer); resolve(); }, ms);
      this.timers.add(timer);
    });
  }

  private write(text: string): void { if (!this.dead) this.out.fire(C.bg + text); }
  private print(text = '', color = C.fg): void { this.write(`${color}${text}\x1b[K\r\n`); }
  private clear(): void { this.write('\x1b[2J\x1b[3J\x1b[H'); this.cursorRow = 0; }
  private promptText(): string { return `kongroo@sern:~${this.cwd.map(part => '/' + clean(part)).join('')}$ `; }

  private erase(): void {
    if (!this.shown) return;
    this.write(`\r${this.cursorRow ? `\x1b[${this.cursorRow}A` : ''}\x1b[J`);
    this.shown = false;
    this.cursorRow = 0;
  }

  /** Redesenha o prompt, inclusive quando a linha ocupa várias linhas da tela. */
  private render(): void {
    if (this.dead) return;
    this.erase();
    const prompt = this.promptText();
    const total = textWidth(prompt + this.editor.text);
    const cursor = textWidth(prompt + this.editor.before);
    const endRow = Math.floor(total / this.cols);
    const row = Math.floor(cursor / this.cols);
    const column = cursor % this.cols;
    let frame = `${C.green}${prompt}${C.fg}${this.editor.text}${total % this.cols ? '' : '\r\n'}`;
    if (endRow > row) frame += `\x1b[${endRow - row}A`;
    frame += `\r${column ? `\x1b[${column}C` : ''}`;
    this.write(frame);
    this.cursorRow = row;
    this.shown = true;
  }

  /** Leva o cursor ao fim da linha e passa para a próxima. */
  private leaveLine(suffix = ''): void {
    this.editor.pos = this.editor.chars.length;
    this.render();
    this.write(`${suffix}\r\n`);
    this.shown = false;
    this.cursorRow = 0;
  }

  private rule(title: string, color = C.green): void {
    this.print();
    this.print(`${C.line}┌─[ ${color}${title}${C.line} ]${'─'.repeat(Math.max(0, Math.min(this.cols, 64) - title.length - 7))}`);
  }
  private row(text: string, color = C.fg): void { this.print(`${C.line}│ ${color}${text}`); }

  private async type(text: string, color = C.fg): Promise<void> {
    this.write(`${C.line}│ ${color}`);
    for (const char of text) { this.write(char); await this.sleep(12); }
    this.write('\x1b[K\r\n');
  }

  private async work(label: string): Promise<void> {
    const spin = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
    for (let i = 0; i <= 12; i++) {
      const filled = Math.round(i / 12 * 16);
      this.write(`\r${C.green}${spin[i % spin.length]} ${C.muted}${label} ${C.dim}[${'█'.repeat(filled)}${'░'.repeat(16 - filled)}]\x1b[K`);
      await this.sleep(35);
    }
    this.write(`\r${C.green}✔ ${C.muted}${label}\x1b[K\r\n`);
  }

  private async glitch(text: string): Promise<void> {
    if (setting('animations.glitchEffects') && setting('animations.enabled')) {
      for (let i = 0; i < 7; i++) {
        this.write(`\r${i % 2 ? C.err : C.green}${[...text].map(char => Math.random() < 0.4 ? '▓▒░#%&'[Math.floor(Math.random() * 6)] : char).join('')}\x1b[K`);
        await this.sleep(70);
      }
    }
    this.print(`\r${text}`, C.warn);
  }

  private async boot(): Promise<void> {
    this.print(`  ███ ${s('bootTitle')} ███`, C.green);
    this.print(`  ${s('bootByline')}`, C.dim);
    this.print();
    for (const step of [s('bootConnect'), s('bootFirewall'), s('bootArchive'), s('bootMeter')]) await this.work(step);
    const line = this.manager.current;
    await this.glitch(`>> WORLD LINE ${line.name} :: ${line.divergence.toFixed(6)}%`);
    await this.type(`Daru: ${getLine(line.id).boot}`, C.muted);
    this.print(s('bootHint'), C.dim);
    this.print(s('chainHelp'), C.dim);
  }

  private async steiner(): Promise<void> {
    const line = this.manager.current;
    await this.glitch(s('readSteiner'));
    this.rule(s('specialTransmission'), C.warn);
    await this.type(s('worldChanged', line.name, line.divergence.toFixed(6)));
    await this.type(`Daru: ${getLine(line.id).boot}`, C.muted);
  }

  private async pickFile(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders?.length) { this.print(s('noWorkspace'), C.warn); this.commandFailed = true; return; }
    await this.work(s('searching'));
    const found = await vscode.workspace.findFiles('**/*', '**/{node_modules,.git,out}/**', 5000);
    const files = found.sort((a, b) => a.path.localeCompare(b.path));
    if (!files.length) { this.print(s('noFiles'), C.warn); this.commandFailed = true; return; }
    const selected = await vscode.window.showQuickPick(files.map(uri => ({ label: vscode.workspace.asRelativePath(uri), uri })), { title: s('findTitle'), matchOnDescription: true });
    if (selected) await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(selected.uri));
    else this.cancel();
  }

  private cancel(): void { this.print(s('canceled'), C.dim); this.commandFailed = true; }

  private async search(term: string): Promise<void> {
    const all = await vscode.workspace.findFiles('**/*', '**/{node_modules,.git,out}/**', 5000);
    const matches = all.map(uri => vscode.workspace.asRelativePath(uri)).filter(file => file.toLowerCase().includes(term.toLowerCase())).sort();
    this.rule(s('findTitle'));
    matches.slice(0, 40).forEach(file => this.row(clean(file)));
    if (matches.length > 40) this.row(`… +${matches.length - 40}`, C.dim);
    if (!matches.length) { this.row(s('noFiles'), C.warn); this.commandFailed = true; }
  }

  private async openFile(path?: string): Promise<void> {
    if (!path) { await this.pickFile(); return; }
    const target = resolveWorkspacePath(path, this.cwd);
    if (!target) { this.print(s('invalidWorkspacePath'), C.warn); this.commandFailed = true; return; }
    try {
      await this.work(s('opening'));
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(target.uri));
    } catch {
      this.print(s('fileNotFound', target.relative), C.warn);
      this.commandFailed = true;
    }
  }
  private async createWorkspaceItems(kind: 'file' | 'folder', inputs: string[]): Promise<void> {
    const root = vscode.workspace.workspaceFolders?.[0];
    if (!root) { this.print(s('noWorkspace'), C.warn); this.commandFailed = true; return; }
    let paths = inputs;
    if (!paths.length) {
      const prompt = kind === 'file' ? s('newFilePrompt') : s('newFolderPrompt');
      const entered = await vscode.window.showInputBox({ prompt });
      if (!entered?.trim()) { this.cancel(); return; }
      paths = [entered.trim()];
    }
    let foldersCreated = 0;
    let filesCreated = 0;
    let lastFile: vscode.Uri | undefined;
    for (const input of paths) {
      const target = resolveWorkspacePath(input, this.cwd);
      if (!target?.parts.length) { this.print(s('invalidWorkspacePath'), C.warn); this.commandFailed = true; return; }
      let targetExists = false;
      try {
        const stat = await vscode.workspace.fs.stat(target.uri);
        targetExists = true;
        if (kind === 'file' || (stat.type & vscode.FileType.Directory) === 0) {
          this.print(s('resourceExists', target.relative), C.warn);
          this.commandFailed = true;
          return;
        }
      } catch {}
      const parts = target.relative.split('/');
      const directoryParts = kind === 'folder' ? parts : parts.slice(0, -1);
      let current = root.uri;
      for (let index = 0; index < directoryParts.length; index++) {
        current = vscode.Uri.joinPath(current, directoryParts[index]);
        let exists = false;
        try {
          const stat = await vscode.workspace.fs.stat(current);
          exists = (stat.type & vscode.FileType.Directory) !== 0;
          if (!exists) { this.print(s('resourceExists', directoryParts.slice(0, index + 1).join('/')), C.warn); this.commandFailed = true; return; }
        } catch {}
        if (!exists) {
          await vscode.workspace.fs.createDirectory(current);
          foldersCreated++;
          this.print(s('createdFolder', '' + directoryParts.slice(0, index + 1).join('/') + '/'), C.green);
        }
      }
      if (kind === 'folder') {
        if (targetExists) { this.print(s('resourceExists', target.relative), C.warn); this.commandFailed = true; return; }
        continue;
      }
      await vscode.workspace.fs.writeFile(target.uri, new Uint8Array());
      filesCreated++;
      lastFile = target.uri;
      this.print(s('createdFile', target.relative), C.green);
    }
    if (lastFile) await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(lastFile));
    this.print(s('createdSummary', foldersCreated, filesCreated), C.muted);
  }
  private async directory(input: string): Promise<{ uri: vscode.Uri; relative: string; parts: string[] } | undefined> {
    const target = resolveWorkspacePath(input, this.cwd);
    if (!target) { this.print(s(vscode.workspace.workspaceFolders?.length ? 'invalidWorkspacePath' : 'noWorkspace'), C.warn); this.commandFailed = true; return undefined; }
    try {
      if ((await vscode.workspace.fs.stat(target.uri)).type & vscode.FileType.Directory) return target;
    } catch {}
    this.print(s('notDirectory', clean(target.relative)), C.warn);
    this.commandFailed = true;
    return undefined;
  }

  private async showTree(input = '.'): Promise<void> {
    const root = await this.directory(input);
    if (!root) return;
    this.rule(s('treeTitle'));
    this.row(clean(root.relative), C.green);
    let count = 0;
    let shortened = false;
    const visit = async (uri: vscode.Uri, prefix: string, depth: number): Promise<void> => {
      if (depth > 4 || count >= 100) { shortened = true; return; }
      const entries = (await vscode.workspace.fs.readDirectory(uri))
        .filter(([name]) => !['.git', 'node_modules', 'out', '.vscode-test'].includes(name))
        .sort(([a], [b]) => a.localeCompare(b));
      if (!entries.length && depth === 0) this.row(s('treeEmpty'), C.muted);
      for (let index = 0; index < entries.length; index++) {
        if (count >= 100) { shortened = true; return; }
        const [name, type] = entries[index];
        const last = index === entries.length - 1;
        const directory = (type & vscode.FileType.Directory) !== 0;
        this.row(`${prefix}${last ? '└─ ' : '├─ '}${clean(name)}${directory ? '/' : ''}`, directory ? C.green : C.fg);
        count++;
        if (directory) await visit(vscode.Uri.joinPath(uri, name), `${prefix}${last ? '   ' : '│  '}`, depth + 1);
      }
    };
    await visit(root.uri, '', 0);
    if (shortened) this.row(s('treeLimit'), C.dim);
  }

  private async repository(): Promise<GitRepository | undefined> {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) { this.print(s('noWorkspace'), C.warn); this.commandFailed = true; return undefined; }
    const repository = await getGitRepository(folder.uri);
    if (!repository) { this.print(s('gitUnavailable'), C.warn); this.commandFailed = true; }
    return repository;
  }

  private changedPaths(repository: GitRepository): string[] {
    const changes = [...repository.state.workingTreeChanges, ...(repository.state.untrackedChanges ?? [])];
    return [...new Set(changes.map(change => change.uri.fsPath))];
  }

  private conflicted(repository: GitRepository): boolean {
    if (!repository.state.mergeChanges?.length) return false;
    this.print(s('mergeConflict'), C.err);
    this.commandFailed = true;
    return true;
  }

  private async publish(repository: GitRepository): Promise<void> {
    const head = repository.state.HEAD;
    const remote = repository.state.remotes[0]?.name;
    if (head?.name && !head.upstream && remote) await repository.push(remote, head.name, true);
    else await repository.push();
  }

  private async showGitStatus(): Promise<void> {
    const repository = await this.repository();
    if (!repository) return;
    await repository.status();
    const state = repository.state;
    const head = state.HEAD;
    this.rule(s('gitStatusTitle'));
    this.row(`${s('gitBranch')}: ${head?.name ?? '—'}`, C.green);
    this.row(`${s('gitStaged')}: ${state.indexChanges.length}   ${s('gitChanged')}: ${state.workingTreeChanges.length}   ${s('gitUntracked')}: ${(state.untrackedChanges ?? []).length}`);
    if (state.mergeChanges?.length) this.row(s('mergeConflict'), C.err);
    if (head?.upstream) this.row(s('gitAheadBehind', head.ahead ?? 0, head.behind ?? 0), C.muted);
    if (!state.indexChanges.length && !state.workingTreeChanges.length && !state.untrackedChanges?.length && !state.mergeChanges?.length) this.row(s('gitNoChanges'), C.dim);
  }

  private async commitGit(message = ''): Promise<void> {
    const repository = await this.repository();
    if (!repository) return;
    await repository.status();
    if (this.conflicted(repository)) return;
    if (!repository.state.indexChanges.length && !this.changedPaths(repository).length) { this.print(s('gitNoChanges'), C.dim); this.commandFailed = true; return; }
    if (!message.trim()) {
      const entered = await vscode.window.showInputBox({ title: s('commitMessage'), prompt: s('commitPlaceholder') });
      if (!entered?.trim()) { this.cancel(); return; }
      message = entered.trim();
    }
    if (!repository.state.indexChanges.length) {
      const paths = this.changedPaths(repository);
      const choice = await vscode.window.showInformationMessage(s('commitNoStaged'), { modal: true }, s('stageAll'));
      if (choice !== s('stageAll')) { this.cancel(); return; }
      await repository.add(paths);
      await repository.status();
    }
    if (!repository.state.indexChanges.length) { this.print(s('gitNoChanges'), C.dim); this.commandFailed = true; return; }
    await repository.commit(message);
    this.print(s('commitDone', message), C.green);
  }
  private async pushGit(): Promise<void> {
    const repository = await this.repository();
    if (!repository) return;
    const choice = await vscode.window.showInformationMessage(s('pushConfirm'), { modal: true }, s('pushAction'));
    if (choice !== s('pushAction')) { this.cancel(); return; }
    await this.publish(repository);
    this.print(s('pushDone'), C.green);
  }

  private async pullGit(): Promise<void> {
    const repository = await this.repository();
    if (!repository) return;
    const choice = await vscode.window.showInformationMessage(s('pullConfirm'), { modal: true }, s('pullAction'));
    if (choice !== s('pullAction')) { this.cancel(); return; }
    await repository.pull();
    this.print(s('pullDone'), C.green);
  }

  private async syncGit(message = ''): Promise<void> {
    const repository = await this.repository();
    if (!repository) return;
    const choice = await vscode.window.showInformationMessage(s('syncConfirm'), { modal: true }, s('syncAction'));
    if (choice !== s('syncAction')) { this.cancel(); return; }
    if (!await vscode.workspace.saveAll()) { this.print(s('saveCanceled'), C.warn); this.commandFailed = true; return; }
    await repository.status();
    if (this.conflicted(repository)) return;
    const paths = this.changedPaths(repository);
    if (paths.length) await repository.add(paths);
    await repository.status();
    if (repository.state.indexChanges.length) {
      if (!message.trim()) {
        const entered = await vscode.window.showInputBox({ title: s('commitMessage'), prompt: s('commitPlaceholder') });
        if (!entered?.trim()) { this.cancel(); return; }
        message = entered.trim();
      }
      await repository.commit(message.trim());
    }
    await this.publish(repository);
    this.print(s('syncDone'), C.green);
  }
  private async showGitLog(): Promise<void> {
    const repository = await this.repository();
    if (!repository) return;
    const commits = await repository.log({ maxEntries: 8 });
    this.rule(s('logTitle'));
    if (!commits.length) { this.row(s('logEmpty'), C.muted); return; }
    commits.forEach(commit => this.row(`${commit.hash.slice(0, 7)}  ${clean(commit.message.split('\n')[0])}${commit.authorDate ? `  · ${commit.authorDate.toLocaleDateString()}` : ''}`, C.fg));
  }
  private showDiagnostics(kind: 'errors' | 'warnings'): void {
    const state = codeState();
    const entries = kind === 'errors' ? state.errorFiles : state.warningFiles;
    const count = kind === 'errors' ? state.errors : state.warnings;
    this.rule(kind === 'errors' ? s('errors') : s('warnings'), count ? C.warn : C.green);
    this.row(`${count} ${kind === 'errors' ? s('errors').toLowerCase() : s('warnings').toLowerCase()}`);
    if (entries.length) entries.slice(0, 12).forEach(entry => this.row(entry, kind === 'errors' ? C.err : C.warn));
    else this.row(kind === 'errors' ? s('noErrors') : s('noWarnings'), C.muted);
  }

  private exec(raw: string): void {
    const commands = splitCommandChain(raw);
    if (commands?.every(command => !command)) return;
    this.run(async () => {
      if (!commands || commands.some(command => !command)) { this.print(s(commands ? 'invalidChain' : 'unterminated'), C.warn); return; }
      for (const command of commands) {
        if (this.interrupted || this.dead) break;
        this.commandFailed = false;
        await this.executeCommand(command);
        if (this.commandFailed) break;
      }
    });
  }

  private async executeCommand(raw: string): Promise<void> {
    const { name, args } = parse(raw);
    if (!name) return;
      const line = this.manager.current;
      const lore = getLine(line.id);
      const code = codeState();
      const pick = (items: string[]) => items[Math.floor(Math.random() * items.length)];
      const health = code.errors ? `${code.errors} ${s('errors').toLowerCase()}` : code.warnings ? `${code.warnings} ${s('warnings').toLowerCase()}` : s('clean');
      switch (name) {
        case 'help': case '?':
          this.rule(s('helpTitle'));
          Object.entries(HELP).filter(([key]) => key !== '?').forEach(([key, text]) => this.row(`${C.green}${key.padEnd(12)}${C.muted}${s(text)}`));
          this.row(s('helpSecret'), C.dim);
          break;
        case 'status':
          this.rule(s('statusTitle'));
          this.row(`${s('session')} ........ ${this.manager.sessionState.sessionId}`);
          this.row(`${s('started')} ........ ${this.startedAt.toLocaleTimeString()}`);
          this.row(`${s('worldLine')} .... ${line.name} (${lore.status})`);
          this.row(`${s('code')} .......... ${health}, ${code.unsavedFiles.length} ${s('unsaved').toLowerCase()}`, code.errors ? C.err : C.green);
          break;
        case 'worldline': case 'wl':
          this.rule(s('worldlineTitle'));
          this.row(`${line.name} :: ${lore.status}`, C.green);
          this.row(line.description, C.muted);
          this.manager.history.slice(-5).forEach(entry => this.row(`${new Date(entry.changedAt).toLocaleString()}  ${entry.worldLine.name}  (${s(entry.source === 'startup' ? 'sourceStartup' : entry.source === 'manual' ? 'sourceManual' : 'sourceRandom')})`, C.dim));
          break;
        case 'divergence': case 'dv':
          this.rule(s('divergenceTitle'));
          this.row('╔' + '═══╦'.repeat(line.divergence.toFixed(6).length - 1) + '═══╗', C.line);
          this.row('║' + [...line.divergence.toFixed(6)].map(digit => ` ${C.warn}${digit}${C.line} `).join('║') + '║', C.line);
          this.row('╚' + '═══╩'.repeat(line.divergence.toFixed(6).length - 1) + '═══╝', C.line);
          this.row(`${line.name} · ${line.atmosphere}`, C.muted);
          break;
        case 'scan':
          await this.work(s('searching'));
          this.rule(s('scanTitle'), code.errors ? C.err : C.green);
          this.row(`${s('errors')}: ${code.errors}   ${s('warnings')}: ${code.warnings}   ${s('unsaved')}: ${code.unsavedFiles.length}`);
          code.errorFiles.slice(0, 5).forEach(file => this.row(file, C.err));
          await this.type(code.errors ? lore.broken : lore.clean, C.muted);
          this.row(s('scanSource'), C.dim);
          break;
        case 'errors': case 'warnings': this.showDiagnostics(name); break;
        case 'unsaved':
          this.rule(s('unsaved'), code.unsavedFiles.length ? C.warn : C.green);
          if (code.unsavedFiles.length) code.unsavedFiles.forEach(file => this.row(file, C.warn));
          else this.row(s('noUnsaved'), C.muted);
          break;
        case 'save': {
          const document = vscode.window.activeTextEditor?.document;
          if (!document) { this.print(s('saveFailed'), C.warn); this.commandFailed = true; break; }
          await this.work(s('savedDocument'));
          const saved = await document.save();
          this.print(saved ? s('saved') : s('saveCanceled'), saved ? C.green : C.warn);
          if (!saved) this.commandFailed = true;
          break;
        }
        case 'save all':
          const saved = await vscode.workspace.saveAll();
          this.print(saved ? s('savedAll') : s('saveCanceled'), saved ? C.green : C.warn);
          if (!saved) this.commandFailed = true;
          break;
        case 'new file': await this.createWorkspaceItems('file', args); break;
        case 'new folder': await this.createWorkspaceItems('folder', args); break;
        case 'tree': await this.showTree(args.join(' ') || '.'); break;
        case 'cd': {
          const target = await this.directory(args.join(' ') || '~');
          if (target) this.cwd = target.parts;
          break;
        }
        case 'history':
          this.editor.history.slice(-30).forEach((entry, index, list) => this.row(`${String(this.editor.history.length - list.length + index + 1).padStart(4)}  ${entry}`));
          break;
        case 'gs': await this.showGitStatus(); break;
        case 'commit': await this.commitGit(args.join(' ')); break;
        case 'push': await this.pushGit(); break;
        case 'pull': await this.pullGit(); break;
        case 'sync': await this.syncGit(args.join(' ')); break;
        case 'log': await this.showGitLog(); break;
        case 'open': await this.openFile(args.join(' ') || undefined); break;
        case 'find': await (args.length ? this.search(args.join(' ')) : this.pickFile()); break;
        case 'ls': {
          const target = await this.directory(args.join(' ') || '.');
          if (!target) break;
          const entries = await vscode.workspace.fs.readDirectory(target.uri);
          entries.sort(([a], [b]) => a.localeCompare(b));
          this.rule(`${s('listTitle')} · ${clean(target.relative)}`);
          entries.slice(0, 100).forEach(([entry, type]) => {
            const folder = (type & vscode.FileType.Directory) !== 0;
            this.row(`${clean(entry)}${folder ? '/' : ''}`, folder ? C.green : C.fg);
          });
          if (entries.length > 100) this.row(`… +${entries.length - 100}`, C.dim);
          break;
        }
        case 'pwd': {
          const target = await this.directory('.');
          if (target) { this.rule(s('pwdTitle')); this.row(clean(target.uri.fsPath), C.muted); }
          break;
        }
        case 'time': this.rule(s('timeTitle')); this.row(duration(Date.now() - this.startedAt.getTime()), C.green); break;
        case 'timeline':
          this.rule(s('timelineTitle'));
          if (!this.manager.history.length) this.row(s('noHistory'), C.muted);
          this.manager.history.slice(-10).forEach(entry => this.row(`${new Date(entry.changedAt).toLocaleString()}  ${entry.worldLine.name}  (${s(entry.source === 'startup' ? 'sourceStartup' : entry.source === 'manual' ? 'sourceManual' : 'sourceRandom')})`, C.dim));
          break;
        case 'info': {
          this.rule(s('infoTitle'));
          this.row(`${s('workspaceLabel')}: ${vscode.workspace.workspaceFolders?.map(folder => folder.name).join(', ') ?? s('noWorkspace')}`);
          this.row(`${s('vscodeLabel')}: ${vscode.version}`);
          this.row(`${s('languageLabel')}: ${currentLanguageTag()}`);
          break;
        }
        case 'messages':
          await this.work(s('messagesTitle'));
          this.rule(`${s('messagesTitle')} · ${new Date().toLocaleTimeString()}`, code.errors ? C.err : C.green);
          await this.type(pick(lore.msgs));
          if (code.errors) await this.type(`${code.errors} ${s('errors').toLowerCase()}. ${lore.broken}`, C.warn);
          break;
        case 'archive': case 'database': {
          const record = getArchives()[Number(args[0]) - 1];
          if (args.length && !record) { this.print(s('badArchive', args[0], getArchives().length), C.warn); this.commandFailed = true; break; }
          if (record) {
            this.rule(record[0], record[1] === 'RESTRICTED' || record[1] === 'RESTRITO' || record[1] === 'RESTRINGIDO' ? C.err : C.green);
            this.row(`${record[1]} · ${args[0]}`, C.muted);
            await this.type(record[2]);
          } else {
            this.rule(s('archiveTitle'));
            getArchives().forEach((entry, index) => this.row(`[${index + 1}] ${entry[0]}`));
            this.row(s('archiveHint'), C.dim);
          }
          break;
        }
        case 'protocols': this.rule(s('protocolsTitle')); getProtocols().forEach(protocol => this.row(protocol)); break;
        case 'about':
          this.rule(s('helpAbout'));
          await this.type(s('aboutDaru'));
          await this.type(s('aboutOkabe'), C.green);
          this.row(s('aboutNote'), C.dim);
          break;
        case 'clear': this.clear(); return;
        case 'exit': this.close(); this.closer.fire(0); return;
        case 'tutturu': await this.type(currentLanguageTag() === 'en' ? 'Mayushii: Tutturu~♪ Time for a little break, okay?' : currentLanguageTag() === 'es' ? 'Mayushii: ¡Tutturu~♪ Hora de descansar un poco!' : 'Mayushii: Tutturu~♪ Hora de uma pausa, né? ', C.green); return;
        case 'elpsykongroo': await this.type(currentLanguageTag() === 'en' ? 'Okabe: ...it is the choice of Steins Gate.' : currentLanguageTag() === 'es' ? 'Okabe: ...es la elección de Steins Gate.' : 'Okabe: ...é a escolha do Steins Gate.', C.green); return;
        case 'dmail':
          await this.work(currentLanguageTag() === 'en' ? 'Warming up the PhoneWave (name subject to change)' : currentLanguageTag() === 'es' ? 'Calentando el PhoneWave (nombre provisional)' : 'Aquecendo a PhoneWave (nome sujeito a alteração)');
          await this.manager.set(randomWorldLine(), 'random');
          return;
        default: this.print(s('unknown', name), C.err); this.commandFailed = true; return;
      }
      if (this.commandFailed) return;
      if (setting('events.enabled') && Math.random() < 0.08) {
        await this.glitch('[!] ' + (currentLanguageTag() === 'en' ? 'TEMPORAL ANOMALY' : currentLanguageTag() === 'es' ? 'ANOMALÍA TEMPORAL' : 'ANOMALIA TEMPORAL'));
        await this.type(pick(getLine(this.manager.currentWorldLineId).events), C.warn);
      }
  }

  handleInput(data: string): void {
    if (this.dead) return;
    if (data === '\x03') { this.interrupt(); return; }
    // Tab dentro de texto colado é só espaço, não autocomplete.
    const pasted = data.length > 1 && !data.startsWith('\x1b');
    this.typeahead.push(...tokenize(pasted ? data.replace(/\t/g, '  ') : data));
    this.drain();
  }

  private interrupt(): void {
    this.typeahead = [];
    if (this.pending) {
      if (!this.interrupted) this.print('^C', C.dim);
      this.skip = this.interrupted = true;
      return;
    }
    this.leaveLine(`${C.dim}^C`);
    this.editor.reset();
    this.render();
  }

  /** Processa as teclas em ordem; o que for digitado durante um comando espera aqui. */
  private drain(): void {
    while (this.typeahead.length && !this.pending && !this.completing && !this.dead) {
      const key = this.typeahead.shift() as string;
      if (key === '\r' || key === '\n' || key === '\r\n') {
        this.leaveLine();
        this.exec(this.editor.submit());
        if (!this.pending) this.render();
      } else if (key === '\t') {
        this.completing = true;
        void this.complete().catch(() => undefined).then(() => {
          this.completing = false;
          if (!this.pending) { this.render(); this.drain(); }
        });
      } else if (key === '\x0c') {
        this.clear();
        this.shown = false;
        this.render();
      } else if (key === '\x04' && !this.editor.chars.length) {
        this.close();
        this.closer.fire(0);
      } else {
        this.editor.key(key);
        this.render();
      }
    }
  }

  private async complete(): Promise<void> {
    const segment = this.editor.before.split('&&').pop()!.replace(/^\s+/, '');
    const match = PATH_COMMAND.exec(segment);
    let typed = segment.toLowerCase();
    let options = Object.keys(HELP).filter(key => key !== '?' && key.startsWith(typed));
    if (match) {
      const value = match[2].replace(/^["']/, '');
      const slash = value.lastIndexOf('/');
      const folder = resolveWorkspacePath(value.slice(0, slash + 1) || '.', this.cwd);
      if (!folder) return;
      typed = value.slice(slash + 1);
      const onlyFolders = /^(cd|tree)$/i.test(match[1]);
      options = (await vscode.workspace.fs.readDirectory(folder.uri))
        .filter(([name, type]) => name.startsWith(typed) && (typed.startsWith('.') || !name.startsWith('.')) && (!onlyFolders || type & vscode.FileType.Directory))
        .map(([name, type]) => clean(name) + (type & vscode.FileType.Directory ? '/' : ''))
        .sort();
    }
    if (!options.length) return;
    let common = options[0];
    while (!options.every(option => option.startsWith(common))) common = common.slice(0, -1);
    if (common.length > typed.length) this.editor.insert(common.slice(typed.length));
    if (options.length === 1) {
      if (!common.endsWith('/') && !this.editor.before.endsWith(' ')) this.editor.insert(' ');
    } else if (common.length <= typed.length) {
      const position = this.editor.pos;
      this.leaveLine();
      this.print(options.join('  '), C.dim);
      this.editor.pos = position;
    }
  }
}

export function registerSern(context: vscode.ExtensionContext, manager: WorldLineManager): void {
  let terminal: vscode.Terminal | undefined;
  let pty: SernTerminal | undefined;
  const open = (command?: string) => {
    if (terminal && !terminal.exitStatus) {
      terminal.show();
      if (command) pty?.execute(command);
      return;
    }
    pty = new SernTerminal(manager, command);
    terminal = vscode.window.createTerminal({ name: 'SERN Terminal', pty, iconPath: new vscode.ThemeIcon('broadcast') });
    terminal.show();
  };
  const register = (id: string, action: () => void) => context.subscriptions.push(vscode.commands.registerCommand(`steinsGate.sern.${id}`, action));
  register('open', () => open());
  register('restart', () => { terminal?.dispose(); terminal = undefined; open(); });
  for (const command of ['clear', 'status', 'archive', 'messages', 'worldline', 'scan', 'help', 'save', 'save all', 'find', 'ls', 'errors', 'warnings', 'unsaved', 'timeline', 'info']) register(command.replace(/\s+/g, '-'), () => open(command));
  context.subscriptions.push(vscode.window.onDidCloseTerminal(value => { if (value === terminal) terminal = undefined; }));
}
