import random


class ShankSeed:
    """Seed control with a single output and queue-time selection in the UI."""

    LIMIT = 2**50
    MODES = (-1, -2, -3)
    CATEGORY = "utils/seed"
    RETURN_TYPES = ("INT",)
    RETURN_NAMES = ("SEED",)
    FUNCTION = "get_seed"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "seed": ("INT", {"default": -1, "min": -cls.LIMIT, "max": cls.LIMIT, "control_after_generate": False}),
            },
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO", "unique_id": "UNIQUE_ID"},
        }

    @classmethod
    def IS_CHANGED(cls, seed, **kwargs):
        return float("nan") if seed in cls.MODES else seed

    @classmethod
    def _sync_workflow_seed(cls, workflow, unique_id, actual):
        if not isinstance(workflow, dict) or unique_id is None:
            return
        full_id = str(unique_id)
        leaf_id = full_id.rsplit(":", 1)[-1]

        def update_nodes(nodes, allow_leaf):
            if not isinstance(nodes, list):
                return False
            for node in nodes:
                if not isinstance(node, dict):
                    continue
                node_id = str(node.get("id"))
                if node_id != full_id and not (allow_leaf and node_id == leaf_id and node.get("type") == "ShankSeed"):
                    continue
                widgets = node.get("widgets_values")
                if isinstance(widgets, list) and widgets and widgets[0] in cls.MODES:
                    widgets[0] = actual
                elif isinstance(widgets, dict) and widgets.get("seed") in cls.MODES:
                    widgets["seed"] = actual
                named = node.get("widgets_values_named")
                if isinstance(named, dict) and named.get("seed") in cls.MODES:
                    named["seed"] = actual
                return True
            return False

        if update_nodes(workflow.get("nodes"), False):
            return
        subgraphs = (workflow.get("definitions") or {}).get("subgraphs") or []
        for subgraph in subgraphs:
            if isinstance(subgraph, dict) and update_nodes(subgraph.get("nodes"), True):
                return

    def get_seed(self, seed, prompt=None, extra_pnginfo=None, unique_id=None):
        inputs = (prompt or {}).get(str(unique_id), {}).get("inputs", {})
        if seed in self.MODES:
            queued = inputs.get("seed")
            actual = queued if type(queued) is int and queued not in self.MODES else random.randint(0, self.LIMIT)
        else:
            actual = seed
        if inputs.get("seed") in self.MODES:
            inputs["seed"] = actual
        workflow = (extra_pnginfo or {}).get("workflow")
        self._sync_workflow_seed(workflow, unique_id, actual)
        return (actual,)


NODE_CLASS_MAPPINGS = {"ShankSeed": ShankSeed}
NODE_DISPLAY_NAME_MAPPINGS = {"ShankSeed": "Seed (shanksimi)"}
