// web/js/int_button_selector.js
import { app } from "../../../scripts/app.js";

function getParams(node) {
    const 整数Widget = node.widgets?.find(w => w.name === "整数");
    const 最大Widget = node.widgets?.find(w => w.name === "最大值");
    const 每行Widget = node.widgets?.find(w => w.name === "每行个数");
    if (!整数Widget || !最大Widget || !每行Widget) return null;

    let maxVal = Math.max(1, parseInt(最大Widget.value) || 12);
    let cols = parseInt(每行Widget.value) || 2;
    cols = Math.min(10, Math.max(2, cols));   // ← 3~5 改为 2~10
    return { 整数Widget, 最大Widget, 每行Widget, maxVal, cols };
}

/**
 * 计算按钮区域布局：宽度按节点宽度均分，高度按可用高度均分（非强制正方形）
 */
function computeGridLayout(node, params) {
    const { maxVal, cols } = params;

    // 估算 widgets 占用的高度：标题 + 每个 widget
    const widgetAreaH = 30 + (node.widgets ? node.widgets.length * 24 : 0);
    const padding = 8;
    const gap = 6;

    const availW = Math.max(60, node.size[0] - padding * 2);
    const availH = Math.max(30, node.size[1] - widgetAreaH - padding);

    const rows = Math.ceil(maxVal / cols);

    // ★ 宽度：按列均分；高度：按行均分（各自独立，不取 min 变正方形）
    const btnW = Math.max(18, Math.floor((availW - gap * (cols - 1)) / cols));
    const btnH = Math.max(14, Math.floor((availH - gap * (rows - 1)) / rows));

    // 网格整体居中（水平居中，底部对齐）
    const gridW = cols * btnW + gap * (cols - 1);
    const gridH = rows * btnH + gap * (rows - 1);
    const startX = padding + Math.floor((availW - gridW) / 2);
    const startY = node.size[1] - padding - gridH;

    return { maxVal, cols, rows, btnW, btnH, gap, startX, startY, gridW, gridH };
}

function refreshNode(node) {
    const params = getParams(node);
    if (!params) return;
    node._gridParams = params;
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
            refreshNode(this);
            return result;
        };

        const onDrawForeground = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function (ctx) {
            onDrawForeground?.apply(this, arguments);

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