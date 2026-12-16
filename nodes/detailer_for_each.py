# Detailer For Each node - adapted from ComfyUI Impact Pack
# Enhances details by inpainting each region within the detected area bundle (SEGS)
import logging

import comfy.samplers
import torch

from ._impact_detailer.detailer import DetailerForEach
from ._impact_detailer import core, utils


class ShankDetailerForEach:
    """
    Tăng cường chi tiết bằng cách inpaint từng vùng trong khu vực phát hiện (SEGS)
    sau khi phóng to dựa trên guide size. Dựa trên DetailerForEach từ ComfyUI Impact Pack.
    """
    CATEGORY = "ImpactPack/Detailer"
    FUNCTION = "execute"
    RETURN_TYPES = ("IMAGE", "IMAGE", "IMAGE", "IMAGE", "IMAGE", "SEGS")
    RETURN_NAMES = ("image", "cropped_refined", "cropped_enhanced", "cropped_enhanced_alpha", "cnet_images", "segs")
    OUTPUT_IS_LIST = (False, True, True, True, True, False)
    OUTPUT_TOOLTIPS = (
        "Ảnh hoàn chỉnh sau khi inpaint các vùng SEGS.",
        "Danh sách ảnh vùng cắt gốc (trước khi xử lý).",
        "Danh sách ảnh vùng cắt đã được cải thiện chi tiết.",
        "Danh sách ảnh vùng cắt đã cải thiện kèm kênh alpha.",
        "Danh sách ảnh điều kiện ControlNet nếu có.",
        "Danh sách SEGS sau khi xử lý.",
    )

    DESCRIPTION = (
        "Tăng cường chi tiết bằng cách inpaint từng vùng trong SEGS (vùng phát hiện) "
        "sau khi phóng to dựa trên guide size. Mỗi vùng sẽ được xử lý riêng lẻ.\n\n"
        "Yêu cầu đầu vào SEGS (từ node như Masks to SEGS, Face Detailer, v.v.).\n"
        "Nếu không có SEGS nào, node sẽ trả về ảnh gốc không thay đổi."
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE", {"tooltip": "Ảnh đầu vào (batch, height, width, channels)."}),
                "segs": ("SEGS", {"tooltip": "Danh sách vùng phân đoạn (SEGS) đầu vào."}),
                "model": ("MODEL", {"tooltip": "Model diffusion. Nếu nối ImpactDummyInput, giai đoạn suy luận sẽ bị bỏ qua."}),
                "clip": ("CLIP", {"tooltip": "CLIP model để mã hóa prompt."}),
                "vae": ("VAE", {"tooltip": "VAE để mã hóa và giải mã latent."}),
                "guide_size": ("FLOAT", {"default": 512, "min": 64, "max": 4096, "step": 8, "tooltip": "Kích thước tham chiếu để phóng to vùng cắt."}),
                "guide_size_for": ("BOOLEAN", {"default": True, "label_on": "bbox", "label_off": "crop_region", "tooltip": "Dùng bbox hoặc crop_region làm cơ sở tính guide size."}),
                "max_size": ("FLOAT", {"default": 1024, "min": 64, "max": 4096, "step": 8, "tooltip": "Kích thước tối đa của vùng cắt sau khi phóng to."}),
                "seed": ("INT", {"default": 0, "min": 0, "max": 0xffffffffffffffff, "tooltip": "Seed ngẫu nhiên cho việc lấy mẫu."}),
                "steps": ("INT", {"default": 20, "min": 1, "max": 10000, "tooltip": "Số bước lấy mẫu."}),
                "cfg": ("FLOAT", {"default": 8.0, "min": 0.0, "max": 100.0, "tooltip": "Giá trị CFG scale."}),
                "sampler_name": (comfy.samplers.KSampler.SAMPLERS, {"tooltip": "Tên bộ lấy mẫu (sampler)."}),
                "scheduler": (core.get_schedulers(), {"tooltip": "Lịch trình sigma (scheduler)."}),
                "positive": ("CONDITIONING", {"tooltip": "Điều kiện tích brabe (positive conditioning)."}),
                "negative": ("CONDITIONING", {"tooltip": "Điều kiện tiêu cực (negative conditioning)."}),
                "denoise": ("FLOAT", {"default": 0.5, "min": 0.0001, "max": 1.0, "step": 0.01, "tooltip": "Mức độ giảm nhiễm (denoise)."}),
                "feather": ("INT", {"default": 5, "min": 0, "max": 100, "step": 1, "tooltip": "Làm mờ viền mask (feather)."}),
                "noise_mask": ("BOOLEAN", {"default": True, "label_on": "enabled", "label_off": "disabled", "tooltip": "Bật/tắt sử dụng mask làm nhiễm."}),
                "force_inpaint": ("BOOLEAN", {"default": True, "label_on": "enabled", "label_off": "disabled", "tooltip": "Buộc chế độ inpaint."}),
                "wildcard": ("STRING", {"multiline": True, "default": "", "tooltip": "Chuỗi wildcard có thể chứa {a|b|c} hoặc [CONCAT]..."}),
                "cycle": ("INT", {"default": 1, "min": 1, "max": 10, "step": 1, "tooltip": "Số lần lặp xử lý cho mỗi vùng."}),
            },
            "optional": {
                "detailer_hook": ("DETAILER_HOOK", {"tooltip": "Nối detailer hook nếu có."}),
                "inpaint_model": ("BOOLEAN", {"default": False, "label_on": "enabled", "label_off": "disabled", "tooltip": "Sử dụng model inpaint."}),
                "noise_mask_feather": ("INT", {"default": 20, "min": 0, "max": 100, "step": 1, "tooltip": "Làm mờ viền mask nhiễm."}),
                "scheduler_func_opt": ("SCHEDULER_FUNC", {"tooltip": "Hàm scheduler tùy chọn."}),
                "tiled_encode": ("BOOLEAN", {"default": False, "label_on": "enabled", "label_off": "disabled", "tooltip": "Mã hóa VAE theo ô (tiled)."}),
                "tiled_decode": ("BOOLEAN", {"default": False, "label_on": "enabled", "label_off": "disabled", "tooltip": "Giải mã VAE theo ô (tiled)."}),
            },
        }

    def execute(self, image, segs, model, clip, vae, guide_size, guide_size_for, max_size, seed, steps, cfg,
                sampler_name, scheduler, positive, negative, denoise, feather, noise_mask, force_inpaint,
                wildcard, cycle=1, detailer_hook=None, inpaint_model=False, noise_mask_feather=0,
                scheduler_func_opt=None, tiled_encode=False, tiled_decode=False):

        try:
            result = DetailerForEach.do_detail(
                image=image,
                segs=segs,
                model=model,
                clip=clip,
                vae=vae,
                guide_size=guide_size,
                guide_size_for_bbox=guide_size_for,
                max_size=max_size,
                seed=seed,
                steps=steps,
                cfg=cfg,
                sampler_name=sampler_name,
                scheduler=scheduler,
                positive=positive,
                negative=negative,
                denoise=denoise,
                feather=feather,
                noise_mask=noise_mask,
                force_inpaint=force_inpaint,
                wildcard_opt=wildcard,
                detailer_hook=detailer_hook,
                cycle=cycle,
                inpaint_model=inpaint_model,
                noise_mask_feather=noise_mask_feather,
                scheduler_func_opt=scheduler_func_opt,
                tiled_encode=tiled_encode,
                tiled_decode=tiled_decode,
            )

            image_tensor, cropped_list, enhanced_list, enhanced_alpha_list, cnet_pil_list, new_segs = result

            cropped_refined = [item[1] if isinstance(item, tuple) and len(item) == 2 else item for item in cropped_list]
            cropped_enhanced = [item[1] if isinstance(item, tuple) and len(item) == 2 else item for item in enhanced_list]

            cnet_images = []
            for cnet_img in cnet_pil_list:
                if cnet_img is None:
                    continue
                if isinstance(cnet_img, torch.Tensor):
                    cnet_images.append(cnet_img)
                else:
                    import numpy as np
                    arr = np.array(cnet_img.convert("RGB")).astype(np.float32) / 255.0
                    cnet_images.append(torch.from_numpy(arr)[None,])

            if not cropped_refined:
                cropped_refined = [utils.empty_pil_tensor()]
            if not cropped_enhanced:
                cropped_enhanced = [utils.empty_pil_tensor()]
            if not enhanced_alpha_list:
                enhanced_alpha_list = [utils.empty_pil_tensor()]
            if not cnet_images:
                cnet_images = [utils.empty_pil_tensor()]

            return (image_tensor, cropped_refined, cropped_enhanced, enhanced_alpha_list, cnet_images, new_segs)

        except Exception as e:
            logging.exception(f"[ShankDetailerForEach] Lỗi khi xử lý DetailerForEach: {e}")
            empty_segs = (segs[0] if segs and len(segs) > 0 else (image.shape[1], image.shape[2]), [])
            return (image, [], [], [], [], empty_segs)


NODE_CLASS_MAPPINGS = {
    "ShankDetailerForEach": ShankDetailerForEach,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "ShankDetailerForEach": "Detailer For Each (shanksimi)",
}