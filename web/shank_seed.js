import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { ComfyWidgets } from "../../scripts/widgets.js";

const SPECIAL_SEED_RANDOM = -1;
const SPECIAL_SEED_INCREMENT = -2;
const SPECIAL_SEED_DECREMENT = -3;
const SPECIAL_SEEDS = [SPECIAL_SEED_RANDOM, SPECIAL_SEED_INCREMENT, SPECIAL_SEED_DECREMENT];
const RANDOM_MIN = 0;
const RANDOM_MAX = 1125899906842624;

const lastSeedByNode = new WeakMap();
const trackedNodes = new Set();

function generateRandomSeed(seedWidget) {
  const step = Number(seedWidget?.options?.step) || 1;
  const range = Math.floor((RANDOM_MAX - RANDOM_MIN) / step) + 1;
  let seed = Math.floor(Math.random() * range) * step + RANDOM_MIN;
  if (SPECIAL_SEEDS.includes(seed)) seed = 0;
  return seed;
}

function getSeedWidget(node) {
  return (node.widgets || []).find((w) => w.name === "seed");
}

function addLastSeedValue(node) {
  const state = node.__shankSeedState;
  if (!state || state.lastSeedValue) return;
  try {
    const widget = ComfyWidgets["STRING"](node, "last_seed", ["STRING", { multiline: true }], app).widget;
    widget.inputEl.readOnly = true;
    widget.inputEl.style.fontSize = "0.75rem";
    widget.inputEl.style.textAlign = "center";
    state.lastSeedValue = widget;
    node.computeSize?.();
  } catch (e) {
    console.warn("[ShankSeed] cannot add last seed widget:", e);
  }
}

function removeLastSeedValue(node) {
  const state = node.__shankSeedState;
  if (!state || !state.lastSeedValue) return;
  try {
    const widget = state.lastSeedValue;
    widget.inputEl?.remove();
    const idx = node.widgets.indexOf(widget);
    if (idx >= 0) node.widgets.splice(idx, 1);
    state.lastSeedValue = null;
    node.computeSize?.();
  } catch (e) {
    // ignore
  }
}

function patchNodeType(nodeType) {
  const origOnNodeCreated = nodeType.prototype.onNodeCreated;
  nodeType.prototype.onNodeCreated = function () {
    const result = origOnNodeCreated ? origOnNodeCreated.apply(this, arguments) : undefined;

    const seedWidget = getSeedWidget(this);
    if (!seedWidget) return result;

    for (let i = this.widgets.length - 1; i >= 0; i--) {
      if (this.widgets[i].name === "control_after_generate") this.widgets.splice(i, 1);
    }

    seedWidget.value = SPECIAL_SEED_RANDOM;

    this.addWidget(
      "button",
      "🎲 Randomize Each Time",
      "",
      () => {
        seedWidget.value = SPECIAL_SEED_RANDOM;
        seedWidget.callback?.(seedWidget.value);
        this.setDirtyCanvas?.(true, true);
      },
      { serialize: false },
    );

    this.addWidget(
      "button",
      "🎲 New Fixed Random",
      "",
      () => {
        seedWidget.value = generateRandomSeed(seedWidget);
        seedWidget.callback?.(seedWidget.value);
        this.setDirtyCanvas?.(true, true);
      },
      { serialize: false },
    );

    const lastButton = this.addWidget(
      "button",
      "♻️ Use Last Queued Seed",
      "",
      () => {
        const last = lastSeedByNode.get(this);
        if (last != null) {
          seedWidget.value = last;
          seedWidget.callback?.(last);
        }
        lastButton.disabled = true;
        lastButton.label = "♻️ Use Last Queued Seed";
        this.setDirtyCanvas?.(true, true);
      },
      { serialize: false },
    );
    lastButton.disabled = true;
    lastButton.label = "♻️ Use Last Queued Seed";

    const state = {
      node: this,
      seedWidget,
      lastButton,
      lastSeedValue: null,
    };
    this.__shankSeedState = state;
    trackedNodes.add(state);

    if (this.properties?.["showLastSeed"]) addLastSeedValue(this);
    return result;
  };

  const origGetExtraMenuOptions = nodeType.prototype.getExtraMenuOptions;
  nodeType.prototype.getExtraMenuOptions = function (canvas, options) {
    const result = origGetExtraMenuOptions ? origGetExtraMenuOptions.apply(this, arguments) : [];
    options.push({
      content: "Show/Hide Last Seed Value",
      callback: () => {
        this.properties["showLastSeed"] = !this.properties["showLastSeed"];
        if (this.properties["showLastSeed"]) addLastSeedValue(this);
        else removeLastSeedValue(this);
      },
    });
    return result;
  };

  const origOnRemoved = nodeType.prototype.onRemoved;
  nodeType.prototype.onRemoved = function () {
    const result = origOnRemoved ? origOnRemoved.apply(this, arguments) : undefined;
    if (this.__shankSeedState) {
      trackedNodes.delete(this.__shankSeedState);
      this.__shankSeedState = null;
    }
    lastSeedByNode.delete(this);
    return result;
  };
}

function findWorkflowNode(workflow, fullId, leafId) {
  const rootMatch = (workflow?.nodes || []).find((n) => String(n.id) === fullId);
  if (rootMatch) return rootMatch;
  const subgraphs = workflow?.definitions?.subgraphs;
  if (!Array.isArray(subgraphs)) return null;
  for (const subgraph of subgraphs) {
    const match = (subgraph?.nodes || []).find(
      (n) => n?.type === "ShankSeed" && String(n.id) === leafId,
    );
    if (match) return match;
  }
  return null;
}

function handleQueueBefore(event) {
  const { workflow, output } = event.detail || {};
  if (!output) return;

  for (const state of trackedNodes) {
    const node = state.node;
    if (!node || !node.graph || node.id == null) continue;
    const leafId = String(node.id);
    const fullId = output[leafId]?.inputs?.seed !== undefined
      ? leafId
      : Object.keys(output).find(
        (key) => key.endsWith(`:${leafId}`) && output[key]?.class_type === "ShankSeed" && output[key]?.inputs?.seed !== undefined,
      );
    if (!fullId) continue;
    const outputInputs = output[fullId]?.inputs;
    if (!outputInputs || outputInputs["seed"] === undefined) continue;

    const inputSeed = Number(state.seedWidget.value);
    let seedToUse = inputSeed;

    if (SPECIAL_SEEDS.includes(inputSeed)) {
      const last = lastSeedByNode.get(node);
      if (typeof last === "number" && !SPECIAL_SEEDS.includes(last)) {
        if (inputSeed === SPECIAL_SEED_INCREMENT) seedToUse = last + 1;
        else if (inputSeed === SPECIAL_SEED_DECREMENT) seedToUse = last - 1;
      }
      if (seedToUse == null || SPECIAL_SEEDS.includes(seedToUse)) {
        seedToUse = generateRandomSeed(state.seedWidget);
      }
    }

    outputInputs["seed"] = seedToUse;

    const workflowNode = findWorkflowNode(workflow, fullId, leafId);
    if (workflowNode) {
      const idx = node.widgets?.indexOf(state.seedWidget) ?? -1;
      if (Array.isArray(workflowNode.widgets_values)
        && idx >= 0 && idx < workflowNode.widgets_values.length) {
        workflowNode.widgets_values[idx] = seedToUse;
      } else if (workflowNode.widgets_values && typeof workflowNode.widgets_values === "object") {
        workflowNode.widgets_values.seed = seedToUse;
      }
      const named = workflowNode.widgets_values_named;
      if (named && typeof named === "object" && !Array.isArray(named)) {
        named.seed = seedToUse;
      }
    }

    lastSeedByNode.set(node, seedToUse);

    if (state.lastButton) {
      const changed = seedToUse !== inputSeed;
      state.lastButton.label = changed ? `♻️ ${seedToUse}` : "♻️ Use Last Queued Seed";
      state.lastButton.disabled = !changed;
    }
    if (state.lastSeedValue) {
      state.lastSeedValue.value = `Last Seed: ${seedToUse}`;
    }
    node.setDirtyCanvas?.(true, true);
  }
}

if (!api.__shankQueuePatched) {
  const originalQueuePrompt = api.queuePrompt;
  api.queuePrompt = async function (index, prompt, ...args) {
    try {
      window.dispatchEvent(
        new CustomEvent("shank-api-queue-prompt-before", {
          detail: { workflow: prompt?.workflow, output: prompt?.output },
        }),
      );
    } catch (e) {
      console.warn("[ShankSeed] queue event failed:", e);
    }
    return originalQueuePrompt.apply(api, [index, prompt, ...args]);
  };
  api.__shankQueuePatched = true;
  window.addEventListener("shank-api-queue-prompt-before", handleQueueBefore);
}

app.registerExtension({
  name: "shanksimi.Seed",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name === "ShankSeed") {
      patchNodeType(nodeType);
    }
  },
});