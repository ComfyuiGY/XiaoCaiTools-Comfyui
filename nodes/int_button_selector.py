# nodes/int_button_selector.py

class IntButtonSelector:
    """整数选择器 - 1~最大值，按钮网格，每行 3~5 个可调"""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "整数": ("INT", {
                    "default": 1,
                    "min": 1,
                    "max": 200,
                    "step": 1,
                    "tooltip": "当前选中的整数，可手动输入或点击按钮"
                }),
                "最大值": ("INT", {
                    "default": 2,
                    "min": 1,
                    "max": 200,
                    "step": 1,
                    "tooltip": "按钮范围上限（1~最大值）"
                }),
                 "每行个数": (["2", "3", "4", "5", "6", "7", "8", "9", "10"], {
                    "default": "2",
                    "tooltip": "每行显示的按钮数量"
                }),
            }
        }

    RETURN_TYPES = ("INT",)
    RETURN_NAMES = ("整数",)
    FUNCTION = "output_value"
    CATEGORY = "🥣 清粥小菜工具箱"

    def output_value(self, 整数, 最大值, 每行个数):
        整数 = int(整数)
        最大值 = max(1, int(最大值))
        if 整数 < 1:
            整数 = 1
        if 整数 > 最大值:
            整数 = 最大值
        print(f"[整数选择器] 当前值={整数} / 范围=1~{最大值} / 每行={每行个数}")
        return (整数,)


NODE_CLASS_MAPPINGS = {
    "IntButtonSelector": IntButtonSelector,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "IntButtonSelector": "🔢 整数选择器(按钮)",
}