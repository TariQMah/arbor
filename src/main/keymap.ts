import { JsonStore } from './store';
import { COMMANDS, applyBinding, resolveKeymap, type Overrides } from '../shared/accel';

/** User-customised keyboard shortcuts, persisted as overrides on top of the command defaults. */
export class Keymap {
  private store = new JsonStore<{ overrides: Overrides }>('keymap', { overrides: {} });

  /** Command id bound to this accelerator, if any. */
  lookup(accel: string): string | undefined {
    const eff = resolveKeymap(this.store.data.overrides);
    return COMMANDS.find(c => eff[c.id] === accel)?.id;
  }

  list() {
    const eff = resolveKeymap(this.store.data.overrides);
    return COMMANDS.map(c => ({
      id: c.id, label: c.label, accel: eff[c.id] ?? null, default: c.default,
      isDefault: !Object.hasOwn(this.store.data.overrides, c.id),
    }));
  }

  set(id: string, accel: string | null) {
    const r = applyBinding(this.store.data.overrides, id, accel);
    if (!r.error) { this.store.data.overrides = r.overrides; this.store.save(); }
    return r;
  }

  /** Reset one command to its default (or every command when no id is given). */
  reset(id?: string): void {
    if (id === undefined) this.store.data.overrides = {};
    else {
      const def = COMMANDS.find(c => c.id === id)?.default ?? null;
      this.store.data.overrides = applyBinding(this.store.data.overrides, id, def).overrides;
    }
    this.store.save();
  }

  flush(): void { this.store.flush(); }
}
