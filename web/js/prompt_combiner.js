// web/js/prompt_combiner.js
import { app } from "../../../scripts/app.js";

const SUPPORTED = ["PromptCombiner", "AnimaPromptCombinerT8"];
const MAX_PARTS = 20;

/**
 * 仅对「接入点」版：按 接入数量 动态增删 段落_N 输入 slot（保留已有连线）
 */
function updatePartSlots(node, targetCount) {
    if (!node || !node.inputs) return;
    targetCount = Math.max(2, Math.min(MAX_PARTS, parseInt(targetCount) || 2));

    // 保存现有连接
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

    // 移除超出数量的 slot（从后往前）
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

    // 补齐缺失的 slot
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
                        if (app.canvas) app.canvas.setDirty(true, true);
                    }
                }, 50);
            }
        }
    }

    node.setSize?.(node.computeSize());
    if (app.canvas) app.canvas.setDirty(true, true);
}

/**
 * 仅对普通版：控制 段落_N widget 显隐（保留原逻辑）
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
            const fixedH = 64;
            const wWidth = node.size[0] || 300;
            w._autoHeight = fixedH;
            w.computeSize = function (width) {
                const ww = Math.max(120, (width || wWidth) - 20);
                return [ww, fixedH];
            };
        } else {
            w.computeSize = () => [0, 0];
        }
    }

    node.setSize?.(node.computeSize());
    if (app.canvas) app.canvas.setDirty(true, true);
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
                            if (isSlotVersion) {
                                updatePartSlots(self, parseInt(value) || 2);
                            } else {
                                applyWidgetVisibility(self, parseInt(value) || 2);
                            }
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

        // 仅普通版需要 onResize 均分文本框高度；接入点版不做
        if (!isSlotVersion) {
            const onResize = nodeType.prototype.onResize;
            nodeType.prototype.onResize = function (size) {
                const result = onResize?.apply(this, arguments);
                try {
                    if (app.canvas) app.canvas.setDirty(true, true);
                } catch (e) {
                    console.error("[提示词组合器] onResize 异常", e);
                }
                return result;
            };
        }
    }
});