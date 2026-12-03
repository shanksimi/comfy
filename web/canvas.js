import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const SLOTS = ["image_1", "image_2", "image_3", "image_4", "image_5"];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const RESIZE_CURSORS = ["nwse-resize", "nesw-resize", "nwse-resize", "nesw-resize"];
const HANDLE_RADIUS = 9;
const ROTATE_OFFSET = 26;
const MIN_OUTPUT_SIZE = 6;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function numeric(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function slotLabel(slot) {
  return `Image ${SLOTS.indexOf(slot) + 1}`;
}

function rotatePoint(x, y, cos, sin) {
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function addCanvasWidget(node, name, [, options]) {
  const container = document.createElement("div");
  container.className = "shank-canvas-container";
  container.style.cssText = "position:relative;width:100%;height:100%;min-height:120px;overflow:hidden;background:#101010;border-radius:6px;pointer-events:auto";
  const surface = document.createElement("canvas");
  surface.style.cssText = "display:block;width:100%;height:100%;touch-action:none;cursor:default;pointer-events:auto";
  container.append(surface);

  let widget = null;
  let states = [];
  let selected = null;
  let drag = null;
  let view = { scale: 1, offX: 0, offY: 0 };
  let syncTimer = 0;
  const auto = new Set();
  const images = new Map();

  const outWidth = () => clamp(Math.round(numeric(node.widgets?.find(item => item.name === "width")?.value, 1024)), 1, 100000);
  const outHeight = () => clamp(Math.round(numeric(node.widgets?.find(item => item.name === "height")?.value, 1024)), 1, 100000);

  const connected = () => SLOTS.filter(slot => {
    const input = node.inputs?.find(item => item.name === slot);
    return input && input.link != null;
  });

  function resolveSourceNode(slot) {
    const input = node.inputs?.find(item => item.name === slot);
    if (!input || input.link == null || !node.graph) return null;
    let linkId = input.link;
    const visited = new Set();
    while (linkId != null && !visited.has(linkId)) {
      visited.add(linkId);
      const link = node.graph.getLink?.(linkId) ?? node.graph.links?.[linkId];
      const source = link && node.graph.getNodeById(link.origin_id);
      if (!source) return null;
      const type = source.comfyClass || source.type || "";
      if (type === "Reroute" || type === "ShankReroutePrimitive") {
        linkId = source.inputs?.[0]?.link ?? null;
        continue;
      }
      return source;
    }
    return null;
  }

  function sourceValue(slot) {
    const source = resolveSourceNode(slot);
    if (!source) return null;
    const value = source.widgets?.find(item => item.name === "image")?.value;
    return typeof value === "string" && value.trim() ? value : null;
  }

  function sourcePreview(slot) {
    const source = resolveSourceNode(slot);
    if (!source) return null;
    const live = source.imgs?.[0];
    if (live instanceof HTMLImageElement) {
      const ready = live.complete && live.naturalWidth > 0;
      if (!ready && !live.dataset.shankCanvasHooked) {
        live.dataset.shankCanvasHooked = "1";
        live.addEventListener("load", () => {
          for (const state of states) {
            if (auto.has(state.slot) && resolveSourceNode(state.slot) === source) {
              fitToImage(state, { image: live, ready: true });
            }
          }
          render();
        }, { once: true });
      }
      return { image: live, ready };
    }
    const filename = sourceValue(slot);
    return filename ? shownImage(filename) : null;
  }

  function shownImage(filename) {
    let entry = images.get(filename);
    if (entry) return entry;
    entry = { image: new Image(), ready: false };
    images.set(filename, entry);
    const clean = filename.replace(/\s*\[(?:input|output|temp)\]\s*$/i, "").trim();
    const slash = clean.lastIndexOf("/");
    const query = new URLSearchParams({
      filename: slash >= 0 ? clean.slice(slash + 1) : clean,
      subfolder: slash >= 0 ? clean.slice(0, slash) : "",
    });
    const types = ["input", "output", "temp"];
    let attempt = 0;
    const load = () => {
      query.set("type", types[attempt]);
      entry.image.src = api.apiURL("/view?" + query.toString());
    };
    entry.image.addEventListener("load", () => {
      entry.ready = true;
      for (const state of states) {
        if (auto.has(state.slot) && sourceValue(state.slot) === filename) fitToImage(state, entry);
      }
      render();
    });
    entry.image.addEventListener("error", () => {
      attempt += 1;
      if (attempt < types.length) load();
      else entry.ready = false;
    });
    load();
    return entry;
  }

  function fitToImage(state, entry) {
    const width = entry.image.naturalWidth;
    const height = entry.image.naturalHeight;
    if (!width || !height) return;
    const canvasWidth = outWidth();
    const canvasHeight = outHeight();
    state.nw = 0.5;
    state.nh = state.nw * (height / width);
    const limit = (0.85 * canvasHeight) / canvasWidth;
    if (state.nh > limit) {
      const factor = limit / state.nh;
      state.nw *= factor;
      state.nh *= factor;
    }
  }

  function defaultState(slot) {
    const offset = (SLOTS.indexOf(slot) - 2) * 0.04;
    return { slot, nx: 0.5 + offset, ny: 0.5 + offset, nw: 0.5, nh: 0.5, rot: 0 };
  }

  function requestImage(state) {
    const entry = sourcePreview(state.slot);
    if (entry?.ready) fitToImage(state, entry);
  }

  function serialize() {
    return JSON.stringify(states.map(state => ({
      slot: state.slot,
      nx: Math.round(state.nx * 10000) / 10000,
      ny: Math.round(state.ny * 10000) / 10000,
      nw: Math.max(0.0001, Math.round(state.nw * 10000) / 10000),
      nh: Math.max(0.0001, Math.round(state.nh * 10000) / 10000),
      rot: Math.round(state.rot * 100) / 100,
    })));
  }

  function restore(value) {
    let parsed = [];
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = [];
    }
    const bySlot = new Map();
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item || typeof item !== "object" || !SLOTS.includes(item.slot) || bySlot.has(item.slot)) continue;
        bySlot.set(item.slot, {
          slot: item.slot,
          nx: numeric(item.nx, 0.5),
          ny: numeric(item.ny, 0.5),
          nw: Math.max(0.0001, numeric(item.nw, 0.5)),
          nh: Math.max(0.0001, numeric(item.nh, 0.5)),
          rot: numeric(item.rot, 0),
        });
      }
    }
    states = SLOTS.filter(slot => bySlot.has(slot)).map(slot => bySlot.get(slot));
    selected = null;
    auto.clear();
    render();
  }

  function syncSlots(prune) {
    const live = new Set(connected());
    if (prune) {
      states = states.filter(state => live.has(state.slot));
      if (selected && !live.has(selected)) selected = null;
    }
    const known = new Set(states.map(state => state.slot));
    for (const slot of live) {
      if (known.has(slot)) continue;
      const state = defaultState(slot);
      states.push(state);
      auto.add(slot);
      requestImage(state);
    }
    states.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
    render();
  }

  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncSlots(true), 0);
  }

  function frameOf(state) {
    return {
      x: state.nx * outWidth(),
      y: state.ny * outHeight(),
      w: state.nw * outWidth(),
      h: state.nh * outWidth(),
      rot: state.rot,
    };
  }

  function framePoints(frame) {
    const radians = (frame.rot * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const corners = CORNERS.map(([sx, sy]) => {
      const point = rotatePoint((sx * frame.w) / 2, (sy * frame.h) / 2, cos, sin);
      return { x: frame.x + point.x, y: frame.y + point.y };
    });
    const top = rotatePoint(0, -frame.h / 2, cos, sin);
    const mid = { x: frame.x + top.x, y: frame.y + top.y };
    const outward = rotatePoint(0, -1, cos, sin);
    const offset = ROTATE_OFFSET / Math.max(view.scale, 0.0001);
    return {
      corners,
      mid,
      rotation: { x: mid.x + outward.x * offset, y: mid.y + outward.y * offset },
    };
  }

  function localPoint(frame, point) {
    const radians = (-frame.rot * Math.PI) / 180;
    return rotatePoint(point.x - frame.x, point.y - frame.y, Math.cos(radians), Math.sin(radians));
  }

  function insideFrame(frame, point) {
    const local = localPoint(frame, point);
    return Math.abs(local.x) <= frame.w / 2 && Math.abs(local.y) <= frame.h / 2;
  }

  function hitHandles(frame, point) {
    const points = framePoints(frame);
    const radius = (HANDLE_RADIUS / Math.max(view.scale, 0.0001)) * 0.9;
    if (distance(point, points.rotation) <= radius * 1.5) return { type: "rotate" };
    for (let index = 0; index < points.corners.length; index++) {
      if (distance(point, points.corners[index]) <= radius) return { type: "resize", index };
    }
    return null;
  }

  function drawState(context, state, canvasWidth, canvasHeight) {
    const frame = frameOf(state);
    const entry = sourcePreview(state.slot);
    context.save();
    context.translate(frame.x, frame.y);
    context.rotate((frame.rot * Math.PI) / 180);
    context.beginPath();
    context.rect(-frame.w / 2, -frame.h / 2, frame.w, frame.h);
    context.save();
    context.clip();
    if (entry?.ready) {
      context.drawImage(entry.image, -frame.w / 2, -frame.h / 2, frame.w, frame.h);
    } else {
      context.fillStyle = "#262626";
      context.fillRect(-frame.w / 2, -frame.h / 2, frame.w, frame.h);
      context.fillStyle = "rgba(255,255,255,0.82)";
      context.font = `${Math.max(10 / view.scale, Math.min(frame.w, frame.h) * 0.12)}px sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(slotLabel(state.slot), 0, 0);
    }
    context.restore();
    context.strokeStyle = state.slot === selected ? "#4a9eff" : "rgba(255,255,255,0.45)";
    context.lineWidth = (state.slot === selected ? 2 : 1) / Math.max(view.scale, 0.0001);
    context.strokeRect(-frame.w / 2, -frame.h / 2, frame.w, frame.h);
    context.restore();
  }

  function drawSelection(context, state) {
    const frame = frameOf(state);
    const points = framePoints(frame);
    const radius = HANDLE_RADIUS / Math.max(view.scale, 0.0001);
    context.save();
    context.strokeStyle = "#4a9eff";
    context.fillStyle = "#4a9eff";
    context.lineWidth = 1 / Math.max(view.scale, 0.0001);
    context.setLineDash([4 / Math.max(view.scale, 0.0001), 4 / Math.max(view.scale, 0.0001)]);
    context.beginPath();
    context.moveTo(points.mid.x, points.mid.y);
    context.lineTo(points.rotation.x, points.rotation.y);
    context.stroke();
    context.setLineDash([]);
    for (const corner of points.corners) {
      context.beginPath();
      context.arc(corner.x, corner.y, radius, 0, Math.PI * 2);
      context.fill();
    }
    context.beginPath();
    context.arc(points.rotation.x, points.rotation.y, radius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function render() {
    const rect = surface.getBoundingClientRect();
    const cssWidth = rect.width;
    const cssHeight = rect.height;
    if (cssWidth < 2 || cssHeight < 2) return;
    const ratio = window.devicePixelRatio || 1;
    const bufferWidth = Math.max(1, Math.round(cssWidth * ratio));
    const bufferHeight = Math.max(1, Math.round(cssHeight * ratio));
    if (surface.width !== bufferWidth || surface.height !== bufferHeight) {
      surface.width = bufferWidth;
      surface.height = bufferHeight;
    }
    const context = surface.getContext("2d");
    if (!context) return;
    const canvasWidth = outWidth();
    const canvasHeight = outHeight();
    const scale = Math.min(cssWidth / canvasWidth, cssHeight / canvasHeight);
    const offX = (cssWidth - canvasWidth * scale) / 2;
    const offY = (cssHeight - canvasHeight * scale) / 2;
    view = { scale, offX, offY };
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, bufferWidth, bufferHeight);
    context.setTransform(scale * ratio, 0, 0, scale * ratio, offX * ratio, offY * ratio);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvasWidth, canvasHeight);
    if (states.length === 0) {
      context.fillStyle = "rgba(0,0,0,0.38)";
      context.font = `${Math.max(12 / Math.max(scale, 0.0001), Math.min(canvasWidth, canvasHeight) * 0.04)}px sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("Nối ảnh vào image_1..image_5 để kéo thả", canvasWidth / 2, canvasHeight / 2);
    }
    for (const state of states) drawState(context, state, canvasWidth, canvasHeight);
    const active = states.find(state => state.slot === selected);
    if (active) drawSelection(context, active);
  }

  function toOutput(event) {
    const rect = surface.getBoundingClientRect();
    const canvasWidth = outWidth();
    const canvasHeight = outHeight();
    const scale = Math.max(Math.min(rect.width / canvasWidth, rect.height / canvasHeight), 0.0001);
    view = {
      scale,
      offX: (rect.width - canvasWidth * scale) / 2,
      offY: (rect.height - canvasHeight * scale) / 2,
    };
    return {
      x: (event.clientX - rect.left - view.offX) / scale,
      y: (event.clientY - rect.top - view.offY) / scale,
    };
  }

  function topStateAt(point) {
    for (let index = states.length - 1; index >= 0; index--) {
      const state = states[index];
      if (insideFrame(frameOf(state), point)) return state;
    }
    return null;
  }

  function updateCursor(event) {
    if (drag) return;
    const point = toOutput(event);
    let cursor = "default";
    const active = states.find(state => state.slot === selected);
    if (active) {
      const hit = hitHandles(frameOf(active), point);
      if (hit?.type === "rotate") cursor = "grab";
      else if (hit?.type === "resize") cursor = RESIZE_CURSORS[hit.index];
      else if (insideFrame(frameOf(active), point)) cursor = "move";
    }
    if (cursor === "default") {
      for (let index = states.length - 1; index >= 0; index--) {
        if (insideFrame(frameOf(states[index]), point)) {
          cursor = "move";
          break;
        }
      }
    }
    surface.style.cursor = cursor;
  }

  function resizeState(state, start, point, canvasWidth) {
    const frame = start.frame;
    const radians = (-frame.rot * Math.PI) / 180;
    const local = rotatePoint(point.x - frame.x, point.y - frame.y, Math.cos(radians), Math.sin(radians));
    const [sx, sy] = CORNERS[start.index];
    const fixed = { x: (-sx * frame.w) / 2, y: (-sy * frame.h) / 2 };
    const minimum = MIN_OUTPUT_SIZE / Math.max(view.scale, 0.0001);
    const width = Math.max(minimum, (local.x - fixed.x) * sx);
    const height = Math.max(minimum, (local.y - fixed.y) * sy);
    const center = { x: fixed.x + (sx * width) / 2, y: fixed.y + (sy * height) / 2 };
    const world = rotatePoint(center.x, center.y, Math.cos((frame.rot * Math.PI) / 180), Math.sin((frame.rot * Math.PI) / 180));
    state.nw = width / canvasWidth;
    state.nh = height / canvasWidth;
    state.nx = (frame.x + world.x) / outWidth();
    state.ny = (frame.y + world.y) / outHeight();
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    const point = toOutput(event);
    const active = states.find(state => state.slot === selected);
    let target = null;
    let hit = null;
    if (active) {
      hit = hitHandles(frameOf(active), point);
      if (hit) target = active;
    }
    if (!target) {
      target = topStateAt(point);
      hit = target ? { type: "move" } : null;
    }
    if (!target) {
      selected = null;
      render();
      return;
    }
    selected = target.slot;
    auto.delete(target.slot);
    drag = {
      type: hit.type,
      index: hit.index,
      slot: target.slot,
      start: { ...target },
      frame: frameOf(target),
      point,
      angle: Math.atan2(point.y - frameOf(target).y, point.x - frameOf(target).x),
      started: false,
    };
    surface.setPointerCapture?.(event.pointerId);
    render();
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (!drag) {
      updateCursor(event);
      return;
    }
    const point = toOutput(event);
    if (!drag.started) {
      if (Math.hypot(point.x - drag.point.x, point.y - drag.point.y) * view.scale < 2) return;
      drag.started = true;
      node.graph?.beforeChange?.(node);
    }
    const state = states.find(item => item.slot === drag.slot);
    if (!state) return;
    const canvasWidth = outWidth();
    if (drag.type === "move") {
      state.nx = drag.start.nx + (point.x - drag.point.x) / canvasWidth;
      state.ny = drag.start.ny + (point.y - drag.point.y) / outHeight();
    } else if (drag.type === "resize") {
      resizeState(state, drag, point, canvasWidth);
    } else if (drag.type === "rotate") {
      const angle = Math.atan2(point.y - drag.frame.y, point.x - drag.frame.x);
      state.rot = drag.start.rot + ((angle - drag.angle) * 180) / Math.PI;
      if (event.shiftKey) state.rot = Math.round(state.rot / 15) * 15;
    }
    render();
    event.preventDefault();
  }

  function onPointerUp(event) {
    if (!drag) return;
    if (drag.started) node.graph?.afterChange?.(node);
    drag = null;
    if (surface.hasPointerCapture?.(event.pointerId)) surface.releasePointerCapture(event.pointerId);
    render();
    node.setDirtyCanvas(true, true);
  }

  function desiredHeight(width) {
    const aspect = outHeight() / Math.max(outWidth(), 1);
    return clamp(width * aspect, 120, 460);
  }

  function refreshSize() {
    const width = Math.max(node.size[0], 300);
    const height = Math.max(node.size[1], node.computeSize()[1], 160);
    if (width !== node.size[0] || height !== node.size[1]) node.setSize([width, height]);
    render();
  }

  function watchDimensions() {
    for (const key of ["width", "height"]) {
      const target = node.widgets?.find(item => item.name === key);
      if (!target || target.shankCanvasWatched) continue;
      target.shankCanvasWatched = true;
      const callback = target.callback;
      target.callback = function (...args) {
        const result = callback?.apply(this, args);
        refreshSize();
        return result;
      };
    }
  }

  surface.addEventListener("pointerdown", onPointerDown);
  surface.addEventListener("pointermove", onPointerMove);
  surface.addEventListener("pointerup", onPointerUp);
  surface.addEventListener("pointercancel", onPointerUp);
  surface.addEventListener("pointerleave", () => {
    if (!drag) surface.style.cursor = "default";
  });

  widget = node.addDOMWidget(name, "custom", container, {
    margin: 0,
    getValue: serialize,
    setValue: restore,
    getMinHeight: () => 120,
    getMaxHeight: () => 460,
  });
  widget.computeSize = width => [width, desiredHeight(width)];
  const onAnyExecuted = () => render();
  api.addEventListener("executed", onAnyExecuted);
  widget.onRemove = () => {
    observer.disconnect();
    api.removeEventListener("executed", onAnyExecuted);
  };
  watchDimensions();
  node.__shankCanvasWidget = widget;

  const observer = new ResizeObserver(() => render());
  observer.observe(container);

  const previousConnections = node.onConnectionsChange;
  node.onConnectionsChange = function (...args) {
    const result = previousConnections?.apply(this, args);
    scheduleSync();
    return result;
  };
  const previousConfigure = node.onConfigure;
  node.onConfigure = function (...args) {
    const result = previousConfigure?.apply(this, args);
    watchDimensions();
    syncSlots(false);
    scheduleSync();
    refreshSize();
    return result;
  };
  const previousWidgetChanged = node.onWidgetChanged;
  node.onWidgetChanged = function (name, ...args) {
    const result = previousWidgetChanged?.apply(this, [name, ...args]);
    if (name === "width" || name === "height") refreshSize();
    return result;
  };

  restore(options?.default ?? "[]");
  syncSlots(false);
  refreshSize();
  requestAnimationFrame(render);

  return { widget, minWidth: 300 };
}

app.registerExtension({
  name: "shanksimi.Canvas",
  init() {
    const style = document.createElement("style");
    style.textContent = `
      .shank-canvas-container,
      .shank-canvas-container > canvas {
        pointer-events: auto;
      }
    `;
    document.head.append(style);
  },
  getCustomWidgets() {
    return { SHANK_CANVAS: addCanvasWidget };
  },
  nodeCreated(node) {
    if (node.comfyClass !== "ShankCanvas" || node.__shankCanvasWidget) return;
    const layoutIndex = node.widgets?.findIndex(item => item.name === "layout") ?? -1;
    const original = layoutIndex >= 0 ? node.widgets[layoutIndex] : null;
    const initialValue = typeof original?.value === "string" ? original.value : "[]";
    if (original) {
      node.widgets.splice(layoutIndex, 1);
      original.onRemove?.();
      original.element?.remove();
    }
    const { widget } = addCanvasWidget(node, "layout", ["STRING", { default: initialValue }]);
    const addedIndex = node.widgets.indexOf(widget);
    if (layoutIndex >= 0 && addedIndex !== -1 && addedIndex !== layoutIndex) {
      node.widgets.splice(addedIndex, 1);
      node.widgets.splice(layoutIndex, 0, widget);
    }
  },
});
