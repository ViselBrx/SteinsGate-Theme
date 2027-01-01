/** Edição de linha no estilo readline, sem dependência do VS Code. */
export const tokenize = (data: string): string[] => data.match(/\x1b\[[0-9;]*[A-Za-z~]|\x1bO[A-Za-z]|\x1b[\s\S]|\r\n|[\s\S]/gu) ?? [];

export const textWidth = (text: string): number => [...text].reduce((total, char) =>
  total + (/\p{Mn}/u.test(char) ? 0 : /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60\u{1f300}-\u{1faff}]/u.test(char) ? 2 : 1), 0);

export class LineEditor {
  chars: string[] = [];
  pos = 0;
  readonly history: string[] = [];
  private index = 0;
  private draft = '';

  get text(): string { return this.chars.join(''); }
  get before(): string { return this.chars.slice(0, this.pos).join(''); }

  set(text: string): void { this.chars = [...text]; this.pos = this.chars.length; }

  insert(text: string): void {
    const added = [...text];
    this.chars.splice(this.pos, 0, ...added);
    this.pos += added.length;
  }

  submit(): string {
    const line = this.text;
    if (line.trim() && line !== this.history[this.history.length - 1]) this.history.push(line);
    this.index = this.history.length;
    this.draft = '';
    this.set('');
    return line;
  }

  reset(): void { this.set(''); this.index = this.history.length; }

  private recall(step: number): void {
    const next = Math.max(0, Math.min(this.history.length, this.index + step));
    if (next === this.index) return;
    if (this.index === this.history.length) this.draft = this.text;
    this.index = next;
    this.set(this.history[next] ?? this.draft);
  }

  private wordLeft(): number {
    let at = this.pos;
    while (at > 0 && this.chars[at - 1] === ' ') at--;
    while (at > 0 && this.chars[at - 1] !== ' ') at--;
    return at;
  }

  private wordRight(): number {
    let at = this.pos;
    while (at < this.chars.length && this.chars[at] === ' ') at++;
    while (at < this.chars.length && this.chars[at] !== ' ') at++;
    return at;
  }

  key(key: string): void {
    switch (key) {
      case '\x1b[A': case '\x1bOA': case '\x10': this.recall(-1); break;
      case '\x1b[B': case '\x1bOB': case '\x0e': this.recall(1); break;
      case '\x1b[D': case '\x1bOD': case '\x02': this.pos = Math.max(0, this.pos - 1); break;
      case '\x1b[C': case '\x1bOC': case '\x06': this.pos = Math.min(this.chars.length, this.pos + 1); break;
      case '\x1b[H': case '\x1bOH': case '\x1b[1~': case '\x01': this.pos = 0; break;
      case '\x1b[F': case '\x1bOF': case '\x1b[4~': case '\x05': this.pos = this.chars.length; break;
      case '\x1b[1;5D': case '\x1bb': this.pos = this.wordLeft(); break;
      case '\x1b[1;5C': case '\x1bf': this.pos = this.wordRight(); break;
      case '\x7f': case '\b': if (this.pos) this.chars.splice(--this.pos, 1); break;
      case '\x1b[3~': case '\x04': this.chars.splice(this.pos, 1); break;
      case '\x15': this.chars.splice(0, this.pos); this.pos = 0; break;
      case '\x0b': this.chars.splice(this.pos); break;
      case '\x17': { const from = this.wordLeft(); this.chars.splice(from, this.pos - from); this.pos = from; break; }
      default: if (!/^[\x00-\x1f\x7f-\x9f]/.test(key)) this.insert(key);
    }
  }
}
