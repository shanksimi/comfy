const normalize = name => name.replace(/\\/g, "/");
const baseName = name => normalize(name).split("/").filter(Boolean).pop() ?? name;
const dirName = name => normalize(name).split("/").filter(Boolean).slice(0, -1).join("/");

function buildTree(files) {
  const root = { path: "", children: new Map(), fileCount: 0 };
  for (const value of files) {
    const parts = normalize(value).split("/").filter(Boolean);
    let node = root;
    for (let index = 0; index < parts.length - 1; index++) {
      const key = "d:" + parts[index];
      if (!node.children.has(key)) {
        node.children.set(key, {
          name: parts[index],
          path: parts.slice(0, index + 1).join("/"),
          children: new Map(),
          fileCount: 0,
          isFolder: true,
        });
      }
      node = node.children.get(key);
    }
    const file = parts[parts.length - 1];
    node.children.set("f:" + file, { name: file, value, isFolder: false });
  }

  function count(node) {
    let total = 0;
    for (const child of node.children.values()) {
      total += child.isFolder ? count(child) : 1;
    }
    node.fileCount = total;
    return total;
  }
  count(root);
  return root;
}

function sortEntries(node) {
  return [...node.children.values()].sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });
}

function ancestorFolders(name) {
  const parts = normalize(name).split("/").filter(Boolean).slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}

function buttonStyle() {
  return "border:1px solid var(--border-color,#555);border-radius:6px;padding:4px 9px;cursor:pointer;color:inherit;background:var(--comfy-input-bg,#333);font:12px sans-serif";
}

export function openModelPicker({ title, choices, current, multiSelect = false, onSelect, onInfo }) {
  const dialog = document.createElement("dialog");
  dialog.style.cssText = "position:fixed;inset:0;margin:auto;height:fit-content;width:min(620px,92vw);box-sizing:border-box;padding:16px;max-height:88vh;border:1px solid var(--border-color,#555);border-radius:12px;color:var(--input-text,#eee);background:var(--comfy-menu-bg,#222)";
  const heading = document.createElement("h3");
  heading.textContent = title;
  heading.style.margin = "0 0 12px";

  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Lọc theo tên hoặc đường dẫn…";
  search.setAttribute("aria-label", search.placeholder);
  search.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-bottom:8px;padding:6px;color:inherit;background:var(--comfy-input-bg,#333);border:1px solid var(--border-color,#555);border-radius:4px";

  const toolbar = document.createElement("div");
  toolbar.style.cssText = "display:flex;gap:6px;align-items:center;margin-bottom:8px";
  const expandAll = document.createElement("button");
  expandAll.type = "button";
  expandAll.textContent = "Mở rộng";
  expandAll.style.cssText = buttonStyle();
  const collapseAll = document.createElement("button");
  collapseAll.type = "button";
  collapseAll.textContent = "Thu gọn";
  collapseAll.style.cssText = buttonStyle();
  toolbar.append(expandAll, collapseAll);

  const list = document.createElement("div");
  list.tabIndex = 0;
  list.setAttribute("role", "listbox");
  list.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-bottom:8px;max-height:46vh;overflow:auto;padding:4px 0;color:inherit;background:var(--comfy-input-bg,#333);border:1px solid var(--border-color,#555);border-radius:8px;outline:none;font:12px sans-serif";

  const status = document.createElement("output");
  status.setAttribute("aria-live", "polite");
  const choose = document.createElement("button");
  choose.type = "button";
  choose.textContent = "Chọn";
  choose.style.cssText = buttonStyle();
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Hủy";
  cancel.style.cssText = buttonStyle();
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-top:10px";
  actions.append(cancel, choose);

  const files = [...new Set([...choices, current].filter(name => typeof name === "string" && name))];
  const root = buildTree(files);
  const expanded = new Set();
  const selectedSet = new Set();
  let selected = files.includes(current) ? current : null;
  let fileRows = new Map();
  let visibleFiles = [];

  function expandFolders(paths) {
    for (const path of paths) expanded.add(path);
  }
  function allFolderPaths(node, out = []) {
    for (const child of node.children.values()) {
      if (!child.isFolder) continue;
      out.push(child.path);
      allFolderPaths(child, out);
    }
    return out;
  }
  if (selected) expandFolders(ancestorFolders(selected));

  function toggleFolder(path) {
    if (expanded.has(path)) expanded.delete(path);
    else expanded.add(path);
    render();
  }

  function refreshChoose() {
    choose.disabled = multiSelect ? selectedSet.size === 0 : !selected;
    if (multiSelect) {
      choose.textContent = selectedSet.size ? `Thêm ${selectedSet.size} LoRA` : "Thêm LoRA";
    }
  }

  function paintSelection(scroll) {
    for (const [value, { row }] of fileRows) {
      const active = multiSelect ? selectedSet.has(value) : value === selected;
      const cursor = multiSelect && value === selected;
      row.setAttribute("aria-selected", String(active));
      row.style.background = active ? "#2d7ff9" : "transparent";
      row.style.color = active ? "#fff" : "inherit";
      row.style.outline = cursor ? "1px solid #76a9ff" : "none";
      row.style.outlineOffset = "-1px";
      if (row._check) row._check.style.opacity = active ? "1" : "0";
    }
    if (scroll) fileRows.get(selected)?.row?.scrollIntoView({ block: "nearest" });
  }

  function toggleFile(value) {
    if (selectedSet.has(value)) selectedSet.delete(value);
    else selectedSet.add(value);
    refreshChoose();
  }

  function fileRow(value, depth, showPath) {
    const row = document.createElement("div");
    row.setAttribute("role", "option");
    row.tabIndex = -1;
    row.title = normalize(value);
    row.style.cssText = `display:flex;align-items:center;gap:6px;padding:6px 8px 6px ${8 + depth * 14}px;border-radius:6px;cursor:pointer;white-space:nowrap;overflow:hidden`;
    if (multiSelect) {
      const check = document.createElement("span");
      check.textContent = "✓";
      check.style.cssText = "flex:0 0 14px;text-align:center;color:#fff;opacity:0";
      row.append(check);
      row._check = check;
    }
    if (showPath) {
      const directory = dirName(value);
      if (directory) {
        const prefix = document.createElement("span");
        prefix.textContent = directory + "/";
        prefix.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--descrip-text,#aaa)";
        row.append(prefix);
      }
    }
    const label = document.createElement("span");
    label.textContent = baseName(value);
    label.style.cssText = "flex:0 0 auto";
    row.append(label);
    if (onInfo) {
      const info = document.createElement("button");
      info.type = "button";
      info.textContent = "ⓘ";
      info.title = "Xem thông tin LoRA";
      info.setAttribute("aria-label", info.title);
      info.style.cssText = "flex:0 0 auto;margin-left:auto;border:0;background:transparent;color:inherit;cursor:pointer;padding:0 2px;font:inherit";
      info.onclick = event => {
        event.stopPropagation();
        onInfo(value);
      };
      info.ondblclick = event => event.stopPropagation();
      row.append(info);
    }
    row.onclick = () => {
      selected = value;
      if (multiSelect) toggleFile(value);
      paintSelection(false);
    };
    if (!multiSelect) {
      row.ondblclick = () => {
        selected = value;
        select();
      };
    }
    fileRows.set(value, { row });
    visibleFiles.push(value);
    return row;
  }

  function folderRow(entry, depth) {
    const open = expanded.has(entry.path);
    const row = document.createElement("div");
    row.tabIndex = -1;
    row.title = entry.path;
    row.style.cssText = `display:flex;align-items:center;gap:6px;padding:6px 8px 6px ${8 + depth * 14}px;border-radius:6px;cursor:pointer;font-weight:600;color:var(--input-text,#ddd);white-space:nowrap;overflow:hidden`;
    const chevron = document.createElement("span");
    chevron.textContent = open ? "▾" : "▸";
    chevron.style.cssText = "flex:0 0 12px;color:var(--descrip-text,#aaa)";
    const label = document.createElement("span");
    label.textContent = entry.name + "/";
    label.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis";
    const count = document.createElement("span");
    count.textContent = String(entry.fileCount);
    count.style.cssText = "margin-left:auto;color:var(--descrip-text,#888);font-weight:400";
    row.append(chevron, label, count);
    row.onclick = () => toggleFolder(entry.path);
    return [row, open, entry];
  }

  function renderChildren(node, depth) {
    for (const entry of sortEntries(node)) {
      if (!entry.isFolder) {
        list.append(fileRow(entry.value, depth, false));
        continue;
      }
      const [row, open, folder] = folderRow(entry, depth);
      list.append(row);
      if (open) renderChildren(folder, depth + 1);
    }
  }

  function render() {
    list.replaceChildren();
    fileRows = new Map();
    visibleFiles = [];
    const tokens = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);

    if (tokens.length) {
      const filtered = files
        .filter(name => tokens.every(token => normalize(name).toLowerCase().includes(token)))
        .sort((a, b) => normalize(a).localeCompare(normalize(b), undefined, { numeric: true, sensitivity: "base" }));
      if (!filtered.includes(selected)) selected = filtered[0] ?? null;
      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.textContent = "Không tìm thấy file phù hợp.";
        empty.style.cssText = "padding:10px;color:var(--descrip-text,#aaa)";
        list.append(empty);
      }
      for (const value of filtered) list.append(fileRow(value, 0, true));
      status.textContent = filtered.length ? `${filtered.length} model` : "";
    } else {
      renderChildren(root, 0);
      if (!visibleFiles.length) {
        const empty = document.createElement("div");
        empty.textContent = "Không có model.";
        empty.style.cssText = "padding:10px;color:var(--descrip-text,#aaa)";
        list.append(empty);
      }
      if (!visibleFiles.includes(selected)) selected = visibleFiles[0] ?? null;
      const folders = allFolderPaths(root).length;
      status.textContent = `${files.length} model · ${folders} thư mục`;
    }

    if (multiSelect) {
      const picked = `đã chọn ${selectedSet.size}`;
      status.textContent = status.textContent ? `${status.textContent} · ${picked}` : picked;
    }
    refreshChoose();
    paintSelection(false);
  }

  function select() {
    if (multiSelect) {
      if (!selectedSet.size) return;
      const values = [...selectedSet];
      dialog.close();
      onSelect(values);
      return;
    }
    if (!selected) return;
    dialog.close();
    onSelect(selected);
  }

  search.oninput = () => render();
  search.onkeydown = event => {
    if (event.key === "ArrowDown" && visibleFiles.length) {
      event.preventDefault();
      selected = selected ?? visibleFiles[0];
      list.focus();
      paintSelection(true);
    }
  };
  list.onkeydown = event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!visibleFiles.length) return;
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const index = Math.max(0, visibleFiles.indexOf(selected));
      selected = visibleFiles[Math.min(visibleFiles.length - 1, Math.max(0, index + delta))];
      paintSelection(true);
    } else if (event.key === " " && multiSelect) {
      event.preventDefault();
      if (selected) {
        toggleFile(selected);
        paintSelection(false);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      select();
    }
  };
  expandAll.onclick = () => {
    expandFolders(allFolderPaths(root));
    render();
  };
  collapseAll.onclick = () => {
    expanded.clear();
    if (selected) expandFolders(ancestorFolders(selected));
    render();
    paintSelection(true);
  };
  dialog.onkeydown = event => {
    if (event.key === "Enter" && (event.target === search || event.target === list)) {
      event.preventDefault();
      select();
    }
  };
  choose.onclick = select;
  cancel.onclick = () => dialog.close();
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.append(heading, search, toolbar, list, status, actions);
  document.body.append(dialog);
  render();
  dialog.showModal();
  search.focus();
}
