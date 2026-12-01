/**
 * Trail Graph renderer: a small force-directed simulation on <canvas>.
 * Pages are nodes (sized by visits, colored by space), edges are "came from" links.
 * Optional site hubs group pages of the same host, Obsidian-style.
 */
export interface GNodeIn { id: string; url: string; title: string; host: string; favicon?: string; spaceId: string; visits: number; last: number }
export interface GEdgeIn { from: string; to: string; kind: 'nav' | 'open'; count: number }

interface N {
  id: string; label: string; url?: string; host: string; color: string; r: number;
  x: number; y: number; vx: number; vy: number; fixed?: boolean; hub?: boolean; open?: boolean; current?: boolean;
  favicon?: HTMLImageElement; visits: number; last: number;
}
interface E { a: N; b: N; hub?: boolean; kind?: string }

/** Canvas colours, read from the UI's CSS tokens so the graph follows the theme. */
interface Palette { bg: string; edge: string; edgeHub: string; edgeLit: string; halo: string; ring: string; hub: string; label: string; hubLabel: string }
const TOKEN_OF: Record<keyof Palette, string> = {
  bg: '--bg', edge: '--graph-edge', edgeHub: '--graph-edge-hub', edgeLit: '--graph-edge-lit', halo: '--graph-halo',
  ring: '--graph-ring', hub: '--graph-hub', label: '--fg2', hubLabel: '--fg3',
};

export interface GraphOptions {
  colorFor: (spaceId: string) => string;
  onOpen: (url: string) => void;
  onContext?: (node: { id: string; url?: string; label: string; hub: boolean }, clientX: number, clientY: number) => void;
}

export class TrailGraph {
  private ctx: CanvasRenderingContext2D;
  private nodes: N[] = [];
  private edges: E[] = [];
  private byId = new Map<string, N>();
  private scale = 1; private ox = 0; private oy = 0;
  private hover?: N; private drag?: N; private panning = false;
  private last = { x: 0, y: 0 }; private moved = 0;
  private alpha = 1; private raf = 0; private query = '';
  private dpr = window.devicePixelRatio || 1;
  private tip: HTMLDivElement;
  private pal!: Palette;

  constructor(private canvas: HTMLCanvasElement, private opts: GraphOptions) {
    this.ctx = canvas.getContext('2d')!;
    this.refreshPalette();
    this.tip = document.createElement('div');
    this.tip.className = 'graph-tip';
    canvas.parentElement!.appendChild(this.tip);
    canvas.addEventListener('wheel', e => this.onWheel(e), { passive: false });
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      const n = this.pick(e);
      if (n && this.opts.onContext) this.opts.onContext({ id: n.id, url: n.url, label: n.label, hub: !!n.hub }, e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', e => this.onMove(e));
    window.addEventListener('pointerup', e => this.onUp(e));
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  setData(nodes: GNodeIn[], edges: GEdgeIn[], opts: { hubs: boolean; openUrls: Set<string>; currentUrl?: string }): void {
    const prev = this.byId;
    this.byId = new Map();
    this.nodes = []; this.edges = [];
    const maxV = Math.max(1, ...nodes.map(n => n.visits));
    const place = (id: string): { x: number; y: number } => {
      const p = prev.get(id);
      return p ? { x: p.x, y: p.y } : { x: (Math.random() - 0.5) * 600, y: (Math.random() - 0.5) * 600 };
    };
    for (const n of nodes) {
      const node: N = {
        id: n.id, label: n.title || n.url, url: n.url, host: n.host, color: this.opts.colorFor(n.spaceId),
        r: 4 + 8 * Math.sqrt(n.visits / maxV), vx: 0, vy: 0, ...place(n.id), visits: n.visits, last: n.last,
        open: opts.openUrls.has(n.url), current: n.url === opts.currentUrl,
      };
      if (n.favicon) { const img = new Image(); img.src = n.favicon; node.favicon = img; }
      this.byId.set(n.id, node); this.nodes.push(node);
    }
    for (const e of edges) {
      const a = this.byId.get(e.from), b = this.byId.get(e.to);
      if (a && b) this.edges.push({ a, b, kind: e.kind });
    }
    if (opts.hubs) {
      const hosts = new Map<string, N[]>();
      for (const n of this.nodes) (hosts.get(n.host) ?? hosts.set(n.host, []).get(n.host)!).push(n);
      for (const [host, members] of hosts) {
        if (members.length < 2) continue;
        const id = `hub:${host}`;
        const hub: N = { id, label: host.replace(/^www\./, ''), host, color: '', r: 6 + Math.min(10, members.length), vx: 0, vy: 0,
          ...place(id), hub: true, visits: 0, last: 0 };
        this.byId.set(id, hub); this.nodes.push(hub);
        for (const m of members) this.edges.push({ a: hub, b: m, hub: true });
      }
    }
    this.alpha = 1;
    this.start();
  }

  /** Re-reads the theme tokens. Called when the theme changes; the next draw uses the new colours. */
  refreshPalette(): void {
    const cs = getComputedStyle(document.documentElement);
    const pal = {} as Palette;
    for (const k of Object.keys(TOKEN_OF) as (keyof Palette)[]) pal[k] = cs.getPropertyValue(TOKEN_OF[k]).trim();
    this.pal = pal;
    this.draw();
  }

  setQuery(q: string): void { this.query = q.toLowerCase(); this.draw(); }

  /** Zoom and pan so the whole graph fits the canvas. */
  fit(): void {
    if (!this.nodes.length) return;
    const { width, height } = this.canvas.getBoundingClientRect();
    const xs = this.nodes.map(n => n.x), ys = this.nodes.map(n => n.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    this.scale = Math.min(2.2, Math.max(0.2, Math.min((width - 120) / (x1 - x0 || 1), (height - 120) / (y1 - y0 || 1))));
    this.ox = width / 2 - ((x0 + x1) / 2) * this.scale;
    this.oy = height / 2 - ((y0 + y1) / 2) * this.scale;
    this.draw();
  }

  focusCurrent(): void {
    const c = this.nodes.find(n => n.current);
    if (!c) return;
    const { width, height } = this.canvas.getBoundingClientRect();
    this.ox = width / 2 - c.x * this.scale; this.oy = height / 2 - c.y * this.scale;
    this.draw();
  }

  stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }

  private start(): void { if (!this.raf) this.raf = requestAnimationFrame(() => this.tick()); }

  private resize(): void {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width) return;
    if (!this.ox && !this.oy) { this.ox = width / 2; this.oy = height / 2; }
    this.canvas.width = width * this.dpr; this.canvas.height = height * this.dpr;
    this.draw();
  }

  private tick(): void {
    this.raf = 0;
    const ns = this.nodes, k = this.alpha;
    // Repulsion (O(n²), node count is capped by the caller).
    for (let i = 0; i < ns.length; i++) {
      const a = ns[i];
      for (let j = i + 1; j < ns.length; j++) {
        const b = ns[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { dx = Math.random(); dy = Math.random(); d2 = 1; }
        if (d2 > 250000) continue;
        const f = (900 * k) / d2;
        const d = Math.sqrt(d2);
        const fx = (dx / d) * f, fy = (dy / d) * f;
        a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
      }
    }
    // Springs.
    for (const e of this.edges) {
      const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const rest = e.hub ? 45 : 70;
      const f = ((d - rest) / d) * 0.04 * k;
      e.a.vx += dx * f; e.a.vy += dy * f; e.b.vx -= dx * f; e.b.vy -= dy * f;
    }
    // Gravity to center + integrate.
    for (const n of ns) {
      n.vx -= n.x * 0.002 * k; n.vy -= n.y * 0.002 * k;
      if (n === this.drag || n.fixed) { n.vx = n.vy = 0; continue; }
      n.vx *= 0.6; n.vy *= 0.6;
      n.x += n.vx; n.y += n.vy;
    }
    this.alpha = Math.max(0.02, this.alpha * 0.985);
    this.draw();
    if (this.alpha > 0.021 || this.drag) this.start();
  }

  private draw(): void {
    const c = this.ctx, { width, height } = this.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, width, height);
    c.setTransform(this.scale * this.dpr, 0, 0, this.scale * this.dpr, this.ox * this.dpr, this.oy * this.dpr);
    const q = this.query;
    const match = (n: N) => !q || n.label.toLowerCase().includes(q) || (n.url ?? '').toLowerCase().includes(q);
    const P = this.pal;
    const near = this.hover ? new Set(this.edges.filter(e => e.a === this.hover || e.b === this.hover).flatMap(e => [e.a, e.b])) : null;

    for (const e of this.edges) {
      const lit = near && (e.a === this.hover || e.b === this.hover);
      c.strokeStyle = lit ? P.edgeLit : e.hub ? P.edgeHub : P.edge;
      c.lineWidth = (lit ? 1.6 : 1) / this.scale;
      c.setLineDash(e.kind === 'open' ? [4 / this.scale, 3 / this.scale] : []);
      c.beginPath(); c.moveTo(e.a.x, e.a.y); c.lineTo(e.b.x, e.b.y); c.stroke();
    }
    c.setLineDash([]);
    for (const n of this.nodes) {
      const dim = (near && !near.has(n)) || !match(n);
      c.globalAlpha = dim ? 0.18 : 1;
      if (n.current) { c.fillStyle = P.halo; c.beginPath(); c.arc(n.x, n.y, n.r + 8, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = n.hub ? P.hub : n.color;
      c.beginPath(); c.arc(n.x, n.y, n.r, 0, Math.PI * 2); c.fill();
      if (n.open) { c.strokeStyle = P.ring; c.lineWidth = 1.5 / this.scale; c.stroke(); }
      if (n.favicon?.complete && n.favicon.naturalWidth && n.r * this.scale > 7) {
        const s = n.r * 1.1;
        try { c.drawImage(n.favicon, n.x - s / 2, n.y - s / 2, s, s); } catch { /* broken image */ }
      }
      const showLabel = n === this.hover || n.hub || (q && match(n)) || this.scale > 1.4 || n.r > 10;
      if (showLabel && !dim) {
        c.font = `500 ${(n.hub ? 12 : 11) / this.scale}px Geist, system-ui, sans-serif`;
        c.fillStyle = n.hub ? P.hubLabel : P.label;
        c.textAlign = 'center';
        const t = n.label.length > 42 ? `${n.label.slice(0, 40)}…` : n.label;
        c.fillText(t, n.x, n.y + n.r + 12 / this.scale);
      }
    }
    c.globalAlpha = 1;
  }

  private toWorld(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.ox) / this.scale, y: (e.clientY - r.top - this.oy) / this.scale };
  }

  private pick(e: { clientX: number; clientY: number }): N | undefined {
    const p = this.toWorld(e);
    let best: N | undefined, bd = Infinity;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < n.r + 4 / this.scale && d < bd) { best = n; bd = d; }
    }
    return best;
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const r = this.canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = Math.exp(-e.deltaY * 0.0015);
    const s = Math.min(6, Math.max(0.15, this.scale * f));
    this.ox = mx - ((mx - this.ox) * s) / this.scale;
    this.oy = my - ((my - this.oy) * s) / this.scale;
    this.scale = s;
    this.draw();
  }

  private onDown(e: PointerEvent): void {
    // Only the primary button drags or opens; right-click is reserved for the context menu.
    if (e.button !== 0) return;
    this.moved = 0;
    this.last = { x: e.clientX, y: e.clientY };
    this.drag = this.pick(e);
    this.panning = !this.drag;
    if (this.drag) { this.alpha = Math.max(this.alpha, 0.3); this.start(); }
  }

  private onMove(e: PointerEvent): void {
    if (!this.canvas.isConnected || !this.canvas.offsetParent) return;
    const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
    this.last = { x: e.clientX, y: e.clientY };
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.drag) { const p = this.toWorld(e); this.drag.x = p.x; this.drag.y = p.y; this.draw(); return; }
    if (this.panning) { this.ox += dx; this.oy += dy; this.draw(); return; }
    const h = e.target === this.canvas ? this.pick(e) : undefined;
    if (h !== this.hover) { this.hover = h; this.draw(); }
    this.canvas.style.cursor = h ? 'pointer' : 'grab';
    if (h) {
      const r = this.canvas.getBoundingClientRect();
      this.tip.style.display = 'block';
      this.tip.style.left = `${e.clientX - r.left + 14}px`;
      this.tip.style.top = `${e.clientY - r.top + 14}px`;
      this.tip.replaceChildren();
      const t = document.createElement('b'); t.textContent = h.label;
      const u = document.createElement('span'); u.textContent = h.hub ? 'Site hub' : h.url ?? '';
      const m = document.createElement('small');
      m.textContent = h.hub ? '' : `${h.visits} visit${h.visits > 1 ? 's' : ''} · ${timeAgo(h.last)}${h.open ? ' · open' : ''}`;
      this.tip.append(t, u, m);
    } else this.tip.style.display = 'none';
  }

  private onUp(e: PointerEvent): void {
    const d = this.drag;
    this.drag = undefined; this.panning = false;
    if (d && this.moved < 4 && d.url && e.target === this.canvas) this.opts.onOpen(d.url);
  }
}

export function timeAgo(t: number): string {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
