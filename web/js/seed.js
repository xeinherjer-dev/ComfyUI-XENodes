import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";

const EXTENSION_NAME = "XENodes.Seed";
const NODE_NAME = "XENodes.Seed";
const STYLE_ID = "xe-seed-style";
const DOM_WIDGET_HEIGHT = 64;
const MIN_NODE_WIDTH = 175;

const SPECIAL_SEED_RANDOM = -1;
const SPECIAL_SEED_INCREMENT = -2;
const SPECIAL_SEED_DECREMENT = -3;
const SPECIAL_SEEDS = [SPECIAL_SEED_RANDOM, SPECIAL_SEED_INCREMENT, SPECIAL_SEED_DECREMENT];

const SEED_MIN = -1125899906842624;
const SEED_MAX = 1125899906842624;

const MODE_NEVER = 2;
const MODE_BYPASS = 4;

const SVG_NS = "http://www.w3.org/2000/svg";

function ensureSeedStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const styleEl = document.createElement("style");
    styleEl.id = STYLE_ID;
    styleEl.textContent = `
        .xe-seed-container {
            display: flex;
            flex-direction: column;
            gap: 3px;
            background: transparent;
            border: none;
            padding: 0;
            margin: 0 2px;
            width: calc(100% - 4px);
            box-sizing: border-box;
            min-width: 0;
            overflow: hidden;
            font-family: inherit;
        }
        .xe-seed-actions {
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .xe-seed-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            width: 100%;
            height: 19px;
            padding: 0 6px;
            border-radius: 4px;
            border: 1px solid rgba(255, 255, 255, 0.12);
            background: rgba(255, 255, 255, 0.05);
            color: #d8dee6;
            font-size: 10.5px;
            font-weight: 500;
            line-height: 1;
            cursor: pointer;
            outline: none;
            transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.08s ease;
            user-select: none;
            white-space: nowrap;
            box-sizing: border-box;
            min-width: 0;
            overflow: hidden;
        }
        .xe-seed-btn:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.11);
            border-color: rgba(255, 255, 255, 0.24);
            color: #ffffff;
        }
        .xe-seed-btn:active:not(:disabled) {
            transform: translateY(0.5px);
        }
        .xe-seed-btn.is-active {
            background: rgba(74, 144, 226, 0.24);
            border-color: #4A90E2;
            color: #ffffff;
            box-shadow: inset 0 0 0 1px rgba(74, 144, 226, 0.25);
        }
        .xe-seed-btn.is-active:hover:not(:disabled) {
            background: rgba(74, 144, 226, 0.34);
        }
        .xe-seed-last-btn {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 5px;
            width: 100%;
            height: 19px;
            padding: 0 6px;
            border-radius: 4px;
            border: 1px solid rgba(255, 255, 255, 0.08);
            background: rgba(20, 20, 22, 0.55);
            color: #cfd6e0;
            font-size: 10.5px;
            cursor: pointer;
            outline: none;
            transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
            user-select: none;
            box-sizing: border-box;
            min-width: 0;
            overflow: hidden;
        }
        .xe-seed-last-btn:hover:not(:disabled) {
            background: rgba(74, 144, 226, 0.16);
            border-color: rgba(74, 144, 226, 0.65);
            color: #ffffff;
        }
        .xe-seed-last-btn:disabled,
        .xe-seed-last-btn.is-disabled {
            opacity: 0.45;
            cursor: default;
            color: #8b94a2;
        }
        .xe-seed-last-main {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
            overflow: hidden;
        }
        .xe-seed-last-text {
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 10.5px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .xe-seed-apply-badge {
            flex-shrink: 0;
            padding: 0 4px;
            border-radius: 3px;
            background: rgba(74, 144, 226, 0.22);
            border: 1px solid rgba(74, 144, 226, 0.55);
            color: #8ec5ff;
            font-size: 9px;
            font-weight: 600;
            letter-spacing: 0.02em;
            line-height: 1.25;
        }
        .xe-seed-icon {
            width: 11px;
            height: 11px;
            flex-shrink: 0;
            display: block;
        }
    `;
    document.head.appendChild(styleEl);
}

function createSvgIcon(elements) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.4");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.classList.add("xe-seed-icon");
    for (const spec of elements) {
        const el = document.createElementNS(SVG_NS, spec.tag);
        for (const [key, val] of Object.entries(spec.attrs)) {
            el.setAttribute(key, String(val));
        }
        svg.appendChild(el);
    }
    return svg;
}

function createAutoIcon() {
    return createSvgIcon([
        { tag: "path", attrs: { d: "M2 4.5h2.5l2.3 3.5-2.3 3.5H2" } },
        { tag: "path", attrs: { d: "M14 4.5h-2.5L9.2 8l2.3 3.5H14" } },
        { tag: "path", attrs: { d: "M12.2 2.8L14 4.5l-1.8 1.7" } },
        { tag: "path", attrs: { d: "M12.2 9.8L14 11.5l-1.8 1.7" } },
    ]);
}

function createRollIcon() {
    return createSvgIcon([
        { tag: "rect", attrs: { x: 2.5, y: 2.5, width: 11, height: 11, rx: 2.2 } },
        { tag: "circle", attrs: { cx: 5.7, cy: 5.7, r: 0.75, fill: "currentColor", stroke: "none" } },
        { tag: "circle", attrs: { cx: 10.3, cy: 5.7, r: 0.75, fill: "currentColor", stroke: "none" } },
        { tag: "circle", attrs: { cx: 8, cy: 8, r: 0.75, fill: "currentColor", stroke: "none" } },
        { tag: "circle", attrs: { cx: 5.7, cy: 10.3, r: 0.75, fill: "currentColor", stroke: "none" } },
        { tag: "circle", attrs: { cx: 10.3, cy: 10.3, r: 0.75, fill: "currentColor", stroke: "none" } },
    ]);
}

function createHistoryIcon() {
    return createSvgIcon([
        { tag: "path", attrs: { d: "M3 8a5 5 0 1 0 1.4-3.5" } },
        { tag: "path", attrs: { d: "M3 2.5v2.6h2.6" } },
        { tag: "path", attrs: { d: "M8 5.4v2.8l1.9 1.1" } },
    ]);
}

function isMutedOrBypassed(node) {
    const neverMode = globalThis.LiteGraph?.NEVER ?? MODE_NEVER;
    return node.mode === neverMode || node.mode === MODE_NEVER || node.mode === MODE_BYPASS;
}

function getInnerGraph(node) {
    return node?.subgraph || node?.inner_graph || node?.getInnerGraph?.() || null;
}

/**
 * Collects all active XENodes.Seed nodes from the root graph and its subgraphs
 * along with their hierarchical execution IDs (e.g. "12:3").
 */
function collectSeedNodesWithIds(graph, prefix = "", results = [], visited = new Set()) {
    if (!graph || visited.has(graph)) return results;
    visited.add(graph);

    const nodes = graph._nodes || graph.nodes || [];
    for (const node of nodes) {
        if (!node) continue;
        const fullId = prefix ? `${prefix}:${node.id}` : String(node.id);
        const nodeType = node.type || node.comfyClass || node.constructor?.comfyClass;
        if (nodeType === NODE_NAME) {
            results.push({ node, fullId });
        }
        const innerGraph = getInnerGraph(node);
        if (innerGraph) {
            collectSeedNodesWithIds(innerGraph, fullId, results, visited);
        }
    }
    return results;
}

/**
 * Finds a serialized node inside workflow metadata by hierarchical ID (including subgraphs).
 */
function findWorkflowNodeByFullId(workflow, fullId) {
    if (!workflow || typeof workflow !== "object" || fullId == null) return null;
    const nodeIds = String(fullId).split(":");
    let nodesList = Array.isArray(workflow.nodes) ? workflow.nodes : [];
    const subgraphs = workflow.definitions?.subgraphs;

    let found = null;
    for (let i = 0; i < nodeIds.length; i++) {
        const targetId = nodeIds[i];
        found = nodesList.find((n) => n && String(n.id) === targetId) || null;
        if (!found) return null;

        if (i < nodeIds.length - 1) {
            let subDef = null;
            if (Array.isArray(subgraphs)) {
                subDef = subgraphs.find(
                    (sg) => sg && (sg.id === found.type || sg.name === found.type)
                ) || null;
            } else if (subgraphs && typeof subgraphs === "object") {
                subDef = subgraphs[found.type] || null;
            }
            nodesList = Array.isArray(subDef?.nodes) ? subDef.nodes : [];
        }
    }
    return found;
}

function applySeedsToPrompt(promptData) {
    if (!promptData || typeof promptData !== "object") return;
    const output = promptData.output;
    const workflow = promptData.workflow;
    if (!output || !workflow) return;

    const rootGraph = app.rootGraph ?? app.graph;
    if (!rootGraph) return;

    const seedEntries = collectSeedNodesWithIds(rootGraph);
    for (const { node, fullId } of seedEntries) {
        if (isMutedOrBypassed(node) || !node.seedWidget) continue;

        let resolvedFullId = fullId;
        if (!output[resolvedFullId]) {
            const suffix = `:${node.id}`;
            const fallbackId = Object.keys(output).find((k) => k === String(node.id) || k.endsWith(suffix));
            if (!fallbackId) continue;
            resolvedFullId = fallbackId;
        }

        const seedWidgetName = node.seedWidget.name || "seed";
        const outputInputs = output[resolvedFullId]?.inputs;
        if (
            !outputInputs ||
            outputInputs[seedWidgetName] === undefined ||
            Array.isArray(outputInputs[seedWidgetName])
        ) {
            continue;
        }

        const workflowNode = findWorkflowNodeByFullId(workflow, resolvedFullId);
        if (!workflowNode) continue;

        const seedToUse = node.getSeedToUse();
        const serializableWidgets = (node.widgets || []).filter(
            (w) => w && w.serialize !== false && w.options?.serialize !== false
        );
        let serializedSeedIndex = serializableWidgets.indexOf(node.seedWidget);
        if (serializedSeedIndex < 0) {
            serializedSeedIndex = 0;
        }

        if (Array.isArray(workflowNode.widgets_values)) {
            workflowNode.widgets_values[serializedSeedIndex] = seedToUse;
        }
        if (
            workflowNode.widgets_values_named &&
            typeof workflowNode.widgets_values_named === "object" &&
            !Array.isArray(workflowNode.widgets_values_named)
        ) {
            workflowNode.widgets_values_named[seedWidgetName] = seedToUse;
        }
        outputInputs[seedWidgetName] = seedToUse;

        node.updateLastSeedState?.(seedToUse);
    }
}

function createSeedDomControls(node) {
    ensureSeedStyles();

    const container = document.createElement("div");
    container.className = "xe-seed-container";

    const actionsRow = document.createElement("div");
    actionsRow.className = "xe-seed-actions";

    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.className = "xe-seed-btn";
    autoBtn.setAttribute("data-xe-seed-action", "auto");
    autoBtn.title = "Randomize seed automatically on each queue (-1)";
    const autoLabel = document.createElement("span");
    autoLabel.textContent = "Auto";
    autoBtn.appendChild(createAutoIcon());
    autoBtn.appendChild(autoLabel);
    autoBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        node.setSeedValue(SPECIAL_SEED_RANDOM);
    });

    const rollBtn = document.createElement("button");
    rollBtn.type = "button";
    rollBtn.className = "xe-seed-btn";
    rollBtn.setAttribute("data-xe-seed-action", "roll");
    rollBtn.title = "Generate a new fixed random seed";
    const rollLabel = document.createElement("span");
    rollLabel.textContent = "Roll";
    rollBtn.appendChild(createRollIcon());
    rollBtn.appendChild(rollLabel);
    rollBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        node.setSeedValue(node.generateRandomSeed());
    });

    actionsRow.appendChild(autoBtn);
    actionsRow.appendChild(rollBtn);

    const lastBtn = document.createElement("button");
    lastBtn.type = "button";
    lastBtn.className = "xe-seed-last-btn is-disabled";
    lastBtn.setAttribute("data-xe-seed-action", "last");
    lastBtn.title = "Apply the last queued seed";
    lastBtn.disabled = true;

    const lastMain = document.createElement("span");
    lastMain.className = "xe-seed-last-main";
    const lastText = document.createElement("span");
    lastText.className = "xe-seed-last-text";
    lastText.textContent = "Last: —";
    lastMain.appendChild(createHistoryIcon());
    lastMain.appendChild(lastText);

    const applyBadge = document.createElement("span");
    applyBadge.className = "xe-seed-apply-badge";
    applyBadge.textContent = "Apply";
    applyBadge.style.display = "none";

    lastBtn.appendChild(lastMain);
    lastBtn.appendChild(applyBadge);
    lastBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (node.lastSeed != null) {
            node.setSeedValue(node.lastSeed);
        }
    });

    container.appendChild(actionsRow);
    container.appendChild(lastBtn);

    return { container, autoBtn, rollBtn, lastBtn, lastText, applyBadge };
}

app.registerExtension({
    name: EXTENSION_NAME,

    async setup() {
        if (!api.__xeSeedQueuePromptWrapped && typeof api.queuePrompt === "function") {
            api.__xeSeedQueuePromptWrapped = true;
            const origQueuePrompt = api.queuePrompt;
            api.queuePrompt = async function (index, prompt, ...args) {
                try {
                    applySeedsToPrompt(prompt);
                } catch (err) {
                    console.error("[XENodes.Seed] Failed to apply seeds to prompt:", err);
                }
                return origQueuePrompt.apply(this, [index, prompt, ...args]);
            };
        }
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_NAME) return;

        nodeType.exposedActions = ["Auto Random", "Use Last Seed"];
        nodeType["@randomMax"] = { type: "number" };
        nodeType["@randomMin"] = { type: "number" };

        const originalOnNodeCreated = nodeType.prototype.onNodeCreated;
        const originalOnPropertyChanged = nodeType.prototype.onPropertyChanged;
        const originalConfigure = nodeType.prototype.configure;
        const originalHandleAction = nodeType.prototype.handleAction;

        nodeType.prototype.onNodeCreated = function () {
            if (originalOnNodeCreated) {
                originalOnNodeCreated.apply(this, arguments);
            }

            this.serialize_widgets = true;
            this.properties = this.properties || {};
            this.properties.randomMin = this.properties.randomMin ?? 0;
            this.properties.randomMax = this.properties.randomMax ?? SEED_MAX;

            this.lastSeed = undefined;

            this.widgets = this.widgets || [];
            for (let i = this.widgets.length - 1; i >= 0; i--) {
                const w = this.widgets[i];
                if (!w) continue;
                if (w.name === "seed") {
                    this.seedWidget = w;
                    this.seedWidget.value = SPECIAL_SEED_RANDOM;
                } else if (w.name === "control_after_generate") {
                    this.widgets.splice(i, 1);
                }
            }

            if (this.seedWidget && !this.seedWidget.__xeSeedCallbackWrapped) {
                const origCallback = this.seedWidget.callback;
                this.seedWidget.callback = (...args) => {
                    const res = origCallback?.apply(this.seedWidget, args);
                    this.syncSeedUI?.();
                    return res;
                };
                this.seedWidget.__xeSeedCallbackWrapped = true;
            }

            this._seedUI = createSeedDomControls(this);
            this._seedDomWidget = this.addDOMWidget(
                "xe_seed_controls",
                "XE_SEED_UI",
                this._seedUI.container,
                {
                    serialize: false,
                    getValue: () => null,
                    setValue: () => {},
                    getMinHeight: () => DOM_WIDGET_HEIGHT,
                }
            );
            if (this._seedDomWidget) {
                this._seedDomWidget.serialize = false;
                this._seedDomWidget.computeLayoutSize = () => ({
                    minHeight: DOM_WIDGET_HEIGHT,
                    minWidth: 0,
                });
            }

            const originalComputeSize = this.computeSize;
            this.computeSize = function () {
                const computed = originalComputeSize
                    ? originalComputeSize.apply(this, arguments)
                    : [MIN_NODE_WIDTH, 100];
                return [MIN_NODE_WIDTH, computed[1]];
            };
            if (this.setSize) {
                this.setSize(this.computeSize());
            }

            this.syncSeedUI();
        };

        nodeType.prototype.onPropertyChanged = function (prop, value) {
            if (originalOnPropertyChanged) {
                originalOnPropertyChanged.apply(this, arguments);
            }
            if (prop === "randomMax") {
                const num = Number(value);
                if (Number.isFinite(num)) {
                    this.properties.randomMax = Math.min(SEED_MAX, num);
                }
            } else if (prop === "randomMin") {
                const num = Number(value);
                if (Number.isFinite(num)) {
                    this.properties.randomMin = Math.max(SEED_MIN, num);
                }
            }
            return true;
        };

        nodeType.prototype.configure = function (info) {
            if (originalConfigure) {
                originalConfigure.apply(this, arguments);
            }
            this.syncSeedUI?.();
        };

        nodeType.prototype.setSeedValue = function (val) {
            if (!this.seedWidget) return;
            this.seedWidget.value = val;
            this.syncSeedUI();
            (this.graph || app.graph)?.setDirtyCanvas?.(true, true);
        };

        nodeType.prototype.syncSeedUI = function () {
            if (!this._seedUI) return;
            const { autoBtn, lastBtn, lastText, applyBadge } = this._seedUI;
            const currentVal = Number(this.seedWidget?.value);
            const isAuto = currentVal === SPECIAL_SEED_RANDOM;

            autoBtn.classList.toggle("is-active", isAuto);

            const hasLast = this.lastSeed != null;
            const canApplyLast = hasLast && this.lastSeed != currentVal;
            lastText.textContent = hasLast ? `Last: ${this.lastSeed}` : "Last: —";
            lastBtn.disabled = !canApplyLast;
            lastBtn.classList.toggle("is-disabled", !canApplyLast);
            applyBadge.style.display = canApplyLast ? "inline-flex" : "none";
        };

        nodeType.prototype.handleAction = async function (action) {
            if (action === "Auto Random") {
                this.setSeedValue(SPECIAL_SEED_RANDOM);
                return;
            }
            if (action === "Use Last Seed") {
                if (this.lastSeed != null) {
                    this.setSeedValue(this.lastSeed);
                }
                return;
            }
            if (originalHandleAction) {
                return originalHandleAction.apply(this, arguments);
            }
        };

        nodeType.prototype.generateRandomSeed = function () {
            const opts = this.seedWidget?.options || {};
            let step = opts.step2;
            if (step == null) {
                const rawStep = Number(opts.step || 1);
                step = rawStep >= 10 ? rawStep / 10 : rawStep;
            }
            step = Math.max(1, Math.round(Number(step) || 1));

            let randomMin = Number(this.properties?.randomMin ?? 0);
            let randomMax = Number(this.properties?.randomMax ?? SEED_MAX);
            if (!Number.isFinite(randomMin)) randomMin = 0;
            if (!Number.isFinite(randomMax)) randomMax = SEED_MAX;
            if (randomMax < randomMin) randomMax = randomMin;

            const stepsCount = Math.floor((randomMax - randomMin) / step) + 1;
            let seed = Math.floor(Math.random() * Math.max(1, stepsCount)) * step + randomMin;
            if (SPECIAL_SEEDS.includes(seed)) {
                seed = 0;
            }
            return seed;
        };

        nodeType.prototype.getSeedToUse = function () {
            const inputSeed = Number(this.seedWidget?.value);
            let seedToUse = null;

            if (SPECIAL_SEEDS.includes(inputSeed)) {
                if (typeof this.lastSeed === "number" && !SPECIAL_SEEDS.includes(this.lastSeed)) {
                    if (inputSeed === SPECIAL_SEED_INCREMENT) {
                        seedToUse = this.lastSeed + 1;
                    } else if (inputSeed === SPECIAL_SEED_DECREMENT) {
                        seedToUse = this.lastSeed - 1;
                    }
                }
                if (seedToUse == null || SPECIAL_SEEDS.includes(seedToUse)) {
                    seedToUse = this.generateRandomSeed();
                }
            }

            return seedToUse ?? inputSeed;
        };

        nodeType.prototype.updateLastSeedState = function (seedToUse) {
            this.lastSeed = seedToUse;
            this.syncSeedUI();
            (this.graph || app.graph)?.setDirtyCanvas?.(true, false);
        };
    },
});
