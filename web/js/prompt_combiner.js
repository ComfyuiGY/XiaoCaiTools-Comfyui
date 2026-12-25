// web/js/prompt_combiner.js
import { app } from "../../../scripts/app.js";

const SUPPORTED = ["PromptCombiner", "AnimaPromptCombinerT8"];
const MAX_PARTS = 20;
const MIN_PART_HEIGHT = 46;
const DEFAULT_PART_HEIGHT = 64;
// 普通版固定头部高度
const FIXED_HEADER_HEIGHT = 95;
// 接入点版：每个输入槽高度 + 固定控件区高度
const SLOT_HEIGHT = 22;
const SLOT_HEADER_HEIGHT = 50;

function markDirty() {
    app.graph?.setDirtyCanvas?.(true, false);
    app.canvas?.setDirty?.(true, false);
}

/**
 * 接入点版：按 接入数量 动态增删 段落_N 输入 slot（保留已有连线）
 */
function updatePartSlots(node, targetCount) {
    if (!node || !node.inputs) return;
    targetCount = Math.max(2, Math.min(MAX_PARTS, parseInt(targetCount) || 2));

    const connections = {};
    for (const input of node.inputs) {
        if (input.link !== null && input.name && input.name.startsWith("段落_")) {
            const link = node.graph.links[input.link];
            if (link) {
                connections[input.name] = {
                    link: input.link,
                    sourceId: link.source_id,
                    sourceSlot: link.source_slot,
                };
            }
        }
    }

    const toRemove = [];
    for (let i = node.inputs.length - 1; i >= 0; i--) {
        const input = node.inputs[i];
        if (input.name && input.name.startsWith("段落_")) {
            const idx = parseInt(input.name.split("_")[1]);
            if (idx > targetCount) toRemove.push(i);
        }
    }
    for (const idx of toRemove.sort((a, b) => b - a)) {
        node.removeInput(idx);
    }

    for (let i = 1; i <= targetCount; i++) {
        const name = `段落_${i}`;
        if (!node.inputs.some(inp => inp.name === name)) {
            node.addInput(name, "STRING");
            if (connections[name]) {
                const conn = connections[name];
                setTimeout(() => {
                    if (!node.graph || !node.inputs) return;
                    const slot = node.inputs.findIndex(inp => inp.name === name);
                    if (slot !== -1) {
                        const linkId = conn.link;
                        node.graph.links[linkId] = {
                            link_id: linkId,
                            target_id: node.id,
                            target_slot: slot,
                            source_id: conn.sourceId,
                            source_slot: conn.sourceSlot,
                            type: "STRING",
                        };
                        node.graph.afterChange?.();
                        markDirty();
                    }
                }, 50);
            }
        }
    }

    fitSlotNodeHeight(node, targetCount);
    markDirty();
}

/**
 * 接入点版：按输入槽数量计算高度并缩回
 */
function fitSlotNodeHeight(node, targetCount) {
    if (!node) return;
    const width = node.size?.[0] || 300;
    // 输入槽通常每个约 20~22px，加上两个固定 widget（接入数量、分隔符）
    const targetH = SLOT_HEADER_HEIGHT + targetCount * SLOT_HEIGHT;
    const curH = node.size?.[1] || 0;
    if (Math.abs(curH - targetH) > 1) {
        node.setSize?.([width, targetH]);
    }
}

/**
 * 普通版：只改段落 widget 的 computeSize，不重写 node.computeSize
 */
function applyWidgetVisibility(node, targetCount) {
    if (!node || !node.widgets) return;
    targetCount = Math.max(2, Math.min(MAX_PARTS, parseInt(targetCount) || 2));

    if (!node._partValues) node._partValues = {};
    for (const w of node.widgets) {
        if (w && w.name && w.name.startsWith("段落_")) {
            node._partValues[w.name] = w.value;
        }
    }

    for (const w of node.widgets) {
        if (!w || !w.name || !w.name.startsWith("段落_")) continue;
        const idx = parseInt(w.name.split("_")[1]);
        const visible = idx <= targetCount;
        w.hidden = !visible;
        if (visible) {
            w.value = node._partValues[w.name] ?? w.value;
            w.computeSize = (width) => [
                Math.max(120, (width || node.size?.[0] || 300) - 20),
                DEFAULT_PART_HEIGHT,
            ];
        } else {
            w.computeSize = () => [0, 0];
        }
    }

    fitNodeHeight(node, targetCount);
    setTimeout(() => updatePartHeights(node, targetCount), 0);
    setTimeout(() => updatePartHeights(node, targetCount), 50);
    markDirty();
}

/**
 * 普通版：切换数量/初始化时，按默认段高设置节点高度
 */
function fitNodeHeight(node, targetCount) {
    if (!node) return;
    const width = node.size?.[0] || 300;
    const targetH = FIXED_HEADER_HEIGHT + targetCount * DEFAULT_PART_HEIGHT;
    const curH = node.size?.[1] || 0;
    if (Math.abs(curH - targetH) > 1) {
        node.setSize?.([width, targetH]);
    }
}

/**
 * 普通版：拖动时按当前节点高度均分段落
 */
function updatePartHeights(node, targetCount) {
    if (!node || !node.widgets) return;
    if (!targetCount) {
        const countWidget = node.widgets.find(w => w.name === "接入数量");
        targetCount = Math.max(2, Math.min(MAX_PARTS, parseInt(countWidget?.value) || 2));
    }

    const width = node.size?.[0] || 300;
    const totalH = node.size?.[1] || 0;
    const available = Math.max(targetCount * MIN_PART_HEIGHT, totalH - FIXED_HEADER_HEIGHT);
    const perPartH = Math.max(MIN_PART_HEIGHT, Math.floor(available / targetCount));

    for (const w of node.widgets) {
        if (!w || !w.name || !w.name.startsWith("段落_")) continue;
        const idx = parseInt(w.name.split("_")[1]);
        const visible = idx <= targetCount;
        w.hidden = !visible;
        if (visible) {
            w.computeSize = (wWidth) => [
                Math.max(120, (wWidth || width) - 20),
                perPartH,
            ];
        } else {
            w.computeSize = () => [0, 0];
        }
    }
}

app.registerExtension({
    name: "XiaoCaiTools.PromptCombiner",
    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (!SUPPORTED.includes(nodeData.name)) return;

        console.log(`[提示词组合器] 注册节点: ${nodeData.name}`);

        const isSlotVersion = nodeData.name === "AnimaPromptCombinerT8";

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);
            const self = this;

            try {
                const countWidget = this.widgets?.find(w => w.name === "接入数量");
                if (countWidget) {
                    const origCb = countWidget.callback;
                    countWidget.callback = function (value) {
                        if (origCb) origCb.call(this, value);
                        try {
                            const n = parseInt(value) || 2;
                            if (isSlotVersion) updatePartSlots(self, n);
                            else applyWidgetVisibility(self, n);
                        } catch (e) {
                            console.error("[提示词组合器] callback 异常", e);
                        }
                    };

                    setTimeout(() => {
                        try {
                            const v = parseInt(countWidget.value) || 2;
                            if (isSlotVersion) updatePartSlots(self, v);
                            else applyWidgetVisibility(self, v);
                        } catch (e) {
                            console.error("[提示词组合器] 初始异常", e);
                        }
                    }, 100);
                }
            } catch (e) {
                console.error("[提示词组合器] onNodeCreated 异常", e);
            }

            return result;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const result = onConfigure?.apply(this, arguments);
            const self = this;
            setTimeout(() => {
                try {
                    const countWidget = this.widgets?.find(w => w.name === "接入数量");
                    const v = countWidget ? parseInt(countWidget.value) || 2 : 2;
                    if (isSlotVersion) updatePartSlots(self, v);
                    else applyWidgetVisibility(self, v);
                } catch (e) {
                    console.error("[提示词组合器] onConfigure 异常", e);
                }
            }, 200);
            return result;
        };

        if (!isSlotVersion) {
            const onResize = nodeType.prototype.onResize;
            nodeType.prototype.onResize = function () {
                const result = onResize?.apply(this, arguments);
                try {
                    updatePartHeights(this);
                    markDirty();
                } catch (e) {
                    console.error("[提示词组合器] onResize 异常", e);
                }
                return result;
            };
        }
    }
});