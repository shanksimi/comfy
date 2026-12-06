import { api } from "../../scripts/api.js";

const styles = `
.shank-model-info { position:fixed; inset:0; margin:auto; height:fit-content; width:min(760px,90vw); max-height:88vh; box-sizing:border-box; padding:0; border:1px solid var(--border-color,#494949); border-radius:14px; background:var(--comfy-menu-bg,#202020); color:var(--input-text,#eee); }
.shank-model-info::backdrop { background:#0009; }
.shank-model-info header { display:flex; justify-content:space-between; align-items:flex-start; gap:14px; padding:16px 20px; border-bottom:1px solid var(--border-color,#494949); }
.shank-model-info h3, .shank-model-info h4, .shank-model-info dl { margin:0; }
.shank-model-info header small { display:block; margin-top:4px; overflow-wrap:anywhere; opacity:.72; }
.shank-model-info section { padding:18px 20px; }
.shank-model-info figure { margin:16px 0 0; min-width:0; }
.shank-model-info .preview-images { display:flex; overflow-x:auto; scroll-snap-type:x mandatory; }
.shank-model-info .preview-images img { flex:0 0 100%; width:100%; min-width:0; height:min(460px,65vh); object-fit:contain; display:block; background:#111; border-radius:8px; scroll-snap-align:start; }
.shank-model-info .preview-images:focus-visible { outline:2px solid #76a9ff; outline-offset:2px; }
.shank-model-info nav, .shank-model-info .keyword-list { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:8px; }
.shank-model-info table { border-collapse:collapse; width:100%; table-layout:fixed; }
.shank-model-info th, .shank-model-info td { padding:8px 9px; border-bottom:1px solid var(--border-color,#444); text-align:left; vertical-align:top; overflow-wrap:anywhere; }
.shank-model-info th { width:28%; font-size:12px; font-weight:600; color:var(--descrip-text,#bbb); }
.shank-model-info td { white-space:pre-wrap; }
.shank-model-info form label { display:block; padding:0; border:0; cursor:default; }
.shank-model-info form input, .shank-model-info form textarea { display:block; width:100%; box-sizing:border-box; padding:6px; margin:5px 0 10px; color:inherit; background:var(--comfy-input-bg,#333); border:1px solid var(--border-color,#555); border-radius:5px; }
.shank-model-info form textarea { resize:vertical; }
.shank-model-info td .keywords { margin-top:0; }
.shank-model-info td .keyword-list { margin-top:0; }
.shank-model-info td a { margin-top:0; }
.shank-model-info .long-text { max-height:210px; overflow:auto; }
.shank-model-info .keywords { margin-top:18px; }
.shank-model-info label { display:inline-flex; gap:5px; align-items:center; overflow-wrap:anywhere; padding:4px 8px; border:1px solid var(--border-color,#555); border-radius:14px; cursor:pointer; }
.shank-model-info label:has(input:checked) { border-color:#76a9ff; background:#28436f; color:#fff; }
.shank-model-info button { border:1px solid var(--border-color,#555); border-radius:6px; padding:5px 9px; cursor:pointer; color:inherit; background:var(--comfy-input-bg,#333); }
.shank-model-info a { display:inline-block; margin-top:12px; color:#8db9ff; }
.shank-model-info output { font-size:12px; }
`;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action) {
  const node = element("button", text);
  node.type = "button";
  node.onclick = action;
  return node;
}

function renderKeywords(words) {
  const block = element("div", undefined, "keywords");
  const list = element("div", undefined, "keyword-list");
  const checks = words.map(word => {
    const label = element("label");
    const input = element("input");
    input.type = "checkbox";
    label.append(input, element("span", word));
    list.append(label);
    return input;
  });
  const actions = element("nav");
  const status = element("output");
  status.setAttribute("aria-live", "polite");
  async function copy(values) {
    try {
      await navigator.clipboard.writeText(values.join(", "));
      status.textContent = "Đã sao chép";
    } catch {
      status.textContent = "Trình duyệt không cho sao chép. Bạn có thể chọn và copy bên dưới.";
      const manual = element("textarea");
      manual.value = values.join(", ");
      manual.readOnly = true;
      block.querySelector("textarea")?.remove();
      block.append(manual);
      manual.select();
    }
  }
  const copySelected = button("Copy đã chọn", () => copy(words.filter((_, index) => checks[index].checked)));
  copySelected.disabled = true;
  list.onchange = () => {
    copySelected.disabled = !checks.some(check => check.checked);
    status.textContent = "";
  };
  actions.append(copySelected, button("Copy tất cả", () => copy(words)), status);
  block.append(list, actions);
  return block;
}

function renderPreview(sources, name) {
  const figure = element("figure");
  const gallery = element("div", undefined, "preview-images");
  gallery.setAttribute("aria-label", "Ảnh mẫu");
  for (const [index, source] of sources.entries()) {
    const image = element("img");
    image.alt = `Ảnh mẫu ${index + 1} cho ${name}`;
    image.loading = index === 0 ? "eager" : "lazy";
    image.referrerPolicy = "no-referrer";
    image.src = source;
    gallery.append(image);
  }
  figure.append(gallery);
  if (sources.length === 1) return figure;

  gallery.tabIndex = 0;
  const nav = element("nav");
  const count = element("span", `1 / ${sources.length}`);
  const currentIndex = () => Math.round(gallery.scrollLeft / gallery.clientWidth) || 0;
  function show(offset) {
    const index = (currentIndex() + offset + sources.length) % sources.length;
    gallery.scrollTo(index * gallery.clientWidth, 0);
  }
  gallery.addEventListener("scroll", () => {
    count.textContent = `${currentIndex() + 1} / ${sources.length}`;
  });
  nav.append(button("‹", () => show(-1)), count, button("›", () => show(1)));
  nav.firstChild.setAttribute("aria-label", "Ảnh trước");
  nav.lastChild.setAttribute("aria-label", "Ảnh sau");
  figure.append(nav);
  return figure;
}

const categories = { "lora-info": "loras", "checkpoint-info": "checkpoints", "unet-info": "diffusion_models" };
const prefetched = new Set();

export function prefetchModelInfo(name, route) {
  if (!name || !categories[route]) return;
  const key = `${route}:${name}`;
  if (prefetched.has(key)) return;
  prefetched.add(key);
  const query = new URLSearchParams({ name });
  api.fetchApi(`/shanksimi/${route}?${query}`, { cache: "no-store" })
    .then(response => {
      if (!response.ok) prefetched.delete(key);
      void response.text().catch(() => {});
    })
    .catch(() => prefetched.delete(key));
}

function readText(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  const markup = element("template");
  // Read only text from the inert fragment; never mount sidecar HTML.
  markup.innerHTML = value.replace(/<\/?(?:p|div|li|br|h[1-6])\b[^>]*>/gi, "\n");
  markup.content.querySelectorAll("script,style").forEach(node => node.remove());
  return markup.content.textContent.trim();
}

function editableValue(data, key, name) {
  const value = data.overrides?.[key] ?? data[key] ?? data.original?.[key];
  return key === "model" ? value || name : value;
}

function renderEditor(body, heading, data, name, route) {
  const form = element("form");
  const fields = [
    ["model", "Tên", "text"],
    ["description", "Mô tả", "textarea"],
    ["notes", "Ghi chú / hướng dẫn", "textarea"],
    ["trained_words", "Trigger words / Keywords (mỗi dòng một từ)", "textarea"],
  ];
  if (route === "lora-info") {
    fields.push(["strength_min", "Strength Min", "number"], ["strength_max", "Strength Max", "number"]);
  }
  const values = new Map();
  const resets = new Set();
  const existing = data.overrides ?? {};
  for (const [key, label, type] of fields) {
    const field = element("label", label);
    const input = element(type === "textarea" ? "textarea" : "input");
    if (type === "number") {
      input.type = "number";
      input.step = "any";
      input.min = "-100";
      input.max = "100";
    }
    const format = value => Array.isArray(value) ? value.join("\n") :
      type === "textarea" ? readText(value) : String(value ?? "");
    input.value = format(editableValue(data, key, name));
    input.oninput = () => { resets.delete(key); };
    values.set(key, {input, initial: input.value});
    field.append(input);
    form.append(field);
    if (Object.hasOwn(existing, key)) {
      form.append(button("Dùng lại giá trị gốc – " + label, () => {
        resets.add(key);
        input.value = format(editableValue(data.original ?? {}, key, name));
      }));
    }
  }
  const save = element("button", "Lưu");
  save.type = "submit";
  const status = element("output");
  status.setAttribute("aria-live", "polite");
  const actions = element("nav");
  const cancel = button("Hủy", () => renderInfo(body, heading, data, name, route));
  actions.append(save, cancel, status);
  form.append(actions);
  form.onsubmit = async event => {
    event.preventDefault();
    const edits = {};
    for (const [key, {input, initial}] of values) {
      if (resets.has(key)) edits[key] = null;
      else if (input.value !== initial) {
        if (key === "trained_words") edits[key] = input.value.split(/\r?\n/);
        else if (input.type === "number") edits[key] = input.value === "" ? null : input.valueAsNumber;
        else edits[key] = input.value;
      }
    }
    if (!Object.keys(edits).length) {
      renderInfo(body, heading, data, name, route);
      return;
    }
    save.disabled = cancel.disabled = true;
    try {
      const response = await api.fetchApi("/shanksimi/model-info-edits", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({category: categories[route], name, edits}),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.overrides) {
        throw new Error(result?.error || `Không lưu được thông tin (HTTP ${response.status}).`);
      }
      const updated = {...data};
      for (const key of Object.keys(existing)) delete updated[key];
      Object.assign(updated, data.original, result.overrides, {overrides: result.overrides});
      renderInfo(body, heading, updated, name, route);
    } catch (error) {
      status.textContent = error.message;
      save.disabled = cancel.disabled = false;
    }
  };
  body.replaceChildren(form);
}

function renderInfo(body, heading, data, name, route) {
  heading.textContent = data.model || "Thông tin model";
  const sources = Array.isArray(data.images) ? [...data.images] : [];
  if (data.has_local_preview) {
    const category = categories[route];
    const query = new URLSearchParams({ category, name });
    sources.unshift(api.apiURL("/shanksimi/model-preview?" + query));
  }
  const table = element("table");
  table.setAttribute("aria-label", "Thông tin model");
  const rows = element("tbody");
  function addRow(label, value) {
    if (!value) return;
    const row = element("tr");
    const nameCell = element("th", label);
    nameCell.scope = "row";
    const valueCell = element("td");
    if (typeof value === "string") valueCell.textContent = value;
    else valueCell.append(value);
    row.append(nameCell, valueCell);
    rows.append(row);
  }
  function longText(value) {
    const text = readText(value);
    return text ? element("div", text, "long-text") : null;
  }

  addRow("File", name);
  addRow("SHA-256", data.sha256 || "—");
  addRow("Tên", editableValue(data, "model", name));
  addRow("Loại model", data.model_type || {
    "checkpoint-info": "Checkpoint", "lora-info": "LoRA", "unet-info": "Diffusion model",
  }[route]);
  addRow("Phiên bản", data.version);
  addRow("Base model", data.base_model);
  addRow("Strength gợi ý", data.preferred_weight);
  if (route === "lora-info") {
    addRow("Strength Min", String(editableValue(data, "strength_min", name) ?? "—"));
    addRow("Strength Max", String(editableValue(data, "strength_max", name) ?? "—"));
  }
  addRow("Mô tả", longText(editableValue(data, "description", name)));
  addRow("Ghi chú / hướng dẫn", longText(editableValue(data, "notes", name)));
  const words = editableValue(data, "trained_words", name);
  if (Array.isArray(words) && words.length) {
    addRow(route === "lora-info" ? "Trigger words" : "Keywords", renderKeywords(words));
  }
  if (typeof data.url === "string" && data.url.startsWith("https://civitai.com/models/")) {
    const link = element("a", "Mở trên Civitai");
    link.href = data.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    addRow("Civitai", link);
  }
  table.append(rows);
  const actions = element("nav");
  actions.append(button("Sửa thông tin", () => renderEditor(body, heading, data, name, route)));
  body.replaceChildren(table, actions);
  if (sources.length) body.append(renderPreview(sources, name));
}

export async function showModelInfo(name, route, onOpen) {
  const dialog = element("dialog", undefined, "shank-model-info");
  const style = element("style", styles);
  const heading = element("h3", "Thông tin model");
  const title = element("div");
  title.append(heading, element("small", name));
  const header = element("header");
  const close = button("Đóng", () => dialog.close());
  header.append(title, close);
  const body = element("section", name ? "Đang đọc thông tin đã lưu…" : "Hãy chọn model trước.");
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  onOpen(dialog);
  dialog.append(style, header, body);
  document.body.append(dialog);
  dialog.showModal();
  close.focus();
  if (!name) return;

  try {
    const query = new URLSearchParams({ name });
    while (dialog.open) {
      const response = await api.fetchApi(`/shanksimi/${route}?${query}`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || `Không tải được thông tin model (HTTP ${response.status}).`);
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Máy chủ ComfyUI trả dữ liệu thông tin model không hợp lệ.");
      }
      if (!dialog.open) return;
      if (response.status !== 202) {
        renderInfo(body, heading, data, name, route);
        return;
      }
      body.textContent = "Đang tra Civitai trong nền. Bạn có thể đóng cửa sổ này và mở lại sau.";
      query.set("poll", "1");
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  } catch (error) {
    if (dialog.open) {
      renderInfo(body, heading, {}, name, route);
      body.append(element("p", error.message || "Không tải được thông tin."));
    }
  }
}
