# Studilac

Is everyone creative by nature, or is creativity a status we have to earn and earn?
Your hands play, the sound becomes a shape, the shape is yours.

## Open it
- **The studio (VR + laptop):** `index.html` — on the Quest 3 browser press **Enter VR**; on a laptop, drag to look, WASD to walk, click the machine's screen.
- **Webcam version:** `webcam-version/index.html` — play with your hands in front of the laptop camera (MediaPipe hand tracking, files in `webcam-version/mp/`).

## In the headset
- Walk, or pinch in the air, point at the floor and let go to move there.
- Touch the machine's oval screen with a fingertip: tools (Shape, Sculpt, Add, Paint), sliders, style, undo, new shape.
- Pinch near the floating shape to shape it; a fist on it turns it, two fists resize it; touch a part and it rings.
- "Send to the printer": the 3D printer prints your shape layer by layer while you make a new one; prints land on the shelf.

## Files
- `index.html` — the studio, everything built in, works offline.
- `webcam-version/` — the earlier laptop version with webcam hand control.
- `source/studio/`, `source/webcam-version/` — the code (`main.js` / `app.js`, `shell.html`); `build.sh` bundles each with esbuild.
- `source/shared/` — `xrkit.js` (WebXR hands, pinch, poke, teleport) and `text3d.js` (3D lettering).
- `blender/studilac.py` — the Blender Python script that modelled and rendered the machine for the booklet.
