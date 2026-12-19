# ultra_switch.py
from comfy_execution.graph import ExecutionBlocker


class AnyType(str):
    def __ne__(self, __value: object) -> bool:
        return False
    def __eq__(self, __value: object) -> bool:
        return True
    def __str__(self):
        return "*"


ANY = AnyType("*")


# ============================================================
# 1. 自动模式
# ============================================================
class UltraSwitch:
    """动态输入开关 - 自动选择第一个有效输入（最多20路）"""

    @classmethod
    def INPUT_TYPES(cls):
        inputs = {
            "required": {
                "接入数量": (["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"],
                               {"default": "2", "tooltip": "输入数量（1-20）"}),
            },
            "optional": {
                "输入_1": (ANY, {"optional": True}),
            }
        }
        for i in range(2, 21):
            inputs["optional"][f"输入_{i}"] = (ANY, {"optional": True})
        return inputs

    RETURN_TYPES = (ANY,)
    RETURN_NAMES = ("输出任意",)
    FUNCTION = "check_auto"
    CATEGORY = "🥣 清粥小菜工具箱"

    def check_auto(self, 接入数量, **kwargs):
        接入数量 = int(接入数量)
        for i in range(1, 接入数量 + 1):
            input_value = kwargs.get(f"输入_{i}", None)
            if self._is_valid_input(input_value):
                print(f"[万能判断切换] 自动模式 - 使用 输入_{i}")
                return (input_value,)
        print("[万能判断切换] 自动模式 - 没有找到有效输入")
        return (None,)

    def _is_valid_input(self, input_value) -> bool:
        if input_value is None or isinstance(input_value, ExecutionBlocker):
            return False
        if isinstance(input_value, dict) and 'samples' in input_value:
            try:
                samples = input_value['samples']
                if hasattr(samples, 'any') and not samples.any():
                    return False
            except Exception:
                pass
        if isinstance(input_value, (list, dict, tuple)) and len(input_value) == 0:
            return False
        if isinstance(input_value, str) and input_value == "":
            return False
        return True


# ============================================================
# 2. 手动模式 - 下拉列表（不能连线）
# ============================================================
class UltraSwitchSelectList:
    """手动选择开关 - 下拉列表选择使用哪一路输入（最多20路）"""

    @classmethod
    def INPUT_TYPES(cls):
        inputs = {
            "required": {
                "接入数量": (["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"],
                               {"default": "2", "tooltip": "输入数量（1-20）"}),
                "选择": (tuple([str(i) for i in range(1, 21)]),
                        {"default": "1", "tooltip": "手动选择使用哪一路输入（1-20）"}),
            },
            "optional": {
                "输入_1": (ANY, {"optional": True}),
            }
        }
        for i in range(2, 21):
            inputs["optional"][f"输入_{i}"] = (ANY, {"optional": True})
        return inputs

    RETURN_TYPES = (ANY,)
    RETURN_NAMES = ("输出任意",)
    FUNCTION = "check_manual"
    CATEGORY = "🥣 清粥小菜工具箱"

    @classmethod
    def VALIDATE_INPUTS(cls, **kwargs):
        return True

    def check_manual(self, 接入数量, 选择="1", **kwargs):
        接入数量 = int(接入数量)
        select_index = int(选择)

        if select_index < 1 or select_index > 接入数量:
            print(f"[万能判断切换·列表] 错误: 选择的索引 {select_index} 超出范围 1-{接入数量}")
            return (None,)

        input_value = kwargs.get(f"输入_{select_index}", None)
        if self._is_valid_input(input_value):
            print(f"[万能判断切换·列表] 使用 输入_{select_index}")
            return (input_value,)
        else:
            print(f"[万能判断切换·列表] 输入_{select_index} 无效，尝试查找其他有效输入")
            for i in range(1, 接入数量 + 1):
                if i == select_index:
                    continue
                input_value = kwargs.get(f"输入_{i}", None)
                if self._is_valid_input(input_value):
                    print(f"[万能判断切换·列表] 备用使用 输入_{i}")
                    return (input_value,)

        print("[万能判断切换·列表] 没有找到有效输入")
        return (None,)

    def _is_valid_input(self, input_value) -> bool:
        if input_value is None or isinstance(input_value, ExecutionBlocker):
            return False
        if isinstance(input_value, dict) and 'samples' in input_value:
            try:
                samples = input_value['samples']
                if hasattr(samples, 'any') and not samples.any():
                    return False
            except Exception:
                pass
        if isinstance(input_value, (list, dict, tuple)) and len(input_value) == 0:
            return False
        if isinstance(input_value, str) and input_value == "":
            return False
        return True


# ============================================================
# 3. 手动模式 - 整数接入（可连线）
# ============================================================
class UltraSwitchSelectInt:
    """手动选择开关 - 整数接入选择使用哪一路输入（最多20路）"""

    @classmethod
    def INPUT_TYPES(cls):
        inputs = {
            "required": {
                "接入数量": (["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"],
                               {"default": "2", "tooltip": "输入数量（1-20）"}),
                "选择": ("INT",
                        {"default": 1, "min": 1, "max": 20, "step": 1,
                         "tooltip": "手动选择使用哪一路输入（1-20），可接入整数类型"}),
            },
            "optional": {
                "输入_1": (ANY, {"optional": True}),
            }
        }
        for i in range(2, 21):
            inputs["optional"][f"输入_{i}"] = (ANY, {"optional": True})
        return inputs

    RETURN_TYPES = (ANY,)
    RETURN_NAMES = ("输出任意",)
    FUNCTION = "check_manual"
    CATEGORY = "🥣 清粥小菜工具箱"

    @classmethod
    def VALIDATE_INPUTS(cls, **kwargs):
        return True

    def check_manual(self, 接入数量, 选择=1, **kwargs):
        接入数量 = int(接入数量)
        try:
            select_index = int(选择) if 选择 is not None else 1
        except (ValueError, TypeError):
            select_index = 1

        if select_index < 1 or select_index > 接入数量:
            print(f"[万能判断切换·整数] 错误: 选择的索引 {select_index} 超出范围 1-{接入数量}")
            return (None,)

        input_value = kwargs.get(f"输入_{select_index}", None)
        if self._is_valid_input(input_value):
            print(f"[万能判断切换·整数] 使用 输入_{select_index}")
            return (input_value,)
        else:
            print(f"[万能判断切换·整数] 输入_{select_index} 无效，尝试查找其他有效输入")
            for i in range(1, 接入数量 + 1):
                if i == select_index:
                    continue
                input_value = kwargs.get(f"输入_{i}", None)
                if self._is_valid_input(input_value):
                    print(f"[万能判断切换·整数] 备用使用 输入_{i}")
                    return (input_value,)

        print("[万能判断切换·整数] 没有找到有效输入")
        return (None,)

    def _is_valid_input(self, input_value) -> bool:
        if input_value is None or isinstance(input_value, ExecutionBlocker):
            return False
        if isinstance(input_value, dict) and 'samples' in input_value:
            try:
                samples = input_value['samples']
                if hasattr(samples, 'any') and not samples.any():
                    return False
            except Exception:
                pass
        if isinstance(input_value, (list, dict, tuple)) and len(input_value) == 0:
            return False
        if isinstance(input_value, str) and input_value == "":
            return False
        return True


# ============================================================
# 注册
# ============================================================
NODE_CLASS_MAPPINGS = {
    "UltraSwitch": UltraSwitch,
    "UltraSwitchSelectList": UltraSwitchSelectList,
    "UltraSwitchSelectInt": UltraSwitchSelectInt,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "UltraSwitch": "万能判断切换(自动)",
    "UltraSwitchSelectList": "万能判断切换(手动列表)",
    "UltraSwitchSelectInt": "万能判断切换(整数接入)",
}