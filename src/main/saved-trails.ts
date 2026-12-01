import { JsonStore } from './store';
import { subtree, type SavedTrail, type TNode, type TEdge } from '../shared/trails';

export interface TrailSummary { id: string; name: string; createdAt: number; count: number; rootTitle: string }

const summary = (t: SavedTrail): TrailSummary => ({
  id: t.id, name: t.name, createdAt: t.createdAt, count: t.nodes.length,
  rootTitle: t.nodes.find(n => n.id === t.rootId)?.title ?? '',
});

/** Named branches of the Trail Graph. Each save is a frozen copy, so later browsing does not change it. */
export class SavedTrails {
  private store = new JsonStore<{ trails: SavedTrail[] }>('trails-saved', { trails: [] });

  list(): TrailSummary[] {
    return [...this.store.data.trails].sort((a, b) => b.createdAt - a.createdAt).map(summary);
  }

  /** Every page saved in any trail, for address-bar suggestions. */
  allNodes(): TNode[] {
    return this.store.data.trails.flatMap(t => t.nodes);
  }

  get(id: string): SavedTrail | undefined {
    return this.store.data.trails.find(t => t.id === id);
  }

  save(name: string, rootId: string, nodes: TNode[], edges: TEdge[]): TrailSummary {
    const sub = subtree(rootId, nodes, edges);
    if (!sub.nodes.length) throw new Error('Nothing to save');
    const now = Date.now();
    // Copy the nodes and edges: the trail store hands out its live objects.
    const trail: SavedTrail = {
      id: now.toString(36), name, createdAt: now, rootId,
      nodes: sub.nodes.map(n => ({ ...n })), edges: sub.edges.map(e => ({ ...e })),
    };
    this.store.data.trails.push(trail);
    this.store.save();
    return summary(trail);
  }

  rename(id: string, name: string): void {
    const t = this.get(id);
    if (!t) return;
    t.name = name;
    this.store.save();
  }

  remove(id: string): void {
    this.store.data.trails = this.store.data.trails.filter(t => t.id !== id);
    this.store.save();
  }

  flush(): void { this.store.flush(); }
}
