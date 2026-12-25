// web/js/int_button_selector.js
import { app } from "../../../scripts/app.js";

const HIDDEN_WIDGETS = ["整数"];
const MIN_BTN_H = 24;
const MIN_BTN_W = 24;
const GAP = 6;
const PAD = 8;

function getParams(node) {
    const 整数Widget = node.widgets?.find(w => w.name === "整数");
    const 最大Widget = node.widgets?.find(w => w.name === "最大值");
    const 每行Widget = node.widgets?.find(w => w.name === "每行个数");
    if (!整数Widget || !最大Widget || !每行Widget) return null;

    const maxVal = Math.max(1, parseInt(最大Widget.value) || 12);
    let cols = parseInt(每行Widget.value) || 2;
    cols = Math.min(10, Math.max(1, cols));
    const effectiveCols = Math.max(1, Math.min(cols, maxVal));
    return { 整数Widget, 最大Widget, 每行Widget, maxVal, cols: effectiveCols };
}

function hideControlWidgets(node) {
    if (!node?.widgets) return;
    for (const w of node.widgets) {
        if (w && HIDDEN_WIDGETS.includes(w.name)) {
            w.hidden = true;
            w.computeSize = () => [0, 0];
            w.draw = () => {};
        }
    }
}

function getWidgetAreaHeight(node) {
    let h = 34;
    for (const w of node.widgets || []) {
        if (!w || w.hidden) continue;
        h += 22;
    }
    return h;
}

function computeGridLayout(node, params) {
    const { maxVal, cols } = params;
    const rows = Math.ceil(maxVal / cols);

    const widgetAreaH = getWidgetAreaHeight(node);
    const availW = Math.max(60, node.size[0] - PAD * 2);
    const availH = Math.max(rows * MIN_BTN_H + (rows - 1) * GAP, node.size[1] - widgetAreaH - PAD);

    const btnW = Math.max(MIN_BTN_W, Math.floor((availW - GAP * (cols - 1)) / cols));
    const btnH = Math.max(MIN_BTN_H, Math.floor((availH - GAP * (rows - 1)) / rows));

    const gridW = cols * btnW + GAP * (cols - 1);
    const gridH = rows * btnH + GAP * (rows - 1);
    const startX = PAD + Math.floor((availW - gridW) / 2);
    const startY = widgetAreaH - 4;

    return { maxVal, cols, rows, btnW, btnH, gap: GAP, startX, startY, gridW, gridH };
}

function minNodeHeight(node, params) {
    const rows = Math.ceil(params.maxVal / params.cols);
    const widgetH = getWidgetAreaHeight(node);
    return widgetH - 4 + rows * MIN_BTN_H + (rows - 1) * GAP + PAD;
}

function refreshNode(node) {
    hideControlWidgets(node);
    const params = getParams(node);
    if (!params) return;

    // 保证节点高度至少能放下所有按钮
    const minH = minNodeHeight(node, params);
    if ((node.size?.[1] || 0) < minH) {
        node.setSize?.([node.size[0] || 220, minH]);
    }

    node._gridParams = params;
    node._lastLayout = null;
    if (app.canvas) app.canvas.setDirty(true, true);
}

app.registerExtension({
    name: "XiaoCaiTools.IntButtonSelector",
    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (nodeData.name !== "IntButtonSelector") return;

        console.log("[整数选择器] 注册节点");

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);
            const self = this;

            hideControlWidgets(this);

            const params = getParams(this);
            if (params) {
                const { 整数Widget, 最大Widget, 每行Widget } = params;

                const origMaxCb = 最大Widget.callback;
                最大Widget.callback = function (value) {
                    if (origMaxCb) origMaxCb.call(this, value);
                    const maxV = Math.max(1, parseInt(value) || 1);
                    let cur = parseInt(整数Widget.value) || 1;
                    if (cur > maxV) cur = maxV;
                    if (cur < 1) cur = 1;
                    整数Widget.value = cur;
                    refreshNode(self);
                };

                const origColsCb = 每行Widget.callback;
                每行Widget.callback = function (value) {
                    if (origColsCb) origColsCb.call(this, value);
                    refreshNode(self);
                };
            }

            if (this.size[0] < 220) this.size[0] = 220;
            if (this.size[1] < 180) this.size[1] = 180;

            setTimeout(() => refreshNode(self), 100);
            return result;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const result = onConfigure?.apply(this, arguments);
            const self = this;
            setTimeout(() => refreshNode(self), 200);
            return result;
        };

        const onResize = nodeType.prototype.onResize;
        nodeType.prototype.onResize = function (size) {
            const result = onResize?.apply(this, arguments);
            const params = getParams(this);
            if (params) {
                const minH = minNodeHeight(this, params);
                if (size && size[1] < minH) size[1] = minH;
            }
            refreshNode(this);
            return result;
        };

        const onDrawForeground = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function (ctx) {
            onDrawForeground?.apply(this, arguments);

            hideControlWidgets(this);

            const params = this._gridParams || getParams(this);
            if (!params) return;
            const { 整数Widget } = params;
            const layout = computeGridLayout(this, params);
            const { maxVal, cols, btnW, btnH, gap, startX, startY } = layout;
            const curVal = parseInt(整数Widget.value) || 1;

            this._lastLayout = layout;

            ctx.save();
            const fontSize = Math.max(9, Math.floor(Math.min(btnH, btnW) * 0.45));
            ctx.font = `${fontSize}px Arial`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            for (let i = 1; i <= maxVal; i++) {
                const r = Math.floor((i - 1) / cols);
                const c = (i - 1) % cols;
                const x = startX + c * (btnW + gap);
                const y = startY + r * (btnH + gap);

                const isSelected = i === curVal;
                ctx.fillStyle = isSelected ? "#4a90d9" : "#2b2b2b";
                ctx.strokeStyle = isSelected ? "#8cc4ff" : "#555";
                ctx.lineWidth = 1;

                const radius = Math.min(5, Math.min(btnW, btnH) * 0.18);
                ctx.beginPath();
                ctx.moveTo(x + radius, y);
                ctx.lineTo(x + btnW - radius, y);
                ctx.quadraticCurveTo(x + btnW, y, x + btnW, y + radius);
                ctx.lineTo(x + btnW, y + btnH - radius);
                ctx.quadraticCurveTo(x + btnW, y + btnH, x + btnW - radius, y + btnH);
                ctx.lineTo(x + radius, y + btnH);
                ctx.quadraticCurveTo(x, y + btnH, x, y + btnH - radius);
                ctx.lineTo(x, y + radius);
                ctx.quadraticCurveTo(x, y, x + radius, y);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = isSelected ? "#ffffff" : "#cccccc";
                ctx.fillText(String(i), x + btnW / 2, y + btnH / 2 + 1);
            }
            ctx.restore();
        };

        const onMouseDown = nodeType.prototype.onMouseDown;
        nodeType.prototype.onMouseDown = function (e, local_pos, graphcanvas) {
            const params = getParams(this);
            const layout = this._lastLayout || (params ? computeGridLayout(this, params) : null);
            if (layout && params) {
                const { 整数Widget } = params;
                const { maxVal, cols, btnW, btnH, gap, startX, startY } = layout;
                const lx = local_pos[0];
                const ly = local_pos[1];

                for (let i = 1; i <= maxVal; i++) {
                    const r = Math.floor((i - 1) / cols);
                    const c = (i - 1) % cols;
                    const x = startX + c * (btnW + gap);
                    const y = startY + r * (btnH + gap);
                    if (lx >= x && lx <= x + btnW && ly >= y && ly <= y + btnH) {
                        整数Widget.value = i;
                        if (整数Widget.callback) 整数Widget.callback(i);
                        if (app.canvas) app.canvas.setDirty(true, true);
                        return true;
                    }
                }
            }
            return onMouseDown?.apply(this, arguments);
        };
    }
});