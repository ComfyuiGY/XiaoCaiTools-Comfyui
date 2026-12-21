// web/js/plain_text.js
// 为"普通文本"节点添加 清空 / 复制 / 粘贴 三个按钮
import { app } from "../../scripts/app.js";

app.registerExtension({
    name: "QingZhou.PlainText.Buttons",
    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (nodeData.name !== "PlainText") return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;

        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);

            // 找到"普通文本"输入控件（widget）
            const widget = this.widgets?.find((w) => w.name === "普通文本");
            if (!widget) return r;

            // 辅助：获取当前文本
            const getText = () => widget.value ?? "";

            // 辅助：设置文本并触发界面刷新
            const setText = (val) => {
                widget.value = val;
                if (widget.callback) widget.callback(val);
                this.setDirtyCanvas(true, true);
            };

            // 清空按钮
            const btnClear = this.addWidget("button", "清空", null, () => {
                setText("");
            });
            btnClear.serialize = false;

            // 复制按钮
            const btnCopy = this.addWidget("button", "复制", null, async () => {
                try {
                    await navigator.clipboard.writeText(getText());
                } catch (e) {
                    // 兼容旧环境：退回到临时 textarea
                    const ta = document.createElement("textarea");
                    ta.value = getText();
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand("copy");
                    document.body.removeChild(ta);
                }
            });
            btnCopy.serialize = false;

            // 粘贴按钮
            const btnPaste = this.addWidget("button", "粘贴", null, async () => {
                try {
                    const clip = await navigator.clipboard.readText();
                    setText(clip);
                } catch (e) {
                    console.warn("粘贴失败：浏览器未授予剪贴板读取权限", e);
                }
            });
            btnPaste.serialize = false;

            return r;
        };
    },
});