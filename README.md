# ASUS, a Mini JCW track car in 3D

![The car in its livery, seen from the front right](docs/asus.jpg)

A 3D viewer of one real car: a 2013 Mini John Cooper Works R56 built for track days, with its livery, cage, seats and wheels. Its owner calls it ASUS, after the number plate AS 33 US. Turn it, zoom in, sit in the cabin, and switch the rear wing, the front plate and the light.

The whole car is also here as one ordinary file for Blender and other programs: [download asus.glb](https://github.com/apex-scout/asus-3d/releases/latest/download/asus.glb) (92 MB).

## Download

Everything finished is on the [releases page](https://github.com/apex-scout/asus-3d/releases/latest):

| File | What it is |
|---|---|
| [asus.glb](https://github.com/apex-scout/asus-3d/releases/latest/download/asus.glb) | The whole car in one file |
| [asus-viewer.zip](https://github.com/apex-scout/asus-3d/releases/latest/download/asus-viewer.zip) | The finished viewer, to put on any web server. It does not open by double-clicking `index.html` |

## Run it from the code

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. `npm run build` writes a static site to `dist/`, `npm test` runs the tests.

Drag to turn, scroll or pinch to zoom. Keys 1 to 7 pick a view, R shows stripes that reveal every dent in a surface. Some switches for the address line:

| Add to the address | What it does |
|---|---|
| `?view=side` | Start with a view: front34, side, rear34, top, wheel, cabin, seats |
| `?lite=1` | Load the lighter car that phones get |
| `?light=workshop` | Other light |
| `?wing=none` | Leave the rear wing off |
| `?ui=0` | Hide the buttons, for pictures |

## Use the model in other programs

`asus.glb` is a plain glTF 2.0 file (92 MB, 3.3 million triangles).

- In Blender: File, Import, glTF 2.0.
- Units are metres. In the file, y is up, the nose points to +z, and the origin is on the ground, on the centreline, midway between the axles.
- Every part is a node of its own with a clear name, such as `door_l`, `wheel_fr` or `rear_wing`. `l` is the left side of the car, as the driver sees it. Hide or delete what you do not need.
- Materials have plain names such as `paint`, `glass`, `carbon`, `rubber` and `rim`. The livery is an ordinary picture on the paint (`paint_left`, `paint_right` and so on). Stickers on the windows are separate nodes, `sticker_...`: delete them for clean glass.

It is made from the lighter shapes, because the full ones have 7 million triangles. Very fine grain and the baked shading of the viewer are not in it. `npm run model` writes the file again from `public/packed`, to `models/asus.glb`.

## Add a part

1. Make a GLB in metres, already in its place on the car (same axes as above), with normals. Name its materials like ours to get our look, see `src/materials.json`.
2. Run `node tools/add-part.mjs my_splitter.glb`.
3. Name it in `parts/config/catalog.json`. For a splitter, change the empty slot to:

```json
"splitter": { "label": "Splitter", "picker": true, "options": { "mine": { "label": "Mine", "parts": ["my_splitter"] } } },
```

It now shows up under Setup. To have it on from the start, set `"splitter": "mine"` in `parts/config/asus.json`. Pictures inside your file are not used, and the part gets no baked shading.

## What is where

| Folder | What |
|---|---|
| `src/` | The viewer: TypeScript and three.js |
| `public/packed/` | The car as the viewer loads it: compressed parts and pictures. `lite/` is the version for phones |
| `parts/config/` | What is fitted, and what can be fitted |
| `parts/` | Scripts that build some of the parts from numbers |
| `tools/` | Add a part, write the model, tests |
| `docs/` | Pictures |

### The part scripts

These run on their own and write plain GLBs to `public/parts/`:

```sh
node parts/wheels/build.mjs            # wheels, tyres, brakes, hubs, struts
node parts/seats/build.mjs             # seats and harnesses
node parts/cage/cage.mjs               # half cage
node parts/body/bonnet/build.mjs       # bonnet, scoop, vents, cowl, wipers, badge
node parts/body/arches/build.mjs       # arches, sills, liners
node parts/body/sides/build.mjs        # wings, quarter panels, handles, mirrors, fuel cap
node parts/body/lamps/build.mjs        # front, rear and fog lamps
node parts/body/tail/rear_wing.mjs     # rear wing
```

- Wheels and seats read lettering from fonts that come with macOS, so those two only run on a Mac.
- The scripts for the bumpers, doors, roof, glass, tail and most of the cabin are not here, because they (or the build they belong to) need private 3D scans of the car. Their finished shapes are in `public/packed` and in the model.
- The step that compresses the parts and bakes the shading is not here either, because it needs the private livery artwork. So a rebuilt part does not replace the packed one by itself. `placement_mm` and `cut_mm` in `parts/config/asus.json` are small moves and cuts that this step made: the seats, for example, stand 16 mm further forward on the finished car.
- Some comments mention scans, photos or scripts that are not in this repository.

## How it was made

The car was measured with a handheld 3D scanner, photos and a tape measure. Smooth surfaces were then built over those measurements with scripts, and details such as wheels, seats and lamps were modelled part by part. No mesh from anybody else is in the car.

## Honest limits

- It is a likeness, not a CAD file. Expect errors of several millimetres, more in places the scanner could not see. Do not make real parts from it.
- There is no engine under the bonnet. The underside and other hidden places are simplified.
- The model file was checked with the Khronos glTF validator (no errors) and looked at in three.js. It was not opened in Blender.
- The desktop version loads about 60 MB. Phones get about 12 MB.

## Licences

| What | Licence |
|---|---|
| Code: `src/`, `tools/`, the scripts in `parts/` (`.mjs`), `parts/config/`, `index.html`, `package.json` and the other setup files | [MIT](LICENSE) |
| The car: `asus.glb`, `public/packed/`, `docs/`, the measured numbers and pictures in `parts/body/` and `parts/wheels/` (`.json` and `.png`), and the shapes the part scripts write | [CC BY-NC 4.0](LICENSE-MODELS) |
| Livery design, sponsor logos, stickers, maker names and marks | **No licence.** They belong to their owners |

Use this line when you share the car or something made from it:

> "ASUS, Mini JCW R56 track car" by Apex Scout, CC BY-NC 4.0. Livery, logos and marks belong to their owners.

The livery and logos are shown because they are on the real car. You may not reuse them on their own or on something else. This project comes from Apex Scout. It is not affiliated with, sponsored by or approved by MINI, BMW, ASUSTeK or any of the other companies whose names or marks appear on the car. See [NOTICE](NOTICE).
