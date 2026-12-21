// web/js/edit_text.js
import { app } from "../../../scripts/app.js";

console.log("[编辑文本] JS 文件已加载");

const NODE_CLASS = "EditText";
const TEXT_WIDGET_NAME = "text";
const ACTION_BAR_NAME = "edit_text_action_bar";
const UPSTREAM_INPUT_NAME = "编辑文本";

const SERIALIZED_TEXT_KEY = "edit_text_saved_text";
const SERIALIZED_PREVIEW_KEY = "edit_text_preview_text";
const SERIALIZED_SOURCE_KEY = "edit_text_source_text";
const SERIALIZED_EDITED_FROM_KEY = "edit_text_edited_from_text";

const ACTION_BAR_HEIGHT = 34;

// ---------- 基础工具 ----------

function markDirty() {
    app.graph?.setDirtyCanvas?.(true, false);
    app.canvas?.setDirty?.(true, false);
}

function normalizeText(v) {
    if (Array.isArray(v)) {
        // 兼容 ComfyUI 把字符串拆成 ["D","\\","3","6","0",...] 的情况
        if (v.every((x) => typeof x === "string" && x.length <= 1)) {
            return v.join("");
        }
        // 真正的多行数组（每项一整行）用换行拼接
        return v.map(normalizeText).join("\n");
    }
    return String(v ?? "");
}

function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj || {}, key);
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

// ---------- 上游连接检测 ----------

function hasUpstreamText(node) {
    return !!node?.inputs?.some(
        (i) => i?.name === UPSTREAM_INPUT_NAME && i?.link != null
    );
}

// ---------- 节点文本读写 ----------

function storeNodeText(node, text) {
    if (!node) return;
    node.properties ??= {};
    node.properties[SERIALIZED_TEXT_KEY] = normalizeText(text);
}

function setEditedText(node, text) {
    if (node.__editTextSourceText === undefined) node.__editTextSourceText = null;
    node.__editTextEditedFromText ??= node.__editTextSourceText;

    const { textWidget, element } = getTextWidgetState(node);
    node.__editTextSyncing = true;
    try {
        if (textWidget) textWidget.value = text;
        if (element && element.value !== text) element.value = text;
    } finally {
        node.__editTextSyncing = false;
    }
    node.__editTextInputText = text;
    storeNodeText(node, text);
    node.properties[SERIALIZED_PREVIEW_KEY] = text;
    node.__editTextPreviewText = text;
    markDirty();
}

function setNodeText(node, text) {
    const val = String(text ?? "");
    if (hasUpstreamText(node)) {
        setEditedText(node, val);
        return;
    }
    const { textWidget, element } = getTextWidgetState(node);
    node.__editTextSyncing = true;
    try {
        if (textWidget) textWidget.value = val;
        if (element && element.value !== val) element.value = val;
    } finally {
        node.__editTextSyncing = false;
    }
    storeNodeText(node, val);
    node.__editTextInputText = val;
    markDirty();
}

function getNodeText(node) {
    if (hasUpstreamText(node) && hasOwn(node.properties, SERIALIZED_PREVIEW_KEY)) {
        const { element } = getTextWidgetState(node);
        return String(element?.value ?? node.__editTextPreviewText ?? "");
    }
    const { textWidget, element } = getTextWidgetState(node);
    return String(textWidget?.value ?? element?.value ?? "");
}

// ---------- 预览（上游执行结果） ----------

function showPreview(node, preview, source) {
    const { textWidget, element } = getTextWidgetState(node);

    if (
        node.__editTextEditedFromText !== null &&
        node.__editTextEditedFromText === source
    ) {
        preview = getNodeText(node);
    }

    node.__editTextSourceText = source;
    node.__editTextEditedFromText =
        source === node.__editTextInputText ? node.__editTextInputText : null;
    node.__editTextPreviewText = preview;

    node.__editTextSyncing = true;
    try {
        if (textWidget && textWidget.value !== preview) textWidget.value = preview;
        if (element && element.value !== preview) element.value = preview;
    } finally {
        node.__editTextSyncing = false;
    }

    node.properties ??= {};
    node.properties[SERIALIZED_PREVIEW_KEY] = preview;
    node.properties[SERIALIZED_SOURCE_KEY] = source;
    node.__editTextInputText = preview;
    markDirty();
}

function clearPreview(node) {
    if (!hasOwn(node.properties, SERIALIZED_PREVIEW_KEY)) return;
    const keep = node.__editTextPreviewText ?? getNodeText(node);
    node.__editTextEditedFromText = null;
    node.__editTextSourceText = null;
    setNodeText(node, keep);
    delete node.properties?.[SERIALIZED_PREVIEW_KEY];
    delete node.properties?.[SERIALIZED_SOURCE_KEY];
    delete node.properties?.[SERIALIZED_EDITED_FROM_KEY];
    delete node.__editTextPreviewText;
    markDirty();
}

// ---------- 持久化绑定 ----------

function bindTextPersistence(node) {
    const { textWidget, element } = getTextWidgetState(node);

    if (textWidget && !textWidget.__editTextSerializeBound) {
        textWidget.__editTextSerializeBound = true;
        textWidget.serializeValue = () =>
            hasUpstreamText(node)
                ? normalizeText(node.__editTextInputText ?? "")
                : normalizeText(textWidget.value);
    }

    if (element && !element.__editTextPersistenceBound) {
        const onInput = () => {
            if (node.__editTextSyncing) return;
            const val = normalizeText(element.value);
            if (hasUpstreamText(node)) {
                if (node.__editTextEditedFromText === null) {
                    node.__editTextEditedFromText = node.__editTextSourceText;
                }
                node.properties ??= {};
                node.properties[SERIALIZED_PREVIEW_KEY] = val;
                node.__editTextPreviewText = val;
            }
            node.__editTextInputText = val;
            storeNodeText(node, val);
        };
        element.addEventListener("input", onInput);
        element.__editTextPersistenceBound = true;
    }

    if (node.__editTextInputText === undefined) {
        node.__editTextInputText = normalizeText(textWidget?.value ?? "");
    }
    node.__editTextSourceText ??= null;
    node.__editTextEditedFromText ??= null;
}

// ---------- 按钮行为 ----------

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
        console.log(`[编辑文本] 已复制 ${text.length} 个字符`);
    } catch (e) {
        console.error("[编辑文本] 复制失败", e);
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
            console.warn("[编辑文本] 当前环境不支持自动读取剪贴板，请使用 Ctrl+V");
            return;
        }
        const text = await navigator.clipboard.readText();
        if (text === undefined || text === null) return;
        insertTextAtCursor(node, String(text));
    } catch (e) {
        console.error("[编辑文本] 粘贴失败", e);
    }
}

function clearText(node) {
    setNodeText(node, "");
}

// ---------- DOM 按钮栏 ----------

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
    if (node.__editTextActionBarState?.container) {
        bindTextPersistence(node);
        return;
    }

    const container = document.createElement("div");
    container.className = "edit-text-actions";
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
    domWidget.computeSize = function (width) {
        return [Math.max(width || 140, 140), ACTION_BAR_HEIGHT];
    };
    domWidget.computeLayoutSize = function (width) {
        return [Math.max(width || 140, 140), ACTION_BAR_HEIGHT];
    };

    node.__editTextActionBarState = { widget: domWidget, container };
    bindTextPersistence(node);
    markDirty();
}

// ---------- 扩展注册 ----------

app.registerExtension({
    name: "XiaoCaiTools.EditText.Buttons",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_CLASS) return;

        console.log("[编辑文本] 注册扩展");

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const res = onNodeCreated?.apply(this, arguments);
            setTimeout(() => {
                createActionBar(this);
                bindTextPersistence(this);
            }, 0);
            return res;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const res = onConfigure?.apply(this, arguments);
            const configured = hasOwn(info?.properties, SERIALIZED_TEXT_KEY)
                ? normalizeText(info.properties[SERIALIZED_TEXT_KEY])
                : null;

            setTimeout(() => {
                createActionBar(this);
                this.__editTextSourceText = hasOwn(info?.properties, SERIALIZED_SOURCE_KEY)
                    ? normalizeText(info.properties[SERIALIZED_SOURCE_KEY])
                    : null;
                this.__editTextEditedFromText = hasOwn(info?.properties, SERIALIZED_EDITED_FROM_KEY)
                    ? normalizeText(info.properties[SERIALIZED_EDITED_FROM_KEY])
                    : null;

                if (configured !== null) {
                    if (hasUpstreamText(this)) {
                        const { textWidget } = getTextWidgetState(this);
                        if (textWidget) {
                            this.__editTextSyncing = true;
                            try {
                                textWidget.value = configured;
                            } finally {
                                this.__editTextSyncing = false;
                            }
                        }
                        this.__editTextInputText = configured;
                    } else {
                        setNodeText(this, configured);
                    }
                }

                if (hasUpstreamText(this) && hasOwn(info?.properties, SERIALIZED_PREVIEW_KEY)) {
                    showPreview(
                        this,
                        normalizeText(info.properties[SERIALIZED_PREVIEW_KEY]),
                        this.__editTextSourceText
                    );
                }
                bindTextPersistence(this);
            }, 0);
            return res;
        };

        const serialize = nodeType.prototype.serialize;
        if (typeof serialize === "function") {
            nodeType.prototype.serialize = function () {
                const data = serialize.apply(this, arguments);
                if (data) {
                    const { textWidget, element } = getTextWidgetState(this);
                    const text = hasUpstreamText(this)
                        ? normalizeText(this.__editTextInputText ?? textWidget?.value ?? "")
                        : String(textWidget?.value ?? element?.value ?? "");
                    data.properties ??= {};
                    data.properties[SERIALIZED_TEXT_KEY] = text;
                    if (this.__editTextSourceText !== null) {
                        data.properties[SERIALIZED_SOURCE_KEY] = this.__editTextSourceText;
                    }
                    if (this.__editTextEditedFromText !== null) {
                        data.properties[SERIALIZED_EDITED_FROM_KEY] = this.__editTextEditedFromText;
                    } else {
                        delete data.properties[SERIALIZED_EDITED_FROM_KEY];
                    }
                    data.widgets_values = [text, false, this.__editTextEditedFromText ?? ""];
                }
                return data;
            };
        }

        const onExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            const res = onExecuted?.apply(this, arguments);
            try {
                const text = extractExecutedText(message);
                if (text !== null && hasUpstreamText(this)) {
                    showPreview(this, text, extractExecutedText(message, UPSTREAM_INPUT_NAME) ?? text);
                } else if (text !== null) {
                    setNodeText(this, text);
                }
            } catch (e) {
                console.error("[编辑文本] onExecuted 同步失败", e);
            }
            bindTextPersistence(this);
            return res;
        };

        const onConnectionsChange = nodeType.prototype.onConnectionsChange;
        nodeType.prototype.onConnectionsChange = function () {
            const res = onConnectionsChange?.apply(this, arguments);
            if (!hasUpstreamText(this)) clearPreview(this);
            return res;
        };
    },
});

function extractExecutedText(message, key = "text") {
    const raw = message?.[key] ?? message?.ui?.[key];
    if (raw === undefined || raw === null) return null;
    return normalizeText(raw);
}