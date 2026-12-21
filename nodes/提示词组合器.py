# -*- coding: utf-8 -*-
"""提示词组合器 - 多段提示词按分隔符拼接，默认2路，可下拉增到20路"""


class PromptCombiner:
    CATEGORY = "🥣 清粥小菜工具箱"
    FUNCTION = "combine"
    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("组合提示词",)

    COUNT_OPTIONS = [str(i) for i in range(2, 21)]

    @classmethod
    def INPUT_TYPES(cls):
        text_opt = ("STRING", {"multiline": True, "default": ""})
        optional = {}
        for i in range(1, 21):
            optional[f"段落_{i}"] = text_opt

        return {
            "required": {
                "接入数量": (cls.COUNT_OPTIONS, {
                    "default": "2",
                    "tooltip": "参与拼接的段落数量（2-20），默认2个"
                }),
                "分隔符": ("STRING", {
                    "default": ", ",
                    "tooltip": "各段落之间的分隔符，留空表示直接拼接"
                }),
            },
            "optional": optional,
        }

    @classmethod
    def VALIDATE_INPUTS(cls, **kwargs):
        return True

    def combine(self, 接入数量="2", 分隔符: str = ", ", **parts):
        try:
            count = int(接入数量)
        except (TypeError, ValueError):
            count = 2
        count = max(2, min(20, count))

        ordered = [parts.get(f"段落_{i}", "") for i in range(1, count + 1)]
        cleaned = [(p or "").strip() for p in ordered]
        cleaned = [p for p in cleaned if p]

        if not 分隔符 or not 分隔符.strip():
            result = "".join(cleaned)
        else:
            result = 分隔符.join(cleaned)

        return (result,)


class AnimaPromptCombinerT8(PromptCombiner):
    """接入点版本：段落_N 只保留输入点（forceInput），不渲染文本输入框"""

    @classmethod
    def INPUT_TYPES(cls):
        # 只保留输入接口，不显示文本输入框
        text_opt = ("STRING", {
            "multiline": False,
            "forceInput": True,
            "default": "",
        })
        optional = {}
        for i in range(1, 21):
            optional[f"段落_{i}"] = text_opt

        return {
            "required": {
                "接入数量": (cls.COUNT_OPTIONS, {
                    "default": "2",
                    "tooltip": "参与拼接的段落数量（2-20），默认2个"
                }),
                "分隔符": ("STRING", {
                    "default": ", ",
                    "tooltip": "各段落之间的分隔符，留空表示直接拼接"
                }),
            },
            "optional": optional,
        }


NODE_CLASS_MAPPINGS = {
    "PromptCombiner": PromptCombiner,
    "AnimaPromptCombinerT8": AnimaPromptCombinerT8,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "PromptCombiner": "🔗 提示词组合器",
    "AnimaPromptCombinerT8": "🔗 提示词组合器(接入点)",
}

WEB_DIRECTORY = "./web/js"