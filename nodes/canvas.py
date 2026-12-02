import json

import numpy as np
import torch
from PIL import Image

from nodes import MAX_RESOLUTION


_SLOTS = tuple(f"image_{index}" for index in range(1, 6))


def _to_float(value, fallback):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    if not np.isfinite(number):
        return fallback
    return number


def _tensor_to_image(tensor):
    frame = tensor[0] if tensor.ndim == 4 else tensor
    array = frame.detach().cpu().numpy()
    array = np.clip(array * 255.0, 0, 255).astype(np.uint8)
    if array.ndim == 2:
        return Image.fromarray(array, "L").convert("RGB")
    if array.shape[-1] == 1:
        return Image.fromarray(array[..., 0], "L").convert("RGB")
    return Image.fromarray(array[..., :3], "RGB")


def _entry_map(layout):
    try:
        entries = json.loads(layout)
    except (TypeError, ValueError):
        return {}
    if not isinstance(entries, list):
        return {}
    result = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        slot = entry.get("slot")
        if slot in _SLOTS and slot not in result:
            result[slot] = entry
    return result


def _resample():
    return getattr(Image, "Resampling", Image).BICUBIC


class ShankCanvas:
    CATEGORY = "image/canvas"
    DESCRIPTION = (
        "Tạo canvas trắng theo width/height, đặt tối đa 5 ảnh vào các khung có thể "
        "kéo, thay đổi kích thước và xoay ngay trên node. Xuất IMAGE đã ghép."
    )
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("IMAGE",)
    FUNCTION = "render"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "width": ("INT", {"default": 1024, "min": 1, "max": MAX_RESOLUTION, "step": 1}),
                "height": ("INT", {"default": 1024, "min": 1, "max": MAX_RESOLUTION, "step": 1}),
                "layout": ("STRING", {"default": "[]", "widgetType": "SHANK_CANVAS"}),
            },
            "optional": {slot: ("IMAGE",) for slot in _SLOTS},
        }

    def render(self, width, height, layout, **images):
        width = max(1, int(width))
        height = max(1, int(height))
        canvas = Image.new("RGB", (width, height), (255, 255, 255))
        entries = _entry_map(layout)

        for slot in _SLOTS:
            image = images.get(slot)
            if image is None:
                continue
            source = _tensor_to_image(image)
            aspect = source.height / max(1, source.width)
            entry = entries.get(slot, {})
            nx = _to_float(entry.get("nx"), 0.5)
            ny = _to_float(entry.get("ny"), 0.5)
            nw = max(0.001, _to_float(entry.get("nw"), 0.5))
            if entry.get("nh") is None:
                nh = nw * aspect
                limit = (0.85 * height) / max(1, width)
                if nh > limit:
                    nw *= limit / nh
                    nh = limit
            else:
                nh = max(0.001, _to_float(entry.get("nh"), nw * aspect))
            rotation = _to_float(entry.get("rot"), 0.0)

            target_width = max(1, round(nw * width))
            target_height = max(1, round(nh * width))
            if (target_width, target_height) != (source.width, source.height):
                source = source.resize((target_width, target_height), _resample())
            if rotation:
                source = source.convert("RGBA").rotate(
                    -rotation, resample=_resample(), expand=True,
                )

            left = round(nx * width - source.width / 2)
            top = round(ny * height - source.height / 2)
            if source.mode == "RGBA":
                canvas.paste(source, (left, top), source)
            else:
                canvas.paste(source, (left, top))

        output = np.asarray(canvas, dtype=np.float32) / 255.0
        return (torch.from_numpy(output).unsqueeze(0),)


NODE_CLASS_MAPPINGS = {"ShankCanvas": ShankCanvas}
NODE_DISPLAY_NAME_MAPPINGS = {"ShankCanvas": "Canvas (shanksimi)"}
