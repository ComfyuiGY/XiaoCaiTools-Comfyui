# -*- coding: utf-8 -*-
"""
视频保存节点
支持时间表达式：[time(格式)]
"""

import os
import re
import json
import shutil
import subprocess
import tempfile
from datetime import datetime

import numpy as np
from PIL import Image, PngImagePlugin

try:
    import folder_paths
except ImportError:
    folder_paths = None

# 尝试导入 imageio（推荐）
try:
    import imageio
    import imageio_ffmpeg
    HAS_IMAGEIO = True
except ImportError:
    HAS_IMAGEIO = False

# 尝试导入 cv2（备选）
try:
    import cv2
    HAS_CV2 = True
except ImportError:
    HAS_CV2 = False


class BaseVideoSaver:
    """视频保存基类（复用图像保存的时间表达式与路径逻辑）"""

    def __init__(self):
        self.output_dir = folder_paths.output_directory if folder_paths else os.path.join(os.getcwd(), "output")
        self.type = 'output'

    def parse_time_expressions(self, text, current_time=None):
        """解析 [time(format)] 时间表达式"""
        if not text:
            return text
        if current_time is None:
            current_time = datetime.now()

        result = text
        time_pattern = re.compile(r'\[time\(([^)]+)\)\]')

        def replace_time(match):
            format_str = match.group(1)
            try:
                return current_time.strftime(format_str)
            except Exception as e:
                print(f"[VideoSaver] [time] 格式错误: {format_str}, {e}")
                return match.group(0)

        return time_pattern.sub(replace_time, result)

    def get_save_directory(self, base_path, current_time):
        """获取保存目录，规则与图像保存节点一致"""
        if not base_path or not base_path.strip():
            save_dir = self.output_dir
        else:
            parsed_path = self.parse_time_expressions(base_path, current_time)

            is_abs = False
            if os.path.isabs(parsed_path):
                is_abs = True
            if re.match(r'^[a-zA-Z]:[/\\]', parsed_path):
                is_abs = True
            if re.search(r'[a-zA-Z]:[/\\]', parsed_path):
                is_abs = True

            if is_abs:
                save_dir = parsed_path
            else:
                if parsed_path.startswith('./') or parsed_path.startswith('.\\'):
                    parsed_path = parsed_path[2:]
                parsed_path = parsed_path.strip('/\\')
                save_dir = os.path.join(self.output_dir, parsed_path)

        if not os.path.exists(save_dir):
            os.makedirs(save_dir, exist_ok=True)
        return save_dir

    def get_subfolder(self, save_dir):
        """计算子文件夹路径"""
        subfolder = ""
        if save_dir != self.output_dir:
            try:
                rel_path = os.path.relpath(save_dir, self.output_dir)
                if rel_path != ".":
                    subfolder = rel_path.replace(os.sep, "/")
            except ValueError:
                parts = save_dir.split(os.sep)
                if len(parts) > 1 and re.match(r'^[a-zA-Z]:$', parts[0]):
                    parts = parts[1:]
                parts = [p for p in parts if p]
                subfolder = os.path.join(*parts).replace(os.sep, "/") if parts else ""
        return subfolder

    def tensor2frames(self, tensor):
        """将 ComfyUI 的 IMAGE 张量 (B,H,W,C) 转为 PIL 帧列表和原始 numpy 帧"""
        if tensor is None:
            return [], []
        t = tensor.cpu()
        if t.dim() == 3:
            t = t.unsqueeze(0)
        arr = t.numpy()
        if arr.max() <= 1.0:
            arr = arr * 255.0
        arr = np.clip(arr, 0, 255).astype(np.uint8)
        # (B,H,W,C) -> RGB
        if arr.shape[-1] == 4:
            arr = arr[..., :3]
        frames_np = [arr[i] for i in range(arr.shape[0])]
        frames_pil = [Image.fromarray(f) for f in frames_np]
        return frames_pil, frames_np

    def get_unique_filename(self, directory, base, ext):
        """唯一文件名，冲突则追加序号"""
        if not ext.startswith('.'):
            ext = '.' + ext
        full = os.path.join(directory, f"{base}{ext}")
        if not os.path.exists(full):
            return f"{base}{ext}"
        counter = 1
        while True:
            name = f"{base}_{counter:03d}{ext}"
            if not os.path.exists(os.path.join(directory, name)):
                return name
            counter += 1


class VideoSaver(BaseVideoSaver):
    """
    🎬 视频保存
    将 IMAGE 序列合成为视频，支持 [time(格式)] 表达式
    """

    @classmethod
    def INPUT_TYPES(cls):
        # 根据可用编码器动态构建编码器列表
        codec_choices = []
        if HAS_IMAGEIO:
            codec_choices += ["libx264", "libx265", "mpeg4", "libvpx-vp9"]
        if HAS_CV2:
            codec_choices += ["mp4v", "avc1", "XVID"]
        if not codec_choices:
            codec_choices = ["libx264"]

        container_choices = ["mp4", "mov", "webm", "avi", "mkv"]

        return {
            "required": {
                "图像": ("IMAGE", {"tooltip": "视频帧序列，形状 (B,H,W,C)"}),
                "输出路径": ("STRING", {
                    "default": "[time(%Y-%m-%d)]",
                    "multiline": False,
                    "tooltip": "输出目录，支持 [time(格式)] 表达式"
                }),
                "文件名模板": ("STRING", {
                    "default": "Comfyui_[time(%Y%m%d_%H%M%S)]",
                    "multiline": False,
                    "tooltip": "文件名模板，支持 [time(格式)] 表达式\n如已存在会自动追加序号"
                }),
                "帧率": ("FLOAT", {
                    "default": 24.0,
                    "min": 1.0,
                    "max": 120.0,
                    "step": 0.5,
                    "tooltip": "视频帧率 FPS"
                }),
                "视频格式": (container_choices, {
                    "default": "mp4",
                    "tooltip": "容器格式"
                }),
                "视频编码": (codec_choices, {
                    "default": codec_choices[0],
                    "tooltip": "视频编码器（libx264 兼容性最好）"
                }),
                "质量/CRF": ("INT", {
                    "default": 18,
                    "min": 0,
                    "max": 51,
                    "step": 1,
                    "tooltip": "CRF 越小质量越高（x264/x265 建议 18-28）"
                }),
                "像素格式": (["yuv420p", "yuv444p", "rgb24"], {
                    "default": "yuv420p",
                    "tooltip": "yuv420p 兼容性最好（大多数播放器/浏览器）"
                }),
                "循环次数": ("INT", {
                    "default": 1,
                    "min": 1,
                    "max": 100,
                    "step": 1,
                    "tooltip": "将帧序列重复几次（做循环视频）"
                }),
                "返回视频": ("BOOLEAN", {
                    "default": True,
                    "label_on": "✅ 返回",
                    "label_off": "❌ 不返回",
                    "tooltip": "开启：节点返回视频张量供后续节点使用\n关闭：仅保存，不占用内存"
                }),
            },
            "hidden": {
                "prompt": "PROMPT",
                "extra_pnginfo": "EXTRA_PNGINFO",
                "unique_id": "UNIQUE_ID",
            }
        }

    RETURN_TYPES = ("IMAGE", "STRING",)
    RETURN_NAMES = ("视频", "保存路径",)
    FUNCTION = "save_video"
    OUTPUT_NODE = True
    CATEGORY = "🥣 清粥小菜工具箱"

    # ---------------- 编码实现 ----------------

    def _write_with_imageio(self, full_path, frames_np, fps, codec, crf, pix_fmt):
        """使用 imageio-ffmpeg 写入视频"""
        import imageio

        writer_kwargs = {
            "fps": fps,
            "codec": codec,
        }
        # imageio-ffmpeg 通过 macro_block_size 避免尺寸必须为16倍数的问题
        writer_kwargs["macro_block_size"] = 1
        # 通过 ffmpeg 参数传 crf 与像素格式
        writer_kwargs["ffmpeg_params"] = [
            "-crf", str(crf),
            "-pix_fmt", pix_fmt,
        ]

        with imageio.get_writer(full_path, **writer_kwargs) as writer:
            for frame in frames_np:
                writer.append_data(frame)

    def _write_with_cv2(self, full_path, frames_np, fps, codec):
        """使用 OpenCV VideoWriter 写入视频（作为备选）"""
        if not HAS_CV2:
            raise RuntimeError("cv2 未安装，无法使用 OpenCV 编码")

        # OpenCV 期望 BGR
        first = frames_np[0]
        h, w = first.shape[:2]
        fourcc = cv2.VideoWriter_fourcc(*codec)
        writer = cv2.VideoWriter(full_path, fourcc, fps, (w, h))
        if not writer.isOpened():
            raise RuntimeError(f"OpenCV 无法以编码器 {codec} 打开输出文件")
        try:
            for frame in frames_np:
                writer.write(cv2.cvtColor(frame, cv2.COLOR_RGB2BGR))
        finally:
            writer.release()

    def save_video(self, 图像, 输出路径, 文件名模板, 帧率, 视频格式, 视频编码,
                   质量, 像素格式="yuv420p", 循环次数=1, 返回视频=True,
                   prompt=None, extra_pnginfo=None, unique_id=None):

        current_time = datetime.now()
        parsed_template = self.parse_time_expressions(文件名模板, current_time)
        save_dir = self.get_save_directory(输出路径, current_time)
        subfolder = self.get_subfolder(save_dir)

        frames_pil, frames_np = self.tensor2frames(图像)
        if not frames_np:
            print("[VideoSaver] 输入图像为空，未保存")
            return {"result": (图像, "")}

        # 循环帧
        if 循环次数 > 1:
            frames_np = frames_np * 循环次数

        ext = "." + 视频格式.lower()
        filename = self.get_unique_filename(save_dir, parsed_template, ext)
        full_path = os.path.join(save_dir, filename)

        # 选择编码路径
        try:
            if HAS_IMAGEIO:
                self._write_with_imageio(full_path, frames_np, 帧率, 视频编码, 质量, 像素格式)
            elif HAS_CV2:
                self._write_with_cv2(full_path, frames_np, 帧率, 视频编码)
            else:
                raise RuntimeError("未安装 imageio 或 opencv，无法保存视频。请 pip install imageio imageio-ffmpeg")
        except Exception as e:
            print(f"[VideoSaver] 保存失败: {e}")
            return {"result": (图像, "")}

        print(f"[VideoSaver] 视频已保存: {full_path}")

        # 组装结果
        result_path = full_path
        if 返回视频:
            # 返回原始张量（不重复循环，保持语义一致）
            video_tensor = 图像
        else:
            video_tensor = 图像

        return {
            "ui": {"images": [{
                "filename": os.path.basename(full_path),
                "subfolder": subfolder,
                "type": self.type
            }]},
            "result": (video_tensor, result_path)
        }


NODE_CLASS_MAPPINGS = {
    "VideoSaver": VideoSaver,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "VideoSaver": "🎬 视频保存",
}