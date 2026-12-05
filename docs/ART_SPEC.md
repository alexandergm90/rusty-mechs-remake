# Part art spec

Every visible mech part can be replaced by a sprite. Pieces without art still draw as the current shapes, so art can land one piece at a time and the game keeps working.

## Workflow

1. Generate the piece (Codex or any tool) using the prompt template and the piece table below. Attach your concept image as the style reference every time, so all parts match.
2. Save it as `art/incoming/<slot>-<id>-<piece>.png`, for example `art/incoming/hull-0-body.png`. That folder is gitignored, so retries don't bloat the repo.
3. Run `npm run art:import`. It removes a plain background, splits the paint mask, trims, scales down to 512 px max, writes `assets/parts/`, and regenerates `src/render/sprites.generated.ts`. It also lists which pieces still have no art. `npm run art:import -- --check` only prints that list.
4. Check it without a phone: `npm run snapshot -- --scene garage --left 0 --swap hull:0 --times 3` (garage) or `npm run snapshot -- --left 0 --right 1 --times 6` (arena). Frames go to `.snapshots/`.
5. If a piece sits slightly off, nudge it in `assets/parts/tuning.json` instead of redrawing:
   ```json
   { "hull/1/body": { "dx": 0, "dy": -2, "scale": 1.1 } }
   ```
   `dx` and `dy` are rig units (the mech is about 140 units tall; y is down), and `scale` multiplies the fitted size.

## Rules every piece follows

- **Strict side view, facing right.** No three-quarter view and no perspective. The right-hand mech in the arena is the same art mirrored.
- **One piece per image**, centred, nothing else in frame: no ground, no shadow, no text, and no other parts.
- **Background:** transparent, or one flat colour that isn't green (plain white is best). The importer cuts away a flat background that touches the edges.
- **Paintable panels are key green.** Paint the armour that should take the player's paint colour in bright green (around `#33CC33`), with its shading in darker and lighter greens. The game turns that green into a mask and tints it with the chosen paint scheme. **Use no green anywhere else**: bolts, pipes, joints and glass in rust, brass, iron, copper or grey. Glowing bits can be cyan, orange or red. Pieces with no green simply don't change with paint.
- **Fill the frame to the stated aspect ratio.** The game fits each piece into a box of that shape. Extra bits sticking out (a chimney, spikes) shrink the main shape, so keep them small or fix them with `scale` in the tuning file.
- **Resolution:** at least 512 px on the long side. Bigger is fine, because the importer scales down.
- **Light from the top left** and a consistent thick dark outline, as in the concept image.

## Prompt template

> Game sprite of a single mech part: **{piece description}**. 2D hand-painted cartoon style matching the attached reference image: chunky rusty steampunk scrap-metal machine, thick dark outlines, light from the top left. Strict side view facing right, flat orthographic, no perspective. The part fills a **{aspect}** frame, centred, alone on a plain white background, with no shadow, ground or text. The paintable armour panels are flat bright green (#33CC33), shaded with darker and lighter greens. Everything else (bolts, rivets, pipes, joints, glass) is rust, brass, iron or grey, with no other green anywhere.

## Pieces

Aspect ratios are width:height, rounded from the rig boxes in `src/render/rig.ts`. "Mount" is the side that bolts onto the machine.

### Hulls (`hull-<id>-body.png`)

The hull is the torso. The game draws the **core window** (the heat gauge) on top at about 55% height near the middle, so leave a round porthole or a plain area there. Paint a visor or eye slit near the top right (the front).

| File | Part | Aspect | Description |
|---|---|---|---|
| `hull-0-body` | Scrap Shell | 8:7 | Patched-together boxy plating, mismatched plates riveted on, visor slit top right. |
| `hull-1-body` | Boiler Hull | 1:1 | Rounded boiler barrel with banded straps, a short chimney on top towards the back. |
| `hull-2-body` | Riveted Plate | 4:3 | Heavy armoured box, thick plates, rows of big rivets. |
| `hull-3-body` | Featherframe | 1:1 | Light lattice frame of crossed struts with thin panels, see-through gaps. |

### Arms (`arms-<id>-tool.png`, `arms-<id>-shoulder.png`)

`tool` is the working end, with the mount on the **left**. `shoulder` is an optional round joint cap drawn over the mount (aspect 1:1, used by every arm).

| File | Part | Aspect | Description |
|---|---|---|---|
| `arms-0-tool` | Spring Fist | 1:1 | Big brass boxing-glove fist, knuckles facing right. The game draws the spring coil between shoulder and fist. |
| `arms-1-tool` | Steam Hammer | 9:5 | The whole arm: a horizontal handle from the left edge (the shoulder pivot) to a heavy hammer head on the right end. It swings around the left end. |
| `arms-2-tool` | Rivet Gun | 2:1 | Industrial rivet gun, barrel pointing right, ammo hopper underneath. The game adds the muzzle flash. |
| `arms-3-tool` | Hook Claw | 5:6 | Curved grappling hook claw opening to the right. The game draws the extending rod behind it. |

### Legs

Jointed legs are drawn bone by bone: `upper` (hip to knee) and `lower` (knee to ankle) are **vertical** images, top joint at the top centre and bottom joint at the bottom centre. They are stretched to the bone length and rotated as the leg walks, so draw them straight and about 3–4 times taller than wide. `foot` is a flat piece standing on the ground, toes to the right.

| File | Part | Aspect | Description |
|---|---|---|---|
| `legs-0-tread` | Stub Treads | 11:4 | Tank tread unit, side view, wheels inside the track. |
| `legs-0-strut` | Stub Treads | 6:5 | Short strut that joins the tread to the hull. |
| `legs-1-upper` | Twin Pistons | vertical | Thigh made of a piston housing. |
| `legs-1-lower` | Twin Pistons | vertical | Shin made of a polished piston rod. |
| `legs-1-foot` | Twin Pistons | 5:2 | Flat iron foot plate. |
| `legs-2-upper` | Strider Legs | vertical | Long slim thigh (the knee bends backwards, bird-like). |
| `legs-2-lower` | Strider Legs | vertical | Long slim shin. |
| `legs-2-foot` | Strider Legs | 5:2 | Small pointed claw foot. |
| `legs-3-upper` | Anchor Feet | vertical | Short, very thick leg column. |
| `legs-3-foot` | Anchor Feet | 5:2 | Huge flat foot with spikes underneath. |

### Back (`back-<id>-unit.png`)

Mounted on the back of the hull. The mount is on the **right** edge of the image, and the unit hangs behind the machine.

| File | Part | Aspect | Description |
|---|---|---|---|
| `back-0-unit` | Empty Rack | 1:2 | Open vent grille rack. |
| `back-1-unit` | Guard Plate | 1:3 | Tall hazard-striped shield slab (yellow and black stripes, not green). |
| `back-2-unit` | Jump Booster | 1:2 | Rocket booster pack, nozzle pointing down. The game draws the flame. |
| `back-3-unit` | Flak Mortar | 2:1 | Short mortar tube lying horizontally, muzzle on the **right**. The game tilts it up and forward. |

Cores have no piece: a core shows as the heat glow in the hull's window.

## Adding parts later

Part IDs are append-only (rival build codes depend on them). A new part gets the next ID, its pieces come from `piecesFor()` in `src/render/spriteKeys.ts`, and this table gets a row.
