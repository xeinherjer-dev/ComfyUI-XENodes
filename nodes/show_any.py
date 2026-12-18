from __future__ import annotations
from typing_extensions import override
from weakref import WeakSet
import json
import logging

from comfy_api.latest import ComfyExtension, io

PREVIEW_WIDGET_NAME = "text_preview"
SHOW_ANY_NODE_ID = "XENodes.ShowAny"
_registered_servers: WeakSet[object] = WeakSet()


def _format_value(value: object) -> str:
    if value is None:
        return "None"
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float, bool)):
        return str(value)
    try:
        return json.dumps(value, indent=2)
    except Exception:
        return str(value)


class ShowAnyNode(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        template = io.MatchType.Template("*", allowed_types=io.AnyType)

        return io.Schema(
            node_id="XENodes.ShowAny",
            display_name="Show Any",
            category="xenodes/utils",
            inputs=[
                io.MatchType.Input("value", template=template, display_name="any"),
            ],
            outputs=[
                io.MatchType.Output(template=template, display_name="any"),
            ],
            is_output_node=True,
            hidden=[io.Hidden.unique_id, io.Hidden.extra_pnginfo],
        )

    @classmethod
    def fingerprint_inputs(cls, **kwargs) -> float:
        # Always execute ShowAny so extra_pnginfo["workflow"] stays updated across
        # batched runs and cache hits; downstream caching is preserved via on_prompt_handler.
        return float("NaN")

    @classmethod
    def execute(cls, **kwargs) -> io.NodeOutput:
        value = kwargs.get("value")

        hidden = getattr(cls, "hidden", None)
        unique_id = str(hidden.unique_id) if (hidden and hidden.unique_id is not None) else None
        workflow = (hidden.extra_pnginfo or {}).get("workflow") if (hidden and hidden.extra_pnginfo) else None
        nodes = workflow.get("nodes", []) if isinstance(workflow, dict) else []
        definitions = workflow.get("definitions", {}) if isinstance(workflow, dict) else {}

        # If input is None (e.g. upstream muted), fall back to the saved workflow widget value
        if value is None and unique_id:
            cached_val = cls.get_workflow_widget_value(nodes, unique_id, definitions)
            if isinstance(cached_val, str):
                value = cached_val

        text_str = _format_value(value)

        # Sync preview text into workflow metadata so saved images retain the latest text
        if unique_id and nodes:
            if not cls.mutate_workflow_data(nodes, unique_id, text_str, definitions):
                logging.warning(f"[XENodes.ShowAny] Failed to update workflow data for node {unique_id}")

        return io.NodeOutput(value, ui={"text": [text_str]})

    @staticmethod
    def find_target_node(nodes: list, target_id: str, definitions: dict | None = None) -> dict | None:
        """
        Recursively searches the workflow graph for a node by hierarchical ID (e.g., "7:1").
        """
        current_id, _, remaining_id = str(target_id).partition(":")

        for node in nodes:
            if not isinstance(node, dict) or str(node.get("id")) != current_id:
                continue
            if not remaining_id:
                return node
            for sub_nodes in ShowAnyNode._get_sub_nodes(node, node.get("type"), definitions):
                found = ShowAnyNode.find_target_node(sub_nodes, remaining_id, definitions)
                if found is not None:
                    return found
        return None

    @staticmethod
    def get_workflow_widget_value(nodes: list, target_id: str, definitions: dict | None = None) -> str | None:
        target_node = ShowAnyNode.find_target_node(nodes, target_id, definitions)
        if not target_node:
            return None
        wv = target_node.get("widgets_values")
        if isinstance(wv, list) and wv:
            return wv[0]
        wvn = target_node.get("widgets_values_named")
        if isinstance(wvn, dict) and isinstance(wvn.get(PREVIEW_WIDGET_NAME), str):
            return wvn[PREVIEW_WIDGET_NAME]
        return None

    @staticmethod
    def mutate_workflow_data(nodes: list, target_id: str, new_text: str, definitions: dict | None = None) -> bool:
        target_node = ShowAnyNode.find_target_node(nodes, target_id, definitions)
        if not target_node:
            return False
        wv = target_node.get("widgets_values")
        if isinstance(wv, list) and wv:
            wv[0] = new_text
        else:
            target_node["widgets_values"] = [new_text]
        wvn = target_node.get("widgets_values_named")
        if isinstance(wvn, dict):
            wvn[PREVIEW_WIDGET_NAME] = new_text
        return True

    @staticmethod
    def _get_sub_nodes(node: dict, node_type: str | None, definitions: dict | None) -> list[list[dict]]:
        candidates: list[list[dict]] = []

        def _extract_nodes(container: object) -> None:
            if isinstance(container, list):
                candidates.append(container)
            elif isinstance(container, dict) and isinstance(container.get("nodes"), list):
                candidates.append(container["nodes"])

        for key in ("nodes", "inner_nodes", "subgraph"):
            _extract_nodes(node.get(key))

        props = node.get("properties")
        if isinstance(props, dict):
            _extract_nodes(props.get("subgraph"))
            _extract_nodes(props.get("nodes"))

        if isinstance(definitions, dict) and node_type:
            _extract_nodes(definitions.get(node_type))
            subgraphs = definitions.get("subgraphs")
            if isinstance(subgraphs, list):
                for sg_def in subgraphs:
                    if isinstance(sg_def, dict) and (sg_def.get("id") == node_type or sg_def.get("name") == node_type):
                        _extract_nodes(sg_def)
                        break
            elif isinstance(subgraphs, dict):
                _extract_nodes(subgraphs.get(node_type))

        return candidates


def _is_prompt_link(val: object, prompt: dict) -> bool:
    return (
        isinstance(val, list)
        and len(val) == 2
        and isinstance(val[0], (str, int))
        and not isinstance(val[0], bool)
        and isinstance(val[1], int)
        and not isinstance(val[1], bool)
        and str(val[0]) in prompt
    )


def _rewrite_input_links(container: dict, resolve_link) -> None:
    for key, val in list(container.items()):
        if isinstance(val, list) and len(val) == 2:
            replaced = resolve_link(val)
            if replaced is not None:
                container[key] = replaced
        elif isinstance(val, dict) and "__value__" not in val:
            _rewrite_input_links(val, resolve_link)


def bypass_show_any_passthrough_links(json_data: dict) -> dict:
    """
    Shortcuts downstream links pointing to XENodes.ShowAny directly to its upstream
    source in the execution prompt, keeping downstream node caches intact while
    ShowAny itself runs every time as an independent output node.
    """
    if not isinstance(json_data, dict):
        return json_data
    prompt = json_data.get("prompt")
    if not isinstance(prompt, dict) or not prompt:
        return json_data

    partial_targets = json_data.get("partial_execution_targets")
    allowed_targets = (
        {str(t) for t in partial_targets}
        if isinstance(partial_targets, list)
        else None
    )

    passthrough_map: dict[str, list] = {}
    for node_id, node_info in prompt.items():
        if not isinstance(node_info, dict) or node_info.get("class_type") != SHOW_ANY_NODE_ID:
            continue
        str_id = str(node_id)
        if allowed_targets is not None and str_id not in allowed_targets:
            continue
        inputs = node_info.get("inputs")
        if not isinstance(inputs, dict):
            continue
        upstream = inputs.get("value")
        if _is_prompt_link(upstream, prompt):
            passthrough_map[str_id] = [str(upstream[0]), upstream[1]]

    if not passthrough_map:
        return json_data

    def _resolve_link(link: list) -> list | None:
        origin_id, origin_slot = link[0], link[1]
        if isinstance(origin_id, bool) or not isinstance(origin_id, (str, int)):
            return None
        if isinstance(origin_slot, bool) or origin_slot != 0:
            return None
        cur_id = str(origin_id)
        if cur_id not in passthrough_map:
            return None

        cur_slot = 0
        seen: set[str] = set()
        while cur_slot == 0 and cur_id in passthrough_map and cur_id not in seen:
            seen.add(cur_id)
            next_id, next_slot = passthrough_map[cur_id]
            cur_id, cur_slot = next_id, next_slot
        return [cur_id, cur_slot]

    for node_info in prompt.values():
        if not isinstance(node_info, dict):
            continue
        inputs = node_info.get("inputs")
        if isinstance(inputs, dict):
            _rewrite_input_links(inputs, _resolve_link)

    return json_data


def register_passthrough_prompt_handler(server_instance: object = None) -> bool:
    if server_instance is None:
        try:
            from server import PromptServer
            server_instance = getattr(PromptServer, "instance", None)
        except Exception:
            return False
    if server_instance is None:
        return False

    add_handler = getattr(server_instance, "add_on_prompt_handler", None)
    if not callable(add_handler):
        return False

    handlers = getattr(server_instance, "on_prompt_handlers", None)
    if isinstance(handlers, list):
        if bypass_show_any_passthrough_links in handlers:
            return True
    elif server_instance in _registered_servers:
        return True

    add_handler(bypass_show_any_passthrough_links)
    try:
        _registered_servers.add(server_instance)
    except TypeError:
        pass
    return True


class ShowAnyExtension(ComfyExtension):
    @override
    async def on_load(self) -> None:
        register_passthrough_prompt_handler()

    @override
    async def get_node_list(self) -> list[type[io.ComfyNode]]:
        register_passthrough_prompt_handler()
        return [ShowAnyNode]


async def comfy_entrypoint() -> ShowAnyExtension:
    register_passthrough_prompt_handler()
    return ShowAnyExtension()
