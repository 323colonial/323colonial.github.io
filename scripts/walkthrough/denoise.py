"""Denoise one or more baked lightmap EXRs with OpenImageDenoise via the compositor.

    blender -b --factory-startup -P denoise.py -- in1.exr out1.exr [in2.exr out2.exr ...]
"""
import bpy, sys

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) < 2 or len(args) % 2 != 0:
    raise SystemExit("Usage: blender -b --factory-startup -P denoise.py -- in.exr out.exr [...]")

sc = bpy.context.scene
ng = bpy.data.node_groups.new("dn", "CompositorNodeTree")
sc.compositing_node_group = ng
ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
n_im = ng.nodes.new("CompositorNodeImage")
n_dn = ng.nodes.new("CompositorNodeDenoise")
n_out = ng.nodes.new("NodeGroupOutput")
ng.links.new(n_im.outputs[0], n_dn.inputs[0])
ng.links.new(n_dn.outputs[0], n_out.inputs[0])
sc.render.image_settings.file_format = "OPEN_EXR"
sc.render.image_settings.color_depth = "32"
sc.render.resolution_percentage = 100
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
sc.collection.objects.link(cam)
sc.camera = cam

for i in range(0, len(args), 2):
    src, dst = args[i], args[i + 1]
    im = bpy.data.images.load(src)
    w, h = im.size
    sc.render.resolution_x, sc.render.resolution_y = w, h
    n_im.image = im
    sc.render.filepath = dst
    bpy.ops.render.render(write_still=True)
    n_im.image = None
    bpy.data.images.remove(im)
print("OK")
