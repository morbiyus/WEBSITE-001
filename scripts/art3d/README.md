# art3d: the site's pictures, rendered with real light

Objects are modelled in code as distance functions (GLSL) and photographed by a
path tracer on the graphics card. Nothing is downloaded, and nothing here ships
with the site: the site only uses the files written to `img/`.

```
node scripts/art3d/render.mjs <scene> [picture ...] [--draft] [--spp n] [--scale k] [--out folder]
```

`--draft` is quick and grainy. `<scene>` is a file in `scenes/` (or any path ending in `.mjs`).
On a GeForce 840M a 900 x 560 picture takes about 6 s at 48 paths per pixel.

## A scene

```js
export default {
  shapes: { knight: { box: [x, y, w, h], d: 'M0 0...' } }, // drawn outlines (SVG path data, y down)
  steps: 160,               // most steps per ray; raise for thin or grazing shapes
  glsl: `
vec2 map(vec3 p) { ... return vec2(distance, id); }        // id: 1, 2, 3 ...
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) { m = walnut(p, .5); }
`,
  defaults: { bounds, camera, lights, env, ground, film, spp, ... },
  images: [{ file: 'img/chess/king.webp', w: 300, h: 600, P: [0, 1] }],
};
```

Optional functions in `glsl`: `float relief(int id, vec3 p)` (fine grain, weave, scratches:
a height in scene units that tilts the surface without moving it), `vec3 env(vec3 d)`
(light from the room), `vec3 backdrop(...)` (what the camera sees behind everything when
`opaque`; see `core.glsl` for its arguments).

`sh(SH_knight, p)` is the signed distance to a drawn outline in its own units. `d` can be a
list: `['M...', { d: 'M...', stroke: 3 }, { d: 'M...', cut: true }]`; a shape can also be text
with a font. Combine it with `extrude()` / `chamfer()` for plates, or use
`(length(p.xz), p.y)` for turned shapes.

`P[0..23]` are numbers given per picture (`P: [...]`): one shader draws the whole set.

### Settings (in `defaults` or per picture)

| Setting | Meaning |
|---|---|
| `w`, `h`, `shrink` | size in pixels; `shrink` renders large and scales down |
| `bounds` | `{ min, max }`, required: nothing outside is seen; keep it tight |
| `camera` | `{ eye, at, up, fov }` or `{ ortho }`; `aperture`, `focus` blur the distance |
| `lights` | softboxes `{ at, look, size: [w, h], color, power }`, seen in reflections |
| `env` | `[top, middle, bottom]` room light |
| `ground` | `{ mode: 'none' / 'shadow' / 'solid', y, color }`; `shadow` gives a transparent picture with its real shadow |
| `opaque` | fill the background instead of leaving it transparent |
| `spp`, `bounces` | paths per pixel and light bounces |
| `film` | `{ tone, exposure, contrast, saturation, shadow, shadowCol, vignette, grain }` |
| `frames`, `frame(i, n)`, `cols` | several views in one sheet (turntables, animation); `frame` returns settings for view i |
| `bake` | size of the grid that skips empty space |
| `quality` | WebP / JPEG quality |

`render.mjs` and `page.js` hold the defaults.

## Materials (lib.glsl)

`boxwood maple walnut ebony rosewood mahogany` (grain along **x**, so turn `p` for a turned
piece), `wood`, `brass`, `gold`, `steel`, `gunmetal`, `worn`, `painted`, `ivory`, `rubber`,
`plain`, `metalOf`. Units are centimetres: scale `p` if the scene uses another unit, or the
grain will be the wrong size.

`edgeWear(p, n, r)` is near 1 on outer edges; `r` must be larger than the rounding of that edge.
`cavity(p, n, r)` is near 1 in corners and grooves. `Mat` also has `coat` (lacquer), `sss`
(light inside ivory, wax, skin), `trans` + `ior` (solid glass), `emit`.

## What makes it look photographed

- Round every edge (0.3 to 1 mm); a perfectly sharp edge never catches light.
- One large warm key light from the upper left, a weaker cool one from the right, a dim room.
  The whole site is lit this way: keep it.
- Vary roughness more than colour. Add dirt in corners and wear on edges, but little of both.
- No two copies alike: shift `p` by a per-piece number so each has its own grain.
- No glow, no neon rim light, no sparkles: they are what makes a picture look generated.
