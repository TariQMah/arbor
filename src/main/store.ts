import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

/** Tiny debounced JSON persistence in the user-data dir (atomic write via rename). */
export class JsonStore<T extends object> {
  readonly file: string;
  data: T;
  private timer?: NodeJS.Timeout;

  constructor(name: string, defaults: T) {
    this.file = path.join(app.getPath('userData'), `${name}.json`);
    let loaded: Partial<T> = {};
    try { loaded = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* first run */ }
    this.data = { ...defaults, ...loaded };
  }

  save(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
  }

  flush(): void {
    clearTimeout(this.timer);
    const tmp = `${this.file}.tmp`;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}
