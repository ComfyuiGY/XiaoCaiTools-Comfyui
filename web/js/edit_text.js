// web/js/edit_text.js
import { app } from "../../../scripts/app.js";

console.log("[编辑文本] JS 文件已加载");

/**
 * 定位节点上的 text 多行文本框 widget
 */
function getTextWidget(node) {
    if (!node || !node.widgets) return null;
    return node.widgets.find(w => w && w.name === "text");
}

/**
 * 清空文本框内容
 */
function clearText(node, widget) {
    if (!widget) return;
    const el = widget.inputEl || widget.element || null;

    if (el && typeof el.value === "string") {
        el.value = "";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    widget.value = "";
    if (widget.callback) widget.callback("");
    if (app.canvas) app.canvas.setDirty(true, true);
    console.log("[编辑文本] 已清空");
}

/**
 * 复制文本框内容到剪贴板
 */
async function copyText(node, widget) {
    if (!widget) return;
    const text = widget.value || "";
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
        }
        console.log(`[编辑文本] 已复制 ${text.length} 个字符`);
        const oldTitle = node.title;
        node.title = "✅ 已复制";
        setTimeout(() => { node.title = oldTitle; app.canvas?.setDirty(true, true); }, 800);
    } catch (e) {
        console.error("[编辑文本] 复制失败", e);
    }
}

/**
 * 从剪贴板粘贴到文本框
 */
async function pasteText(node, widget) {
    if (!widget) return;
    try {
        let text = "";
        if (navigator.clipboard && navigator.clipboard.readText) {
            text = await navigator.clipboard.readText();
        } else {
            console.warn("[编辑文本] 当前环境不支持自动读取剪贴板，请使用 Ctrl+V");
            return;
        }

        const el = widget.inputEl || widget.element || null;
        if (el && typeof el.value === "string") {
            const start = el.selectionStart ?? el.value.length;
            const end = el.selectionEnd ?? start;
            const newVal = el.value.slice(0, start) + text + el.value.slice(end);
            el.value = newVal;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
            widget.value = newVal;
            const pos = start + text.length;
            el.selectionStart = el.selectionEnd = pos;
        } else {
            widget.value = (widget.value || "") + text;
        }

        if (widget.callback) widget.callback(widget.value);
        if (app.canvas) app.canvas.setDirty(true, true);
        console.log(`[编辑文本] 已粘贴 ${text.length} 个字符`);
    } catch (e) {
        console.error("[编辑文本] 粘贴失败", e);
    }
}

/**
 * 自定义横向按钮条 widget：清空 / 复制 / 粘贴
 */
function createHorizontalButtonsWidget(node) {
    const BTN_LABELS = ["清空", "复制", "粘贴"];
    const ROW_H = 32;
    const PAD = 4;
    const GAP = 4;

    const widget = {
        name: "edit_text_buttons",
        type: "custom",
        value: "",
        options: {},
        _hover: -1,
        _btnRects: [],

        computeSize: function (width) {
            return [Math.max(120, width || node.size[0]), ROW_H];
        },

        draw: function (ctx, node_, widgetWidth, y, widgetHeight) {
            const w = node_.size[0] || 260;
            const totalInnerW = w - PAD * 2 - GAP * (BTN_LABELS.length - 1);
            const btnW = Math.floor(totalInnerW / BTN_LABELS.length);
            const btnH = ROW_H - 8;
            const y0 = y + 4;

            this._btnRects = [];

            for (let i = 0; i < BTN_LABELS.length; i++) {
                const x = PAD + i * (btnW + GAP);
                this._btnRects.push({ x, y: y0, w: btnW, h: btnH });

                const isHover = this._hover === i;
                ctx.save();
                const r = 4;
                ctx.beginPath();
                ctx.moveTo(x + r, y0);
                ctx.lineTo(x + btnW - r, y0);
                ctx.quadraticCurveTo(x + btnW, y0, x + btnW, y0 + r);
                ctx.lineTo(x + btnW, y0 + btnH - r);
                ctx.quadraticCurveTo(x + btnW, y0 + btnH, x + btnW - r, y0 + btnH);
                ctx.lineTo(x + r, y0 + btnH);
                ctx.quadraticCurveTo(x, y0 + btnH, x, y0 + btnH - r);
                ctx.lineTo(x, y0 + r);
                ctx.quadraticCurveTo(x, y0, x + r, y0);
                ctx.closePath();

                ctx.fillStyle = isHover ? "#4a90d9" : "#2b2b2b";
                ctx.strokeStyle = isHover ? "#8cc4ff" : "#555";
                ctx.lineWidth = 1;
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = isHover ? "#ffffff" : "#cccccc";
                ctx.font = "13px Arial";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(BTN_LABELS[i], x + btnW / 2, y0 + btnH / 2 + 1);
                ctx.restore();
            }
        },

        mouse: function (event, pos, node_) {
            const lx = pos ? pos[0] : (event.canvasX - node_.pos[0]);
            const ly = pos ? pos[1] : (event.canvasY - node_.pos[1]);

            let hit = -1;
            for (let i = 0; i < this._btnRects.length; i++) {
                const r = this._btnRects[i];
                if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
                    hit = i;
                    break;
                }
            }

            if (event.type === "pointermove") {
                if (this._hover !== hit) {
                    this._hover = hit;
                    app.canvas?.setDirty(true, true);
                }
                return hit !== -1;
            }

            if (event.type === "pointerdown") {
                if (hit !== -1) {
                    const textWidget = getTextWidget(node_);
                    if (hit === 0) clearText(node_, textWidget);
                    else if (hit === 1) copyText(node_, textWidget);
                    else if (hit === 2) pasteText(node_, textWidget);
                    return true;
                }
            }

            if (event.type === "pointerup") {
                if (hit !== -1) return true;
            }

            return false;
        },
    };

    return widget;
}

/**
 * 把执行后返回的 ui.text 同步回 text 文本框
 * 兼容：message.text 可能是字符串、数组、或 ui.text
 */
function syncTextFromMessage(node, message) {
    if (!node || !message) return;

    let raw;
    if (message.text !== undefined) {
        raw = message.text;
    } else if (message.ui && message.ui.text !== undefined) {
        raw = message.ui.text;
    }

    if (raw === undefined || raw === null) return;

    let val;
    if (Array.isArray(raw)) {
        // 兼容 ["整段文本"] 和 ["画","面","呈",...] 两种形态
        val = raw.join("");
    } else if (typeof raw === "string") {
        val = raw;
    } else {
        val = String(raw);
    }

    const widget = getTextWidget(node);
    if (!widget) return;

    widget.value = val;
    const el = widget.inputEl || widget.element || null;
    if (el && typeof el.value === "string") {
        el.value = val;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (widget.callback) widget.callback(val);
    if (app.canvas) app.canvas.setDirty(true, true);
    console.log(`[编辑文本] 同步完成，长度=${val.length}`);
}

app.registerExtension({
    name: "XiaoCaiTools.EditText.Buttons",
    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (nodeData.name !== "EditText") return;

        console.log("[编辑文本] 注册横向按钮扩展");

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);
            const node = this;

            // 执行后同步 ui.text 到 text 框
            const onExecuted = this.onExecuted;
            this.onExecuted = function (message) {
                onExecuted?.apply(this, arguments);
                try {
                    syncTextFromMessage(this, message);
                } catch (e) {
                    console.error("[编辑文本] onExecuted 同步失败", e);
                }
            };

            setTimeout(() => {
                const textWidget = getTextWidget(node);
                if (!textWidget) {
                    console.warn("[编辑文本] 未找到 text widget");
                    return;
                }

                // 避免重复添加
                if (node.widgets.some(w => w.name === "edit_text_buttons")) return;

                const btnWidget = createHorizontalButtonsWidget(node);
                node.widgets.push(btnWidget);

                node.setSize?.(node.computeSize());
                if (app.canvas) app.canvas.setDirty(true, true);
            }, 100);

            return result;
        };
    }
});