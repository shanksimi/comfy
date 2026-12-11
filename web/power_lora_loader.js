import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { prefetchModelInfo, showModelInfo } from "./model_info_dialog.js";
import { openModelPicker } from "./searchable_model_picker.js";

app.registerExtension({
  name: "shanksimi.PowerLoraLoader",
  init() {
    const style = document.createElement("style");
    style.textContent = `
      .shank-lora-row.shank-dragging { opacity: 0.45; }
      .shank-lora-row.shank-drop-before { box-shadow: inset 0 2px 0 #76a9ff; }
      .shank-lora-row.shank-drop-after { box-shadow: inset 0 -2px 0 #76a9ff; }
      .shank-lora-handle:active { cursor: grabbing; }
    `;
    document.head.append(style);
  },
  nodeCreated(node) {
    if (node.comfyClass !== "ShankPowerLoraLoader") return;
    const configIndex = node.widgets?.findIndex(widget => widget.name === "loras") ?? -1;
    if (configIndex < 0) return;
    const original = node.widgets[configIndex];
    // The STRING control may be a registered DOM widget. Replacing it keeps its
    // serialized slot and API name without leaving a rendered input on the canvas.
    const config = {
      name: original.name,
      value: original.value,
      type: "shank_lora_state",
      options: { ...original.options, serialize: true },
      computeSize: () => [0, 0],
      draw() {},
    };
    original.onRemove?.();
    original.element?.remove();
    node.widgets[configIndex] = config;
    const panel = document.createElement("div");
    panel.style.cssText = "display:flex;flex-direction:column;gap:4px;box-sizing:border-box;width:100%";
    const strengthMode = "Show Strengths";
    const splitMode = "Separate Model & Clip";
    let choices = [];
    let rows = [];
    let infoDialog;
    let dragIndex = null;
    let dropAfter = false;
    const openInfo = name => {
      if (infoDialog?.open) return;
      void showModelInfo(name, "lora-info", dialog => { infoDialog = dialog; });
    };

    function update() {
      config.value = JSON.stringify(rows);
    }

    function endDrag() {
      for (const el of panel.querySelectorAll(".shank-lora-row")) {
        el.classList.remove("shank-dragging", "shank-drop-before", "shank-drop-after");
      }
      dragIndex = null;
      dropAfter = false;
    }

    function showDropTarget(targetLine, after) {
      for (const el of panel.querySelectorAll(".shank-lora-row")) {
        el.classList.remove("shank-drop-before", "shank-drop-after");
      }
      targetLine.classList.add(after ? "shank-drop-after" : "shank-drop-before");
    }

    function reorderRows(fromIndex, toIndex, after) {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= rows.length || toIndex >= rows.length) return;
      if (fromIndex === toIndex) return;
      const targetRow = rows[toIndex];
      const next = rows.slice();
      const [moved] = next.splice(fromIndex, 1);
      const targetPos = next.indexOf(targetRow);
      next.splice(after ? targetPos + 1 : targetPos, 0, moved);
      if (next.every((row, index) => row === rows[index])) return;
      node.graph?.beforeChange?.(node);
      rows = next;
      update();
      render();
      node.graph?.afterChange?.(node);
    }

    const panelHeight = () => (rows.length + 1) * 25 + 4;

    function render() {
      panel.replaceChildren();
      const emptyRow = { enabled: true, name: "", model: 1, clip: 1 };
      [...rows, emptyRow].forEach((row, index) => {
        const isEmpty = row === emptyRow;
        const separate = node.properties?.[strengthMode] === splitMode || row.model !== row.clip;
        const line = document.createElement("div");
        if (!isEmpty) line.className = "shank-lora-row";
        const strengthColumns = separate ? "44px 44px" : "52px";
        const columns = isEmpty ? "minmax(0,1fr)" : `14px 17px minmax(0,1fr) 18px ${strengthColumns} 16px`;
        line.style.cssText = `display:grid;grid-template-columns:${columns};gap:4px;align-items:center;height:21px;flex-shrink:0;padding:0 6px;border-radius:11px;background:var(--comfy-input-bg,#202020);color:var(--input-text,#ddd);font:12px sans-serif`;
        const select = document.createElement("button");
        select.type = "button";
        select.style.cssText = "width:100%;min-width:0;border:0;background:transparent;color:inherit;font:inherit;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;cursor:pointer;text-align:left;padding:0";
        select.textContent = isEmpty ? "+ Thêm LoRA" : row.name.split(/[\\/]/).pop().replace(/\.(?:safetensors|sft|ckpt|pt|pth|bin|gguf)$/i, "");
        select.title = row.name || "Chọn file LoRA";
        select.disabled = isEmpty && choices.length === 0;
        select.onclick = () => openModelPicker({
          title: isEmpty ? "Thêm LoRA" : "Đổi LoRA",
          choices,
          current: row.name,
          multiSelect: isEmpty,
          onSelect(selected) {
            if (isEmpty) {
              for (const name of selected) {
                rows.push({ ...row, name });
                prefetchModelInfo(name, "lora-info");
              }
            } else {
              row.name = selected;
              prefetchModelInfo(selected, "lora-info");
            }
            update();
            render();
          },
          onInfo: openInfo,
        });
        if (isEmpty) {
          line.append(select);
          panel.append(line);
          return;
        }
        const handle = document.createElement("span");
        handle.className = "shank-lora-handle";
        handle.textContent = "⠿";
        handle.title = "Kéo để sắp xếp";
        handle.setAttribute("aria-label", "Kéo để sắp xếp LoRA");
        handle.draggable = true;
        handle.style.cssText = "align-self:center;justify-self:center;color:var(--descrip-text,#888);cursor:grab;user-select:none;font-size:12px;line-height:16px";
        handle.ondragstart = event => {
          dragIndex = index;
          dropAfter = false;
          line.classList.add("shank-dragging");
          if (!event.dataTransfer) return;
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", String(index));
          try {
            event.dataTransfer.setDragImage(line, 12, 10);
          } catch {}
        };
        handle.ondragend = endDrag;
        line.ondragover = event => {
          if (dragIndex == null || dragIndex === index) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
          const rect = line.getBoundingClientRect();
          dropAfter = event.clientY > rect.top + rect.height / 2;
          showDropTarget(line, dropAfter);
        };
        line.ondragleave = event => {
          if (dragIndex == null || line.contains(event.relatedTarget)) return;
          line.classList.remove("shank-drop-before", "shank-drop-after");
        };
        line.ondrop = event => {
          if (dragIndex == null || dragIndex === index) return;
          event.preventDefault();
          const from = dragIndex;
          const after = dropAfter;
          endDrag();
          reorderRows(from, index, after);
        };
        const chromelessButton = "border:0;background:transparent;color:inherit;padding:0;cursor:pointer;font:inherit";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.setAttribute("role", "switch");
        toggle.setAttribute("aria-label", "Bật/tắt LoRA");
        toggle.title = "Bật/tắt LoRA";
        toggle.style.cssText = chromelessButton;
        const showEnabled = () => {
          toggle.setAttribute("aria-checked", String(Boolean(row.enabled)));
          toggle.textContent = row.enabled ? "●" : "○";
          toggle.style.color = row.enabled ? "#a7db74" : "var(--descrip-text,#888)";
        };
        toggle.onclick = () => {
          row.enabled = !row.enabled;
          showEnabled();
          update();
        };
        showEnabled();
        const strength = (key, label) => {
          const input = document.createElement("input");
          input.type = "number";
          input.step = "0.05";
          input.value = Number(row[key]).toFixed(2);
          input.title = label;
          input.setAttribute("aria-label", label);
          input.style.cssText = "width:100%;min-width:0;box-sizing:border-box;border:0;background:transparent;color:inherit;text-align:right;font:inherit;font-variant-numeric:tabular-nums";
          input.onchange = () => {
            if (Number.isFinite(input.valueAsNumber)) {
              row[key] = input.valueAsNumber;
              if (!separate) row.clip = row.model;
            }
            input.value = Number(row[key]).toFixed(2);
            update();
          };
          return input;
        };
        const info = document.createElement("button");
        info.type = "button";
        info.textContent = "ⓘ";
        info.title = "Thông tin LoRA trên Civitai";
        info.setAttribute("aria-label", info.title);
        info.style.cssText = chromelessButton;
        info.onclick = () => openInfo(row.name);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.title = "Xóa dòng LoRA";
        remove.style.cssText = chromelessButton;
        remove.onclick = () => { rows.splice(index, 1); update(); render(); };
        line.append(handle, toggle, select, info, strength("model", separate ? "MODEL strength" : "LoRA strength"));
        if (separate) line.append(strength("clip", "CLIP strength"));
        line.append(remove);
        panel.append(line);
      });
      const minimum = node.computeSize();
      if (node.size[1] < minimum[1]) node.setSize([node.size[0], minimum[1]]);
      node.setDirtyCanvas(true, true);
    }

    const getExtraMenuOptions = node.getExtraMenuOptions;
    node.getExtraMenuOptions = function (canvas, options) {
      const result = getExtraMenuOptions?.call(this, canvas, options);
      const menu = result ?? options;
      const separate = this.properties?.[strengthMode] === splitMode;
      menu.push({
        content: separate ? "Dùng chung strength" : "Chỉnh riêng MODEL và CLIP",
        callback: () => {
          (this.properties ??= {})[strengthMode] = separate ? "Single Strength" : splitMode;
          render();
        },
      });
      return result;
    };

    const restore = savedWidgets => {
      const migrated = savedWidgets?.filter(value =>
        value && typeof value === "object" && typeof value.lora === "string");
      if (migrated?.length) {
        rows = migrated.map(value => ({
          enabled: Boolean(value.on), name: value.lora, model: value.strength ?? 1,
          clip: value.strengthTwo ?? value.strength ?? 1,
        }));
        update();
        render();
        return;
      }
      try {
        const saved = JSON.parse(config.value);
        rows = Array.isArray(saved) ? saved.filter(row => row?.name) : [];
      } catch {
        rows = [];
      }
      render();
    };
    const reportOutput = node.outputs?.find(output => output.name === "enabled_loras");
    const configure = node.onConfigure;
    node.onConfigure = function (...args) {
      configure?.apply(this, args);
      if (reportOutput && !this.outputs.some(output => output.name === reportOutput.name)) {
        this.addOutput(reportOutput.name, reportOutput.type);
      }
      restore(args[0]?.widgets_values);
    };
    const controls = node.addDOMWidget("power_lora_controls", "custom", panel, {
      serialize: false,
      getMinHeight: panelHeight,
      getMaxHeight: panelHeight,
    });
    controls.computeSize = width => [width, panelHeight()];
    node.setSize([Math.max(node.size[0], 305), node.size[1]]);
    restore();
    api.fetchApi("/shanksimi/wildcard-options")
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return response.json();
      })
      .then(options => {
        choices = options.loras;
        render();
      })
      .catch(error => { panel.title = "Không tải được danh sách LoRA"; console.warn(error); });
  },
});
