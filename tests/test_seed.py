import asyncio
import unittest

try:
    from custom_nodes.xenodes.tests import conftest_base
except ImportError:
    try:
        from . import conftest_base
    except ImportError:
        import conftest_base

from custom_nodes.xenodes.nodes.seed import (
    SEED_MAX,
    SEED_MIN,
    SPECIAL_SEED_DECREMENT,
    SPECIAL_SEED_INCREMENT,
    SPECIAL_SEED_RANDOM,
    SeedExtension,
    SeedNode,
    comfy_entrypoint,
    new_random_seed,
)


class _DummyHidden:
    def __init__(self, unique_id=None, extra_pnginfo=None, prompt=None):
        self.unique_id = unique_id
        self.extra_pnginfo = extra_pnginfo
        self.prompt = prompt


class TestSeedNode(unittest.TestCase):
    def test_define_schema(self):
        schema = SeedNode.define_schema()
        self.assertEqual(schema.node_id, "XENodes.Seed")
        self.assertEqual(schema.display_name, "Seed")
        self.assertEqual(schema.category, "xenodes/utils")
        self.assertEqual(len(schema.inputs), 1)
        seed_input = schema.inputs[0]
        self.assertEqual(seed_input.id, "seed")
        self.assertEqual(seed_input.default, SPECIAL_SEED_RANDOM)
        self.assertEqual(seed_input.min, SEED_MIN)
        self.assertEqual(seed_input.max, SEED_MAX)
        self.assertFalse(seed_input.control_after_generate)
        self.assertEqual(len(schema.outputs), 1)
        self.assertEqual(schema.outputs[0].get_io_type(), "INT")

    def test_fingerprint_inputs(self):
        self.assertEqual(SeedNode.fingerprint_inputs(seed=123456), 123456)
        for special in (SPECIAL_SEED_RANDOM, SPECIAL_SEED_INCREMENT, SPECIAL_SEED_DECREMENT):
            fp = SeedNode.fingerprint_inputs(seed=special)
            self.assertIsInstance(fp, int)
            self.assertGreaterEqual(fp, 1)
            self.assertLessEqual(fp, SEED_MAX)

    def test_execute_fixed_seed(self):
        out = SeedNode.execute(seed=987654321)
        self.assertEqual(out.result, (987654321,))

    def test_execute_special_seed_fallback_updates_named_and_positional_metadata(self):
        workflow = {
            "nodes": [
                {
                    "id": 42,
                    "type": "XENodes.Seed",
                    "widgets_values": [-1],
                    "widgets_values_named": {"seed": -1},
                }
            ]
        }
        prompt = {
            "42": {
                "class_type": "XENodes.Seed",
                "inputs": {"seed": -1},
            }
        }
        orig_hidden = getattr(SeedNode, "hidden", None)
        SeedNode.hidden = _DummyHidden(
            unique_id="42",
            extra_pnginfo={"workflow": workflow},
            prompt=prompt,
        )
        try:
            out = SeedNode.execute(seed=-1)
        finally:
            SeedNode.hidden = orig_hidden

        resolved_seed = out.result[0]
        self.assertGreaterEqual(resolved_seed, 1)
        self.assertLessEqual(resolved_seed, SEED_MAX)
        self.assertEqual(workflow["nodes"][0]["widgets_values"], [resolved_seed])
        self.assertEqual(workflow["nodes"][0]["widgets_values_named"]["seed"], resolved_seed)
        self.assertEqual(prompt["42"]["inputs"]["seed"], resolved_seed)

    def test_execute_special_seed_fallback_supports_subgraph_hierarchical_id(self):
        workflow = {
            "nodes": [
                {
                    "id": 10,
                    "type": "sg-uuid-1",
                }
            ],
            "definitions": {
                "subgraphs": [
                    {
                        "id": "sg-uuid-1",
                        "nodes": [
                            {
                                "id": 3,
                                "type": "XENodes.Seed",
                                "widgets_values": [-2],
                                "widgets_values_named": {"seed": -2},
                            }
                        ],
                    }
                ]
            },
        }
        prompt = {
            "10:3": {
                "class_type": "XENodes.Seed",
                "inputs": {"seed": -2},
            }
        }
        orig_hidden = getattr(SeedNode, "hidden", None)
        SeedNode.hidden = _DummyHidden(
            unique_id="10:3",
            extra_pnginfo={"workflow": workflow},
            prompt=prompt,
        )
        try:
            out = SeedNode.execute(seed=-2)
        finally:
            SeedNode.hidden = orig_hidden

        resolved_seed = out.result[0]
        sub_node = workflow["definitions"]["subgraphs"][0]["nodes"][0]
        self.assertEqual(sub_node["widgets_values"], [resolved_seed])
        self.assertEqual(sub_node["widgets_values_named"]["seed"], resolved_seed)
        self.assertEqual(prompt["10:3"]["inputs"]["seed"], resolved_seed)

    def test_new_random_seed_range(self):
        for _ in range(20):
            s = new_random_seed()
            self.assertGreaterEqual(s, 1)
            self.assertLessEqual(s, SEED_MAX)

    def test_extension_entrypoint(self):
        ext = asyncio.run(comfy_entrypoint())
        self.assertIsInstance(ext, SeedExtension)
        nodes = asyncio.run(ext.get_node_list())
        self.assertEqual(nodes, [SeedNode])


if __name__ == "__main__":
    unittest.main()
