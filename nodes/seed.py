from __future__ import annotations

import logging
import random
from typing_extensions import override

from comfy_api.latest import ComfyExtension, io

from .show_any import ShowAnyNode

SPECIAL_SEED_RANDOM = -1
SPECIAL_SEED_INCREMENT = -2
SPECIAL_SEED_DECREMENT = -3
SPECIAL_SEEDS = (SPECIAL_SEED_RANDOM, SPECIAL_SEED_INCREMENT, SPECIAL_SEED_DECREMENT)

SEED_MIN = -1125899906842624
SEED_MAX = 1125899906842624

_seed_rng = random.Random()


def new_random_seed() -> int:
    """Generates a positive random seed without mutating the global random state."""
    return _seed_rng.randint(1, SEED_MAX)


class SeedNode(io.ComfyNode):
    @override
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="XENodes.Seed",
            display_name="Seed",
            category="xenodes/utils",
            inputs=[
                io.Int.Input(
                    "seed",
                    default=-1,
                    min=SEED_MIN,
                    max=SEED_MAX,
                    control_after_generate=False,
                ),
            ],
            outputs=[
                io.Int.Output(display_name="SEED"),
            ],
            hidden=[
                io.Hidden.prompt,
                io.Hidden.extra_pnginfo,
                io.Hidden.unique_id,
            ],
        )

    @override
    @classmethod
    def fingerprint_inputs(cls, seed: int = 0, **kwargs) -> int:
        if seed in SPECIAL_SEEDS:
            return new_random_seed()
        return seed

    @override
    @classmethod
    def execute(cls, seed: int = 0) -> io.NodeOutput:
        if seed in SPECIAL_SEEDS:
            original_seed = seed
            seed = new_random_seed()

            hidden = getattr(cls, "hidden", None)
            unique_id = (
                str(hidden.unique_id)
                if (hidden is not None and hidden.unique_id is not None)
                else None
            )
            extra_pnginfo = getattr(hidden, "extra_pnginfo", None) if hidden is not None else None
            prompt = getattr(hidden, "prompt", None) if hidden is not None else None

            if unique_id is not None and isinstance(extra_pnginfo, dict):
                workflow = extra_pnginfo.get("workflow")
                nodes = workflow.get("nodes", []) if isinstance(workflow, dict) else []
                definitions = workflow.get("definitions", {}) if isinstance(workflow, dict) else {}
                target_node = (
                    ShowAnyNode.find_target_node(nodes, unique_id, definitions)
                    if isinstance(nodes, list)
                    else None
                )
                if isinstance(target_node, dict):
                    wv = target_node.get("widgets_values")
                    if isinstance(wv, list) and wv:
                        replaced = False
                        for index, value in enumerate(wv):
                            if value == original_seed:
                                wv[index] = seed
                                replaced = True
                                break
                        if not replaced:
                            wv[0] = seed
                    wvn = target_node.get("widgets_values_named")
                    if isinstance(wvn, dict):
                        wvn["seed"] = seed
                else:
                    logging.warning(
                        f"[XENodes.Seed] Could not find node {unique_id} in workflow metadata."
                    )

            if unique_id is not None and isinstance(prompt, dict):
                prompt_node = prompt.get(unique_id)
                if (
                    isinstance(prompt_node, dict)
                    and isinstance(prompt_node.get("inputs"), dict)
                    and "seed" in prompt_node["inputs"]
                ):
                    prompt_node["inputs"]["seed"] = seed

        return io.NodeOutput(seed)


class SeedExtension(ComfyExtension):
    @override
    async def get_node_list(self) -> list[type[io.ComfyNode]]:
        return [SeedNode]


async def comfy_entrypoint() -> SeedExtension:
    return SeedExtension()
