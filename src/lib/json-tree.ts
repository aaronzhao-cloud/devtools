// Collapsible JSON tree renderer used by JSON Viewer and JSON Editor.
// Builds DOM safely with textContent only (never innerHTML on user data).

export type TreeStats = {
  nodes: number;
  objects: number;
  arrays: number;
  keys: number;
  strings: number;
  numbers: number;
  booleans: number;
  nulls: number;
  depth: number;
};

export type TreeHandle = {
  expandAll: () => void;
  collapseAll: () => void;
  setFilter: (q: string) => void;
  stats: TreeStats;
  truncated: boolean;
};

const MAX_NODES_DEFAULT = 6000;

function typeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  return typeof v;
}

function primClass(v: unknown): string {
  if (v === null) return 'jv-null';
  if (typeof v === 'string') return 'jv-string';
  if (typeof v === 'number') return 'jv-number';
  if (typeof v === 'boolean') return 'jv-boolean';
  return 'jv-other';
}

function primText(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  return String(v);
}

function keyText(k: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
}

export function jsonStats(value: unknown): TreeStats {
  const s: TreeStats = { nodes: 0, objects: 0, arrays: 0, keys: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, depth: 0 };
  const walk = (v: unknown, d: number) => {
    s.nodes++;
    if (d > s.depth) s.depth = d;
    if (v === null) { s.nulls++; return; }
    if (Array.isArray(v)) {
      s.arrays++;
      for (const item of v) walk(item, d + 1);
      return;
    }
    if (typeof v === 'object') {
      s.objects++;
      for (const k of Object.keys(v as Record<string, unknown>)) {
        s.keys++;
        walk((v as Record<string, unknown>)[k], d + 1);
      }
      return;
    }
    if (typeof v === 'string') s.strings++;
    else if (typeof v === 'number') s.numbers++;
    else if (typeof v === 'boolean') s.booleans++;
  };
  walk(value, 0);
  return s;
}

export function renderJsonTree(container: HTMLElement, value: unknown, expandDepth = 2, maxNodes = MAX_NODES_DEFAULT): TreeHandle {
  container.innerHTML = '';
  const rootList = document.createElement('ul');
  rootList.className = 'jv-tree';
  const stats = jsonStats(value);
  let built = 0;
  let truncated = false;

  const listCache: HTMLElement[] = [];

  const build = (val: unknown, key: string | null, path: string, depth: number): HTMLElement => {
    built++;
    const li = document.createElement('li');
    li.className = 'jv-item';
    li.dataset.path = path;
    const row = document.createElement('div');
    row.className = 'jv-row';
    row.style.paddingLeft = depth * 16 + 'px';
    li.append(row);

    const t = typeOf(val);
    const isBranch = t === 'object' || t === 'array';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'jv-toggle';
    toggle.tabIndex = -1;
    toggle.setAttribute('aria-label', 'Toggle');
    if (isBranch) {
      toggle.textContent = depth < expandDepth ? '▾' : '▸';
    } else {
      toggle.style.visibility = 'hidden';
      toggle.textContent = '▸';
    }
    row.append(toggle);

    if (key !== null) {
      const k = document.createElement('span');
      k.className = 'jv-key';
      k.textContent = keyText(key);
      const c = document.createElement('span');
      c.className = 'jv-colon';
      c.textContent = ': ';
      row.append(k, c);
    }

    if (!isBranch) {
      const v = document.createElement('span');
      v.className = 'jv-val ' + primClass(val);
      const text = primText(val);
      v.textContent = text.length > 5000 ? text.slice(0, 5000) + '…' : text;
      if (text.length > 5000) v.title = 'Value truncated in tree view';
      row.append(v);
      addCopy(row, () => (typeof val === 'string' ? val : JSON.stringify(val)), path);
      return li;
    }

    li.classList.add('has-children');
    const entries: Array<[string, unknown]> = Array.isArray(val)
      ? val.map((v, i) => [String(i), v] as [string, unknown])
      : Object.keys(val as Record<string, unknown>).map((k) => [k, (val as Record<string, unknown>)[k]] as [string, unknown]);

    const summary = document.createElement('span');
    summary.className = 'jv-summary';
    summary.textContent = Array.isArray(val) ? `Array(${entries.length})` : `Object {${entries.length}}`;
    row.append(summary);
    addCopy(row, () => JSON.stringify(val, null, 2), path);

    const children = document.createElement('ul');
    children.className = 'jv-children';
    children.hidden = depth >= expandDepth;
    li.append(children);
    listCache.push(li);

    let end = entries.length;
    let overflow = 0;
    for (let i = 0; i < entries.length; i++) {
      if (built >= maxNodes) {
        truncated = true;
        end = i;
        overflow = entries.length - i;
        break;
      }
      const [k, v] = entries[i];
      const childPath = Array.isArray(val)
        ? `${path}[${k}]`
        : /^[A-Za-z_$][\w$]*$/.test(k)
          ? `${path}.${k}`
          : `${path}[${JSON.stringify(k)}]`;
      children.append(build(v, k, childPath, depth + 1));
    }
    if (overflow > 0) {
      const more = document.createElement('li');
      more.className = 'jv-more';
      more.style.paddingLeft = (depth + 1) * 16 + 20 + 'px';
      more.textContent = `… ${overflow} more item${overflow === 1 ? '' : 's'} not rendered (document too large for tree view)`;
      children.append(more);
    }

    toggle.addEventListener('click', () => {
      children.hidden = !children.hidden;
      toggle.textContent = children.hidden ? '▸' : '▾';
    });
    row.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.jv-copy')) return;
      children.hidden = !children.hidden;
      toggle.textContent = children.hidden ? '▸' : '▾';
    });
    return li;
  };

  function addCopy(row: HTMLElement, getter: () => string, path: string) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'jv-copy';
    btn.textContent = 'copy';
    btn.title = 'Copy value';
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(getter());
        const old = btn.textContent;
        btn.textContent = 'copied';
        setTimeout(() => (btn.textContent = old), 900);
      } catch {
        /* clipboard blocked */
      }
    });
    row.append(btn);
  }

  rootList.append(build(value, null, '$', 0));
  container.append(rootList);
  if (truncated) {
    const note = document.createElement('p');
    note.className = 'tu-status jv-truncated';
    note.textContent = `Tree rendering stopped after ${built} nodes to keep the page responsive. Use “Copy JSON” or Download for the full document.`;
    container.append(note);
  }

  const setOpen = (li: HTMLElement, open: boolean) => {
    const children = li.querySelector<HTMLElement>(':scope > .jv-children');
    const toggle = li.querySelector<HTMLElement>(':scope > .jv-row > .jv-toggle');
    if (!children || !toggle) return;
    children.hidden = !open;
    toggle.textContent = open ? '▾' : '▸';
  };

  const expandAll = () => listCache.forEach((li) => setOpen(li, true));
  const collapseAll = () => listCache.forEach((li) => setOpen(li, false));

  const setFilter = (q: string) => {
    const needle = q.trim().toLowerCase();
    const items = Array.from(rootList.querySelectorAll<HTMLElement>('.jv-item'));
    if (!needle) {
      items.forEach((li) => (li.hidden = false));
      items.forEach((li) => {
        const children = li.querySelector<HTMLElement>(':scope > .jv-children');
        if (children) setOpen(li, false);
      });
      // restore top levels per expandDepth
      const restore = (li: HTMLElement, depth: number) => {
        setOpen(li, depth < expandDepth);
        li.querySelectorAll<HTMLElement>(':scope > .jv-children > .jv-item').forEach((c) => restore(c, depth + 1));
      };
      restore(rootList.querySelector<HTMLElement>(':scope > .jv-item')!, 0);
      return;
    }
    const walk = (li: HTMLElement): boolean => {
      const ownRow = li.querySelector<HTMLElement>(':scope > .jv-row');
      const ownText = ownRow ? ownRow.textContent.toLowerCase() : '';
      const hasDesc = li.classList.contains('has-children');
      let childMatch = false;
      if (hasDesc) {
        const kids = li.querySelectorAll<HTMLElement>(':scope > .jv-children > .jv-item');
        kids.forEach((kid) => {
          if (walk(kid)) childMatch = true;
        });
      }
      const show = ownText.includes(needle) || childMatch;
      li.hidden = !show;
      if (childMatch) setOpen(li, true);
      return show;
    };
    const root = rootList.querySelector<HTMLElement>(':scope > .jv-item');
    if (root) walk(root);
  };

  return { expandAll, collapseAll, setFilter, stats, truncated };
}
