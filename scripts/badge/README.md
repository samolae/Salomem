# The badge's materials

`public/badge/*.webp` is made here, not drawn by hand. Run in this order:

```
pip install bpy numpy opencv-python-headless pillow fonttools brotli
python plastic.py          # the clear vinyl holder: edge, weld, slot, folds, scratches
python clip.py 4 256       # the metal, modelled and rendered in Blender (Cycles): scale, samples
python strap.py            # the woven strap with the address in it
python make.py             # puts holder and metal together, writes the paper, everything goes to public/badge
```

- The words on the strap are `t='samole.ge'` in `strap.py`; without words: `t=' '`.
- The strap's colour is `base`, in the same file.
- The light that moves over the plastic is not a picture: it is the shader in `src/app/baked/badge.tsx`.
  The shape of the holder is written down twice, there and in `plastic.py`; a change of size or slot has to be made in both.
