# Masks to SEGS node - adapted from ComfyUI Impact Pack
# Converts MASK tensor(s) into SEGS format for use with SEGS-based nodes
import logging

from ._impact_detailer.core import mask_to_segs


class ShankMasksToSEGS:
    """
    Chuyển đổi MASK thành SEGS (Segmentation) để sử dụng với các node xử lý SEGS.
    Dựa trên MasksToSEGS từ ComfyUI Impact Pack.
    """
    CATEGORY = "mask"
    FUNCTION = "execute"
    RETURN_TYPES = ("SEGS",)
    RETURN_NAMES = ("segs",)
    OUTPUT_TOOLTIPS = ("Danh sách các vùng phân đoạn (SEGS) được tạo từ mask.",)

    DESCRIPTION = (
        "Chuyển đổi MASK thành SEGS. Mỗi mask trong batch sẽ được chuyển thành "
        "một hoặc nhiều vùng SEGS tùy theo tùy chọn 'combined'.\n\n"
        "- Nếu combined = TẤT CẢ mask được hợp nhất thành một SEG duy nhất.\n"
        "- Nếu combined = Mỗi mask được tách thành các contour riêng lẻ.\n\n"
        "crop_factor điều chỉnh kích thước vùng cắt xung quanh bbox.\n"
        "bbox_fill lấp đầy vùng bbox trong cropped_mask.\n"
        "drop_size loại bỏ các vùng quá nhỏ.\n"
        "label gán nhãn cho các SEGS được tạo."
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "mask": ("MASK", {"tooltip": "Mask tensor đầu vào (batch, height, width)."}),
                "combined": ("BOOLEAN", {"default": True, "tooltip": "Nếu bật, tất cả mask được hợp nhất thành một SEG. Nếu tắt, mỗi mask được tách thành các contour riêng."}),
                "crop_factor": ("FLOAT", {"default": 2.0, "min": 1.0, "max": 10.0, "step": 0.1, "tooltip": "Hệ số mở rộng vùng cắt xung quanh bbox."}),
                "bbox_fill": ("BOOLEAN", {"default": True, "tooltip": "Lấp đầy vùng bbox trong cropped_mask thành giá trị 1.0."}),
                "drop_size": ("INT", {"default": 10, "min": 1, "max": 1000, "step": 1, "tooltip": "Kích thước tối thiểu (pixel) để giữ lại một vùng. Các vùng nhỏ hơn sẽ bị loại bỏ."}),
                "label": ("STRING", {"default": "A", "tooltip": "Nhãn gán cho các SEGS được tạo."}),
            },
        }

    def execute(self, mask, combined, crop_factor, bbox_fill, drop_size, label):
        try:
            # mask_to_segs expects mask as tensor or numpy array
            # It returns (shape, list_of_SEG)
            shape, segs = mask_to_segs(
                mask=mask,
                combined=combined,
                crop_factor=crop_factor,
                bbox_fill=bbox_fill,
                drop_size=drop_size,
                label=label,
            )

            # SEGS output format: (shape, list_of_SEG)
            # shape is (height, width)
            return ((shape, segs),)
        except Exception as e:
            logging.exception(f"[ShankMasksToSEGS] Lỗi khi chuyển đổi mask sang SEGS: {e}")
            # Return empty SEGS on error
            return (((mask.shape[1] if len(mask.shape) > 1 else 0, mask.shape[2] if len(mask.shape) > 2 else 0), []),)


NODE_CLASS_MAPPINGS = {
    "ShankMasksToSEGS": ShankMasksToSEGS,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "ShankMasksToSEGS": "Masks to SEGS (shanksimi)",
}