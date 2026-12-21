// web/js/plain_text.js
import { app } from "../../scripts/app.js";

console.log("[普通文本] JS 文件已加载");

const NODE_CLASS = "PlainText";
const TEXT_WIDGET_NAME = "text";          // 唯一文本框
const ACTION_BAR_NAME = "plain_text_action_bar";
const ACTION_BAR_HEIGHT = 34;

function markDirty() {
    app.graph?.setDirtyCanvas?.(true, false);
    app.canvas?.setDirty?.(true, false);
}

function getWidgetByName(node, name) {
    return Array.isArray(node?.widgets)
        ? node.widgets.find((w) => w?.name === name) || null
        : null;
}

function getWidgetTextElement(widget) {
    const candidates = [
        widget?.inputEl,
        widget?.domElement,
        widget?.inputElement,
        widget?.element,
    ];
    for (const el of candidates) {
        if (!el) continue;
        if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el;
        const inner = el.querySelector?.("textarea,input");
        if (inner instanceof HTMLTextAreaElement || inner instanceof HTMLInputElement) return inner;
    }
    return null;
}

function getTextWidgetState(node) {
    const textWidget = getWidgetByName(node, TEXT_WIDGET_NAME);
    return { textWidget, element: getWidgetTextElement(textWidget) };
}

function setNodeText(node, text) {
    const val = String(text ?? "");
    const { textWidget, element } = getTextWidgetState(node);
    node.__plainTextSyncing = true;
    try {
        if (textWidget) textWidget.value = val;
        if (element && element.value !== val) element.value = val;
    } finally {
        node.__plainTextSyncing = false;
    }
    if (textWidget?.callback) textWidget.callback(val);
    markDirty();
}

function getNodeText(node) {
    const { textWidget, element } = getTextWidgetState(node);
    return String(textWidget?.value ?? element?.value ?? "");
}

async function copyText(node) {
    const text = getNodeText(node);
    try {
        if (navigator.clipboard?.writeText) {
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
    } catch (e) {
        console.error("[普通文本] 复制失败", e);
    }
}

function insertTextAtCursor(node, insert) {
    const { element } = getTextWidgetState(node);
    if (
        element &&
        typeof element.selectionStart === "number" &&
        typeof element.selectionEnd === "number"
    ) {
        const start = element.selectionStart;
        const end = element.selectionEnd;
        const cur = String(element.value ?? "");
        const next = cur.slice(0, start) + insert + cur.slice(end);
        setNodeText(node, next);
        const pos = start + insert.length;
        element.focus();
        element.setSelectionRange?.(pos, pos);
        return;
    }
    setNodeText(node, getNodeText(node) + insert);
}

async function pasteText(node) {
    try {
        if (!navigator.clipboard?.readText) {
            console.warn("[普通文本] 当前环境不支持自动读取剪贴板，请使用 Ctrl+V");
            return;
        }
        const text = await navigator.clipboard.readText();
        if (text === undefined || text === null) return;
        insertTextAtCursor(node, String(text));
    } catch (e) {
        console.error("[普通文本] 粘贴失败", e);
    }
}

function clearText(node) {
    setNodeText(node, "");
}

function makeButton(label, title, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.title = title || label;
    Object.assign(btn.style, {
        flex: "1 1 0",
        minWidth: "0",
        height: "24px",
        border: "1px solid rgba(255, 255, 255, 0.18)",
        borderRadius: "7px",
        background: "rgba(38, 38, 38, 0.96)",
        color: "#f2f2f2",
        font: "12px/1 sans-serif",
        cursor: "pointer",
        padding: "0 8px",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
    });
    btn.addEventListener("mouseenter", () => {
        btn.style.background = "rgba(55, 105, 180, 0.55)";
    });
    btn.addEventListener("mouseleave", () => {
        btn.style.background = "rgba(38, 38, 38, 0.96)";
    });
    btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await onClick();
    });
    return btn;
}

function createActionBar(node) {
    if (node.__plainTextActionBarState?.container) return;

    const container = document.createElement("div");
    container.className = "plain-text-actions";
    Object.assign(container.style, {
        width: "100%",
        height: "28px",
        minHeight: "28px",
        maxHeight: "28px",
        boxSizing: "border-box",
        padding: "0 8px",
        display: "flex",
        alignItems: "center",
        gap: "6px",
        overflow: "hidden",
        flex: "0 0 auto",
        marginTop: "-4px",
        marginBottom: "4px",
    });

    container.append(
        makeButton("清空", "清空文本", () => clearText(node)),
        makeButton("复制", "复制文本", () => copyText(node)),
        makeButton("粘贴", "从剪贴板粘贴", () => pasteText(node))
    );

    for (const evt of ["pointerdown", "mousedown", "dblclick", "wheel"]) {
        container.addEventListener(evt, (e) => e.stopPropagation(), true);
    }

    const domWidget = node.addDOMWidget(ACTION_BAR_NAME, "buttons", container, {
        serialize: false,
        hideOnZoom: false,
    });

    domWidget.serialize = false;
    domWidget.options = {
        ...(domWidget.options ?? {}),
        serialize: false,
        hideOnZoom: false,
        resizable: false,
    };
    domWidget.computeSize = (width) => [Math.max(width || 140, 140), ACTION_BAR_HEIGHT];
    domWidget.computeLayoutSize = (width) => [Math.max(width || 140, 140), ACTION_BAR_HEIGHT];

    node.__plainTextActionBarState = { widget: domWidget, container };
    markDirty();
}

app.registerExtension({
    name: "QingZhou.PlainText.Buttons",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_CLASS) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const res = onNodeCreated?.apply(this, arguments);
            setTimeout(() => createActionBar(this), 0);
            return res;
        };
    },
});