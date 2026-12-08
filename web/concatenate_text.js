import { app } from "../../scripts/app.js";

const rowName = /^text_[1-9][0-9]*$/;
const rowHeight = 24;
const textInputStyle = "box-sizing:border-box;width:100%;height:100%;resize:none;scrollbar-width:none;padding:2px 5px;font:inherit;line-height:16px;background:var(--comfy-input-bg,#222);color:inherit;border:1px solid var(--border-color,#555);border-radius:6px";

function addSeparatorWidget(node, name, [, options]) {
  const line = document.createElement("label");
  line.className = "shank-concatenate-separator";
  line.style.cssText = `display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px;align-items:center;box-sizing:border-box;height:${rowHeight}px;padding:0 5px 0 20px;color:var(--input-text,#ddd);font:12px sans-serif`;
  const caption = document.createElement("span");
  caption.textContent = "separator";
  const editor = document.createElement("textarea");
  editor.rows = 1;
  editor.wrap = "off";
  editor.style.cssText = textInputStyle;
  editor.value = options.default;
  editor.onchange = () => node.graph?.afterChange?.(node);
  line.append(caption, editor);
  const widget = node.addDOMWidget(name, "custom", line, {
    margin: 0,
    getValue: () => editor.value,
    setValue: value => { editor.value = value ?? options.default; },
    getMinHeight: () => rowHeight,
    getMaxHeight: () => rowHeight,
  });
  widget.computeSize = width => [width, rowHeight];
  return { widget };
}

function button(label, title, onClick) {
  const item = document.createElement("button");
  item.type = "button";
  item.textContent = label;
  item.title = title;
  item.setAttribute("aria-label", title);
  item.style.cssText = "background:var(--comfy-input-bg,#222);color:inherit;border:1px solid var(--border-color,#555);border-radius:8px;cursor:pointer";
  item.onclick = onClick;
  return item;
}

function addRowsWidget(node, name, [, options]) {
  let rows = [];
  let dragKey = null;
  let dropAfter = false;
  const editors = new Map();

  function refreshConnections() {
    node.inputs.forEach((input, index) => {
      const entry = editors.get(input.name);
      if (!entry) return;
      const { editor, caption, toggle, row } = entry;
      const linked = input.link != null;
      const source = linked && node.graph ? node.getInputNode(index) : null;
      const sourceTitle = linked ? (source?.getTitle?.() || source?.title || "Đang dùng cổng STRING") : "";
      if (editor.value !== row[1]) editor.value = row[1];
      editor.hidden = linked;
      caption.hidden = !linked;
      if (caption.textContent !== sourceTitle) caption.textContent = sourceTitle;
      caption.title = sourceTitle;
      const enabled = row[2];
      toggle.setAttribute("aria-checked", String(enabled));
      toggle.textContent = enabled ? "●" : "○";
      toggle.style.color = enabled ? "#a7db74" : "var(--descrip-text,#888)";
      editor.style.opacity = caption.style.opacity = enabled ? "1" : "0.55";
    });
  }

  function fitNode(shrink = false) {
    const [width, height] = node.computeSize();
    const [currentWidth, currentHeight] = node.size;
    const nextWidth = Math.max(currentWidth, width);
    const nextHeight = shrink ? height : Math.max(currentHeight, height);
    if (nextWidth !== currentWidth || nextHeight !== currentHeight) {
      node.setSize([nextWidth, nextHeight]);
    }
  }

  function editRows(change) {
    node.graph?.beforeChange?.(node);
    change();
    syncRows();
    fitNode(true);
    node.graph?.afterChange?.(node);
    node.setDirtyCanvas(true, true);
  }

  function findLink(id) {
    if (id && typeof id === "object") return id;
    const links = node.graph?.links;
    if (!links || id == null) return null;
    if (typeof links.get === "function") return links.get(id) ?? links.get(String(id));
    return links[id] ?? links[String(id)];
  }

  function orderInputs() {
    const order = rows.map(([key]) => key);
    const byName = new Map(node.inputs.map(input => [input.name, input]));
    const rowInputs = order.map(key => byName.get(key));
    if (rowInputs.some(input => !input)) return;

    const next = node.inputs.slice();
    const slots = [];
    next.forEach((input, index) => {
      if (rowName.test(input.name)) slots.push(index);
    });
    if (slots.length !== rowInputs.length) return;
    slots.forEach((slot, index) => { next[slot] = rowInputs[index]; });
    if (next.every((input, index) => input === node.inputs[index])) return;

    const links = new Map();
    if (node.graph) node.inputs.forEach((input, index) => {
      const link = typeof node.getInputLink === "function"
        ? node.getInputLink(index)
        : findLink(input.link);
      if (link) links.set(input, link);
    });

    if (node.graph && links.size) {
      const assigned = [];
      next.forEach((input, slot) => {
        const link = links.get(input);
        if (link) assigned.push({ link, slot });
      });

      // Move each link to a unique temporary slot first. This avoids transient
      // "occupied target" conflicts when reordering inputs swaps linked slots.
      const base = 1000000;
      assigned.forEach(({ link }, index) => {
        try {
          link.target_slot = base + index;
        } catch (error) {
          console.error("Không thể tạm chuyển liên kết khi sắp xếp dòng", error);
        }
      });
      assigned.forEach(({ link, slot }) => {
        try {
          link.target_slot = slot;
        } catch (error) {
          console.error("Không thể cập nhật cổng khi sắp xếp dòng", error);
        }
      });
    }
    node.inputs.splice(0, node.inputs.length, ...next);
  }

  function endDrag() {
    for (const { line } of editors.values()) {
      line.classList.remove("shank-dragging", "shank-drop-before", "shank-drop-after");
    }
    dragKey = null;
    dropAfter = false;
  }

  function showDropTarget(targetKey, after) {
    for (const { line } of editors.values()) {
      line.classList.remove("shank-drop-before", "shank-drop-after");
    }
    const entry = editors.get(targetKey);
    if (entry) entry.line.classList.add(after ? "shank-drop-after" : "shank-drop-before");
  }

  function reorderRows(from, to, after) {
    const next = rows.map(([key]) => key);
    const fromIndex = next.indexOf(from);
    const toIndex = next.indexOf(to);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
    next.splice(fromIndex, 1);
    const targetIndex = next.indexOf(to);
    next.splice(after ? targetIndex + 1 : targetIndex, 0, from);
    if (next.every((key, index) => key === rows[index][0])) return;
    editRows(() => {
      const byKey = new Map(rows.map(row => [row[0], row]));
      rows = next.map(key => byKey.get(key));
    });
  }

  function createEditor(key) {
    const line = document.createElement("div");
    line.className = "shank-concatenate-row";
    line.style.cssText = `display:grid;grid-template-columns:16px 18px minmax(0,1fr) 26px;gap:4px;height:${rowHeight}px;padding:0 5px 0 20px;box-sizing:border-box;pointer-events:none;color:var(--input-text,#ddd);font:12px sans-serif`;
    const handle = document.createElement("span");
    handle.className = "shank-concatenate-handle";
    handle.textContent = "⠿";
    handle.title = "Kéo để sắp xếp";
    handle.setAttribute("aria-label", "Kéo để sắp xếp dòng");
    handle.draggable = true;
    handle.style.cssText = "align-self:center;justify-self:center;color:var(--descrip-text,#888);cursor:grab;user-select:none;font-size:12px;line-height:16px";
    handle.ondragstart = event => {
      dragKey = key;
      dropAfter = false;
      line.classList.add("shank-dragging");
      if (!event.dataTransfer) return;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", key);
      try {
        event.dataTransfer.setDragImage(line, 12, 12);
      } catch {}
    };
    handle.ondragend = endDrag;
    const editor = document.createElement("textarea");
    editor.rows = 1;
    editor.wrap = "off";
    editor.style.cssText = textInputStyle;
    const caption = document.createElement("span");
    caption.hidden = true;
    caption.style.cssText = "align-self:center;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    const toggle = button("●", "Bật/tắt dòng", () => {
      const { row } = editors.get(key);
      node.graph?.beforeChange?.(node);
      row[2] = !row[2];
      refreshConnections();
      node.graph?.afterChange?.(node);
      node.setDirtyCanvas(true, true);
    });
    toggle.setAttribute("role", "switch");
    toggle.style.cssText = "padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer";
    const remove = button("×", "Xoá dòng", () => editRows(() => {
      rows = rows.filter(([name]) => name !== key);
    }));
    line.ondragover = event => {
      if (!dragKey || dragKey === key) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      const rect = line.getBoundingClientRect();
      dropAfter = event.clientY > rect.top + rect.height / 2;
      showDropTarget(key, dropAfter);
    };
    line.ondragleave = event => {
      if (!dragKey || line.contains(event.relatedTarget)) return;
      line.classList.remove("shank-drop-before", "shank-drop-after");
    };
    line.ondrop = event => {
      if (!dragKey || dragKey === key) return;
      event.preventDefault();
      const from = dragKey;
      const after = dropAfter;
      endDrag();
      reorderRows(from, key, after);
    };
    line.append(handle, toggle, editor, caption, remove);
    const widget = node.addDOMWidget(key, "custom", line, {
      serialize: false,
      margin: 0,
      getValue: () => editors.get(key)?.row[1] ?? "",
      getMinHeight: () => rowHeight,
      getMaxHeight: () => rowHeight,
    });
    widget.serialize = false;
    widget.computeSize = width => [width, rowHeight];

    // ComfyUI hides connected widget controls by default. Keep the row visible
    // so it can display the source title and the remove button beside the socket.
    Object.defineProperties(widget, {
      computedDisabled: { get: () => false, set() {} },
      connectionSuppressed: { get: () => false, set() {} },
    });

    editor.oninput = () => {
      if (editor.hidden) return;
      editors.get(key).row[1] = editor.value;
      node.setDirtyCanvas(true, true);
    };
    editor.onchange = () => node.graph?.afterChange?.(node);
    return { editor, caption, toggle, remove, widget, line };
  }

  function syncRows() {
    const names = new Set(rows.map(([key]) => key));
    for (let index = node.inputs.length - 1; index >= 0; index--) {
      const { name: key } = node.inputs[index];
      if (rowName.test(key) && !names.has(key)) node.removeInput(index);
    }
    for (const [key, { widget }] of editors) {
      if (names.has(key)) continue;
      if (node.removeWidget) node.removeWidget(widget);
      else {
        widget.onRemove?.();
        node.widgets.splice(node.widgets.indexOf(widget), 1);
      }
      editors.delete(key);
    }
    rows.forEach((row, index) => {
      const [key] = row;
      let entry = editors.get(key);
      if (!entry) {
        entry = createEditor(key);
        editors.set(key, entry);
      }
      entry.row = row;
      const label = `Text ${index + 1}`;
      entry.editor.placeholder = label;
      entry.editor.setAttribute("aria-label", label);
      entry.toggle.setAttribute("aria-label", `Bật/tắt ${label}`);
      entry.remove.title = `Xoá dòng ${index + 1}`;
      entry.remove.setAttribute("aria-label", entry.remove.title);

      const socket = { widget: { name: key }, alwaysVisible: true, label: " " };
      const input = node.inputs.find(slot => slot.name === key);
      if (input) Object.assign(input, socket);
      else node.addInput(key, "STRING", socket);
    });
    orderInputs();
    let nextWidget = addWidget;
    for (let index = rows.length - 1; index >= 0; index--) {
      const widget = editors.get(rows[index][0]).widget;
      const current = node.widgets.indexOf(widget);
      if (node.widgets[current + 1] !== nextWidget) {
        node.widgets.splice(current, 1);
        node.widgets.splice(node.widgets.indexOf(nextWidget), 0, widget);
      }
      nextWidget = widget;
    }
    refreshConnections();
  }

  function restore(value) {
    let saved;
    try {
      saved = JSON.parse(value);
    } catch {
      return;
    }
    if (!Array.isArray(saved) || !saved.every(row => Array.isArray(row)
      && (row.length === 2 || (row.length === 3 && typeof row[2] === "boolean"))
      && typeof row[0] === "string" && rowName.test(row[0]) && typeof row[1] === "string")
      || new Set(saved.map(([key]) => key)).size !== saved.length) return;
    rows = saved.map(([key, value, enabled = true]) => [key, value, enabled]);
    syncRows();
  }

  const add = button("+ Thêm dòng", "Thêm dòng văn bản", () => editRows(() => {
    const next = 1 + rows.reduce((max, [key]) => Math.max(max, Number(key.slice(5))), 0);
    rows.push([`text_${next}`, "", true]);
  }));
  add.style.cssText += `;width:100%;max-width:100%;height:${rowHeight}px;box-sizing:border-box;padding:0 6px;border-radius:11px;text-align:left`;
  const footer = document.createElement("div");
  footer.className = "shank-concatenate-footer";
  footer.style.cssText = `box-sizing:border-box;width:100%;min-width:0;height:${rowHeight}px;padding:0 5px 0 20px;overflow:hidden`;
  footer.append(add);
  const addWidget = node.addDOMWidget(name, "custom", footer, {
    socketless: true,
    margin: 0,
    getValue: () => JSON.stringify(rows),
    setValue: restore,
    onDraw: refreshConnections,
    getMinHeight: () => rowHeight,
    getMaxHeight: () => rowHeight,
  });
  addWidget.computeSize = width => [width, rowHeight];

  const onConfigure = node.onConfigure;
  node.onConfigure = function (...args) {
    onConfigure?.apply(this, args);
    syncRows();
    fitNode();
  };
  const onConnectionsChange = node.onConnectionsChange;
  node.onConnectionsChange = function (...args) {
    onConnectionsChange?.apply(this, args);
    refreshConnections();
  };

  restore(options.default);
  return { widget: addWidget, minWidth: 300 };
}

app.registerExtension({
  name: "shanksimi.ConcatenateText",
  init() {
    const style = document.createElement("style");
    style.textContent = `
      .shank-concatenate-row > * { pointer-events: auto; }
      .shank-concatenate-row.shank-dragging { opacity: 0.45; }
      .shank-concatenate-row.shank-drop-before { box-shadow: inset 0 2px 0 #76a9ff; }
      .shank-concatenate-row.shank-drop-after { box-shadow: inset 0 -2px 0 #76a9ff; }
      .shank-concatenate-handle:active { cursor: grabbing; }
      .lg-node-widgets .shank-concatenate-separator,
      .lg-node-widgets .shank-concatenate-row,
      .lg-node-widgets .shank-concatenate-footer { padding: 0; }
      [data-widget-name]:has(.shank-concatenate-row) > :first-child { opacity: 1; }
    `;
    document.head.append(style);
  },
  getCustomWidgets() {
    return {
      SHANK_CONCATENATE_SEPARATOR: addSeparatorWidget,
      SHANK_CONCATENATE_ROWS: addRowsWidget,
    };
  },
});
