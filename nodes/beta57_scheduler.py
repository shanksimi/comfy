"""Register the RES4LYF-style ``beta57`` scheduler with core ComfyUI.

``beta57`` is not a separate algorithm: it is ComfyUI's built-in beta
scheduler called with ``alpha=0.5, beta=0.7`` (core's ``beta`` uses 0.6/0.6).
Registering it through the public scheduler registries makes it appear in
every native scheduler dropdown (KSampler, BasicScheduler, Shank Basic Info,
...) without monkey-patching ``calculate_sigmas``.
"""

import logging
from functools import partial

logger = logging.getLogger(__name__)

BETA57_NAME = "beta57"
BETA57_ALPHA = 0.5
BETA57_BETA = 0.7


def register_beta57() -> None:
    try:
        import comfy.samplers as samplers
    except Exception:
        logger.warning("[shanksimi] comfy.samplers unavailable; beta57 not registered.")
        return

    if BETA57_NAME in samplers.SCHEDULER_HANDLERS:
        return

    try:
        handler = samplers.SchedulerHandler(
            partial(samplers.beta_scheduler, alpha=BETA57_ALPHA, beta=BETA57_BETA)
        )
        samplers.SCHEDULER_HANDLERS[BETA57_NAME] = handler

        for names in (
            samplers.SCHEDULER_NAMES,
            getattr(getattr(samplers, "KSampler", None), "SCHEDULERS", None),
        ):
            if names is not None and BETA57_NAME not in names:
                names.append(BETA57_NAME)

        logger.info("[shanksimi] Registered scheduler '%s'.", BETA57_NAME)
    except Exception:
        logger.warning(
            "[shanksimi] Failed to register scheduler '%s'.", BETA57_NAME, exc_info=True
        )


register_beta57()

NODE_CLASS_MAPPINGS = {}
NODE_DISPLAY_NAME_MAPPINGS = {}
