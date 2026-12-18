import unittest
import asyncio
import math
try:
    from custom_nodes.xenodes.tests import conftest_base
except ImportError:
    try:
        from . import conftest_base
    except ImportError:
        import conftest_base
from custom_nodes.xenodes.nodes.show_any import (
    ShowAnyNode,
    ShowAnyExtension,
    bypass_show_any_passthrough_links,
    comfy_entrypoint,
    register_passthrough_prompt_handler,
)


class TestShowAny(unittest.TestCase):
    def test_define_schema(self):
        schema = ShowAnyNode.define_schema()
        self.assertEqual(schema.node_id, "XENodes.ShowAny")
        self.assertEqual(len(schema.inputs), 1)
        self.assertEqual(len(schema.outputs), 1)
        self.assertTrue(schema.is_output_node)

    def test_execute_data_formatting(self):
        # None value
        out_none = ShowAnyNode.execute(value=None)
        self.assertIsNone(out_none.result[0])
        self.assertEqual(out_none.ui["text"], ["None"])

        # String value
        out_str = ShowAnyNode.execute(value="hello world")
        self.assertEqual(out_str.result[0], "hello world")
        self.assertEqual(out_str.ui["text"], ["hello world"])

        # Number value
        out_int = ShowAnyNode.execute(value=42)
        self.assertEqual(out_int.result[0], 42)
        self.assertEqual(out_int.ui["text"], ["42"])

        # Dict / JSON value
        out_dict = ShowAnyNode.execute(value={"key": "val"})
        self.assertEqual(out_dict.result[0], {"key": "val"})
        self.assertIn('"key": "val"', out_dict.ui["text"][0])

    def test_workflow_node_helpers(self):
        # Test find_target_node and mutate_workflow_data
        workflow_nodes = [
            {"id": "1", "type": "SomeNode"},
            {
                "id": "2",
                "type": "GroupNode",
                "nodes": [
                    {"id": "sub1", "type": "SubNode", "widgets_values": ["old_value"]}
                ],
            },
        ]

        # Simple top-level find
        node1 = ShowAnyNode.find_target_node(workflow_nodes, "1")
        self.assertIsNotNone(node1)
        self.assertEqual(node1["id"], "1")

        # Hierarchical find
        subnode = ShowAnyNode.find_target_node(workflow_nodes, "2:sub1")
        self.assertIsNotNone(subnode)
        self.assertEqual(subnode["id"], "sub1")

        # Get and mutate widget values
        val = ShowAnyNode.get_workflow_widget_value(workflow_nodes, "2:sub1")
        self.assertEqual(val, "old_value")

        mutated = ShowAnyNode.mutate_workflow_data(workflow_nodes, "2:sub1", "new_value")
        self.assertTrue(mutated)
        self.assertEqual(ShowAnyNode.get_workflow_widget_value(workflow_nodes, "2:sub1"), "new_value")

    def test_named_widget_values_sync(self):
        workflow_nodes = [
            {
                "id": "258",
                "type": "XENodes.ShowAny",
                "widgets_values": ["old_caption"],
                "widgets_values_named": {"text_preview": "old_caption"},
            }
        ]
        self.assertTrue(ShowAnyNode.mutate_workflow_data(workflow_nodes, "258", "new_caption"))
        self.assertEqual(workflow_nodes[0]["widgets_values"], ["new_caption"])
        self.assertEqual(workflow_nodes[0]["widgets_values_named"]["text_preview"], "new_caption")

        named_only_nodes = [
            {
                "id": "259",
                "type": "XENodes.ShowAny",
                "widgets_values": [],
                "widgets_values_named": {"text_preview": "named_only_caption"},
            }
        ]
        self.assertEqual(
            ShowAnyNode.get_workflow_widget_value(named_only_nodes, "259"),
            "named_only_caption",
        )

    def test_fingerprint_inputs_forces_execution(self):
        fp = ShowAnyNode.fingerprint_inputs()
        self.assertTrue(math.isnan(fp))

    def test_bypass_passthrough_links_standard_and_chained(self):
        json_data = {
            "prompt": {
                "290": {"class_type": "XENodes.MultiPipeOut", "inputs": {}},
                "258": {"class_type": "XENodes.ShowAny", "inputs": {"value": ["290", 2]}},
                "259": {"class_type": "XENodes.ShowAny", "inputs": {"value": ["258", 0]}},
                "300": {
                    "class_type": "SomeEncoder",
                    "inputs": {
                        "text": ["259", 0],
                        "wrapped_array": {"__value__": ["258", 0]},
                    },
                },
            }
        }
        result = bypass_show_any_passthrough_links(json_data)
        prompt = result["prompt"]
        # Both chained ShowAny2 and downstream encoder resolve directly to upstream ["290", 2]
        self.assertEqual(prompt["258"]["inputs"]["value"], ["290", 2])
        self.assertEqual(prompt["259"]["inputs"]["value"], ["290", 2])
        self.assertEqual(prompt["300"]["inputs"]["text"], ["290", 2])
        # Wrapped array values must not be treated as node links
        self.assertEqual(prompt["300"]["inputs"]["wrapped_array"], {"__value__": ["258", 0]})

    def test_bypass_preserves_muted_upstream_fallback_and_partial_execution(self):
        # 1. Upstream muted (no "value" link on ShowAny): downstream must keep pointing to ShowAny
        muted_data = {
            "prompt": {
                "258": {"class_type": "XENodes.ShowAny", "inputs": {}},
                "300": {"class_type": "SomeEncoder", "inputs": {"text": ["258", 0]}},
            }
        }
        bypass_show_any_passthrough_links(muted_data)
        self.assertEqual(muted_data["prompt"]["300"]["inputs"]["text"], ["258", 0])

        # 2. Partial execution targeting only downstream node "300": keep link intact
        partial_data = {
            "prompt": {
                "290": {"class_type": "XENodes.MultiPipeOut", "inputs": {}},
                "258": {"class_type": "XENodes.ShowAny", "inputs": {"value": ["290", 0]}},
                "300": {"class_type": "SomeEncoder", "inputs": {"text": ["258", 0]}},
            },
            "partial_execution_targets": ["300"],
        }
        bypass_show_any_passthrough_links(partial_data)
        self.assertEqual(partial_data["prompt"]["300"]["inputs"]["text"], ["258", 0])

    def test_register_passthrough_prompt_handler_is_idempotent(self):
        class MockServer:
            def __init__(self):
                self.on_prompt_handlers = []

            def add_on_prompt_handler(self, fn):
                self.on_prompt_handlers.append(fn)

        srv = MockServer()
        self.assertTrue(register_passthrough_prompt_handler(srv))
        self.assertTrue(register_passthrough_prompt_handler(srv))
        self.assertEqual(srv.on_prompt_handlers, [bypass_show_any_passthrough_links])

    def test_extension_entrypoint(self):
        ext = asyncio.run(comfy_entrypoint())
        self.assertIsInstance(ext, ShowAnyExtension)
        nodes = asyncio.run(ext.get_node_list())
        self.assertIn(ShowAnyNode, nodes)


if __name__ == "__main__":
    unittest.main()
