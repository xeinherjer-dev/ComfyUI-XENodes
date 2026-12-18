from comfy_api.latest import ComfyExtension, io
from .nodes.multi_switch import comfy_entrypoint as multi_switch_entrypoint
from .nodes.slider import comfy_entrypoint as slider_entrypoint
from .nodes.slider2d import comfy_entrypoint as slider2d_entrypoint
from .nodes.save_video import comfy_entrypoint as save_video_entrypoint
from .nodes.save_audio import comfy_entrypoint as save_audio_entrypoint
from .nodes.save_image import comfy_entrypoint as save_image_entrypoint
from .nodes.combo_selector import comfy_entrypoint as combo_selector_entrypoint
from .nodes.show_any import comfy_entrypoint as show_any_entrypoint
from .nodes.multi_pipe import comfy_entrypoint as multi_pipe_entrypoint
from .nodes.save_hdr_video import comfy_entrypoint as save_hdr_video_entrypoint
from .nodes.save_hdr_image import comfy_entrypoint as save_hdr_image_entrypoint
from .nodes.sdr_to_hdr import comfy_entrypoint as sdr_to_hdr_entrypoint
from .nodes.sdr_to_hdr_using_model import comfy_entrypoint as sdr_to_hdr_using_model_entrypoint
from .nodes.fast_groups_muter_bypasser import comfy_entrypoint as fast_groups_muter_bypasser_entrypoint
from .nodes.load_image import comfy_entrypoint as load_image_entrypoint
from .nodes.seed import comfy_entrypoint as seed_entrypoint

WEB_DIRECTORY = "./web"

class XENodesExtension(ComfyExtension):
    def __init__(self, extensions: list[ComfyExtension]):
        self.extensions = extensions

    async def get_node_list(self) -> list[type[io.ComfyNode]]:
        nodes = []
        for ext in self.extensions:
            nodes.extend(await ext.get_node_list())
        return nodes

async def comfy_entrypoint() -> XENodesExtension:
    exts = [
        await multi_switch_entrypoint(),
        await slider_entrypoint(),
        await slider2d_entrypoint(),
        await save_video_entrypoint(),
        await save_audio_entrypoint(),
        await save_image_entrypoint(),
        await combo_selector_entrypoint(),
        await show_any_entrypoint(),
        await multi_pipe_entrypoint(),
        await save_hdr_video_entrypoint(),
        await save_hdr_image_entrypoint(),
        await sdr_to_hdr_entrypoint(),
        await sdr_to_hdr_using_model_entrypoint(),
        await fast_groups_muter_bypasser_entrypoint(),
        await load_image_entrypoint(),
        await seed_entrypoint(),
    ]
    return XENodesExtension(exts)

__all__ = ["comfy_entrypoint", "WEB_DIRECTORY"]
