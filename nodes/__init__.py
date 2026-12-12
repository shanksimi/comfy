import logging

from . import beta57_scheduler  # noqa: F401  (registers the beta57 scheduler on import)
from .load_image_metadata import NODE_CLASS_MAPPINGS as _META_NODE_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS as _META_DISPLAY_MAPPINGS
from .wildcard_encode import NODE_CLASS_MAPPINGS as _WILDCARD_NODE_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS as _WILDCARD_DISPLAY_MAPPINGS
from .seed import NODE_CLASS_MAPPINGS as _SEED_NODE_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS as _SEED_DISPLAY_MAPPINGS
from .anima_lllite import NODE_CLASS_MAPPINGS as _LLLITE_NODE_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS as _LLLITE_DISPLAY_MAPPINGS
from .unet_loader import ShankCheckpointLoader, ShankUNETLoader
from .aio_aux_preprocessor import ShankAIOAuxPreprocessor
from .reroute_primitive import ShankReroutePrimitive
from .ultimate_sd_upscale import ShankUltimateSDUpscale
from .batch_to_image import ShankBatchToImage
from .face_detailer import ShankFaceDetailer, ShankHanDetailer
from .segs_ordered_filter import ShankSEGSOrderedFilter
from .ultralytics_detector import ShankDetectorSEGS, ShankUltralyticsDetectorProvider
from .sam_loader import ShankSAMLoader
from .image_saver_simple import ShankMetadata, ShankImageSaverSimple
from .image_comparer import ShankImageComparer
from .image_resize import ShankImageResize
from .power_lora_loader import ShankPowerLoraLoader
from .basic_info import ShankBasicInfo
from .concatenate_text import ShankConcatenateText
from .simple_math import ShankSimpleMath
from .model_patch_loader import ShankModelPatchLoader
from .canvas import ShankCanvas
from .masks_to_segs import NODE_CLASS_MAPPINGS as _MASKS_TO_SEGS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS as _MASKS_TO_SEGS_DISPLAY_MAPPINGS
from .detailer_for_each import NODE_CLASS_MAPPINGS as _DETAILER_FOR_EACH_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS as _DETAILER_FOR_EACH_DISPLAY_MAPPINGS

NODE_CLASS_MAPPINGS = {**_META_NODE_MAPPINGS, **_WILDCARD_NODE_MAPPINGS, **_SEED_NODE_MAPPINGS, **_LLLITE_NODE_MAPPINGS, **_MASKS_TO_SEGS_MAPPINGS, **_DETAILER_FOR_EACH_MAPPINGS}
NODE_DISPLAY_NAME_MAPPINGS = {**_META_DISPLAY_MAPPINGS, **_WILDCARD_DISPLAY_MAPPINGS, **_SEED_DISPLAY_MAPPINGS, **_LLLITE_DISPLAY_MAPPINGS, **_MASKS_TO_SEGS_DISPLAY_MAPPINGS, **_DETAILER_FOR_EACH_DISPLAY_MAPPINGS}

NODE_CLASS_MAPPINGS["ShankUNETLoader"] = ShankUNETLoader
NODE_DISPLAY_NAME_MAPPINGS["ShankUNETLoader"] = "U-Net Loader with Filename (shanksimi)"

NODE_CLASS_MAPPINGS["ShankCheckpointLoader"] = ShankCheckpointLoader
NODE_DISPLAY_NAME_MAPPINGS["ShankCheckpointLoader"] = "Load Checkpoint with Model Name (shanksimi)"

NODE_CLASS_MAPPINGS["ShankModelPatchLoader"] = ShankModelPatchLoader
NODE_DISPLAY_NAME_MAPPINGS["ShankModelPatchLoader"] = "Load Model Patch (shanksimi)"

NODE_CLASS_MAPPINGS["ShankAIOAuxPreprocessor"] = ShankAIOAuxPreprocessor
NODE_DISPLAY_NAME_MAPPINGS["ShankAIOAuxPreprocessor"] = "AIO Aux Preprocessor (shanksimi)"

NODE_CLASS_MAPPINGS["ShankReroutePrimitive"] = ShankReroutePrimitive
NODE_DISPLAY_NAME_MAPPINGS["ShankReroutePrimitive"] = "Reroute Primitive (shanksimi)"

NODE_CLASS_MAPPINGS["ShankUltimateSDUpscale"] = ShankUltimateSDUpscale
NODE_DISPLAY_NAME_MAPPINGS["ShankUltimateSDUpscale"] = "Ultimate SD Upscale (shanksimi)"

NODE_CLASS_MAPPINGS["ShankBatchToImage"] = ShankBatchToImage
NODE_DISPLAY_NAME_MAPPINGS["ShankBatchToImage"] = "Batch to Image (shanksimi)"

NODE_CLASS_MAPPINGS["ShankFaceDetailer"] = ShankFaceDetailer
NODE_DISPLAY_NAME_MAPPINGS["ShankFaceDetailer"] = "FaceDetailer (shanksimi)"

NODE_CLASS_MAPPINGS["ShankHanDetailer"] = ShankHanDetailer
NODE_DISPLAY_NAME_MAPPINGS["ShankHanDetailer"] = "HandDetailer (shanksimi)"

NODE_CLASS_MAPPINGS["ShankSEGSOrderedFilter"] = ShankSEGSOrderedFilter
NODE_DISPLAY_NAME_MAPPINGS["ShankSEGSOrderedFilter"] = "SEGS Ordered Filter (shanksimi)"

NODE_CLASS_MAPPINGS["ShankUltralyticsDetectorProvider"] = ShankUltralyticsDetectorProvider
NODE_DISPLAY_NAME_MAPPINGS["ShankUltralyticsDetectorProvider"] = "Ultralytics Detector Provider (shanksimi)"

NODE_CLASS_MAPPINGS["ShankDetectorSEGS"] = ShankDetectorSEGS
NODE_DISPLAY_NAME_MAPPINGS["ShankDetectorSEGS"] = "Detector to SEGS (shanksimi)"

NODE_CLASS_MAPPINGS["ShankImageSaverSimple"] = ShankImageSaverSimple
NODE_DISPLAY_NAME_MAPPINGS["ShankImageSaverSimple"] = "Image Saver Simple (shanksimi)"

NODE_CLASS_MAPPINGS["ShankImageComparer"] = ShankImageComparer
NODE_DISPLAY_NAME_MAPPINGS["ShankImageComparer"] = "Image Comparer (shanksimi)"

NODE_CLASS_MAPPINGS["ShankImageResize"] = ShankImageResize
NODE_DISPLAY_NAME_MAPPINGS["ShankImageResize"] = "Image Resize (shanksimi)"

NODE_CLASS_MAPPINGS["ShankPowerLoraLoader"] = ShankPowerLoraLoader
NODE_DISPLAY_NAME_MAPPINGS["ShankPowerLoraLoader"] = "Power Lora Loader (shanksimi)"

NODE_CLASS_MAPPINGS["ShankBasicInfo"] = ShankBasicInfo
NODE_DISPLAY_NAME_MAPPINGS["ShankBasicInfo"] = "Basic Info (shanksimi)"

NODE_CLASS_MAPPINGS["ShankConcatenateText"] = ShankConcatenateText
NODE_DISPLAY_NAME_MAPPINGS["ShankConcatenateText"] = "Concatenate Text (shanksimi)"

NODE_CLASS_MAPPINGS["ShankSimpleMath"] = ShankSimpleMath
NODE_DISPLAY_NAME_MAPPINGS["ShankSimpleMath"] = "Simple Math (shanksimi)"

NODE_CLASS_MAPPINGS["ShankMetadata"] = ShankMetadata
NODE_DISPLAY_NAME_MAPPINGS["ShankMetadata"] = "Metadata (shanksimi)"

NODE_CLASS_MAPPINGS["ShankCanvas"] = ShankCanvas
NODE_DISPLAY_NAME_MAPPINGS["ShankCanvas"] = "Canvas (shanksimi)"

NODE_CLASS_MAPPINGS["ShankSAMLoader"] = ShankSAMLoader
NODE_DISPLAY_NAME_MAPPINGS["ShankSAMLoader"] = "SAM Loader (shanksimi)"

try:
    from . import anima_role_ref_kv
except Exception:
    logging.getLogger(__name__).exception(
        "Anima Role Ref KV nodes failed to load. Check that ComfyUI provides comfy.patcher_extension."
    )
else:
    NODE_CLASS_MAPPINGS.update(anima_role_ref_kv.NODE_CLASS_MAPPINGS)
    NODE_DISPLAY_NAME_MAPPINGS.update(anima_role_ref_kv.NODE_DISPLAY_NAME_MAPPINGS)

try:
    from . import _seedvr2
except Exception:
    logging.getLogger(__name__).exception(
        "SeedVR2 nodes failed to load. Check ComfyUI and this pack's requirements."
    )
else:
    NODE_CLASS_MAPPINGS.update(_seedvr2.NODE_CLASS_MAPPINGS)
    NODE_DISPLAY_NAME_MAPPINGS.update(_seedvr2.NODE_DISPLAY_NAME_MAPPINGS)

try:
    from . import _video_helper
except Exception:
    logging.getLogger(__name__).exception(
        "Video upscale nodes failed to load. Check ComfyUI and this pack's requirements."
    )
else:
    NODE_CLASS_MAPPINGS.update(_video_helper.NODE_CLASS_MAPPINGS)
    NODE_DISPLAY_NAME_MAPPINGS.update(_video_helper.NODE_DISPLAY_NAME_MAPPINGS)

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS"]
