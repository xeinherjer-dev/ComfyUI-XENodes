import { app } from "../../../scripts/app.js";
import { ComfyWidgets } from "../../../scripts/widgets.js";

const SHOW_ANY_NODE_ID = "XENodes.ShowAny";
const PREVIEW_WIDGET_NAME = "text_preview";

function formatPreviewText(text) {
    if (text == null) return "";
    const items = Array.isArray(text) ? text.flat(Infinity) : [text];
    return items
        .filter((item) => item != null)
        .map((item) => (typeof item === "string" ? item : String(item)))
        .join("\n");
}

function ensurePreviewWidget(node) {
    let widget = node.widgets?.find((w) => w.is_xenode_preview);
    if (!widget) {
        widget = ComfyWidgets["STRING"](
            node,
            PREVIEW_WIDGET_NAME,
            ["STRING", { multiline: true }],
            app
        )?.widget;
        if (widget) {
            if (widget.element) {
                widget.element.readOnly = true;
                widget.element.style.opacity = "0.8";
            }
            widget.is_xenode_preview = true;
        }
    }
    return widget;
}

function updatePreview(node, text) {
    const widget = ensurePreviewWidget(node);
    if (!widget) return;
    const formatted = formatPreviewText(text);
    const changed = widget.value !== formatted;
    widget.value = formatted;

    if (!changed) return;

    requestAnimationFrame(() => {
        if (node.computeSize && node.setSize) {
            const sz = node.computeSize();
            node.setSize([
                Math.max(node.size?.[0] ?? 0, sz[0]),
                Math.max(node.size?.[1] ?? 0, sz[1]),
            ]);
            (node.graph || app.graph)?.setDirtyCanvas?.(true, true);
        }
    });
}

function getDirectNode(graph, rawId) {
    if (!graph || rawId == null) return null;
    let node = graph.getNodeById?.(rawId) ?? null;
    if (!node && /^\d+$/.test(rawId)) {
        node = graph.getNodeById?.(Number(rawId)) ?? null;
    }
    if (!node && Array.isArray(graph._nodes)) {
        node = graph._nodes.find((n) => n && String(n.id) === rawId) ?? null;
    }
    return node;
}

function findNodeInGraph(graph, locatorOrExecId) {
    if (!graph || locatorOrExecId == null) return null;
    const raw = String(locatorOrExecId);
    const direct = getDirectNode(graph, raw);
    if (direct) return direct;

    const colonIdx = raw.indexOf(":");
    if (colonIdx === -1) return null;

    const prefix = raw.slice(0, colonIdx);
    const rest = raw.slice(colonIdx + 1);

    const sgMap = graph.subgraphs || graph._subgraphs;
    const subByUuid = sgMap?.get?.(prefix) ?? (sgMap && Object.prototype.hasOwnProperty.call(sgMap, prefix) ? sgMap[prefix] : null);
    if (subByUuid) {
        const found = findNodeInGraph(subByUuid, rest);
        if (found) return found;
    }

    const parentNode = getDirectNode(graph, prefix);
    const innerGraph = parentNode?.subgraph || parentNode?.inner_graph || parentNode?.getInnerGraph?.();
    if (innerGraph) {
        const found = findNodeInGraph(innerGraph, rest);
        if (found) return found;
    }

    const nodesList = graph._nodes || graph.nodes || [];
    for (const n of nodesList) {
        const sg = n?.subgraph || n?.inner_graph || n?.getInnerGraph?.();
        if (sg && (sg.id === prefix || n.type === prefix)) {
            const found = findNodeInGraph(sg, rest);
            if (found) return found;
        }
    }

    return null;
}

app.registerExtension({
    name: SHOW_ANY_NODE_ID,
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== SHOW_ANY_NODE_ID) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const res = onNodeCreated?.apply(this, arguments);
            ensurePreviewWidget(this);
            return res;
        };

        const onExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            onExecuted?.apply(this, arguments);
            if (message?.text !== undefined) {
                updatePreview(this, message.text);
            }
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            onConfigure?.apply(this, arguments);
            const vals = info?.widgets_values;
            if (Array.isArray(vals) && vals.length > 0) {
                const strings = vals.filter((v) => typeof v === "string");
                if (strings.length > 0) {
                    updatePreview(this, strings);
                    return;
                }
            }
            const named = info?.widgets_values_named;
            if (
                named &&
                typeof named === "object" &&
                Object.prototype.hasOwnProperty.call(named, PREVIEW_WIDGET_NAME) &&
                typeof named[PREVIEW_WIDGET_NAME] === "string"
            ) {
                updatePreview(this, named[PREVIEW_WIDGET_NAME]);
            }
        };

        const serialize = nodeType.prototype.serialize;
        nodeType.prototype.serialize = function () {
            const data = serialize?.apply(this, arguments);
            const widget = this.widgets?.find((w) => w.is_xenode_preview);
            if (data && widget?.value) {
                if (!Array.isArray(data.widgets_values) || data.widgets_values.length === 0) {
                    data.widgets_values = [widget.value];
                }
                if (data.widgets_values_named && typeof data.widgets_values_named === "object") {
                    data.widgets_values_named[PREVIEW_WIDGET_NAME] = widget.value;
                }
            }
            return data;
        };
    },
    onNodeOutputsUpdated(nodeOutputs) {
        if (!nodeOutputs || typeof nodeOutputs !== "object") return;
        const rootGraph = app.rootGraph || app.graph;
        if (!rootGraph) return;

        for (const [nodeId, output] of Object.entries(nodeOutputs)) {
            if (!output || typeof output !== "object" || output.text === undefined) continue;
            const node = findNodeInGraph(rootGraph, nodeId);
            if (!node) continue;
            if (node.comfyClass !== SHOW_ANY_NODE_ID && node.type !== SHOW_ANY_NODE_ID) continue;
            updatePreview(node, output.text);
        }
    },
});
