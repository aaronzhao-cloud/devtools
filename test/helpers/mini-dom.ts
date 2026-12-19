// Minimal DOM shim for unit-testing src/lib/json-tree.ts in Node (no jsdom dependency).
// Covers only the APIs json-tree uses: createElement, classList, dataset, style,
// append/appendChild, textContent, hidden, innerHTML clear, attributes, events,
// querySelector/querySelectorAll with `:scope > .a > .b` chains, and closest('.class').

type Listener = (e: any) => void;

export class MiniEl {
  tagName: string;
  className = '';
  children: MiniEl[] = [];
  parent: MiniEl | null = null;
  hidden = false;
  title = '';
  type = '';
  tabIndex = 0;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  private ownText = '';
  private listeners: Record<string, Listener[]> = {};

  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
  }

  get classList() {
    const self = this;
    const parts = () => self.className.split(/\s+/).filter(Boolean);
    return {
      add(...cls: string[]) {
        const set = new Set(parts());
        cls.forEach((c) => set.add(c));
        self.className = [...set].join(' ');
      },
      remove(...cls: string[]) {
        const set = new Set(parts());
        cls.forEach((c) => set.delete(c));
        self.className = [...set].join(' ');
      },
      contains(c: string) {
        return parts().includes(c);
      },
    };
  }

  set innerHTML(v: string) {
    if (v === '') {
      this.children.forEach((c) => (c.parent = null));
      this.children = [];
    } else {
      throw new Error('MiniEl only supports innerHTML = ""');
    }
  }

  get textContent(): string {
    return this.ownText + this.children.map((c) => c.textContent).join('');
  }

  set textContent(v: string) {
    this.children.forEach((c) => (c.parent = null));
    this.children = [];
    this.ownText = String(v ?? '');
  }

  append(...nodes: MiniEl[]) {
    for (const n of nodes) {
      n.parent = this;
      this.children.push(n);
    }
  }

  appendChild(n: MiniEl) {
    this.append(n);
    return n;
  }

  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }

  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }

  addEventListener(type: string, fn: Listener) {
    (this.listeners[type] ||= []).push(fn);
  }

  click() {
    const evt = { target: this, stopPropagation() {}, preventDefault() {} };
    for (const fn of this.listeners.click || []) fn(evt);
  }

  matchesSimple(sel: string): boolean {
    // supports `tag`, `.cls`, `tag.cls1.cls2`
    const m = /^([a-zA-Z0-9]*)((?:\.[\w-]+)*)$/.exec(sel.trim());
    if (!m) return false;
    if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
    const classes = m[2].split('.').filter(Boolean);
    return classes.every((c) => this.classList.contains(c));
  }

  closest(sel: string): MiniEl | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matchesSimple(sel)) return cur;
      cur = cur.parent;
    }
    return null;
  }

  private descendants(out: MiniEl[] = []): MiniEl[] {
    for (const c of this.children) {
      out.push(c);
      c.descendants(out);
    }
    return out;
  }

  querySelectorAll(sel: string): MiniEl[] {
    const chain = sel.split('>').map((s) => s.trim()).filter(Boolean);
    if (chain[0] === ':scope') {
      const steps = chain.slice(1);
      let current: MiniEl[] = [this];
      for (const step of steps) {
        const next: MiniEl[] = [];
        for (const el of current) {
          for (const c of el.children) if (c.matchesSimple(step)) next.push(c);
        }
        current = next;
      }
      return current;
    }
    // plain class descendant search
    const target = chain[chain.length - 1];
    return this.descendants().filter((el) => el.matchesSimple(target));
  }

  querySelector(sel: string): MiniEl | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
}

export function installMiniDom(): MiniEl {
  const doc = {
    createElement(tag: string) {
      return new MiniEl(tag);
    },
  };
  (globalThis as any).document = doc;
  return new MiniEl('body');
}