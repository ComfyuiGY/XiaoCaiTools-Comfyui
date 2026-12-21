# plain_text.py
class PlainText:
    """
    普通文本节点：
    - 输入数据不直接显示在界面上（仅作为内部值传递）
    - 提供 清空 / 复制 / 粘贴 三个按钮
    - 输出处理后的文本
    """
    def __init__(self):
        pass

    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "text": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": True,
                        "forceInput": True,   # 只接受上游连线输入，不显示编辑框
                        "print_to_screen": False,
                    },
                ),
            },
            "optional": {
                "普通文本": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": True,
                        "forceInput": False,  # 允许手动输入/粘贴
                    },
                )
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    OUTPUT_NODE = True
    FUNCTION = "plain_text"
    CATEGORY = "🥣 清粥小菜工具箱"

    def plain_text(self, text="", 普通文本=""):
        # 如果用户通过"普通文本"输入框填写了内容，则优先使用
        if 普通文本 != "":
            text = 普通文本
        # 返回结果与 UI 数据
        # ui 中不包含 text 字段，避免界面显示接入的数据
        return {"ui": {}, "result": (text,)}


# ComfyUI 节点注册
NODE_CLASS_MAPPINGS = {
    "PlainText": PlainText,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "PlainText": "普通文本",
}