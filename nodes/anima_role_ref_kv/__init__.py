# Vendored from AnticPan/Anima-Role-Ref-KV v3.1.0 (comfyui/ folder).
# Integration code licensed under GPL-3.0; see LICENSE and NOTICE.txt in this directory.
# Upstream: https://huggingface.co/AnticPan/Anima-Role-Ref-KV
"""Anima Role Ref KV Apply — reference-image adapter for Anima 2B/2.9B.

``apply.py`` returns a patched MODEL for any sampler (KSampler, SamplerCustomAdvanced,
...), ``native.py`` is the inference engine and ``state.py`` holds the runtime
state/wrappers. Files are kept verbatim from upstream to simplify future updates.

The upstream node ID ``AnimaRoleRefKVApply`` is preserved so workflows shipped with
the model (``workflows/anima-role-ref-kv-v3.1.json``) load without remapping. A
``ShankAnimaRoleRefKVApply`` alias is also registered to match this pack's naming.
"""
from .apply import AnimaRoleRefKVApply
from .apply import NODE_CLASS_MAPPINGS as _APPLY_CLASSES
from .apply import NODE_DISPLAY_NAME_MAPPINGS as _APPLY_NAMES

__version__ = "3.1.0"

NODE_CLASS_MAPPINGS = dict(_APPLY_CLASSES)
NODE_DISPLAY_NAME_MAPPINGS = dict(_APPLY_NAMES)

NODE_CLASS_MAPPINGS["ShankAnimaRoleRefKVApply"] = AnimaRoleRefKVApply
NODE_DISPLAY_NAME_MAPPINGS["ShankAnimaRoleRefKVApply"] = "Anima Role Ref KV Apply (shanksimi)"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS"]
