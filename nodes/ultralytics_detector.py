from pathlib import Path

import folder_paths


class ShankUltralyticsDetectorProvider:
    CATEGORY = "loaders"
    FUNCTION = "load_detector"
    RETURN_TYPES = ("BBOX_DETECTOR", "SEGM_DETECTOR")
    OUTPUT_TOOLTIPS = (
        "Detector tìm khung bao. Nối vào bbox_detector của FaceDetailer hoặc HandDetailer.",
        "Detector phân vùng theo pixel khi chọn model segm. Model bbox không tạo mask phân vùng.",
    )
    DESCRIPTION = "Nạp model Ultralytics để phát hiện khuôn mặt, bàn tay hoặc đối tượng khác."

    @staticmethod
    def register_model_paths():
        root = Path(folder_paths.models_dir) / "ultralytics"
        for kind in ("bbox", "segm"):
            key = f"ultralytics_{kind}"
            folder_paths.add_model_folder_path(key, str(root / kind))
            paths, extensions = folder_paths.folder_names_and_paths[key]
            folder_paths.folder_names_and_paths[key] = (paths, extensions | {".pt"})

    @classmethod
    def INPUT_TYPES(cls):
        cls.register_model_paths()
        choices = [
            f"{kind}/{name}" for kind in ("bbox", "segm")
            for name in folder_paths.get_filename_list(f"ultralytics_{kind}")
            if Path(name).suffix.lower() == ".pt"
        ]
        return {"required": {"model_name": (
            choices, {"tooltip": "Chọn weights bbox hoặc segm từ thư mục model đã cấu hình."},
        )}}

    def load_detector(self, model_name):
        from ultralytics import YOLO

        from ._ultralytics.detectors import NO_SEGM_DETECTOR, UltraBBoxDetector, UltraSegmDetector

        self.register_model_paths()
        kind, _, name = model_name.partition("/")
        if kind not in ("bbox", "segm") or Path(name).suffix.lower() != ".pt":
            raise ValueError("Chọn weights .pt thuộc nhóm bbox hoặc segm.")
        path = folder_paths.get_full_path_or_raise(f"ultralytics_{kind}", name)
        model = YOLO(path)
        return UltraBBoxDetector(model), UltraSegmDetector(model) if kind == "segm" else NO_SEGM_DETECTOR()


class ShankDetectorSEGS:
    CATEGORY = "image"
    FUNCTION = "detect"
    RETURN_TYPES = ("SEGS", "IMAGE", "IMAGE")
    RETURN_NAMES = ("SEGS", "cropped_refined", "cropped_enhanced")
    OUTPUT_IS_LIST = (False, True, True)
    OUTPUT_TOOLTIPS = (
        "Danh sách vùng phát hiện (SEGS) để nối vào SEGS Ordered Filter hoặc Detailer.",
        "Danh sách ảnh cắt quanh từng vùng phát hiện (giống cropped_refined của Detailer).",
        "Danh sách ảnh cắt đã áp mask, chỉ giữ phần phát hiện (giống cropped_enhanced của Detailer).",
    )
    DESCRIPTION = (
        "Chạy BBOX_DETECTOR và/hoặc SEGM_DETECTOR trên ảnh đầu vào để tạo SEGS. "
        "Nếu nối cả bbox lẫn segm, mask segm được AND vào vùng bbox. "
        "Nối thêm SAM_MODEL để refine mask (dùng khi chỉ có model bbox, ví dụ khuôn mặt). "
        "Kèm ảnh cắt từng vùng để xem trước."
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE", {"tooltip": "Ảnh đầu vào cần phát hiện vùng."}),
                "threshold": ("FLOAT", {
                    "default": 0.5, "min": 0.0, "max": 1.0, "step": 0.01,
                    "tooltip": "Ngưỡng tin cậy tối thiểu để giữ lại vùng phát hiện.",
                }),
                "dilation": ("INT", {
                    "default": 10, "min": -512, "max": 512, "step": 1,
                    "tooltip": "Mở rộng (hoặc thu hẹp) mask của từng vùng theo pixel.",
                }),
                "crop_factor": ("FLOAT", {
                    "default": 3.0, "min": 1.0, "max": 100.0, "step": 0.1,
                    "tooltip": "Hệ số mở rộng khung cắt quanh bbox để lấy thêm ngữ cảnh.",
                }),
                "drop_size": ("INT", {
                    "default": 10, "min": 1, "max": 8192, "step": 1,
                    "tooltip": "Bỏ qua các vùng có chiều rộng hoặc chiều cao nhỏ hơn ngưỡng này (pixel).",
                }),
            },
            "optional": {
                "bbox_detector": ("BBOX_DETECTOR", {
                    "tooltip": "Nối BBOX_DETECTOR từ Ultralytics Detector Provider.",
                }),
                "segm_detector": ("SEGM_DETECTOR", {
                    "tooltip": "Nối SEGM_DETECTOR từ Ultralytics Detector Provider. Khi có cả bbox, mask segm được AND vào vùng bbox.",
                }),
                "sam_model_opt": ("SAM_MODEL", {
                    "tooltip": "Tùy chọn. Khi nối SAM, mask của từng vùng được refine bằng SAM (dùng cho model chỉ có bbox như khuôn mặt).",
                }),
                "sam_detection_hint": (["center-1", "horizontal-2", "vertical-2", "rect-4", "diamond-4", "mask-area", "mask-points", "mask-point-bbox", "none"], {
                    "default": "center-1",
                    "tooltip": "Cách tạo điểm/khung gợi ý cho SAM từ vùng phát hiện.",
                }),
                "sam_dilation": ("INT", {
                    "default": 0, "min": -512, "max": 512, "step": 1,
                    "tooltip": "Mở rộng (hoặc thu hẹp) mask SAM theo pixel.",
                }),
                "sam_threshold": ("FLOAT", {
                    "default": 0.93, "min": 0.0, "max": 1.0, "step": 0.01,
                    "tooltip": "Ngưỡng tin cậy tối thiểu của mask SAM.",
                }),
                "sam_bbox_expansion": ("INT", {
                    "default": 0, "min": 0, "max": 1000, "step": 1,
                    "tooltip": "Mở rộng bbox trước khi đưa vào SAM.",
                }),
                "sam_mask_hint_threshold": ("FLOAT", {
                    "default": 0.7, "min": 0.0, "max": 1.0, "step": 0.01,
                    "tooltip": "Ngưỡng tin cậy cho mask hint khi dùng detection hint dạng mask.",
                }),
                "sam_mask_hint_use_negative": (["False", "Small", "Outter"], {
                    "default": "False",
                    "tooltip": "Cách dùng điểm/mask âm (nền) khi tạo hint cho SAM.",
                }),
                "detailer_hook": ("DETAILER_HOOK", {"tooltip": "Detailer hook tùy chọn."}),
            },
        }

    def detect(self, image, threshold, dilation, crop_factor, drop_size,
               bbox_detector=None, segm_detector=None, sam_model_opt=None,
               sam_detection_hint="center-1", sam_dilation=0, sam_threshold=0.93,
               sam_bbox_expansion=0, sam_mask_hint_threshold=0.7,
               sam_mask_hint_use_negative="False", detailer_hook=None):
        has_bbox = hasattr(bbox_detector, "detect")
        has_segm = hasattr(segm_detector, "detect")
        if not has_bbox and not has_segm:
            raise ValueError("Cần nối ít nhất một BBOX_DETECTOR hoặc SEGM_DETECTOR hợp lệ.")

        if image.dim() == 3:
            image = image.unsqueeze(0)
        if image.dim() != 4 or image.shape[0] != 1:
            raise ValueError(
                f"ShankDetectorSEGS chỉ hỗ trợ 1 ảnh mỗi lần (nhận batch={image.shape[0] if image.dim() == 4 else image.shape}). "
                "Hãy tách batch bằng ShankBatchToImage trước khi nối vào."
            )

        if has_bbox:
            segs = self._normalize_segs(
                bbox_detector.detect(image, threshold, dilation, crop_factor, drop_size, detailer_hook),
                image,
            )
            if has_segm:
                from ._impact_detailer import core

                override_bbox = getattr(segm_detector, "override_bbox_by_segm", False)
                segm_hook = detailer_hook if override_bbox else None
                segm_segs = self._normalize_segs(
                    segm_detector.detect(image, threshold, dilation, crop_factor, drop_size, segm_hook),
                    image,
                )
                if override_bbox:
                    segs = segm_segs
                elif segs[1]:
                    segm_mask = core.segs_to_combined_mask(segm_segs)
                    segs = self._normalize_segs(core.segs_bitwise_and_mask(segs, segm_mask), image)
                    segs = self._filter_non_empty_segs(segs)
        else:
            segs = self._normalize_segs(
                segm_detector.detect(image, threshold, dilation, crop_factor, drop_size, detailer_hook),
                image,
            )

        if sam_model_opt is not None and segs[1]:
            from ._impact_detailer import core

            sam_mask = core.make_sam_mask(
                sam_model_opt, segs, image, sam_detection_hint, sam_dilation,
                sam_threshold, sam_bbox_expansion, sam_mask_hint_threshold,
                sam_mask_hint_use_negative,
            )
            segs = self._normalize_segs(core.segs_bitwise_and_mask(segs, sam_mask), image)
            segs = self._filter_non_empty_segs(segs)

        cropped_refined, cropped_enhanced = self._build_crop_previews(segs)
        return (segs, cropped_refined, cropped_enhanced)

    @staticmethod
    def _normalize_segs(segs, image):
        if not isinstance(segs, tuple) or len(segs) != 2:
            return ((int(image.shape[1]), int(image.shape[2])), [])
        return segs

    @staticmethod
    def _filter_non_empty_segs(segs):
        import numpy as np
        import torch

        shape, items = segs
        kept = []
        for seg in items:
            mask = seg.cropped_mask
            if mask is None:
                kept.append(seg)
                continue
            has_fg = bool((mask > 0).any().item()) if torch.is_tensor(mask) else bool(np.any(np.asarray(mask) > 0))
            if has_fg:
                kept.append(seg)
        return (shape, kept)

    @staticmethod
    def _build_crop_previews(segs):
        import numpy as np
        import torch

        cropped_refined = []
        cropped_enhanced = []
        for seg in segs[1]:
            crop = seg.cropped_image
            if crop is None:
                continue
            if not torch.is_tensor(crop):
                crop = torch.as_tensor(np.asarray(crop))
            if crop.dim() == 3:
                crop = crop.unsqueeze(0)
            crop = crop.float()
            cropped_refined.append(crop)

            mask = seg.cropped_mask
            if mask is None:
                cropped_enhanced.append(crop)
                continue
            if not torch.is_tensor(mask):
                mask = torch.as_tensor(np.asarray(mask))
            mask = (mask > 0).to(dtype=crop.dtype)
            if mask.dim() == 2:
                mask = mask.unsqueeze(0)
            mask = mask.unsqueeze(-1)
            if tuple(mask.shape[1:3]) != tuple(crop.shape[1:3]):
                mask = torch.nn.functional.interpolate(
                    mask.permute(0, 3, 1, 2), size=crop.shape[1:3], mode="nearest"
                ).permute(0, 2, 3, 1)
            cropped_enhanced.append(crop * mask)

        if not cropped_refined:
            cropped_refined = [torch.zeros((1, 64, 64, 3), dtype=torch.float32)]
        if not cropped_enhanced:
            cropped_enhanced = [torch.zeros((1, 64, 64, 3), dtype=torch.float32)]
        return cropped_refined, cropped_enhanced
