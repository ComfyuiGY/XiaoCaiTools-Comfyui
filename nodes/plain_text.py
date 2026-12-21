class PlainText:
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
                        "print_to_screen": False,
                    },
                ),
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    OUTPUT_NODE = True
    FUNCTION = "plain_text"
    CATEGORY = "🥣 清粥小菜工具箱"

    def plain_text(self, text=""):
        text = "" if text is None else str(text)
        return {"ui": {"text": text}, "result": (text,)}


NODE_CLASS_MAPPINGS = {"PlainText": PlainText}
NODE_DISPLAY_NAME_MAPPINGS = {"PlainText": "普通文本"}