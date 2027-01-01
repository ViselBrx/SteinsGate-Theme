import * as vscode from 'vscode';
import { isWorldLineId, randomWorldLine, WorldLine, WorldLineId, readWorldLine } from './worldLines';

const currentKey = 'steinsGate.worldLine.current';
const historyKey = 'steinsGate.worldLine.history';
const sessionStartedKey = 'steinsGate.worldLine.sessionStartedAt';

export interface WorldLineChange {
  worldLine: WorldLine;
  changedAt: number;
  source: 'startup' | 'manual' | 'random';
}

export class WorldLineManager {
  private currentId: WorldLineId = 'alpha';
  private readonly sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly state: vscode.Memento) {}

  async initialize(): Promise<void> {
    const config = vscode.workspace.getConfiguration('steinsGate');
    const saved = this.state.get<WorldLineId>(currentKey);
    this.currentId = isWorldLineId(saved) ? saved : 'alpha';
    await this.state.update(sessionStartedKey, Date.now());
    if (!config.get<boolean>('worldLine.enabled', true)) return;

    const fixed = config.get<WorldLineId | ''>('worldLine.fixedWorldLine', '');
    if (isWorldLineId(fixed)) {
      await this.set(fixed, 'startup');
    } else if (config.get<boolean>('worldLine.randomizeOnStartup', true)) {
      await this.set(randomWorldLine(), 'startup');
    }
  }

  get current(): WorldLine { return readWorldLine(this.currentId); }
  get currentWorldLineId(): WorldLineId { return this.currentId; }
  get sessionState(): { sessionId: string; startedAt: number; current: WorldLine; history: WorldLineChange[] } {
    return {
      sessionId: this.sessionId,
      startedAt: this.state.get<number>(sessionStartedKey, Date.now()),
      current: this.current,
      history: this.history
    };
  }
  get history(): WorldLineChange[] { return this.state.get<WorldLineChange[]>(historyKey, []); }

  onDidChange(listener: () => void): vscode.Disposable {
    this.listeners.add(listener);
    return new vscode.Disposable(() => this.listeners.delete(listener));
  }

  async set(id: WorldLineId, source: WorldLineChange['source']): Promise<void> {
    const changedAt = Date.now();
    this.currentId = id;
    const entry: WorldLineChange = { worldLine: this.current, changedAt, source };
    await this.state.update(currentKey, id);
    await this.state.update(historyKey, [...this.history, entry].slice(-100));
    this.listeners.forEach(listener => listener());
  }
}
