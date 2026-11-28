/* Tabler Icons license
MIT License

Copyright (c) 2020-2026 Paweł Kuna

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
/* Mini Flow — a dependency-free SVG editor for a small Mermaid subset. */
(function () {
  const shapes = {
    terminal: ['([', '])'],
    step: ['[', ']'],
    decision: ['{', '}']
  };
  const encode = value => value.replace(/["#&<>|\\\r\n\u2028\u2029]/g, char => char === '\n' ? '<br/>' : '#' + char.charCodeAt(0) + ';');
  const decode = value => value.replace(/<br\s*\/?>/gi, '\n').replace(/#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));

  // Design tokens v1. Light and dark values; pages may define the --mf-* properties themselves.
  const lightColors = {
    canvas: '#faf8f5', grid: '#d6cfc5', text: '#242b29', surface: '#ffffff',
    stroke: '#5b6662', accent: '#087f71',
    terminal: '#d7efe6', step: '#ffffff', decision: '#fbefd0', note: '#fff3b0',
    border: '#ded9d2', hover: '#f0ece6', muted: '#5e6864', onAccent: '#ffffff',
    accentInk: '#066b5f', accentSoft: '#e4f4ee', focus: '#066b5f',
    good: '#1f7a3d', warn: '#9a5b00', danger: '#b42318',
    highlight: '#e07b00', laser: '#e11d48', edgeLabel: '#efebe5',
    guests: ['#e9defa', '#fadce4', '#d9ecfb', '#e6f0c4']
  };
  const darkColors = {
    canvas: '#151a19', grid: '#2f3836', text: '#e6ebe8', surface: '#1d2422',
    stroke: '#8d9a95', accent: '#4cc3b0',
    terminal: '#1f3d34', step: '#232b29', decision: '#3d3220', note: '#403a1c',
    border: '#2f3936', hover: '#26302d', muted: '#9aa6a1', onAccent: '#0b1513',
    accentInk: '#6fd6c4', accentSoft: '#173a34', focus: '#7fe0cf',
    good: '#5cc98a', warn: '#f0b75a', danger: '#ff8a7a',
    highlight: '#f5a524', laser: '#ff5c7a', edgeLabel: '#2a3330',
    guests: ['#352c48', '#452a33', '#1f3346', '#33391d']
  };
  const colorKeys = Object.keys(lightColors).filter(key => key !== 'guests');
  const kebab = key => key.replace(/[A-Z]/g, char => '-' + char.toLowerCase());
  const colorProperty = key => key === 'text' ? '--mf-ink' : '--mf-' + kebab(key);
  // Each internal --c-* property prefers the page's --mf-* value and falls back to the theme table.
  function themeDeclarations(table) {
    return [...colorKeys.map(key => `--c-${kebab(key)}:var(${colorProperty(key)}, ${table[key]})`),
      ...table.guests.map((color, index) => `--c-guest-${index + 1}:var(--mf-guest-${index + 1}, ${color})`)].join(';');
  }
  const maxSourceLength = 1000000;
  const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function parse(source, definitions = shapes) {
    if (typeof source !== 'string') throw new Error('Source must be a string.');
    if (source.length > maxSourceLength) throw new Error('Source is too large.');
    const metadata = source.split(/\r?\n/).find(line => line.trim().startsWith('%% mini-flow '));
    const lines = source.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('%%'));
    if (!/^(?:flowchart|graph) (?:TD|TB)$/.test(lines.shift() || '')) {
      throw new Error('Start with flowchart TD.');
    }
    const nodes = [], edges = [];
    const ids = new Set();
    for (const line of lines) {
      const edge = line.match(/^([A-Za-z][\w-]*)\s*-->\s*(?:\|([^|]*)\|\s*)?([A-Za-z][\w-]*)$/u);
      if (edge) {
        edges.push({ from: edge[1], to: edge[3], label: decode(edge[2] || '') });
        continue;
      }
      const node = line.match(/^([A-Za-z][\w-]*)\s*(.*)$/);
      const type = node && Object.keys(definitions).sort((a, b) => definitions[b][0].length - definitions[a][0].length).find(key => {
        const [open, close] = definitions[key];
        return node[2].startsWith(open) && node[2].endsWith(close);
      });
      if (!type || ids.has(node[1])) throw new Error('Invalid or repeated node: ' + line);
      const [open, close] = definitions[type];
      const label = node[2].slice(open.length, -close.length).replace(/^"(.*)"$/, '$1');
      ids.add(node[1]);
      nodes.push({ id: node[1], type, label: decode(label), x: 300, y: 65 + nodes.length * 115 });
    }
    for (const edge of edges) {
      if (!ids.has(edge.from) || !ids.has(edge.to)) throw new Error('Declare both arrow endpoints.');
    }
    if (metadata) {
      const extras = JSON.parse(metadata.trim().slice('%% mini-flow '.length));
      if (!isPlainObject(extras) || (extras.bends !== undefined && !Array.isArray(extras.bends)) ||
          (extras.notes !== undefined && !Array.isArray(extras.notes))) throw new Error('Invalid metadata.');
      for (const entry of extras.bends ?? []) {
        if (!Array.isArray(entry) || entry.length !== 2) throw new Error('Invalid metadata.');
        const [index, bend] = entry;
        if (Number.isInteger(index) && index >= 0 && index < edges.length &&
            Array.isArray(bend) && bend.length === 2 && bend.every(Number.isFinite)) edges[index].bend = [...bend];
      }
      for (const note of extras.notes ?? []) {
        if (!isPlainObject(note) || !/^[A-Za-z][\w-]*$/.test(note.id) || ids.has(note.id) || typeof note.label !== 'string') {
          throw new Error('Invalid note.');
        }
        const target = typeof note.target === 'string' && ids.has(note.target) ||
          Number.isInteger(note.target) && note.target >= 0 && note.target < edges.length ? note.target : undefined;
        nodes.push({ id: note.id, type: 'note', label: note.label, x: 300, y: 65 + nodes.length * 115, target });
        ids.add(note.id);
      }
    }
    return { nodes, edges };
  }

  function stringify({ nodes, edges }, definitions = shapes) {
    const notes = nodes.filter(node => node.type === 'note').map(({ id, label, target }) => ({ id, label, target }));
    const bends = edges.flatMap((edge, index) => edge.bend ? [[index, edge.bend]] : []);
    const metadata = notes.length || bends.length ? ['    %% mini-flow ' + JSON.stringify({ notes, bends })] : [];
    return ['flowchart TD', ...nodes.filter(node => node.type !== 'note').map(({ id, type, label }) => {
      const [open, close] = definitions[type];
      return '    ' + id + open + '"' + encode(label) + '"' + close;
    }), ...edges.map(({ from, to, label }) =>
      '    ' + from + ' --> ' + (label ? '|' + encode(label) + '| ' : '') + to
    ), ...metadata].join('\n');
  }

  function mount(host, source = 'flowchart TD', positions = {}, { onChange, onPresence, onSelection, onAIReply, onCancelAIRequest, onRetryAIRequest, features = {}, colors = {}, extraShapes = {}, tools, header, onSend, layout = 'classic', settingsKey, snapToGrid = false, dagre, theme = 'system' } = {}) {
    const enabled = name => features[name] !== false;
    let historyEnabled = enabled('history');
    // Extra shape colors stay literal. Built-in keys become --mf-* overrides that apply in both themes.
    const shapeColors = Object.fromEntries(Object.entries(colors).filter(([key, value]) =>
      !colorKeys.includes(key) && key !== 'guests' && typeof value === 'string'));
    const themed = () => ({ ...shapeColors, guests: [] });
    let palette = { ...lightColors, ...colors, guests: [...(Array.isArray(colors.guests) ? colors.guests : lightColors.guests)] };
    function exportPalette() {
      const guests = lightColors.guests.map((color, index) => colors.guests?.[index] ?? color);
      return { ...lightColors, ...colors, guests };
    }
    function readPalette() {
      const style = root.isConnected ? getComputedStyle(root) : null;
      const read = (name, fallback) => style?.getPropertyValue(name).trim() || fallback;
      const next = themed();
      for (const key of colorKeys) next[key] = read('--c-' + kebab(key), palette[key] ?? lightColors[key]);
      lightColors.guests.forEach((color, index) => next.guests.push(read('--c-guest-' + (index + 1), color)));
      return next;
    }
    const definitions = { ...shapes };
    for (const [name, shape] of Object.entries(extraShapes)) {
      const syntax = shape.syntax;
      if (!/^[a-z][\w-]*$/i.test(name) || (name === 'note' || name in definitions) ||
          !Array.isArray(syntax) || syntax.length !== 2 ||
          syntax.some(part => typeof part !== 'string' || !/^[()[\]{}]+$/.test(part)) ||
          Object.values(definitions).some(pair => pair[0] === syntax[0] && pair[1] === syntax[1]) ||
          typeof shape.draw !== 'function') throw new Error('Invalid extra shape: ' + name);
      definitions[name] = syntax;
    }
    const parseSource = source => parse(source, definitions);
    const sourceText = () => stringify(graph, definitions);
    let graph = parseSource(source), selected, origin, drag, pendingShape;
    for (const node of graph.nodes) {
      const pair = positions && Object.hasOwn(positions, node.id) ? positions[node.id] : undefined;
      if (Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite)) [node.x, node.y] = pair;
    }
    const undoStack = [], redoStack = [];
    const usedNodeIds = new Set(graph.nodes.map(node => node.id));
    const snapshot = () => JSON.stringify(graph, (key, value) =>
      key === 'labelX' || key === 'labelY' ? undefined : value);
    let current = snapshot();
    let serial = 1;
    const connectionGeometry = new WeakMap();
    let reconnect;
    let updateTimer;
    let highlighted = new Set();
    let updateMessage;
    function clearUpdate() {
      clearTimeout(updateTimer);
      highlighted.clear();
      if (statusText === updateMessage) status('');
      updateMessage = undefined;
    }
    let pan, editing, zoom = 1, cameraX = 0, cameraY = 0;
    const gridSize = 16;
    const root = document.createElement('div');
    for (const key of colorKeys) {
      if (typeof colors[key] === 'string') root.style.setProperty(colorProperty(key), colors[key]);
    }
    if (Array.isArray(colors.guests)) colors.guests.forEach((color, index) => {
      if (typeof color === 'string') root.style.setProperty('--mf-guest-' + (index + 1), color);
    });
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
    const shadow = root.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {${themeDeclarations(lightColors)}}
        @media (prefers-color-scheme: dark) {:host(:not([data-theme=light])) {${themeDeclarations(darkColors)}}}
        :host([data-theme=dark]) {${themeDeclarations(darkColors)}}
        :host {display:block;color:var(--c-text);font:15px system-ui}
        * {box-sizing:border-box}
        :host(.is-dragging), :host(.is-dragging) * {cursor:grabbing!important}
        [hidden] {display:none!important}
        .frame {position:relative;height:var(--mini-flow-height, 72vh);min-height:360px;isolation:isolate}
        @media (max-width: 550px) { .toolbar button {font-size:13px;padding:5px} .toolbar kbd {font-size:10px} .status {font-size:12px} }
        .toolbar {position:absolute;inset:12px 12px auto;z-index:2;width:fit-content;max-width:calc(100% - 24px);margin:auto;border:1px solid var(--c-border);border-radius:14px;box-shadow:0 4px 20px #0000001a;
display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px;background:var(--c-surface);border-bottom:1px solid var(--c-border)}
        button,input,textarea {font:inherit;color:inherit}
        button,input {background:var(--c-surface);border:1px solid var(--c-border);border-radius:8px;padding:8px}
        button {cursor:pointer} button[aria-pressed=true]{background:var(--c-accent-soft);border-color:var(--c-accent);color:var(--c-accent-ink)}
        kbd {margin-inline-start:5px;padding:1px 4px;border:1px solid var(--c-border);border-radius:4px;font:12px ui-monospace,monospace}
        .toolbar:not(:has(> :not([hidden]))) {display:none}
        .toolbar [data-delete] kbd {display:inline-grid;place-items:center;box-sizing:border-box;width:20px;height:20px;padding:0}
        .toolbar button[data-delete] kbd svg {width:14px;height:14px;stroke-width:2}
        button:disabled {opacity:.45;cursor:default}
        .frame {border:1px solid var(--c-border);border-radius:12px;overflow:hidden}
        .scroll {position:absolute;inset:0;overflow:hidden;background:var(--c-canvas) radial-gradient(var(--c-grid) 1px,transparent 1px) 0 0/16px 16px}
        .scroll > svg {display:block;width:100%;height:100%;cursor:grab;touch-action:none;user-select:none}
        .scroll > .laser-layer {position:absolute;inset:0;pointer-events:none}
        .scroll > svg.is-laser, svg.is-laser g[role=button] {cursor:crosshair}
        .laser-mark {opacity:0;animation:laser-fade 1.2s ease-in forwards}
        @keyframes laser-fade {0%,20% {opacity:1} 100% {opacity:0}}
        g[role=button] {cursor:pointer}
        g:focus-visible {outline:2px solid var(--c-focus)}
        text {fill:var(--c-text);pointer-events:none}
        .panel {position:absolute;inset:auto 12px 50px auto;width:min(350px,calc(100% - 24px));max-height:65%;overflow:auto;background:var(--c-surface);border:1px solid var(--c-border);border-radius:14px;box-shadow:0 4px 24px #00000024;z-index:3}
        .inline {position:absolute;z-index:1;transform:translate(-50%,-50%);min-width:48px;min-height:1.2em;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.2;color:var(--c-text);outline:none;background:transparent}
        .status:empty {display:none}
        .peer-cursor, .peer-focus {position:absolute;pointer-events:none;z-index:2}
        .peer-cursor svg {width:14px;height:14px;vertical-align:middle;margin-right:4px}
        .peer-activity {position:absolute;z-index:1;bottom:calc(var(--dock-height, 55px) + var(--dock-bottom, 12px) + 10px);
          left:12px;max-width:min(360px,calc(100% - 24px));color:var(--c-text);font-size:12px;pointer-events:none}
        .peer-activity:not([hidden]) {display:grid;gap:5px;justify-items:start}
        .peer-activity-queue {display:grid;gap:5px;justify-items:start;max-width:100%;max-height:min(24dvh,160px);
          overflow:auto;overscroll-behavior:contain;pointer-events:auto}
        .peer-activity-row {display:flex;align-items:center;gap:7px;max-width:100%;box-sizing:border-box;
          padding:4px 8px;border-radius:8px;background:var(--c-surface);border:1px solid var(--c-border);overflow-wrap:anywhere}
        .peer-activity-row > :first-child {min-width:0;text-align:left}
        .peer-activity button {pointer-events:auto;padding:2px 4px;margin:-2px -4px;min-height:24px;
          border:0;background:none;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:2px}
        .peer-activity button.peer-activity-retry {flex:none;margin:0;padding:2px 7px;border:1px solid var(--c-border);border-radius:6px;text-decoration:none}
        .peer-activity button.peer-activity-cancel {flex:none;margin:0;padding:0;width:28px;height:28px;
          font-size:18px;line-height:1;text-align:center;text-decoration:none}
        .note-actions {position:absolute;z-index:2;display:flex;gap:4px}
        .note-actions[hidden] {display:none}
        .note-action {display:flex;align-items:center;gap:5px;
          min-height:34px;padding:4px 8px;white-space:nowrap;font-size:12px;font-weight:650;
          background:var(--c-surface);border-color:var(--c-accent);box-shadow:0 2px 8px #00000020}
        .note-actions[data-below] .note-action {
          min-height:0;height:calc(26px * var(--note-action-zoom, 1));
          padding:0 calc(10px * var(--note-action-zoom, 1));
          border-radius:calc(9px * var(--note-action-zoom, 1));
          font-size:calc(12px * var(--note-action-zoom, 1));
          font-weight:400;line-height:1;box-shadow:none
        }
        .note-action[hidden] {display:none}
        .note-action svg {width:16px;height:16px}
        .note-ai-mark {pointer-events:none}
        .note-ai-result {pointer-events:auto}
        .note-ai-spinner {fill:none;stroke:var(--c-accent);stroke-width:2.2;stroke-dasharray:18 12;
          transform-box:fill-box;transform-origin:center;animation:note-ai-spin .85s linear infinite}
        @keyframes note-ai-spin {to {transform:rotate(360deg)}}
        @media (prefers-reduced-motion:reduce) {.note-ai-spinner {animation:none}}
        .peer-cursor {padding:3px 7px;margin:12px 0 0 12px;border-radius:6px;background:var(--peer-color,#185d78);color:var(--peer-ink,#fff);font-size:12px;white-space:nowrap}
        .peer-cursor::before {content:'';position:absolute;left:-10px;top:-10px;width:14px;height:18px;background:inherit;clip-path:polygon(0 0,100% 60%,53% 64%,35% 100%)}
        .peer-focus {border:2px dashed var(--peer-outline,#185d78);border-radius:8px;box-sizing:border-box}
        .status {position:absolute;inset:auto 12px 8px;pointer-events:none;border-radius:10px;margin:0;padding:8px 12px;background:var(--c-surface);border-top:1px solid var(--c-border);min-height:38px}
        .panel > .repo-link {display:block;margin:0 14px;padding:12px 0;color:var(--c-stroke);
          font-size:12px;text-decoration:none;border-top:1px solid var(--c-border);width:fit-content}
        .panel > .repo-link:hover {color:var(--c-accent);text-decoration:underline}
        .panel > .repo-link:focus-visible {outline:2px solid var(--c-focus);outline-offset:2px}
        .panel details {padding:14px;background:var(--c-surface)}
        .panel details + details {border-top:1px solid var(--c-border)}
        .header-actions {position:absolute;z-index:2;inset:auto 12px 54px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}
        .header-actions button {pointer-events:auto}
        .view-actions {display:inline-flex;gap:6px}
        .view-actions:not(:has(button:not([hidden]))) {display:none}
        .export-group {margin-top:14px}
        .export-group + .export-group {border-top:1px solid var(--c-border);padding-top:12px}
        .connection-actions {position:absolute;z-index:1;white-space:nowrap}
        .connection-actions button {min-height:44px;box-shadow:0 2px 8px #00000020}
        .endpoint-handle {position:absolute;z-index:2;width:44px;height:44px;padding:0;transform:translate(-50%,-50%);
          background:transparent;border:0;cursor:grab;touch-action:none}
        .endpoint-handle::after {content:'';display:block;width:13px;height:13px;margin:auto;
          border:2px solid var(--c-accent);border-radius:50%;background:var(--c-surface)}
        .endpoint-handle:active {cursor:grabbing}
        .bend-handle {position:absolute;z-index:1;width:44px;height:44px;padding:0;transform:translate(-50%,-50%);background:transparent;border:0;cursor:grab;touch-action:none}
        .bend-handle::after {content:'';display:block;width:14px;height:14px;margin:auto;border:2px solid var(--c-accent);border-radius:50%;background:var(--c-surface)}
        .dock-layout {border:0;border-radius:0;background:var(--c-canvas);--dock-height:64px;--dock-bottom:calc(12px + env(safe-area-inset-bottom, 0px))}
        .dock-layout .toolbar {inset:auto 8px var(--dock-bottom);max-width:calc(100% - 16px);
          justify-content:center;gap:6px;padding:8px;border:1px solid var(--c-border);border-radius:18px;
          box-shadow:0 3px 14px #00000014}
        .toolbar button, .connection-actions button, .header-actions button {display:inline-flex;align-items:center;gap:7px}
        .toolbar svg, .connection-actions svg, .header-actions svg {width:18px;height:18px;flex:none}
        .dock-layout .toolbar {gap:8px;padding:10px;background:var(--c-surface);box-shadow:0 4px 12px #0000001c}
        .dock-layout .toolbar button {min-height:44px;padding:8px 12px;border-color:var(--c-border);border-radius:10px;font-weight:550}
        .dock-layout .toolbar button svg {width:22px;height:22px;stroke-width:1.65}
        .dock-layout .toolbar [data-delete]:disabled {display:none}
        .dock-layout .scroll > svg text {font-weight:650}
        .dock-layout .scroll > svg text[data-edge-label] {font-weight:550}
        .dock-layout .toolbar button:hover:not(:disabled) {background:var(--c-hover)}
        .dock-layout .toolbar button[aria-pressed=true] {background:var(--c-accent-soft);border-color:var(--c-accent);color:var(--c-accent-ink)}
        .dock-layout button:focus-visible {outline:2px solid var(--c-focus);outline-offset:2px}
        .dock-layout kbd {background:var(--c-surface);color:var(--c-muted);border-color:var(--c-border)}
        .dock-layout .toolbar label {display:flex;align-items:center;gap:7px;padding:0 9px;min-height:44px;
          border-inline-start:1px solid var(--c-border);white-space:nowrap;font-size:13px}
        .dock-layout .toolbar label input {order:1;appearance:none;position:relative;width:34px;height:20px;
          border-radius:20px;padding:0;background:var(--c-border);border:1px solid var(--c-muted);cursor:pointer}
        .dock-layout .toolbar label input:checked {background:var(--c-accent);border-color:var(--c-accent)}
        .dock-layout .toolbar label input::after {content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;
          background:var(--c-surface);border-radius:50%}
        .dock-layout .toolbar label input:checked::after {left:16px}
        .dock-layout .toolbar label input:focus-visible {outline:2px solid var(--c-focus);outline-offset:2px}
        .dock-layout .toolbar input {accent-color:var(--c-accent);width:17px;height:17px;margin:0}
        .dock-layout .status {inset:8px auto auto 12px;min-height:0;max-width:calc(100% - 24px);
          padding:6px 9px;border:0;background:var(--c-canvas);color:var(--c-muted);font-size:12px}
        .dock-layout .panel {inset:12px 12px calc(var(--dock-height) + var(--dock-bottom) + 8px) auto;
          max-height:none;border-radius:14px;border:1px solid var(--c-border);box-shadow:0 4px 16px #00000020;
          width:min(350px,calc(100% - 24px))}
        .dock-layout .connection-actions button {background:var(--c-accent-soft);border-color:var(--c-accent);color:var(--c-accent-ink)}
        @media (min-width: 850px) {
          .dock-layout:has(.panel:not([hidden])) .status {max-width:calc(100% - 374px)}
        }
        @media (max-width: 550px) {
          .dock-layout {--dock-bottom:calc(24px + env(safe-area-inset-bottom, 0px))}
          .dock-layout .toolbar {inset:auto 0 var(--dock-bottom);margin:0 auto;width:max-content;max-width:calc(100% - 32px);
            flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;gap:4px;padding:6px;border-radius:16px;scrollbar-width:none;
            -webkit-touch-callout:none;user-select:none}
          .dock-layout .toolbar button {flex:none;width:44px;height:44px;min-height:44px;padding:0;justify-content:center}
          .dock-layout .toolbar button > span {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
          .dock-layout .toolbar button svg {width:22px;height:22px}
          .dock-layout .toolbar kbd {display:none}
          .dock-layout .status {font-size:11px}
        }
        @media (pointer: coarse) {
          .dock-layout .toolbar kbd {display:none}
          .dock-layout .status {inset:8px 16px auto;margin:0 auto;width:fit-content;max-width:calc(100% - 32px);
            padding:6px 12px;border:1px solid var(--c-border);border-radius:999px;background:var(--c-surface);text-align:center;font-size:12px}
        }
        .dock-tooltip {position:absolute;z-index:4;transform:translate(-50%,-100%);padding:6px 10px;border-radius:8px;
          background:var(--c-text);color:var(--c-surface);font-size:13px;white-space:nowrap;pointer-events:none}
        .panel-actions {display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
        .panel textarea {margin:10px 0 0}
        summary {cursor:pointer}
        textarea {background:var(--c-surface);color:var(--c-text);border:1px solid var(--c-border);border-radius:8px;padding:10px;display:block;width:100%;min-height:155px;margin:10px 0;font:14px ui-monospace,monospace}
      </style>
      <section class="frame" aria-label="Flowchart editor">
        <div class="toolbar">
          <button aria-keyshortcuts="1" title="Shortcut: 1" data-shape="terminal"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M6 9a6 6 0 0 1 6 -6a6 6 0 0 1 6 6v6a6 6 0 0 1 -6 6a6 6 0 0 1 -6 -6l0 -6" /></svg><span>Start / End</span> <kbd aria-hidden="true">1</kbd></button>
          <button aria-keyshortcuts="2" title="Shortcut: 2" data-shape="step"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10" /></svg><span>Step</span> <kbd aria-hidden="true">2</kbd></button>
          <button aria-keyshortcuts="3" title="Shortcut: 3" data-shape="decision"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M6 5h12l3 5l-8.5 9.5a.7 .7 0 0 1 -1 0l-8.5 -9.5l3 -5" /><path d="M10 12l-2 -2.2l.6 -1" /></svg><span>Decision</span> <kbd aria-hidden="true">3</kbd></button>
          <button aria-keyshortcuts="4" title="Shortcut: 4" data-link aria-pressed="false"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M5 12l14 0" /><path d="M13 18l6 -6" /><path d="M13 6l6 6" /></svg><span>Connect</span> <kbd aria-hidden="true">4</kbd></button>
          <button aria-keyshortcuts="5" title="Shortcut: 5" data-shape="note"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M13 20l7 -7" /><path d="M13 20v-6a1 1 0 0 1 1 -1h6v-7a2 2 0 0 0 -2 -2h-12a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7" /></svg><span>Note</span> <kbd aria-hidden="true">5</kbd></button>
          <button aria-keyshortcuts="6" title="Laser pointer (6)" data-laser aria-pressed="false"><svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19l9 -9l3 3l-9 9zM17 7l3 -3m-5 2V2m4 7h4" /></svg><span>Laser</span> <kbd aria-hidden="true">6</kbd></button>
          <label><input type="checkbox" data-snap> <svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M4 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M11 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M18 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M4 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M11 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M18 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /></svg><span>Snap to grid</span></label>
          <button aria-keyshortcuts="Backspace" title="Shortcut: Backspace" data-delete disabled><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M4 7l16 0" /><path d="M10 11l0 6" /><path d="M14 11l0 6" /><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg><span>Delete</span> <kbd aria-hidden="true"><svg focusable="false" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h8v8H6L2 8z"/></svg></kbd></button>
        </div>
        <div class="header-actions">
          <button data-undo disabled><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M9 14l-4 -4l4 -4" /><path d="M5 10h11a4 4 0 1 1 0 8h-1" /></svg><span>Undo</span></button><button data-redo disabled><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M15 14l4 -4l-4 -4" /><path d="M19 10h-11a4 4 0 1 0 0 8h1" /></svg><span>Redo</span></button>
          <button data-panel aria-expanded="false"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M7 8l-4 4l4 4" /><path d="M17 8l4 4l-4 4" /><path d="M14 4l-4 16" /></svg><span>Code &amp; export</span></button><div class="view-actions"><button data-fit><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M4 8v-2a2 2 0 0 1 2 -2h2" /><path d="M4 16v2a2 2 0 0 0 2 2h2" /><path d="M16 4h2a2 2 0 0 1 2 2v2" /><path d="M16 20h2a2 2 0 0 0 2 -2v-2" /></svg><span>Fit</span></button>
          <button data-layout hidden title="Arrange blocks and fit the diagram"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" /><path d="M15 17a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" /><path d="M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" /><path d="M6 15v-1a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v1" /><path d="M12 9l0 3" /></svg><span>Auto layout</span></button></div>
          <button data-send hidden>Send to chat</button>
        </div>
        <div class="scroll"><svg aria-label="Flowchart canvas" translate="no"></svg>
          <div class="connection-actions" role="group" aria-label="Connection actions" hidden>
            <button data-bend><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M6 6v6a3 3 0 0 0 3 3h10l-4 -4m0 8l4 -4" /></svg><span>Add bend</span></button><button data-straight hidden>Reset bend</button>
          </div>
          <button class="endpoint-handle" data-endpoint="from" aria-label="Reconnect source" hidden></button>
          <button class="endpoint-handle" data-endpoint="to" aria-label="Reconnect destination" hidden></button>
          <button class="bend-handle" aria-label="Move connection bend" title="Drag or use arrow keys" hidden></button>
        </div>
        <p class="status" role="status"></p>
        <aside class="panel" hidden><details data-source open><summary>Mermaid source</summary>
          <textarea aria-label="Mermaid source" spellcheck="false"></textarea>
          <div class="panel-actions"><button data-import>Apply source</button>
          <button data-discard-source hidden>Discard edits</button></div>
        </details>
        <details data-exports><summary>Export</summary>
          <section class="export-group" data-copy-group><strong>Copy</strong>
            <div class="panel-actions"><button data-copy="mermaid">Mermaid</button><button data-copy="png">PNG</button>
            <button data-copy="svg">SVG markup</button><button data-copy="md">Markdown</button></div>
          </section>
          <section class="export-group" data-download-group><strong>Download</strong>
            <div class="panel-actions"><button data-download="png">PNG</button><button data-download="svg">SVG</button>
            <button data-download="md">Markdown</button></div>
          </section>
          <section class="export-group" data-project><strong>Project</strong>
            <div class="panel-actions"><button data-backup>Download project</button><button data-open>Open project</button>
            <input type="file" accept=".json,application/json" hidden></div>
          </section>
        </details></aside>
      </section>`;
    const get = selector => shadow.querySelector(selector);
    const element = (tag, attrs, content) => {
      const child = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attrs)) child.setAttribute(name, value);
      if (content !== undefined) child.textContent = content;
      return child;
    };
    const svg = get('.scroll > svg'), area = get('.panel textarea'), viewport = get('.scroll');
    const laserButton = get('[data-laser]');
    const laserLayer = element('svg', { class: 'laser-layer', 'aria-hidden': 'true' });
    const laserDuration = 1200;
    const remoteLasers = new Map();
    let laserActive = false, laserPointer, laserSerial = 0, laserPoints = [], laserTimer;
    laserButton.hidden = !enabled('laser');
    if (enabled('laser')) svg.after(laserLayer);

    function drawLaser(point, previous) {
      const [ , x, y, start] = point;
      if (!previous || start) return;
      const mark = element('line', { x1: previous[1], y1: previous[2], x2: x, y2: y,
        stroke: palette.laser, 'stroke-width': 4, 'stroke-linecap': 'butt', 'vector-effect': 'non-scaling-stroke' });
      mark.setAttribute('class', 'laser-mark');
      mark.addEventListener('animationend', () => mark.remove(), { once: true });
      laserLayer.append(mark);
    }

    function recordLaser(event, start) {
      const [x, y] = world(event);
      const previous = laserPoints.at(-1);
      if (!start && previous && Math.hypot(x - previous[1], y - previous[2]) * zoom < 2) return;
      const point = [++laserSerial, x, y, start];
      drawLaser(point, previous);
      laserPoints = [...laserPoints.slice(-39), point];
      pointerPosition = [x, y];
      publishPresence();
      clearTimeout(laserTimer);
      laserTimer = setTimeout(() => {
        laserPoints = [];
        publishPresence();
      }, laserDuration);
    }

    function stopLaser() {
      laserActive = false;
      laserButton.setAttribute('aria-pressed', 'false');
      svg.classList.remove('is-laser');
      if (laserPointer !== undefined) {
        const id = laserPointer;
        laserPointer = undefined;
        if (svg.hasPointerCapture(id)) svg.releasePointerCapture(id);
      }
    }

    svg.addEventListener('pointerdown', event => {
      if (!laserActive || event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (laserPointer !== undefined) return;
      root.focus({ preventScroll: true });
      laserPointer = event.pointerId;
      svg.setPointerCapture(laserPointer);
      recordLaser(event, true);
    }, true);
    svg.addEventListener('pointermove', event => {
      if (event.pointerId !== laserPointer) return;
      event.stopImmediatePropagation();
      recordLaser(event, false);
    }, true);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      svg.addEventListener(type, event => {
        if (event.pointerId !== laserPointer) return;
        event.stopImmediatePropagation();
        if (type === 'pointerup') recordLaser(event, false);
        laserPointer = undefined;
        if (event.pointerType === 'touch') {
          pointerPosition = null;
          publishPresence();
        }
      }, true);
    }
    for (const type of ['click', 'dblclick']) {
      svg.addEventListener(type, event => {
        if (laserActive) event.stopImmediatePropagation();
      }, true);
    }
    const peerOverlays = new Map();
    const guestHues = [210, 140, 275, 15, 325, 175, 245, 88];
    let peerPresence = [], pointerPosition = null;
    let noteOwners = {}, aiRequests = {}, remoteDrafts = [], draftKey = '', noteAction;
    let activityKey;
    const activityList = document.createElement('div');
    activityList.className = 'peer-activity';
    activityList.hidden = true;
    viewport.append(activityList);
    function guestHue(color) {
      if (!Number.isSafeInteger(color) || color < 1) return undefined;
      return guestHues[color - 1] ?? (color * 137.5) % 360;
    }
    function guestFill(hue) {
      return `hsl(${hue} 65% 86%)`;
    }
    function noteFill(id) {
      const color = noteOwners[id];
      if (!Number.isSafeInteger(color) || color < 1) return palette.note;
      return palette.guests[(color - 1) % palette.guests.length] ?? palette.note;
    }
    function setNoteColors(colors) {
      noteOwners = colors;
      for (const shape of svg.querySelectorAll('[data-note-fill]')) {
        shape.setAttribute('fill', noteFill(shape.getAttribute('data-note-fill')));
      }
    }
    function positionNoteAction() {
      if (!noteAction) return;
      const node = selected?.type === 'note' ? selected : null;
      const request = node && aiRequests[node.id];
      const active = node && ['waiting', 'working'].includes(aiRequests[node.id]?.phase);
      const ask = noteAction.querySelector('[data-ask-ai]');
      // The host page marks Ask AI unavailable (for example with no agent connected); keep that.
      if (ask) ask.disabled = Boolean(active) || ask.hasAttribute('data-unavailable');
      const badge = noteActionBelow && node && (request?.hasThread || request?.phase === 'result')
        ? svg.querySelector(`[data-note-reply="${CSS.escape(node.id)}"]`) : null;
      const emptyAction = noteAction.querySelector('[data-note-empty]');
      if (emptyAction) emptyAction.hidden = Boolean(badge);
      noteAction.hidden = !node || !noteActionAvailable || Boolean(editing || drag) ||
        Boolean(badge && (!ask || ask.hidden));
      if (noteAction.hidden) return;
      const right = (node.x + radius(node) - cameraX) * zoom;
      const upper = (node.y - height(node) - cameraY) * zoom;
      if (right < 0 || upper > viewport.clientHeight || right - radius(node) * 2 * zoom > viewport.clientWidth ||
          upper + height(node) * 2 * zoom < 0) {
        noteAction.hidden = true;
        return;
      }
      if (noteActionBelow) noteAction.style.setProperty('--note-action-zoom', zoom);
      let left = noteActionBelow ? right - noteAction.offsetWidth + 8 * zoom : right - 8;
      let top = noteActionBelow ? upper + (2 * height(node) + 6) * zoom : upper - noteAction.offsetHeight + 7;
      if (badge) {
        const bounds = badge.getBoundingClientRect();
        const frame = viewport.getBoundingClientRect();
        left = bounds.left - frame.left - noteAction.offsetWidth - 4;
        top = (bounds.top + bounds.bottom - noteAction.offsetHeight) / 2 - frame.top;
        if (left < 4) {
          left = bounds.left - frame.left;
          top = bounds.bottom - frame.top + 4;
        }
      }
      noteAction.style.left = Math.max(4, Math.min(left, viewport.clientWidth - noteAction.offsetWidth - 4)) + 'px';
      noteAction.style.top = Math.max(4, Math.min(top, viewport.clientHeight - noteAction.offsetHeight - 4)) + 'px';
    }
    let noteActionAvailable = false;
    let noteActionBelow = false;
    function setNoteAction(button, available, { below = false } = {}) {
      if (noteAction !== button) viewport.append(button);
      noteAction = button;
      noteActionAvailable = available;
      noteActionBelow = below;
      noteAction.toggleAttribute('data-below', below);
      positionNoteAction();
    }
    function setAIRequests(next) {
      if (JSON.stringify(aiRequests) === JSON.stringify(next)) return;
      aiRequests = next;
      render();
    }
    function publishPresence() {
      const item = editing?.item ?? (drag?.moved ? drag.node : null);
      const draft = item?.type ? { id: item.id, type: item.type, text: item.label, position: [item.x, item.y] }
        : item ? { id: item.from, type: 'edge', to: item.to, index: graph.edges.indexOf(item), text: item.label } : null;
      const tool = pendingShape?.dataset.shape ?? (laserActive ? 'laser' : bending ? 'bend'
        : connect.getAttribute('aria-pressed') === 'true' ? 'connect' : null);
      onPresence?.({ point: pointerPosition, focus: selected?.type ? selected.id : null,
        ...(laserPoints.length ? { laser: laserPoints } : {}), draft, tool });
    }
    function renderPresence() {
      for (const { id, label, point, focus, tool, draft, color } of peerPresence) {
        let overlay = peerOverlays.get(id);
        if (!overlay) {
          const cursor = document.createElement('span'), outline = document.createElement('span');
          cursor.className = 'peer-cursor';
          outline.className = 'peer-focus';
          for (const element of [outline, cursor]) {
            element.setAttribute('aria-hidden', 'true');
            viewport.append(element);
          }
          overlay = { cursor, outline };
          peerOverlays.set(id, overlay);
        }
        const { cursor, outline } = overlay;
        const hue = guestHue(color ?? Number(/^(?:Guest|AI) (\d+)$/.exec(label)?.[1]));
        if (hue !== undefined && overlay.hue !== hue) {
          cursor.style.setProperty('--peer-color', guestFill(hue));
          cursor.style.setProperty('--peer-ink', `hsl(${hue} 45% 24%)`);
          outline.style.setProperty('--peer-outline', `hsl(${hue} 45% 40%)`);
          overlay.hue = hue;
        }
        cursor.hidden = !point;
        if (point) {
          cursor.style.left = (point[0] - cameraX) * zoom + 'px';
          cursor.style.top = (point[1] - cameraY) * zoom + 'px';
          if (overlay.tool !== tool || overlay.label !== label) {
            const icon = [...shadow.querySelectorAll('[data-shape]')]
              .find(button => button.dataset.shape === tool)?.querySelector('svg') ??
              (tool === 'connect' ? connect.querySelector('svg') : tool === 'laser' ? laserButton.querySelector('svg')
                : tool === 'bend' ? bendButton.querySelector('svg') : null);
            cursor.replaceChildren(...(icon ? [icon.cloneNode(true)] : []), label);
            overlay.tool = tool;
            overlay.label = label;
          }
        }
        const node = focus && graph.nodes.find(item => item.id === focus);
        outline.hidden = !node;
        if (node) {
          const w = radius(node), h = height(node);
          const [x, y] = draft?.id === node.id && draft.position ? draft.position : [node.x, node.y];
          outline.style.left = (x - w - cameraX) * zoom - 5 + 'px';
          outline.style.top = (y - h - cameraY) * zoom - 5 + 'px';
          outline.style.width = 2 * w * zoom + 10 + 'px';
          outline.style.height = 2 * h * zoom + 10 + 'px';
        }
      }
    }
    function renderPeerActivities() {
      // A guest can claim one request at a time, and the host assigns a unique label in the room.
      const noteByAgent = new Map(Object.entries(aiRequests)
        .filter(([, request]) => request.phase === 'working')
        .map(([noteId, request]) => [request.label, noteId]));
      const notes = new Map(graph.nodes.filter(node => node.type === 'note').map(node => [node.id, node.label]));
      const queued = Object.entries(aiRequests)
        .filter(([id, request]) => ['waiting', 'working', 'interrupted'].includes(request.phase) && notes.has(id) &&
          !(request.phase === 'working' && peerPresence.some(peer => peer.activity && peer.label === request.label)))
        .map(([id, request]) => [request.phase === 'interrupted' ? request.label + ' · ' + notes.get(id)
          : request.phase === 'working' ? request.label + ' is working · ' + notes.get(id)
            : 'Queued · ' + notes.get(id), id, request.phase]);
      const activities = peerPresence.filter(peer => peer.activity)
        .map(peer => [peer.label + ' · ' + peer.activity, noteByAgent.get(peer.label)]);
      const rows = [...queued, ...activities];
      const key = JSON.stringify([queued.length, rows]);
      if (key === activityKey) return;
      activityKey = key;
      activityList.hidden = !rows.length;
      activityList.replaceChildren();
      const queue = document.createElement('div');
      queue.className = 'peer-activity-queue';
      if (queued.length) activityList.append(queue);
      for (const [index, [label, noteId, phase]] of rows.entries()) {
        const row = document.createElement('div');
        row.className = 'peer-activity-row';
        const interactive = Boolean(onAIReply && noteId);
        const entry = document.createElement(interactive ? 'button' : 'span');
        entry.textContent = label.length > 100 ? label.slice(0, 99) + '…' : label;
        if (interactive) {
          entry.type = 'button';
          entry.title = label + ' · Open note conversation';
          entry.onclick = () => {
            const note = graph.nodes.find(node => node.type === 'note' && node.id === noteId);
            if (!note) return;
            onAIReply(note.id, note.label);
            const dockClearance = dockLayout ? frame.clientHeight - toolbar.offsetTop : 0;
            cameraX = note.x - viewport.clientWidth / (2 * zoom);
            cameraY = note.y - Math.max(1, viewport.clientHeight - dockClearance) / (2 * zoom);
            updateCamera();
          };
        }
        row.append(entry);
        if (onRetryAIRequest && phase === 'interrupted') {
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'peer-activity-retry';
          retry.textContent = 'Retry';
          retry.setAttribute('aria-label', 'Retry AI request for ' + notes.get(noteId));
          retry.onclick = async () => {
            retry.disabled = true;
            try { await onRetryAIRequest(noteId); }
            finally {
              if (retry.isConnected) retry.disabled = false;
              else activityList.querySelector('button')?.focus();
            }
          };
          row.append(retry);
        }
        if (onCancelAIRequest && noteId) {
          const cancel = document.createElement('button');
          cancel.className = 'peer-activity-cancel';
          cancel.type = 'button';
          cancel.textContent = '×';
          cancel.title = 'Cancel AI request';
          cancel.setAttribute('aria-label', 'Cancel AI request for ' + notes.get(noteId));
          cancel.onclick = () => {
            onCancelAIRequest(noteId);
            if (!cancel.isConnected) activityList.querySelector('button')?.focus();
          };
          row.append(cancel);
        }
        (index < queued.length ? queue : activityList).append(row);
      }
    }
    function setPeerPresence(presence) {
      peerPresence = Array.isArray(presence) ? presence : presence ? [{ id: 'peer', ...presence }] : [];
      const presentIds = new Set(peerPresence.map(peer => peer.id));
      for (const id of remoteLasers.keys()) {
        if (!presentIds.has(id)) remoteLasers.delete(id);
      }
      if (enabled('laser')) for (const { id, laser } of peerPresence) {
        if (!Array.isArray(laser)) continue;
        let previous = remoteLasers.get(id);
        for (const point of laser) {
          if (previous && point[0] <= previous[0]) continue;
          drawLaser(point, previous?.[0] === point[0] - 1 ? previous : undefined);
          previous = point;
        }
        if (previous) remoteLasers.set(id, previous);
      }
      for (const [id, { cursor, outline }] of peerOverlays) {
        if (presentIds.has(id)) continue;
        cursor.remove();
        outline.remove();
        peerOverlays.delete(id);
      }
      renderPeerActivities();
      const drafts = peerPresence.flatMap(peer => peer.draft ? [peer.draft] : []);
      const key = JSON.stringify(drafts);
      if (key !== draftKey) {
        draftKey = key;
        remoteDrafts = drafts;
        render();
      } else renderPresence();
    }
    if (onPresence) {
      svg.addEventListener('pointermove', event => { pointerPosition = world(event); publishPresence(); });
      svg.addEventListener('pointerleave', () => { pointerPosition = null; publishPresence(); });
    }
    const panel = get('.panel'), layoutButton = get('[data-layout]');
    layoutButton.hidden = !dagre || !enabled('autoLayout');
    layoutButton.disabled = !graph.nodes.length;
    get('[data-panel]').onclick = event => {
      panel.hidden = !panel.hidden;
      event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
    };
    get('[data-fit]').onclick = fit;
    const frame = get('.frame');
    const toolbar = get('.toolbar');
    // Touch: long-press a tool to see its name. Releasing after the tooltip shows does not activate the tool.
    const dockTooltip = document.createElement('div');
    dockTooltip.className = 'dock-tooltip';
    dockTooltip.setAttribute('role', 'tooltip');
    dockTooltip.hidden = true;
    frame.append(dockTooltip);
    let pressTimer, longPressed = false;
    function hideDockTooltip() {
      clearTimeout(pressTimer);
      dockTooltip.hidden = true;
    }
    toolbar.addEventListener('pointerdown', event => {
      const button = event.target.closest('button');
      longPressed = false;
      if (event.pointerType !== 'touch' || !button) return;
      hideDockTooltip();
      pressTimer = setTimeout(() => {
        longPressed = true;
        const box = button.getBoundingClientRect(), base = frame.getBoundingClientRect();
        dockTooltip.textContent = button.querySelector('span')?.textContent ?? button.title;
        dockTooltip.style.left = (box.left + box.width / 2 - base.left) + 'px';
        dockTooltip.style.top = (box.top - base.top - 8) + 'px';
        dockTooltip.hidden = false;
      }, 500);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) toolbar.addEventListener(type, hideDockTooltip);
    toolbar.addEventListener('contextmenu', event => { if (longPressed) event.preventDefault(); });
    toolbar.addEventListener('click', event => {
      if (!longPressed) return;
      longPressed = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    const dockLayout = layout === 'dock';
    if (dockLayout) frame.classList.add('dock-layout');
    const observer = new ResizeObserver(() => {
      if (dockLayout) frame.style.setProperty('--dock-height', toolbar.offsetHeight + 'px');
      updateCamera();
    });
    if (dockLayout) observer.observe(toolbar);
    observer.observe(viewport);
    function updateCamera() {
      const width = viewport.clientWidth || 1, height = viewport.clientHeight || 1;
      svg.setAttribute('viewBox', [cameraX, cameraY, width / zoom, height / zoom].join(' '));
      laserLayer.setAttribute('viewBox', svg.getAttribute('viewBox'));
      viewport.style.backgroundSize = (16 * zoom) + 'px ' + (16 * zoom) + 'px';
      viewport.style.backgroundPosition = (-cameraX * zoom) + 'px ' + (-cameraY * zoom) + 'px';
      positionEditor();
      positionBendControls();
      positionNoteAction();
      renderPresence();
    }
    function fit() {
      const box = svg.getBBox();
      const width = viewport.clientWidth || 1;
      const dockClearance = dockLayout ? frame.clientHeight - toolbar.offsetTop + 8 : 0;
      const height = Math.max(1, viewport.clientHeight - dockClearance);
      zoom = Math.max(.05, Math.min(1, width / (box.width + 48), height / (box.height + 110)));
      cameraX = box.x + (box.width - width / zoom) / 2;
      cameraY = box.y + (box.height - height / zoom) / 2 - 22 / zoom;
      updateCamera();
    }
    function world(event) {
      const box = svg.getBoundingClientRect();
      return [cameraX + (event.clientX - box.left) / zoom, cameraY + (event.clientY - box.top) / zoom];
    }
    const boardPositions = () => Object.fromEntries(graph.nodes.map(node => [node.id, [node.x, node.y]]));
    const layoutPrefix = '%% mini-flow-layout ';
    const sourceWithLayout = () => sourceText() + '\n    ' + layoutPrefix + JSON.stringify(boardPositions());
    const discardSource = get('[data-discard-source]');
    let syncedSource = '';
    function updateSourceActions() {
      discardSource.hidden = area.value === syncedSource;
    }
    function syncSource(discardDraft = false) {
      const hasDraft = area.value !== syncedSource;
      syncedSource = sourceWithLayout();
      if (discardDraft || !hasDraft) area.value = syncedSource;
      updateSourceActions();
    }
    area.addEventListener('input', updateSourceActions);

    function changed(record = true) {
      const next = snapshot();
      if (historyEnabled && record && next !== current) {
        undoStack.push(current);
        if (undoStack.length > 100) undoStack.shift();
        redoStack.length = 0;
      }
      current = next;
      for (const node of graph.nodes) usedNodeIds.add(node.id);
      undoButton.disabled = !undoStack.length;
      redoButton.disabled = !redoStack.length;
      layoutButton.disabled = !graph.nodes.length;
      syncSource();
      onChange?.(sourceText(), boardPositions());
    }
    function positionEditor() {
      if (!editing) return;
      const { field, item } = editing;
      field.style.fontSize = (item.type ? 15 : 13) * zoom + 'px';
      field.style.width = item.type ? (radius(item) * 1.55 * zoom) + 'px' : 'max-content';
      field.style.maxWidth = viewport.clientWidth + 'px';
      field.style.left = ((item.x ?? item.labelX) - cameraX) * zoom + 'px';
      field.style.top = ((item.y ?? item.labelY) - cameraY) * zoom + 'px';
    }
    function editLabel(item) {
      if (!enabled('edit') || !item) return;
      if (editing) editing.field.blur();
      const field = document.createElement('div');
      field.contentEditable = 'plaintext-only';
      field.setAttribute('role', 'textbox');
      field.setAttribute('aria-multiline', 'true');
      field.className = 'inline';
      field.setAttribute('aria-label', 'Edit diagram label. Enter to save, Shift+Enter for a new line.');
      const originalLabel = item.label;
      let cancelled = false;
      field.textContent = originalLabel;
      editing = { field, item };
      viewport.append(field);
      positionEditor();
      function readLabel() {
        const text = field.childElementCount ? field.innerText : field.textContent;
        // Contenteditable can leave a trailing line break as a caret placeholder.
        return text.replace(/\r/g, '').replace(/(?:\n[ \t\u00a0]*)+$/, '');
      }
      function updateLabel() {
        item.label = readLabel();
        syncSource();
        render();
        positionEditor();
        publishPresence();
      }
      field.addEventListener('input', updateLabel);
      field.addEventListener('blur', () => {
        item.label = cancelled ? originalLabel : readLabel();
        editing = undefined;
        field.remove();
        changed();
        publishPresence();
        // Keep the current pointer target alive until its click has completed.
        requestAnimationFrame(() => { if (!drag && !pan) render(); });
      }, { once: true });
      field.addEventListener('keydown', event => {
        if (event.isComposing) return;
        const saveLabel = event.key === 'Enter' && !event.shiftKey;
        if (event.key === 'Enter' && !saveLabel && !event.metaKey && !event.ctrlKey) {
          // Let the browser maintain its trailing line placeholder and caret.
          if (document.execCommand('insertLineBreak')) {
            event.preventDefault();
            updateLabel();
          }
          return;
        }
        if (saveLabel || event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
          event.preventDefault();
          event.stopPropagation();
          cancelled = event.key === 'Escape';
          field.blur();
          root.focus({ preventScroll: true });
        }
      });
      render();
      publishPresence();
      field.focus({ preventScroll: true });
      const selection = shadow.getSelection?.() || window.getSelection();
      // WebKit ignores addRange() for nodes inside a shadow root, leaving the field without a caret.
      try { selection.setBaseAndExtent(field, 0, field, field.childNodes.length); } catch {}
      if (!field.contains(selection.anchorNode)) document.execCommand('selectAll');
    }
    const connect = get('[data-link]'), remove = get('[data-delete]');
    const snap = get('[data-snap]');
    snap.checked = Boolean(snapToGrid);
    if (settingsKey) {
      try {
        const saved = localStorage.getItem(settingsKey + ':snap');
        if (saved === 'true' || saved === 'false') snap.checked = saved === 'true';
      } catch {}
      snap.addEventListener('change', () => {
        try { localStorage.setItem(settingsKey + ':snap', String(snap.checked)); } catch {}
      });
    }
    const undoButton = get('[data-undo]'), redoButton = get('[data-redo]');
    function setHistoryEnabled(value) {
      historyEnabled = Boolean(value);
      undoButton.hidden = redoButton.hidden = !historyEnabled;
    }
    const controls = { connect, delete: remove, history: undoButton, fit: get('[data-fit]'),
      snap: snap.parentElement, source: get('[data-source]'), exports: get('[data-exports]'), project: get('[data-project]') };
    for (const [feature, control] of Object.entries(controls)) control.hidden = !enabled(feature);
    redoButton.hidden = !enabled('history');
    get('[data-panel]').hidden = !enabled('source') && !enabled('exports') && !enabled('project');
    if (!enabled('exports') && enabled('project')) {
      controls.exports.hidden = false;
      for (const row of controls.exports.querySelectorAll('[data-copy-group], [data-download-group]')) row.hidden = true;
    }
    const bendButton = get('[data-bend]'), resetBend = get('[data-straight]');
    const connectionActions = get('.connection-actions'), bendHandle = get('.bend-handle');
    let bending, bendDrag;
    function positionBendControls() {
      positionEndpoints();
      const edge = selected;
      const show = !reconnect && enabled('bend') && edge && !edge.type && !edge.attachment && !editing &&
        !pendingShape && !bending && connect.getAttribute('aria-pressed') === 'false';
      if (!show) {
        connectionActions.hidden = bendHandle.hidden = true;
        return;
      }
      const [x, y] = edge.bend ?? [edge.labelX, edge.labelY];
      const left = (x - cameraX) * zoom, top = (y - cameraY) * zoom;
      if (!bendDrag && (left < 0 || top < 0 || left > viewport.clientWidth || top > viewport.clientHeight)) {
        connectionActions.hidden = bendHandle.hidden = true;
        return;
      }
      bendHandle.hidden = !edge.bend;
      bendHandle.style.left = left + 'px';
      bendHandle.style.top = top + 'px';
      connectionActions.hidden = Boolean(bendDrag);
      if (bendDrag) return;
      bendButton.hidden = Boolean(edge.bend);
      resetBend.hidden = !edge.bend;
      const right = left + 28;
      const maxLeft = viewport.clientWidth - connectionActions.offsetWidth - 8;
      const maxTop = viewport.clientHeight - connectionActions.offsetHeight - 8;
      connectionActions.style.left = Math.max(8, right <= maxLeft ? right : left - connectionActions.offsetWidth - 28) + 'px';
      connectionActions.style.top = Math.max(8, Math.min(maxTop, top + 18)) + 'px';
    }
    const endpointHandles = [...shadow.querySelectorAll('[data-endpoint]')];
    function positionEndpoints() {
      const item = reconnect?.item ?? selected;
      const show = enabled('reconnect') && enabled('connect') && item && !item.type &&
        !editing && !pendingShape && !bending && !bendDrag &&
        connect.getAttribute('aria-pressed') === 'false';
      for (const handle of endpointHandles) {
        const side = handle.dataset.endpoint;
        const point = reconnect?.side === side ? reconnect.pointer : connectionGeometry.get(item)?.[side];
        handle.hidden = !show || !point || Boolean(item?.attachment && side === 'from');
        if (handle.hidden) continue;
        const x = (point[0] - cameraX) * zoom, y = (point[1] - cameraY) * zoom;
        handle.style.left = x + 'px';
        handle.style.top = y + 'px';
      }
    }
    function findReconnectTarget(pointer) {
      const [x, y] = pointer;
      const nodes = graph.nodes.filter(node => node.type !== 'note').reverse();
      const node = nodes.find(node => {
        const dx = Math.abs(x - node.x), dy = Math.abs(y - node.y);
        const padding = 10 / zoom;
        return node.type === 'decision'
          ? dx / (radius(node) + padding) + dy / (height(node) + padding) <= 1
          : dx <= radius(node) + padding && dy <= height(node) + padding;
      });
      if (node || !reconnect.item.attachment) return node;
      for (const edge of graph.edges) {
        const path = connectionGeometry.get(edge)?.hitPath;
        if (path?.isPointInStroke(new DOMPoint(x, y))) return edge;
      }
    }
    function finishReconnect(commit) {
      if (!reconnect) return;
      const { item, side, candidate } = reconnect;
      const handle = endpointHandles.find(handle => handle.dataset.endpoint === side);
      const pointerId = reconnect.id;
      reconnect = undefined;
      root.classList.remove('is-dragging');
      if (commit && candidate) {
        if (item.attachment) item.attachment.target = candidate.type ? candidate.id : graph.edges.indexOf(candidate);
        else item[side] = candidate.id;
        changed();
        status('Connection updated.');
      } else {
        status('Reconnection canceled.');
      }
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      render();
      root.focus({ preventScroll: true });
    }
    for (const handle of endpointHandles) {
      handle.onpointerdown = event => {
        if (event.button !== 0 || !selected || selected.type || reconnect) return;
        event.preventDefault();
        root.classList.add('is-dragging');
        reconnect = { id: event.pointerId, item: selected, side: handle.dataset.endpoint,
          pointer: world(event), candidate: undefined };
        handle.setPointerCapture(event.pointerId);
        status('Drag onto a block to reconnect. Drop elsewhere to cancel.');
        render();
      };
      handle.onpointermove = event => {
        if (reconnect?.id !== event.pointerId) return;
        reconnect.pointer = world(event);
        reconnect.candidate = findReconnectTarget(reconnect.pointer);
        render();
      };
      handle.onpointerup = event => {
        if (reconnect?.id !== event.pointerId) return;
        reconnect.pointer = world(event);
        reconnect.candidate = findReconnectTarget(reconnect.pointer);
        finishReconnect(true);
      };
      handle.onpointercancel = event => {
        if (reconnect?.id === event.pointerId) finishReconnect(false);
      };
      handle.onlostpointercapture = event => {
        if (reconnect?.id === event.pointerId) finishReconnect(false);
      };
    }
    bendHandle.onpointerdown = event => {
      if (event.button !== 0 || !selected?.bend || bendDrag) return;
      bendHandle.focus({ preventScroll: true });
      bendDrag = { id: event.pointerId, edge: selected, start: selected.bend, pointer: world(event) };
      bendHandle.setPointerCapture(event.pointerId);
      bendHandle.style.cursor = 'grabbing';
      root.classList.add('is-dragging');
      positionBendControls();
    };
    bendHandle.onpointermove = event => {
      if (bendDrag?.id !== event.pointerId) return;
      const pointer = world(event);
      bendDrag.edge.bend = bendDrag.start.map((value, i) => coordinate(value + pointer[i] - bendDrag.pointer[i]));
      render();
    };
    bendHandle.onlostpointercapture = event => {
      if (bendDrag?.id !== event.pointerId) return;
      bendDrag = undefined;
      bendHandle.style.cursor = '';
      root.classList.remove('is-dragging');
      changed();
      render();
    };
    bendHandle.onpointercancel = event => {
      if (bendDrag?.id !== event.pointerId) return;
      if (bendDrag.original) bendDrag.edge.bend = bendDrag.original;
      else if (bendDrag.created) delete bendDrag.edge.bend;
      else bendDrag.edge.bend = bendDrag.start;
      bendDrag = undefined;
      bendHandle.style.cursor = '';
      render();
    };
    bendHandle.onkeydown = event => {
      const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (!Object.hasOwn(directions, event.key) || !selected?.bend) return;
      event.preventDefault();
      const direction = directions[event.key];
      selected.bend = selected.bend.map((value, i) => coordinate(value + direction[i] * (snap.checked ? gridSize : 4)));
      changed();
      render();
    };
    bendButton.onclick = () => {
      if (!selected || selected.type) return;
      chooseShape(undefined);
      origin = undefined;
      connect.setAttribute('aria-pressed', 'false');
      bending = selected;
      svg.style.cursor = 'crosshair';
      root.focus({ preventScroll: true });
      positionBendControls();
      status('Click or tap the canvas to place the bend.');
    };
    resetBend.onclick = () => {
      delete selected.bend;
      root.focus({ preventScroll: true });
      chooseShape(undefined);
      select(selected);
      changed();
      render(selected);
    };
    const send = get('[data-send]');
    send.hidden = typeof onSend !== 'function';
    send.disabled = typeof onSend !== 'function';
    send.onclick = async () => {
      try {
        editing?.field.blur();
        const item = selected?.attachment ?? selected;
        const selection = item?.type ? { id: item.id, type: item.type, label: item.label }
          : selected ? { edge: graph.edges.indexOf(selected), from: selected.from, to: selected.to, label: selected.label } : null;
        await onSend({ project: getProject(), selection });
        status('Sent to chat.');
      } catch (error) { status(error.message || 'Could not send to chat.'); }
    };
    const file = get('input[type=file]');
    get('[data-backup]').onclick = () => download(new Blob([JSON.stringify(getProject(), null, 2)],
      { type: 'application/json' }), 'json');
    get('[data-open]').onclick = () => file.click();
    file.onchange = async () => {
      const selectedFile = file.files[0];
      file.value = '';
      if (!selectedFile) return;
      try {
        setProject(JSON.parse(await selectedFile.text()));
        status('Project opened.');
      } catch (error) { status(error.message); }
    };
    const coordinate = value => snap.checked ? Math.round(value / gridSize) * gridSize : value;
    let statusText = '';
    const status = value => { statusText = value; get('.status').textContent = value; };
    const noteMeasure = document.createElement('canvas').getContext('2d');
    noteMeasure.font = '15px system-ui';
    const words = new Intl.Segmenter(undefined, { granularity: 'word' });
    const graphemes = new Intl.Segmenter();
    const noteLayouts = new Map();
    function noteLayout(label) {
      if (noteLayouts.has(label)) return noteLayouts.get(label);
      const lines = [];
      const maxWidth = 300;
      for (const paragraph of label.split('\n')) {
        let line = '';
        for (const { segment } of words.segment(paragraph)) {
          if (noteMeasure.measureText(line + segment).width <= maxWidth) {
            line += segment;
            continue;
          }
          if (line.trim()) lines.push(line.trimEnd());
          line = '';
          for (const { segment: char } of graphemes.segment(segment.trimStart())) {
            if (noteMeasure.measureText(line + char).width > maxWidth) {
              lines.push(line);
              line = '';
            }
            line += char;
          }
        }
        lines.push(line.trimEnd());
      }
      const layout = { lines, radius: Math.max(66, ...lines.map(line => noteMeasure.measureText(line).width / 2 + 20)) };
      if (noteLayouts.size >= 128) noteLayouts.clear();
      noteLayouts.set(label, layout);
      return layout;
    }
    const radius = node => node.type === 'note' ? noteLayout(node.label).radius
      : Math.max(66, ...node.label.split('\n').map(line => line.length * 5 + 25));
    const height = node => (node.type === 'decision' ? 39 : 25) +
      ((node.type === 'note' ? noteLayout(node.label).lines : node.label.split('\n')).length - 1) * 11;
    function arrangeGraph(next) {
      const layout = new dagre.graphlib.Graph({ multigraph: true });
      layout.setGraph({ rankdir: 'TB', nodesep: 56, ranksep: 60, marginx: 24, marginy: 24 });
      const blocks = next.nodes.filter(node => node.type !== 'note');
      for (const node of blocks) layout.setNode(node.id, { width: radius(node) * 2, height: height(node) * 2 });
      next.edges.forEach((edge, index) => {
        layout.setEdge(edge.from, edge.to, { width: edge.label ? edge.label.length * 7 + 12 : 0,
          height: edge.label ? 18 : 0 }, String(index));
      });
      if (blocks.length) dagre.layout(layout);
      const byId = new Map(blocks.map(node => [node.id, node]));
      for (const node of blocks) {
        const position = layout.node(node.id);
        node.x = position.x;
        node.y = position.y;
      }
      const left = blocks.reduce((boundary, node) => Math.min(boundary, node.x - radius(node)), 24);
      const notes = next.nodes.filter(node => node.type === 'note').map(note => {
        const target = typeof note.target === 'string' ? byId.get(note.target) : next.edges[note.target];
        const y = target?.y ?? (target ? (byId.get(target.from).y + byId.get(target.to).y) / 2 : 24);
        return { note, y };
      });
      notes.sort((a, b) => a.y - b.y);
      let bottom = -Infinity;
      for (const { note, y } of notes) {
        note.x = blocks.length ? left - 48 - radius(note) : 300;
        note.y = Math.max(y, bottom + height(note));
        bottom = note.y + height(note) + 24;
      }
    }
    function autoLayout(options = {}) {
      if (!dagre) throw new Error('Auto layout requires Dagre.');
      if (!graph.nodes.length) return;
      editing?.field.blur();
      const next = JSON.parse(snapshot());
      for (const edge of next.edges) delete edge.bend;
      arrangeGraph(next);
      replaceGraph(next, { message: 'Diagram laid out.', ...options });
      fit();
    }
    function labelText(attrs, value) {
      const label = element('text', attrs);
      const lines = value.split('\n');
      lines.forEach((line, index) => label.append(element('tspan', {
        x: attrs.x ?? 0, y: (attrs.y ?? 0) + (index - (lines.length - 1) / 2) * 18, dy: '.35em'
      }, line)));
      return label;
    }
    const point = (node, dx, dy) => {
      const w = radius(node), h = height(node);
      const scale = node.type === 'decision'
        ? Math.abs(dx / w) + Math.abs(dy / h)
        : Math.max(Math.abs(dx / w), Math.abs(dy / h));
      return scale ? [node.x + dx / scale, node.y + dy / scale] : [node.x + w, node.y];
    };
    function select(item) {
      selected = item;
      remove.disabled = !item;
      onSelection?.(item?.type ? { id: item.id, type: item.type } : null);
      publishPresence();
    }
    function render(focus, includeDrafts = true, colors = readPalette()) {
      palette = colors;
      renderPeerActivities();
      svg.replaceChildren();
      const defs = element('defs', {});
      for (const [id, color] of [['arrow', palette.stroke], ['active', palette.accent]]) {
        const marker = element('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto' });
        marker.append(element('path', { d: 'M0 0 L10 5 L0 10Z', fill: color }));
        defs.append(marker);
      }
      svg.append(defs);
      const conversationBadges = [];
      const drafts = includeDrafts ? remoteDrafts : [];
      const nodeDrafts = new Map(drafts.filter(draft => draft.position).map(draft => [draft.id, draft]));
      const edgeDrafts = new Map(drafts.filter(draft => draft.type === 'edge').map(draft => [draft.index, draft]));
      const byId = new Map(graph.nodes.map(node => {
        const draft = nodeDrafts.get(node.id);
        return [node.id, draft && draft.type === node.type && editing?.item !== node && drag?.node !== node
          ? { ...node, x: draft.position[0], y: draft.position[1], label: draft.text } : node];
      }));
      const edgeKeys = new Set(graph.edges.map(({ from, to }) => from + '\0' + to));
      for (const [edgeIndex, edge] of graph.edges.entries()) {
        const a = byId.get(edge.from), b = byId.get(edge.to);
        let start, end, d, x, y;
        if (edge.bend) {
          const [bx, by] = edge.bend;
          start = point(a, bx - a.x, by - a.y);
          end = point(b, bx - b.x, by - b.y);
          d = 'M' + start + ' L' + edge.bend + ' L' + end;
          x = bx + 10;
          y = by - 10;
        } else if (b.y <= a.y && Math.abs(a.x - b.x) < 40) {
          const lane = Math.max(a.x + radius(a), b.x + radius(b)) + 52;
          start = [a.x + radius(a), a.y];
          end = [b.x + radius(b), b.y + (a === b ? 16 : 0)];
          if (a === b) {
            start = point(a, 1, -.35);
            end = point(b, 1, .35);
          }
          d = 'M' + start + ' C' + [lane + 32, start[1], lane + 32, end[1], ...end].join(' ');
          x = lane + 14;
          y = (start[1] + end[1]) / 2 - 9;
        } else {
          start = point(a, b.x - a.x, b.y - a.y);
          end = point(b, a.x - b.x, a.y - b.y);
          const dx = b.x - a.x, dy = b.y - a.y;
          const length = Math.hypot(dx, dy);
          const offset = edgeKeys.has(edge.to + '\0' + edge.from) ? 55 : 0;
          const mx = (start[0] + end[0]) / 2;
          const my = (start[1] + end[1]) / 2;
          const ox = -dy / length * offset, oy = dx / length * offset;
          d = 'M' + start + ' Q' + [mx + ox, my + oy, ...end].join(' ');
          x = mx + (offset ? ox * .7 : 17);
          y = my + oy * .7;
          if (!offset && Math.abs(dy) < 12) { x = mx; y -= 9; }
        }
        edge.labelX = x;
        edge.labelY = y;
        if (reconnect?.item === edge) {
          if (reconnect.side === 'from') start = reconnect.pointer;
          else end = reconnect.pointer;
          d = edge.bend ? 'M' + start + ' L' + edge.bend + ' L' + end : 'M' + start + ' L' + end;
          x = (start[0] + end[0]) / 2;
          y = (start[1] + end[1]) / 2 - 10;
        }
        const active = selected === edge || reconnect?.candidate === edge;
        const group = itemGroup(edge, 'Arrow from ' + a.label + ' to ' + b.label);
        const draft = edgeDrafts.get(edgeIndex);
        const text = draft?.id === edge.from && draft.to === edge.to && editing?.item !== edge ? draft.text : edge.label;
        const visibility = editing?.item === edge ? 'hidden' : 'visible';
        const label = labelText({ x, y, 'text-anchor': 'middle', 'font-size': 13, 'data-edge-label': '',
          visibility, stroke: dockLayout ? 'none' : palette.canvas, 'stroke-width': 5,
          'paint-order': 'stroke' }, text);
        group.append(element('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 22 }),
          element('path', { d, fill: 'none', stroke: active ? palette.accent : palette.stroke, 'stroke-width': 2,
            'marker-end': active ? 'url(#active)' : 'url(#arrow)' }),
          label);
        if (highlighted.has(edge)) {
          group.prepend(element('path', { d, fill: 'none', stroke: palette.accent, 'stroke-width': 8,
            opacity: .25, 'pointer-events': 'none', 'data-update-highlight': '' }));
        }
        svg.append(group);
        connectionGeometry.set(edge, { from: start, to: end, hitPath: group.querySelector('path[stroke="transparent"]') });
        if (dockLayout && text.trim()) {
          const box = label.getBBox();
          group.insertBefore(element('rect', {
            x: box.x - 6, y: box.y - 3, width: box.width + 12, height: box.height + 6,
            rx: 6, fill: palette.edgeLabel, visibility, 'data-edge-badge': ''
          }), label);
        }
        if (focus === edge) group.focus();
      }
      for (const note of graph.nodes.filter(node => node.type === 'note' && node.target !== undefined)) {
        const shown = byId.get(note.id);
        const target = typeof note.target === 'string' ? byId.get(note.target) : graph.edges[note.target];
        if (!target) continue;
        const [x, y] = target.type
          ? point(target, shown.x - target.x, shown.y - target.y) : [target.labelX, target.labelY];
        const [startX, startY] = point(shown, x - shown.x, y - shown.y);
        const attachment = selected?.attachment === note ? selected : { attachment: note };
        const group = element('g', { role: 'button', tabindex: 0,
          'aria-label': 'Attachment for ' + note.label });
        const destination = reconnect?.item === attachment ? reconnect.pointer : [x, y];
        connectionGeometry.set(attachment, { from: [startX, startY], to: destination });
        const coords = { x1: startX, y1: startY, x2: destination[0], y2: destination[1] };
        group.append(
          element('line', { ...coords, stroke: 'transparent', 'stroke-width': 20,
            'pointer-events': connect.getAttribute('aria-pressed') === 'true' ? 'none' : 'stroke' }),
          element('line', { ...coords, stroke: selected === attachment ? palette.accent : palette.stroke,
            'stroke-width': 2, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round', 'pointer-events': 'none' })
        );
        const activate = () => {
          if (pendingShape || bending || connect.getAttribute('aria-pressed') === 'true') return;
          select(attachment);
          render(attachment);
        };
        group.addEventListener('click', activate);
        group.addEventListener('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          activate();
        });
        svg.append(group);
        if (focus === attachment) group.focus({ preventScroll: true });
      }
      for (const node of graph.nodes) {
        let aiBadge;
        const shown = byId.get(node.id);
        const group = itemGroup(node, node.type + ': ' + node.label);
        group.setAttribute('transform', 'translate(' + shown.x + ' ' + shown.y + ')');
        const w = radius(shown), h = height(shown);
        const paint = {
          fill: node.type === 'note' ? noteFill(node.id) : palette[node.type] ?? palette.step,
          stroke: selected === node || origin === node || reconnect?.candidate === node ? palette.accent : palette.stroke,
          'stroke-width': selected === node || origin === node ? 3 : 1.5
        };
        if (highlighted.has(node)) {
          group.append(element('rect', { x: -w - 6, y: -h - 6, width: w * 2 + 12, height: h * 2 + 12,
            rx: 8, fill: 'none', stroke: palette.highlight, 'stroke-width': 3, opacity: .7,
            'pointer-events': 'none', 'data-update-highlight': '' }));
        }
        const custom = Object.hasOwn(extraShapes, node.type) ? extraShapes[node.type] : undefined;
        group.append(custom ? custom.draw({ element, node: { ...node }, width: w * 2, height: h * 2, paint })
          : node.type === 'decision'
          ? element('polygon', { points: '0,' + -h + ' ' + w + ',0 0,' + h + ' ' + -w + ',0', ...paint })
          : element('rect', { x: -w, y: -h, width: 2*w, height: 2*h, rx: node.type === 'terminal' ? h : 4, ...paint,
            ...(node.type === 'note' ? { 'data-note-fill': node.id } : {}) }),
          labelText({ 'text-anchor': 'middle', visibility: editing?.item === node ? 'hidden' : 'visible' },
            node.type === 'note' ? noteLayout(shown.label).lines.join('\n') : shown.label));
        if (node.type === 'note' && Object.hasOwn(aiRequests, node.id)) {
          const request = aiRequests[node.id];
          const result = request.phase === 'result';
          const comments = request.phase === 'comments';
          const waiting = request.phase === 'waiting' || request === 'Waiting for AI';
          const author = result && typeof request.author === 'string' && /^AI \d+$/.test(request.author)
            ? request.author.replace(' ', '') + ' · ' : '';
          const summary = result ? author + request.label : '';
          const count = request.replyCount ? request.replyCount + (request.replyCount === 1 ? ' comment' : ' comments') : '';
          const status = request.phase === 'interrupted' ? 'AI interrupted' : result ? (summary.length > 36 ? summary.slice(0, 35) + '…' : summary)
            : waiting ? 'Queued for AI' : (request.label ?? request) + ' working…';
          const label = comments ? count || 'Comments' : [status, count].filter(Boolean).join(' · ');
          const interactive = Boolean(onAIReply) && (result || request.hasThread);
          const newLabel = request.unread ? ' · New' : '';
          const badgeWidth = (label.length + newLabel.length) * 7 + (interactive ? 46 : 30);
          const description = (summary && count ? summary + ' · ' + count : summary || label) + newLabel;
          // Badges are interface text on the canvas, which is otherwise board content.
          const badge = element('g', { class: interactive ? 'note-ai-mark note-ai-result' : 'note-ai-mark', translate: 'yes',
            transform: `translate(${shown.x + Math.max(-w, w - badgeWidth + 8)} ${shown.y + (result || comments || (noteActionBelow && interactive) ? h + 6 : -h - 13)})`,
            role: interactive ? 'button' : 'img', 'aria-label': interactive ? 'Open note conversation: ' + description : description });
          if (result || interactive) badge.append(element('title', {}, description));
          badge.append(element('rect', { width: badgeWidth, height: 26, rx: 9, fill: palette.surface, stroke: palette.accent }));
          if (!result && !comments) badge.append(element('circle', { class: 'note-ai-spinner', cx: 13, cy: 13, r: 6 }));
          const badgeText = element('text', { x: result || comments ? 10 : 24, y: 17, 'font-size': 12 }, label);
          if (newLabel) badgeText.append(element('tspan', { fill: palette.accent, 'font-weight': 'bold' }, newLabel));
          badge.append(badgeText);
          if (interactive) {
            badge.setAttribute('tabindex', '0');
            badge.setAttribute('data-note-reply', node.id);
            badge.append(element('path', { d: `M${badgeWidth - 16} 9l4 4-4 4`,
              fill: 'none', stroke: palette.accent, 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
            const open = event => {
              event.preventDefault();
              event.stopPropagation();
              onAIReply(node.id, node.label);
            };
            badge.addEventListener('pointerdown', event => event.stopPropagation());
            badge.addEventListener('click', open);
            badge.addEventListener('keydown', event => {
              if (event.key === 'Enter' || event.key === ' ') open(event);
            });
          }
          aiBadge = badge;
        }
        if (connect.getAttribute('aria-pressed') === 'false') {
          group.addEventListener('pointerdown', event => {
            if (event.button !== 0 || pendingShape || bending || !enabled('move')) return;
            event.preventDefault();
            select(node);
            root.classList.add('is-dragging');
            drag = { pointerId: event.pointerId, node, x: node.x, y: node.y, clientX: event.clientX, clientY: event.clientY };
            svg.setPointerCapture(event.pointerId);
            group.focus({ preventScroll: true });
          });
        }
        svg.append(group);
        if (aiBadge) conversationBadges.push(aiBadge);
        if (focus === node) group.focus();
      }
      for (const draft of nodeDrafts.values()) {
        if (byId.has(draft.id)) continue;
        const [x, y] = draft.position;
        const node = { type: draft.type, label: draft.text };
        const w = radius(node), h = height(node);
        const ghost = element('g', { transform: `translate(${x} ${y})`, opacity: .7, 'pointer-events': 'none' });
        const paint = { fill: node.type === 'note' ? palette.note : palette[node.type] ?? palette.step,
          stroke: palette.accent, 'stroke-dasharray': '4 4' };
        ghost.append(node.type === 'decision'
          ? element('polygon', { points: `0,${-h} ${w},0 0,${h} ${-w},0`, ...paint })
          : element('rect', { x: -w, y: -h, width: w * 2, height: h * 2, rx: node.type === 'terminal' ? h : 4, ...paint }),
        labelText({ 'text-anchor': 'middle' }, node.label));
        svg.append(ghost);
      }
      svg.append(...conversationBadges);
      positionBendControls();
      positionNoteAction();
      renderPresence();
    }
    let lastClick;
    function selectLabel(item) {
      const now = performance.now();
      const doubleClick = lastClick?.item === item && now - lastClick.time < 400;
      lastClick = doubleClick ? undefined : { item, time: now };
      render(item);
      if (doubleClick) editLabel(item);
    }
    function itemGroup(item, label) {
      const group = element('g', { role: 'button', tabindex: 0, 'aria-label': label });
      const activate = () => {
        if (pendingShape || bending) return;
        if (connect.getAttribute('aria-pressed') === 'true' && (item.type || origin?.type === 'note')) {
          if (!origin) {
            origin = item;
            status(item.type === 'note' ? 'Choose a block or arrow to attach the note.' : 'Choose the destination shape.');
          } else if (origin.type === 'note' || item.type === 'note') {
            const note = origin.type === 'note' ? origin : item;
            const target = note === origin ? item : origin;
            if (target.type === 'note') return;
            note.target = target.type ? target.id : graph.edges.indexOf(target);
            item = note;
            connect.setAttribute('aria-pressed', 'false');
            origin = undefined;
            changed();
            status('Note attached.');
          } else {
            item = { from: origin.id, to: item.id, label: '' };
            graph.edges.push(item);
            connect.setAttribute('aria-pressed', 'false');
            origin = undefined;
            changed();
            status('Arrow added. Double-click to edit its label.');
          }
        }
        select(item);
        if (origin) render(item);
        else selectLabel(item);
      };
      group.addEventListener('click', activate);
      group.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (connect.getAttribute('aria-pressed') === 'false') editLabel(item);
          else activate();
        }
      });
      return group;
    }
    const touches = new Map();
    const pinched = new Set();
    let pinch;
    function touchGeometry() {
      const [a, b] = touches.values();
      return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2,
        distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
    }
    svg.addEventListener('pointerdown', event => {
      if (!bending || event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const edge = bending;
      const original = edge.bend;
      edge.bend = world(event).map(coordinate);
      chooseShape(undefined);
      select(edge);
      render();
      bendHandle.onpointerdown(event);
      bendDrag.original = original;
      bendDrag.created = !original;
      status('Drag to position the bend, then release to save.');
    }, true);
    svg.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || !enabled('zoom')) return;
      pinched.delete(event.pointerId);
      touches.set(event.pointerId, event);
      if (touches.size < 2) return;
      event.stopPropagation();
      if (drag?.moved) changed();
      drag = pan = undefined;
      root.classList.remove('is-dragging');
      for (const id of touches.keys()) {
        pinched.add(id);
        svg.setPointerCapture(id);
      }
      const geometry = touchGeometry();
      pinch = { ...geometry, anchor: world(geometry), zoom };
      render();
    }, true);
    function endTouch(event) {
      if (!touches.delete(event.pointerId)) return;
      pinch = undefined;
      if (touches.size >= 2) {
        const geometry = touchGeometry();
        pinch = { ...geometry, anchor: world(geometry), zoom };
      }
    }
    svg.addEventListener('pointerup', endTouch);
    svg.addEventListener('pointercancel', endTouch);
    svg.addEventListener('click', event => {
      if (pinched.has(event.pointerId)) event.stopImmediatePropagation();
    }, true);
    svg.addEventListener('wheel', event => {
      if (!enabled('zoom')) return;
      event.preventDefault();
      if (drag || pan || bendDrag || reconnect) return;
      const [x, y] = world(event);
      const oldZoom = zoom;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      zoom = Math.min(5, Math.max(.05, zoom * Math.exp(-delta * .002)));
      cameraX = x - (x - cameraX) * oldZoom / zoom;
      cameraY = y - (y - cameraY) * oldZoom / zoom;
      updateCamera();
    }, { passive: false });
    svg.addEventListener('pointermove', event => {
      if (touches.has(event.pointerId)) touches.set(event.pointerId, event);
      if (pinch && touches.has(event.pointerId)) {
        const geometry = touchGeometry();
        const bounds = svg.getBoundingClientRect();
        zoom = Math.min(5, Math.max(.05, pinch.zoom * geometry.distance / pinch.distance));
        cameraX = pinch.anchor[0] - (geometry.clientX - bounds.left) / zoom;
        cameraY = pinch.anchor[1] - (geometry.clientY - bounds.top) / zoom;
        updateCamera();
        return;
      }
      const gesture = drag || pan;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const dx = (event.clientX - gesture.clientX) / zoom;
      const dy = (event.clientY - gesture.clientY) / zoom;
      if (!gesture.moved && Math.hypot(dx, dy) * zoom < 4) return;
      gesture.moved = true;
      if (drag) {
        drag.node.x = coordinate(drag.x + dx);
        drag.node.y = coordinate(drag.y + dy);
        render();
        publishPresence();
      } else {
        cameraX = pan.x - dx;
        cameraY = pan.y - dy;
        updateCamera();
      }
    });
    svg.addEventListener('lostpointercapture', event => {
      root.classList.remove('is-dragging');
      if (pinched.has(event.pointerId)) return;
      const completed = drag;
      drag = pan = undefined;
      publishPresence();
      if (!completed) { render(); return; }
      if (completed.moved) {
        changed();
        render(completed.node);
      } else {
        selectLabel(completed.node);
      }
    });
    for (const [type, shape] of Object.entries(extraShapes)) {
      const button = document.createElement('button');
      button.dataset.shape = type;
      button.textContent = shape.label ?? type;
      connect.before(button);
    }
    const shapeButtons = [...shadow.querySelectorAll('[data-shape]')];
    for (const button of shapeButtons) button.hidden = !enabled('create') || Boolean(tools && !tools.includes(button.dataset.shape)) ||
      (button.dataset.shape === 'note' && !enabled('notes'));
    function chooseShape(button) {
      if (laserActive) stopLaser();
      bending = undefined;
      pendingShape = button;
      for (const candidate of shapeButtons) {
        candidate.setAttribute('aria-pressed', String(candidate === button));
      }
      svg.style.cursor = button ? 'crosshair' : '';
    }
    function addShape(button, x, y) {
      const type = button.dataset.shape;
      let id;
      do { id = 'N' + serial++; } while (usedNodeIds.has(id) || graph.nodes.some(node => node.id === id));
      const node = { id, type, label: type === 'terminal' ? 'Start' : type === 'step' ? 'Step' : type === 'decision' ? 'Decision' : type === 'note' ? 'Note' : extraShapes[type].label ?? type, x, y };
      node.x = coordinate(node.x);
      node.y = coordinate(node.y);
      graph.nodes.push(node);
      chooseShape(undefined);
      select(node);
      render(node);
      changed();
      editLabel(node);
      status('Shape added. Type its label or choose another tool.');
    }
    chooseShape(undefined);
    laserButton.onclick = () => {
      const active = !laserActive;
      chooseShape(undefined);
      origin = undefined;
      connect.setAttribute('aria-pressed', 'false');
      select(undefined);
      laserActive = active;
      laserButton.setAttribute('aria-pressed', String(active));
      svg.classList.toggle('is-laser', active);
      status(active ? 'Drag on the canvas to point with the laser.' : '');
      render();
      publishPresence();
    };
    for (const button of shapeButtons) {
      button.onclick = event => {
        if (event.detail === 0) {
          addShape(button, 300, Math.max(65, ...graph.nodes.map(node => node.y + 115)));
          return;
        }
        const next = pendingShape === button ? undefined : button;
        origin = undefined;
        connect.setAttribute('aria-pressed', 'false');
        chooseShape(next);
        status(next ? 'Click an empty spot to place the shape.' : 'Placement canceled.');
        render();
        publishPresence();
      };
    }
    svg.addEventListener('click', event => {
      if (!pendingShape || event.target !== svg) return;
      addShape(pendingShape, ...world(event));
    });
    root.tabIndex = 0;
    svg.addEventListener('pointerdown', event => {
      if (event.target !== svg || event.button !== 0) return;
      root.focus({ preventScroll: true });
      if (pendingShape || bending || drag || pan) return;
      if (selected && connect.getAttribute('aria-pressed') === 'false') {
        select(undefined);
        render();
      }
      if (!enabled('pan')) return;
      root.classList.add('is-dragging');
      pan = { pointerId: event.pointerId, x: cameraX, y: cameraY, clientX: event.clientX, clientY: event.clientY };
      svg.setPointerCapture(event.pointerId);
    });
    function replay(from, to, message) {
      if (!historyEnabled || !from.length || drag || pan || bendDrag || reconnect) return;
      clearUpdate();
      to.push(current);
      graph = JSON.parse(from.pop());
      chooseShape(undefined);
      origin = undefined;
      connect.setAttribute('aria-pressed', 'false');
      select(undefined);
      changed(false);
      render();
      root.focus({ preventScroll: true });
      status(message);
    }
    const undo = () => replay(undoStack, redoStack, 'Edit undone.');
    const redo = () => replay(redoStack, undoStack, 'Edit redone.');
    undoButton.onclick = undo;
    redoButton.onclick = redo;
    root.addEventListener('keydown', event => {
      if (!enabled('shortcuts')) return;
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey ||
          event.composedPath().some(target => target.matches?.('input, textarea, select, [contenteditable]'))) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key !== 'z' && key !== 'y') return;
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redo();
        else undo();
        return;
      }
      if (event.shiftKey) return;
      const commands = { '1': shapeButtons[0], '2': shapeButtons[1],
        '3': shapeButtons[2], '4': connect, '5': get('[data-shape="note"]'), '6': laserButton, Backspace: remove };
      const command = commands[event.key];
      if (!Object.hasOwn(commands, event.key)) return;
      event.preventDefault();
      if (command.disabled || command.hidden) return;
      command.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    });
    function cancelTool(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      if (reconnect) finishReconnect(false);
      chooseShape(undefined);
      origin = undefined;
      connect.setAttribute('aria-pressed', 'false');
      status('Tool canceled.');
      render();
      publishPresence();
      root.focus({ preventScroll: true });
    }
    root.addEventListener('keydown', cancelTool);
    connect.onclick = () => {
      chooseShape(undefined);
      const enabled = connect.getAttribute('aria-pressed') === 'false';
      connect.setAttribute('aria-pressed', String(enabled));
      origin = undefined;
      status(enabled ? 'Choose the source shape.' : 'Connect mode off.');
      render();
      publishPresence();
    };
    remove.onclick = () => {
      if (!selected) return;
      if (selected.attachment) {
        delete selected.attachment.target;
        select(undefined);
        changed();
        render();
        root.focus({ preventScroll: true });
        status('Note detached.');
        return;
      }
      const oldEdges = graph.edges;
      chooseShape(undefined);
      graph.nodes = graph.nodes.filter(node => node !== selected);
      graph.edges = graph.edges.filter(edge => edge !== selected && edge.from !== selected.id && edge.to !== selected.id);
      for (const note of graph.nodes) {
        if (Number.isInteger(note.target)) {
          const index = graph.edges.indexOf(oldEdges[note.target]);
          note.target = index < 0 ? undefined : index;
        } else if (note.target === selected.id) {
          delete note.target;
        }
      }
      if (origin === selected) origin = undefined;
      select(undefined);
      render();
      changed();
      status('Selection deleted.');
    };
    function setMermaid(value, options = {}) {
      const next = parseSource(value);
      const layoutLine = value.split(/\r?\n/).map(line => line.trim()).find(line => line.startsWith(layoutPrefix));
      const layout = layoutLine ? JSON.parse(layoutLine.slice(layoutPrefix.length)) : {};
      if (!layout || typeof layout !== 'object' || Array.isArray(layout)) throw new Error('Invalid canvas layout.');
      const previous = new Map(graph.nodes.map(node => [node.id, node]));
      let nextY = Math.max(-50, ...graph.nodes.map(node => node.y)) + 115;
      for (const node of next.nodes) {
        const existing = previous.get(node.id);
        if (Object.hasOwn(layout, node.id)) {
          const position = layout[node.id];
          if (!Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite)) {
            throw new Error('Invalid position for ' + node.id);
          }
          [node.x, node.y] = position;
        } else if (existing) {
          node.x = existing.x;
          node.y = existing.y;
        } else if (graph.nodes.length) {
          node.y = nextY;
          nextY += 115;
        }
      }
      const hasPositions = next.nodes.some(node => Object.hasOwn(layout, node.id) || previous.has(node.id));
      if (dagre && next.nodes.length && !hasPositions) arrangeGraph(next);
      replaceGraph(next, options);
      if (dagre && next.nodes.length && !hasPositions) fit();
    }
    function getProject() {
      return { version: 1, source: sourceText(), positions: boardPositions() };
    }
    function setProject(project, options = {}) {
      if (project?.version !== 1 || typeof project.source !== 'string' || !project.positions) {
        throw new Error('Invalid Mini Flow project.');
      }
      const next = parseSource(project.source);
      for (const node of next.nodes) {
        const pair = project.positions[node.id];
        if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isFinite)) {
          throw new Error('Invalid position for ' + node.id);
        }
        [node.x, node.y] = pair;
      }
      replaceGraph(next, options);
      if (!options.preserveView) fit();
    }
    function replaceGraph(next, options = {}) {
      if (reconnect) finishReconnect(false);
      editing?.field.blur();
      clearUpdate();
      const previousNodes = new Map(graph.nodes.map(node => [node.id, node]));
      const previousEdges = new Map();
      for (const edge of graph.edges) {
        const key = JSON.stringify([edge.from, edge.to]);
        if (!previousEdges.has(key)) previousEdges.set(key, []);
        previousEdges.get(key).push(edge);
      }
      let added = 0, updated = 0;
      const moved = new Set();
      for (const node of next.nodes) {
        const previous = previousNodes.get(node.id);
        if (!previous) { highlighted.add(node); added++; }
        else if (['type', 'label', 'x', 'y', 'target'].some(key => previous[key] !== node[key])) {
          highlighted.add(node);
          updated++;
          if (previous.x !== node.x || previous.y !== node.y) moved.add(node.id);
        }
      }
      const nodeIds = new Set(next.nodes.map(node => node.id));
      let removed = graph.nodes.filter(node => !nodeIds.has(node.id)).length;
      for (const edge of next.edges) {
        const previous = previousEdges.get(JSON.stringify([edge.from, edge.to]))?.shift();
        if (!previous) { highlighted.add(edge); added++; }
        else if (previous.label !== edge.label || JSON.stringify(previous.bend) !== JSON.stringify(edge.bend) ||
            moved.has(edge.from) || moved.has(edge.to)) {
          highlighted.add(edge);
          updated++;
        }
      }
      for (const remaining of previousEdges.values()) removed += remaining.length;
      const wasEmpty = !graph.nodes.length;
      graph = next;
      if (!laserActive || !options.preserveView) chooseShape(undefined);
      origin = undefined;
      connect.setAttribute('aria-pressed', 'false');
      select(undefined);
      changed();
      render();
      if (wasEmpty && graph.nodes.length) fit();
      root.focus({ preventScroll: true });
      const total = added + updated + removed;
      if (total && options.highlight !== false && enabled('updateFeedback')) {
        const counts = [[added, 'added'], [updated, 'updated'], [removed, 'removed']]
          .filter(([count]) => count).map(([count, label]) => count + ' ' + label).join(', ');
        updateMessage = typeof options.message === 'string' && options.message.trim()
          ? options.message : 'Diagram updated. ' + counts + '.';
        status(updateMessage);
        updateTimer = setTimeout(() => {
          clearUpdate();
          render();
        }, 3000);
      } else {
        highlighted.clear();
        render();
      }
    }
    get('[data-import]').onclick = () => {
      try {
        setMermaid(area.value, { highlight: false });
        syncSource(true);
        status('Mermaid source applied.');
      } catch (error) { status(error.message); }
    };
    layoutButton.onclick = () => {
      try { autoLayout(); } catch (error) { status(error.message); }
    };
    discardSource.onclick = () => {
      syncSource(true);
      area.focus();
      status('Source edits discarded.');
    };
    function exportSvg() {
      // Exports always use the light palette, whatever theme the editor shows.
      render(undefined, false, exportPalette());
      const copy = svg.cloneNode(true);
      for (const highlight of copy.querySelectorAll('[data-update-highlight]')) highlight.remove();
      for (const badge of copy.querySelectorAll('.note-ai-mark')) badge.remove();
      const box = svg.getBBox();
      for (const shape of copy.querySelectorAll('[data-note-fill]')) {
        shape.setAttribute('fill', palette.note);
      }
      const width = Math.ceil(box.width + 48), height = Math.ceil(box.height + 48);
      copy.setAttribute('width', width);
      copy.setAttribute('height', height);
      copy.setAttribute('viewBox', [box.x - 24, box.y - 24, width, height].join(' '));
      copy.setAttribute('font-family', 'system-ui, sans-serif');
      copy.setAttribute('font-size', '15');
      if (dockLayout) copy.setAttribute('font-weight', '650');
      copy.setAttribute('fill', palette.text);
      for (const label of copy.querySelectorAll('text, [data-edge-badge]')) label.removeAttribute('visibility');
      for (const group of copy.querySelectorAll('[role="button"]')) {
        group.removeAttribute('tabindex');
        group.removeAttribute('role');
      }
      for (const shape of Array.from(copy.querySelectorAll('[stroke]')).filter(shape => shape.getAttribute('stroke') === palette.accent)) {
        shape.setAttribute('stroke', palette.stroke);
        shape.setAttribute('stroke-width', shape.localName === 'line' || shape.hasAttribute('marker-end') ? '2' : '1.5');
        if (shape.hasAttribute('marker-end')) shape.setAttribute('marker-end', 'url(#arrow)');
      }
      copy.prepend(element('rect', { x: box.x - 24, y: box.y - 24, width, height, fill: palette.canvas }));
      render();
      return new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' });
    }
    function download(blob, extension) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'flowchart.' + extension;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    async function exportPng() {
      const url = URL.createObjectURL(exportSvg());
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0);
        const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!png) throw new Error('Could not encode PNG.');
        return png;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    function exportMarkdown() {
      const source = sourceWithLayout();
      const runs = source.match(/`+/g) || [];
      const fence = '`'.repeat(Math.max(2, ...runs.map(run => run.length)) + 1);
      return fence + 'mermaid\n' + source + '\n' + fence + '\n';
    }
    for (const button of shadow.querySelectorAll('[data-download]')) {
      button.onclick = async () => {
        const format = button.dataset.download;
        try {
          const blob = format === 'png' ? await exportPng() : format === 'svg' ? exportSvg()
            : new Blob([exportMarkdown()], { type: 'text/markdown;charset=utf-8' });
          download(blob, format);
          status('Download requested.');
        } catch (error) {
          status('Export failed: ' + error.message);
        }
      };
    }
    for (const button of shadow.querySelectorAll('[data-copy]')) {
      button.onclick = async () => {
        const format = button.dataset.copy;
        try {
          if (format === 'png') {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportPng() })]);
          } else {
            const value = format === 'mermaid' ? sourceWithLayout()
              : format === 'svg' ? await exportSvg().text() : exportMarkdown();
            try {
              await navigator.clipboard.writeText(value);
            } catch {
              const field = document.createElement('textarea');
              field.value = value;
              field.style.cssText = 'position:fixed;left:-9999px';
              shadow.append(field);
              field.select();
              try {
                if (!document.execCommand('copy')) throw new Error('Clipboard unavailable.');
              } finally {
                field.remove();
                button.focus();
              }
            }
          }
          status('Copied to clipboard.');
        } catch {
          status(format === 'png' ? 'PNG clipboard unavailable. Use Download PNG.' : 'Could not copy to clipboard.');
        }
      };
    }
    const headerActions = get('.header-actions');
    if (header) {
      header.append(headerActions);
      headerActions.addEventListener('keydown', cancelTool);
    }
    if (dagre && graph.nodes.length && !graph.nodes.some(node => Object.hasOwn(positions, node.id))) {
      arrangeGraph(graph);
      current = snapshot();
    }
    host.append(root);
    const colorScheme = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    const refreshTheme = () => render();
    colorScheme?.addEventListener?.('change', refreshTheme);
    if (dockLayout) frame.style.setProperty('--dock-height', toolbar.offsetHeight + 'px');
    syncSource();
    status(globalThis.matchMedia?.('(pointer: coarse)').matches
      ? 'Pinch to zoom · Drag empty space to pan · Double-tap to edit a label'
      : 'Scroll to zoom · Drag empty space to pan · Double-click a shape or arrow to edit its label');
    render();
    fit();
    return { getMermaid: sourceText, setMermaid, getProject, setProject, setPeerPresence, setNoteColors, setNoteAction, setAIRequests, setHistoryEnabled, isInteracting: () => Boolean(drag || bendDrag || reconnect || editing), undo, redo, fit, autoLayout, refreshTheme, exportSvg, exportPng, exportMarkdown, destroy: () => { colorScheme?.removeEventListener?.('change', refreshTheme); clearTimeout(pressTimer); clearTimeout(updateTimer); clearTimeout(laserTimer); observer.disconnect(); headerActions.remove(); root.remove(); } };
  }

  globalThis.MiniFlow = { mount, parse, stringify };
})();

