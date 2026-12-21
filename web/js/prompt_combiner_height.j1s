import { app } from "../../../../scripts/app.js";

const TARGET_NODE_NAMES = [
    "PromptCombiner",
    "AnimaPromptCombinerT8",
];

// 单个文本框高度（像素）
const TEXTAREA_HEIGHT = 100;

// 节点宽度
const NODE_WIDTH = 360;

app.registerExtension({
    name: "清粥小菜.提示词组合器.固定高度",

    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (!TARGET_NODE_NAMES.includes(nodeData.name)) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;

        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated ? onNodeCreated.apply(this, arguments) : undefined;

            const self = this;

            // 延迟到 widget 全部创建完再改
            setTimeout(() => {
                if (!self.widgets) return;

                let textareaCount = 0;

                for (const w of self.widgets) {
                    const el = w.inputEl;
                    if (!el) continue;

                    if (el.tagName === "TEXTAREA" || w.type === "customtext") {
                        el.style.height = TEXTAREA_HEIGHT + "px";
                        el.style.minHeight = TEXTAREA_HEIGHT + "px";
                        el.style.maxHeight = TEXTAREA_HEIGHT + "px";
                        el.rows = 12;
                        textareaCount++;
                    }
                }

                // 关键：让节点高度足够容纳所有文本框
                // 每个 widget 大约占 TEXTAREA_HEIGHT + 30px 的标签/间距
                const widgetsHeight = textareaCount * (TEXTAREA_HEIGHT + 30);
                const otherHeight = 80; // 标题栏、分隔符输入框、输出口等
                const totalHeight = widgetsHeight + otherHeight;

                self.setSize([
                    Math.max(self.size?.[0] ?? NODE_WIDTH, NODE_WIDTH),
                    totalHeight,
                ]);

                // 强制重新计算内部布局
                if (self.computeSize) {
                    const s = self.computeSize();
                    self.setSize([Math.max(s[0], NODE_WIDTH), Math.max(s[1], totalHeight)]);
                }

                self.setDirtyCanvas(true, true);
                app.graph.setDirtyCanvas(true, true);
            }, 50);

            return r;
        };
    },
});