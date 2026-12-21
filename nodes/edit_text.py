class EditText:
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
                        "forceInput": False,
                        "print_to_screen": True,
                    },
                ),
            },
            "optional": {
                # forceInput=True：只能通过连线输入，不接受手填
                "编辑文本": (
                    "STRING",
                    {"default": "", "multiline": True, "forceInput": True},
                )
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    OUTPUT_NODE = True
    FUNCTION = "edit_text"
    CATEGORY = "🥣 清粥小菜工具箱"

    def edit_text(self, text="", 编辑文本=""):
        # 上游连了“编辑文本”且非空时，覆盖 text
        if 编辑文本 != "":
            text = 编辑文本
        # 同时返回 ui.text，供前端 onExecuted 同步回文本框
        return {"ui": {"text": text}, "result": (text,)}