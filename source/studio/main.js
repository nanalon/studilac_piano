import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { extruded, engraved } from '../shared/text3d.js';
import { makeXR, panel, touchUV } from '../shared/xrkit.js';
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const UP = new THREE.Vector3(0, 1, 0);

/* ================= renderer, room, light ================= */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let pxr = Math.min(devicePixelRatio, 1.25);
renderer.setPixelRatio(pxr); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9c7c4);
scene.fog = new THREE.Fog(0xc9c7c4, 7, 16);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose(); }
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.03, 40);
const rig = new THREE.Group(); scene.add(rig); rig.add(camera);
scene.add(new THREE.HemisphereLight(0xffffff, 0xa9a49e, 0.85));
const sun = new THREE.DirectionalLight(0xfffaf3, 2.3); sun.position.set(-1.5, 4.2, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.2, bottom: -3.2, near: 1, far: 10 });
scene.add(sun); sun.target.position.set(0, 0.6, -0.8); scene.add(sun.target);

const ROOM = { x0: -3.4, x1: 3.4, z0: -2.7, z1: 3.3, h: 3.3 };
const wallTex = (() => { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#9e9c99'); g.addColorStop(0.55, '#cfcdc9'); g.addColorStop(1, '#e9e7e3'); c.fillStyle = g; c.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const matWall = new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallTex, roughness: 0.95 });
const matFloor = new THREE.MeshPhysicalMaterial({ color: 0xd8d5d1, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 });
const frost = new THREE.MeshPhysicalMaterial({ color: 0xeef1f3, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12, transparent: true, opacity: 0.6, sheen: 0.4, sheenColor: 0xdfe9ff, envMapIntensity: 1.4 });
const frostEdge = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.6, toneMapped: false });
const white = new THREE.MeshPhysicalMaterial({ color: 0xf6f5f2, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.25 });
const matte = new THREE.MeshStandardMaterial({ color: 0xf3f2ef, roughness: 0.7 });
const dark = new THREE.MeshStandardMaterial({ color: 0x55575c, roughness: 0.5, metalness: 0.2 });
const chrome = new THREE.MeshStandardMaterial({ color: 0x8a8c90, roughness: 0.18, metalness: 1 });
{
 const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;
 const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), matFloor); floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true; scene.add(floor);
 const wall = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matWall); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); return m; };
 wall(W, ROOM.h, cx, ROOM.h / 2, ROOM.z0, 0); wall(W, ROOM.h, cx, ROOM.h / 2, ROOM.z1, Math.PI);
 wall(D, ROOM.h, ROOM.x0, ROOM.h / 2, cz, Math.PI / 2); wall(D, ROOM.h, ROOM.x1, ROOM.h / 2, cz, -Math.PI / 2);
 const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xbdbab6, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, ROOM.h, cz); scene.add(ceil);
 // the soft coves where the walls meet the floor (the studio look of the booklet renders)
 const coveMat = new THREE.MeshStandardMaterial({ color: 0xe1dfdb, roughness: 0.95, side: THREE.DoubleSide });
 const cove = (len, x, z, ry) => { const g = new THREE.CylinderGeometry(0.35, 0.35, len, 12, 1, true, 0, Math.PI / 2); const m = new THREE.Mesh(g, coveMat); m.rotation.set(0, ry, Math.PI / 2); m.position.set(x, 0.35, z); m.receiveShadow = true; scene.add(m); };
 // the back wall: tall panels of frosted glass, lit from behind, on thin steel mullions
 { const n = 6, pw = W / n, glassT = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#d9dde2'); g.addColorStop(0.45, '#eef0f2'); g.addColorStop(1, '#c9cbcd'); c.fillStyle = g; c.fillRect(0, 0, 64, 512); const gx = c.createLinearGradient(0, 0, 64, 0); gx.addColorStop(0, 'rgba(0,0,0,0.06)'); gx.addColorStop(0.5, 'rgba(255,255,255,0.08)'); gx.addColorStop(1, 'rgba(0,0,0,0.06)'); c.fillStyle = gx; c.fillRect(0, 0, 64, 512); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
   const gm = new THREE.MeshPhysicalMaterial({ map: glassT, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveMap: glassT, emissiveIntensity: 0.18 });
   for (let i = 0; i < n; i++) { const pnl = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.03, ROOM.h - 0.1), gm); pnl.position.set(ROOM.x0 + pw * (i + 0.5), ROOM.h / 2, ROOM.z0 + 0.03); pnl.receiveShadow = true; scene.add(pnl); }
   for (let i = 0; i <= n; i++) { const mu = new THREE.Mesh(new THREE.BoxGeometry(0.018, ROOM.h, 0.04), new THREE.MeshStandardMaterial({ color: 0xd5d7da, roughness: 0.35, metalness: 0.6 })); mu.position.set(ROOM.x0 + pw * i, ROOM.h / 2, ROOM.z0 + 0.03); scene.add(mu); } }
 for (const x of [-1.6, 0, 1.6]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.rotation.x = Math.PI / 2; l.position.set(x, ROOM.h - 0.01, 0); scene.add(l); }
}
function canvasTex(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { cv, ctx: cv.getContext('2d'), tex: t }; }
const SERIF = '"Instrument Serif", "Iowan Old Style", Georgia, "Times New Roman", serif';
const SANS = 'Inter, "Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
// the wall title, like the booklet's opener: letters standing out of the glass wall
{
 const blue = new THREE.MeshPhysicalMaterial({ color: 0x6d8db6, roughness: 0.3, clearcoat: 0.8 }), ink = new THREE.MeshPhysicalMaterial({ color: 0x3a3936, roughness: 0.35, clearcoat: 0.6 });
 const z = ROOM.z0 + 0.04, x = -3.0;
 const n = extruded('02', { font: 'serif', size: 0.34, depth: 0.04, mat: blue }); n.position.set(x, 2.55, z); scene.add(n);
 const t = extruded('Studilac', { font: 'serif', size: 0.24, depth: 0.035, mat: ink }); t.position.set(x, 2.2, z); scene.add(t);
 const q = engraved([{ text: 'Is everyone creative by nature, or is creativity', font: `400 % ${SERIF}`, size: 0.3, color: '#3f3e3b' }, { text: 'a status we have to earn and earn?', font: `italic 400 % ${SERIF}`, size: 0.3, color: '#3f3e3b' }, { text: 'YOUR HANDS PLAY  ·  THE SOUND BECOMES A SHAPE  ·  THE SHAPE IS YOURS', font: `600 % ${SANS}`, size: 0.11, spacing: 3, color: '#77746f' }], { w: 1.7, h: 0.3, px: 2048, etched: true });
 q.position.set(x + 0.85, 1.98, z + 0.001); scene.add(q);
}
function smallLabel(text, w, x, y, z, ry = 0, parent = scene, base = '#eef1f3') {
 const m = engraved([{ text, font: `600 % ${SANS}`, size: 0.55, spacing: 4 }], { w, h: w / 9, px: 1024, base });
 m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
}

/* ================= the Studilac machine ================= */
const MACH = new THREE.Group(); MACH.position.set(0, 0, -1.75); MACH.scale.setScalar(1.22); scene.add(MACH);
const SCREEN_W = 0.56, SCREEN_H = 0.696, SCREEN_Y = 1.2, BODY_D = 0.30, CW = 1132, CH = 1414, OX = 166, OY = 207;   // the screen is the oval inside the ring; the controls sit in its inscribed rectangle
{
 const body = new THREE.Mesh(new RoundedBoxGeometry(0.64, 1.74, BODY_D, 6, 0.13), white); body.position.y = 0.87; body.castShadow = body.receiveShadow = true; MACH.add(body);
 const top = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.12, BODY_D - 0.01, 4, 0.05), white); top.position.y = 1.72; top.castShadow = true; MACH.add(top);
 const bezel = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshPhysicalMaterial({ color: 0x2a2b2e, roughness: 0.2, clearcoat: 1 })); bezel.scale.set(SCREEN_W / 2 + 0.012, SCREEN_H / 2 + 0.012, 1); bezel.position.set(0, SCREEN_Y, BODY_D / 2 + 0.002); MACH.add(bezel);
 const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 24, 16), chrome); eye.position.set(0, 1.6, BODY_D / 2 - 0.006); MACH.add(eye);
 const slot = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.022, 0.02, 2, 0.008), chrome); slot.position.set(0, 0.42, BODY_D / 2 - 0.004); MACH.add(slot);
 // the glowing oval around the screen
 const pts = []; for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.292, Math.sin(a) * 0.36, 0)); }
 const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.0075, 8, true), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
 ring.position.set(0, SCREEN_Y, BODY_D / 2 + 0.01); MACH.add(ring);
 const halo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.022, 8, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }));
 halo.position.copy(ring.position); MACH.add(halo);
}
// the two speakers with their dotted grilles: they breathe with the sound
const speakers = [];
{
 const dotGeo = new THREE.SphereGeometry(0.0062, 8, 6);
 for (const s of [-1, 1]) {
  const g = new THREE.Group(); g.position.set(s * 0.37, 0.98, 0.11); g.rotation.y = s * 0.5; MACH.add(g);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.045, 48), new THREE.MeshPhysicalMaterial({ color: 0xeeeeec, roughness: 0.45, clearcoat: 0.3 }));
  disc.scale.set(0.135, 1, 0.205); disc.rotation.x = Math.PI / 2; disc.castShadow = true; g.add(disc);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.05, 40), matte); inner.scale.set(0.06, 1, 0.105); inner.rotation.x = Math.PI / 2; inner.position.z = 0.004; g.add(inner);
  const ps = []; for (const [rx, ry, n] of [[0.085, 0.14, 22], [0.105, 0.168, 26], [0.124, 0.192, 30]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rx * 7; ps.push([Math.cos(a) * rx, Math.sin(a) * ry]); }
  const dots = new THREE.InstancedMesh(dotGeo, chrome, ps.length), mm = new THREE.Matrix4();
  ps.forEach(([x, y], i) => { mm.makeTranslation(x, y, 0.024); dots.setMatrixAt(i, mm); }); g.add(dots);
  speakers.push(g);
 }
}
const screenT = canvasTex(CW, CH);
const screenGeo = (() => { const g = new THREE.CircleGeometry(1, 128), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * SCREEN_W / 2, y = p.getY(i) * SCREEN_H / 2; p.setXY(i, x, y); uv.setXY(i, x / SCREEN_W + 0.5, y / SCREEN_H + 0.5); } return g; })();
const screen = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: screenT.tex, toneMapped: false }));
screen.position.set(0, SCREEN_Y, BODY_D / 2 + 0.004); MACH.add(screen);
{ const gl = new THREE.Mesh(screenGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, roughness: 0.02, clearcoat: 1, depthWrite: false })); gl.position.set(0, SCREEN_Y, BODY_D / 2 + 0.007); MACH.add(gl); }
const machBody = MACH.children[0];

/* ================= the floating object ================= */
let geo = new THREE.SphereGeometry(1, 128, 96); geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo = mergeVertices(geo);
const N = geo.attributes.position.count;
const dir = new Float32Array(N * 3), th = new Float32Array(N), disp = new Float32Array(N * 3), col = new Float32Array(N * 3);
{ const p = geo.attributes.position.array; for (let i = 0; i < N; i++) { const k = i * 3, l = Math.hypot(p[k], p[k + 1], p[k + 2]) || 1; dir[k] = p[k] / l; dir[k + 1] = p[k + 1] / l; dir[k + 2] = p[k + 2] / l; th[i] = Math.atan2(dir[k + 2], dir[k]); } }
geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
const DEFAULTS = { petals: 7, depth: 0.16, twist: 0.6, edge: 0.8, height: 1.25 };
const P = { ...DEFAULTS };
const cA = new THREE.Color(0xf1cfd0), cB = new THREE.Color(0xffffff);
function resetColors() { for (let i = 0; i < N; i++) { const t = Math.pow((dir[i * 3 + 1] + 1) / 2, 0.8); col[i * 3] = cA.r + (cB.r - cA.r) * t; col[i * 3 + 1] = cA.g + (cB.g - cA.g) * t; col[i * 3 + 2] = cA.b + (cB.b - cA.b) * t; } geo.attributes.color.needsUpdate = true; }
const styles = [
 { name: 'Porcelain', mat: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15 }) },
 { name: 'Satin', mat: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.5 }) },
 { name: 'Glass', mat: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, transmission: 0, transparent: true, opacity: 0.72, clearcoat: 1, side: THREE.DoubleSide }) },
 { name: 'Chrome', mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.9 }) }
];
let styleI = 0;
const mesh = new THREE.Mesh(geo, styles[0].mat); mesh.castShadow = true;
const obj = new THREE.Group(); obj.add(mesh); scene.add(obj);
const OBJ_HOME = new THREE.Vector3(-1.0, 1.42, -1.28); obj.position.copy(OBJ_HOME); obj.scale.setScalar(0.18);
// its plinth and the light ring it floats over
{
 const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.92, 64), frost); pl.position.set(OBJ_HOME.x, 0.46, OBJ_HOME.z); pl.castShadow = true; scene.add(pl);
 const lip = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.004, 6, 96), frostEdge); lip.rotation.x = Math.PI / 2; lip.position.set(OBJ_HOME.x, 0.92, OBJ_HOME.z); scene.add(lip);
 const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.006, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.set(OBJ_HOME.x, 0.925, OBJ_HOME.z); scene.add(ring);
 const glow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.set(OBJ_HOME.x, 0.921, OBJ_HOME.z); scene.add(glow);
}
let shapeChanged = true;
function shapeR(i) { if (P.petals <= 0) return 1; let c = Math.cos(P.petals * th[i] + P.twist * dir[i * 3 + 1] * Math.PI); c = Math.sign(c) * Math.pow(Math.abs(c), P.edge); return 1 + P.depth * c; }
function rebuild() {
 const p = geo.attributes.position.array;
 for (let i = 0; i < N; i++) { const k = i * 3, r = shapeR(i); p[k] = dir[k] * r + disp[k]; p[k + 1] = dir[k + 1] * P.height + disp[k + 1]; p[k + 2] = dir[k + 2] * r + disp[k + 2]; }
 geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); shapeChanged = true; screenDirty = true;
}
/* parts: little sounding pieces on the surface */
const partDefs = {
 spike: { geo: new THREE.ConeGeometry(0.12, 0.5, 24).translate(0, 0.25, 0), mat: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, clearcoat: 1 }) },
 crystal: { geo: new THREE.OctahedronGeometry(0.17).scale(1, 1.9, 1).translate(0, 0.3, 0), mat: new THREE.MeshPhysicalMaterial({ color: 0xd8ecff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.8 }) },
 ring: { geo: new THREE.TorusGeometry(0.17, 0.045, 14, 48).translate(0, 0.2, 0), mat: new THREE.MeshStandardMaterial({ color: 0xd9d6d0, metalness: 1, roughness: 0.2 }) },
 petal: { geo: new THREE.SphereGeometry(0.2, 24, 16).scale(0.6, 1.5, 0.18).translate(0, 0.28, 0), mat: new THREE.MeshPhysicalMaterial({ color: 0xf2c6c9, roughness: 0.45, sheen: 1, sheenColor: 0xffffff }) }
};
const PART_TYPES = ['spike', 'crystal', 'ring', 'petal'];
let partType = 'crystal';
const parts = [];
function makePart(d) {
 const def = partDefs[d.type], m = new THREE.Mesh(def.geo, def.mat); m.castShadow = true;
 m.position.fromArray(d.p); m.quaternion.setFromUnitVectors(UP, new THREE.Vector3().fromArray(d.n).normalize()); m.scale.setScalar(d.s); obj.add(m);
 const part = { type: d.type, p: d.p, n: d.n, s: d.s, mesh: m, lastSide: 0, lastT: 0 }; parts.push(part); return part;
}
function clearParts() { for (const pt of parts) obj.remove(pt.mesh); parts.length = 0; }
const serParts = () => parts.map(pt => ({ type: pt.type, p: pt.p, n: pt.n, s: pt.s }));
function defaultParts() {
 // a ring of crystals and petals around the waist: they play as it turns
 const p = geo.attributes.position.array, nr = geo.attributes.normal.array;
 for (let k = 0; k < 7; k++) {
  const a = k / 7 * Math.PI * 2, want = new THREE.Vector3(Math.cos(a), (k % 2 ? 0.28 : -0.12), Math.sin(a)).normalize();
  let best = 0, bd = -2; for (let i = 0; i < N; i++) { const d = dir[i * 3] * want.x + dir[i * 3 + 1] * want.y + dir[i * 3 + 2] * want.z; if (d > bd) { bd = d; best = i; } }
  makePart({ type: k % 2 ? 'petal' : 'crystal', p: [p[best * 3], p[best * 3 + 1], p[best * 3 + 2]], n: [nr[best * 3], nr[best * 3 + 1], nr[best * 3 + 2]], s: k % 2 ? 0.8 : 0.7 });
 }
}

/* undo, redo, autosave */
const undoS = [], redoS = [];
const snap = () => ({ P: { ...P }, disp: disp.slice(), col: col.slice(), parts: serParts(), style: styleI });
function restore(s) { Object.assign(P, s.P); disp.set(s.disp); col.set(s.col); geo.attributes.color.needsUpdate = true; clearParts(); s.parts.forEach(makePart); setStyle(s.style); rebuild(); }
function pushUndo() { undoS.push(snap()); if (undoS.length > 30) undoS.shift(); redoS.length = 0; }
function undo() { if (!undoS.length) return; redoS.push(snap()); restore(undoS.pop()); save(); }
function redo() { if (!redoS.length) return; undoS.push(snap()); restore(redoS.pop()); save(); }
function newObject() { pushUndo(); Object.assign(P, DEFAULTS); disp.fill(0); resetColors(); clearParts(); rebuild(); defaultParts(); obj.quaternion.identity(); save(); }
const b64 = a => { const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s, arr) => { const b = atob(s), u = new Uint8Array(arr.buffer); if (b.length !== u.length) throw 0; for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); };
const KEY = 'studilac-studio-v1';
function save() { try { localStorage.setItem(KEY, JSON.stringify({ n: N, P, disp: b64(disp), col: b64(col), parts: serParts(), style: styleI })); } catch (e) { } }
function load() {
 try {
  const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!d || d.n !== N) return false;
  const dd = new Float32Array(N * 3), cc = new Float32Array(N * 3); unb64(d.disp, dd); unb64(d.col, cc);
  Object.assign(P, DEFAULTS, d.P); disp.set(dd); col.set(cc); geo.attributes.color.needsUpdate = true;
  (d.parts || []).forEach(p => partDefs[p.type] && makePart(p)); setStyle(d.style || 0); return true;
 } catch (e) { return false; }
}
function setStyle(i) { styleI = ((i % styles.length) + styles.length) % styles.length; mesh.material = styles[styleI].mat; screenDirty = true; }

/* ================= sound: the shape is the instrument ================= */
let AC = null, master, revIn, drone, drone2, droneG, lp, voice, voiceG, analyser, anBuf, motor, motorG, motorF;
function initAudio() {
 if (AC) { if (AC.state !== 'running') AC.resume(); return; }
 AC = new (window.AudioContext || window.webkitAudioContext)();
 const comp = AC.createDynamicsCompressor();
 master = AC.createGain(); master.gain.value = 0.85; master.connect(comp);
 analyser = AC.createAnalyser(); analyser.fftSize = 256; anBuf = new Uint8Array(analyser.fftSize); comp.connect(analyser); analyser.connect(AC.destination);
 const conv = AC.createConvolver(), len = AC.sampleRate * 2.6, ir = AC.createBuffer(2, len, AC.sampleRate);
 for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
 conv.buffer = ir; revIn = AC.createGain(); revIn.gain.value = 0.34; revIn.connect(conv); conv.connect(master);
 drone = AC.createOscillator(); drone2 = AC.createOscillator(); drone2.type = 'sine';
 const g2 = AC.createGain(); g2.gain.value = 0.25;
 lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.Q.value = 0.7;
 droneG = AC.createGain(); droneG.gain.value = 0;
 drone.connect(lp); drone2.connect(g2); g2.connect(lp); lp.connect(droneG); droneG.connect(master); droneG.connect(revIn);
 voice = AC.createOscillator(); voice.type = 'sine'; voiceG = AC.createGain(); voiceG.gain.value = 0; voice.connect(voiceG); voiceG.connect(master); voiceG.connect(revIn);
 // the printer's soft stepper hum
 motor = AC.createOscillator(); motor.type = 'square'; motor.frequency.value = 220; motorF = AC.createBiquadFilter(); motorF.type = 'bandpass'; motorF.frequency.value = 900; motorF.Q.value = 3;
 motorG = AC.createGain(); motorG.gain.value = 0; motor.connect(motorF); motorF.connect(motorG); motorG.connect(master);
 drone.start(); drone2.start(); voice.start(); motor.start();
 updateWave();
}
let spiky = 0;
function updateWave() {
 if (!AC) return;
 const B = 64, sum = new Float32Array(B), cnt = new Float32Array(B), p = geo.attributes.position.array;
 for (let i = 0; i < N; i++) { if (Math.abs(dir[i * 3 + 1]) > 0.07) continue; const b = Math.floor(((th[i] + Math.PI) / (2 * Math.PI)) * B) % B; sum[b] += Math.hypot(p[i * 3], p[i * 3 + 2]); cnt[b]++; }
 const w = new Float32Array(B); let mean = 0, last = 1;
 for (let b = 0; b < B; b++) { w[b] = cnt[b] ? sum[b] / cnt[b] : last; last = w[b]; mean += w[b]; } mean /= B;
 const H = 24, re = new Float32Array(H + 1), im = new Float32Array(H + 1); let hi = 0, all = 0;
 for (let n = 1; n <= H; n++) { let r = 0, s = 0; for (let b = 0; b < B; b++) { const a = 2 * Math.PI * n * b / B, v = w[b] - mean; r += v * Math.cos(a); s += v * Math.sin(a); } re[n] = r / B; im[n] = s / B; const e = re[n] * re[n] + im[n] * im[n]; all += e; if (n > 3) hi += e; }
 let mx = 0; for (let n = 1; n <= H; n++) mx = Math.max(mx, Math.hypot(re[n], im[n]));
 const k = mx > 1e-6 ? 0.8 / mx : 0; for (let n = 1; n <= H; n++) { re[n] *= k; im[n] *= k; } im[1] += 1;
 drone.setPeriodicWave(AC.createPeriodicWave(re, im)); spiky = all > 1e-8 ? hi / all : 0;
 const f = 82.4 * Math.pow(2, (1.3 - P.height) * 0.8), t = AC.currentTime;
 drone.frequency.setTargetAtTime(f, t, 0.08); drone2.frequency.setTargetAtTime(f * 2.004, t, 0.08);
 lp.frequency.setTargetAtTime(450 + 2600 * Math.min(1, spiky * 1.5 + parts.length * 0.03), t, 0.1);
}
const SCALE = [0, 2, 4, 7, 9];   // C pentatonic major
function partFreq(pt) { const t = clamp((pt.p[1] / (P.height * 1.1) + 1) / 2, 0, 1), step = Math.round(t * 9); let f = 261.6 * Math.pow(2, (12 * Math.floor(step / 5) + SCALE[step % 5]) / 12); if (pt.s > 1.3) f /= 2; if (pt.s < 0.45) f *= 2; return f; }
function pluck(type, f, vel = 1) {
 if (!AC) return;
 const t = AC.currentTime, g = AC.createGain(); g.connect(master); g.connect(revIn);
 const [dur, peak, att] = { crystal: [2.2, 0.17, 0.004], spike: [0.6, 0.12, 0.003], ring: [3, 0.15, 0.004], petal: [1.0, 0.17, 0.02], click: [0.07, 0.05, 0.002], chime: [2.6, 0.14, 0.004] }[type];
 g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * vel, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
 const osc = (wave, fr, gain, dest = g) => { const o = AC.createOscillator(), gg = AC.createGain(); o.type = wave; o.frequency.value = fr; gg.gain.value = gain; o.connect(gg); gg.connect(dest); o.start(t); o.stop(t + dur + 0.05); };
 if (type === 'crystal' || type === 'chime') { osc('sine', f, 1); osc('sine', f * 2.76, 0.4); osc('sine', f * 5.4, 0.15); }
 else if (type === 'spike') { const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(4200, t); fl.frequency.exponentialRampToValueAtTime(380, t + dur); fl.connect(g); osc('sawtooth', f, 0.7, fl); }
 else if (type === 'ring') { osc('sine', f * 0.5, 1); osc('sine', f * 1.19, 0.45); osc('sine', f * 1.48, 0.55); osc('sine', f * 2.2, 0.25); }
 else if (type === 'petal') { osc('triangle', f, 1); osc('sine', f * 2, 0.2); }
 else osc('sine', f, 1);
}

/* ================= the 3D printer (a bed-slinger, like the one at home) ================= */
const PR = new THREE.Group(); PR.position.set(1.2, 0, -1.45); PR.rotation.y = -0.35; scene.add(PR);
const PRS = 1.25;   // the printer itself is drawn a bit larger than life so you can watch it work
const TABLE_H = 0.74;
const printer = { bed: null, arm: null, head: null, nozzle: null, disp: null, job: null, queue: [], done: 0 };
{
 const table = new THREE.Mesh(new RoundedBoxGeometry(0.78, TABLE_H, 0.6, 3, 0.02), frost); table.position.y = TABLE_H / 2; table.castShadow = table.receiveShadow = true; PR.add(table);
 const PG = new THREE.Group(); PG.position.y = TABLE_H; PG.scale.setScalar(PRS); PR.add(PG);
 const base = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.075, 0.38, 3, 0.02), white); base.position.y = 0.0375; base.castShadow = true; PG.add(base);
 const bed = new THREE.Group(); bed.position.y = 0.085; PG.add(bed); printer.bed = bed;
 const plate = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.008, 0.27), new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.6, metalness: 0.4 })); plate.receiveShadow = true; bed.add(plate);
 const col = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.44, 0.07, 2, 0.015), white); col.position.set(-0.2, 0.29, -0.05); col.castShadow = true; PG.add(col);
 const rail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.4, 0.012), chrome); rail.position.set(-0.168, 0.29, -0.05); PG.add(rail);
 const arm = new THREE.Group(); PG.add(arm); printer.arm = arm;
 const beam = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.035, 0.04, 2, 0.01), white); beam.position.set(0.0, 0, -0.05); beam.castShadow = true; arm.add(beam);
 const head = new THREE.Group(); arm.add(head); printer.head = head;
 const hbody = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.075, 0.06, 2, 0.012), white); hbody.position.set(0, 0.0, 0.0); hbody.castShadow = true; head.add(hbody);
 const hfan = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 20), dark); hfan.rotation.x = Math.PI / 2; hfan.position.set(0, 0.0, 0.031); head.add(hfan);
 const noz = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.02, 12), new THREE.MeshStandardMaterial({ color: 0xc8a04a, metalness: 1, roughness: 0.3 })); noz.rotation.x = Math.PI; noz.position.set(0, -0.047, 0); head.add(noz);
 const tip = new THREE.Mesh(new THREE.SphereGeometry(0.003, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb36b, toneMapped: false })); tip.position.set(0, -0.058, 0); head.add(tip); printer.nozzle = tip;
 const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.055, 32), new THREE.MeshStandardMaterial({ color: 0xf1cfd0, roughness: 0.5 })); spool.rotation.z = Math.PI / 2; spool.position.set(-0.2, 0.56, -0.05); PG.add(spool);
 const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 32), white); hub.rotation.z = Math.PI / 2; hub.position.set(-0.17, 0.56, -0.05); PG.add(hub);
 const hub2 = hub.clone(); hub2.position.x = -0.23; PG.add(hub2);
 printer.spool = spool;
 const D = canvasTex(320, 128); printer.disp = D;
 const dm = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.036), new THREE.MeshBasicMaterial({ map: D.tex, toneMapped: false })); dm.position.set(0.13, 0.04, 0.191); dm.rotation.x = -0.2; PG.add(dm);
 arm.position.y = 0.18; head.position.x = 0.05;
 { const top = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.025, 0.62, 2, 0.008), white); top.position.y = TABLE_H - 0.012; top.receiveShadow = true; PR.add(top); }
 const pl3 = extruded('3D printer', { font: 'serifIt', size: 0.06, depth: 0.008, mat: new THREE.MeshPhysicalMaterial({ color: 0x3a3936, roughness: 0.4, clearcoat: 0.5 }), align: 'center' }); pl3.position.set(0, TABLE_H - 0.12, 0.301); PR.add(pl3);
}
// the shelf where the prints land
const SHELF = new THREE.Group(); SHELF.position.set(2.75, 0, 0.1); SHELF.rotation.y = -Math.PI / 2; scene.add(SHELF);
const shelfSpots = [];
{
 const plinth = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.62, 0.46, 3, 0.02), frost); plinth.position.y = 0.31; plinth.castShadow = plinth.receiveShadow = true; SHELF.add(plinth);
 for (let i = 0; i < 6; i++) {
  const d = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.018, 48), matte); d.position.set(-0.95 + i * 0.38, 0.629, 0.02); d.receiveShadow = true; d.castShadow = true; SHELF.add(d);
  shelfSpots.push({ pos: new THREE.Vector3(-0.95 + i * 0.38, 0.638, 0.02), piece: null });
 }
 { const top = new THREE.Mesh(new RoundedBoxGeometry(2.42, 0.02, 0.48, 2, 0.006), white); top.position.y = 0.61; top.receiveShadow = true; SHELF.add(top); }
 const lab = extruded('Your prints', { font: 'serifIt', size: 0.075, depth: 0.01, mat: new THREE.MeshPhysicalMaterial({ color: 0x3a3936, roughness: 0.4, clearcoat: 0.5 }) }); lab.position.set(-1.15, 0.42, 0.231); SHELF.add(lab);
 const lab2 = engraved([{ text: 'TAKE ONE HOME', font: `600 % ${SANS}`, size: 0.55, spacing: 4 }], { w: 0.5, h: 0.05, px: 1024, base: '#f6f5f2' }); lab2.rotation.x = -Math.PI / 2; lab2.position.set(-0.9, 0.6205, 0.19); SHELF.add(lab2);
}
let printsMade = 0;
function drawPrinterDisplay() {
 const { ctx: c, cv, tex } = printer.disp; c.fillStyle = '#16181c'; c.fillRect(0, 0, cv.width, cv.height);
 c.fillStyle = '#e9edf2'; c.font = `600 34px ${SANS}`; c.textBaseline = 'middle';
 const j = printer.job;
 if (j) { c.fillText(`${Math.floor(j.t * 100)}%`, 18, 42); c.fillStyle = '#9aa1ab'; c.font = `500 24px ${SANS}`; c.fillText(`${Math.ceil((1 - j.t) * j.dur)} s left${printer.queue.length ? ' · ' + printer.queue.length + ' waiting' : ''}`, 18, 92); c.fillStyle = '#f1cfd0'; c.fillRect(150, 30, 150 * j.t, 22); c.strokeStyle = '#555'; c.strokeRect(150, 30, 150, 22); }
 else c.fillText(printsMade ? 'done ✓' : 'ready', 18, 64);
 tex.needsUpdate = true;
}
drawPrinterDisplay();
function sendToPrinter() {
 // freeze the shape as it is now (upright, as designed), with its parts
 const g = new THREE.Group();
 const pm = new THREE.Mesh(geo.clone(), null); g.add(pm);
 for (const pt of parts) { const m = pt.mesh.clone(); m.material = null; g.add(m); }
 const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3());
 const H = 0.13, s = H / Math.max(size.y, 1e-3), mx = Math.max(size.x, size.z) * s; const sc = mx > 0.2 ? s * 0.2 / mx : s;
 g.scale.setScalar(sc); const c = box.getCenter(new THREE.Vector3());
 g.position.set(-c.x * sc, -box.min.y * sc + 0.004, -c.z * sc);
 const h = size.y * sc;
 // its outline at each height, for the nozzle's path
 const prof = new Float32Array(32); g.updateMatrixWorld(true);
 const v = new THREE.Vector3(), tmp = new THREE.Matrix4();
 g.traverse(o => { if (!o.isMesh) return; const pos = o.geometry.attributes.position; tmp.copy(o.matrixWorld); for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(tmp); const b = clamp(Math.floor((v.y - 0.004) / h * 32), 0, 31); prof[b] = Math.max(prof[b], Math.hypot(v.x, v.z)); } });
 const job = { group: g, h, prof, t: 0, dur: 34, ang: 0, plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), color: styleI };
 const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.3, clippingPlanes: [job.plane], side: THREE.DoubleSide });
 const pmat = new THREE.MeshPhysicalMaterial({ color: 0xf6eeee, roughness: 0.42, clearcoat: 0.3, clippingPlanes: [job.plane], side: THREE.DoubleSide });
 g.traverse(o => { if (o.isMesh) { o.material = o === pm ? mat : pmat; o.castShadow = true; } });
 job.mats = [mat, pmat];
 printer.queue.push(job); pluck('click', 880); pluck('click', 1320);
 toast(printer.job ? 'Added to the queue: it prints after the one on the bed.' : 'Sent to the printer. Make a new shape while it prints.');
 screenDirty = true;
}
function startNextJob() {
 if (printer.job || !printer.queue.length) return;
 const j = printer.queue.shift(); printer.job = j; printer.bed.add(j.group); j.plane.constant = -1;
}
const _w = new THREE.Vector3();
function updatePrinter(dt) {
 startNextJob();
 const j = printer.job, bedTop = 0.085 + 0.004;
 if (!j) {
  printer.arm.position.y += (0.2 - printer.arm.position.y) * Math.min(1, dt * 2); printer.bed.position.z *= Math.max(0, 1 - dt * 2); printer.head.position.x += (0.05 - printer.head.position.x) * Math.min(1, dt * 2);
  if (AC) motorG.gain.setTargetAtTime(0, AC.currentTime, 0.1); return;
 }
 j.t = Math.min(1, j.t + dt / j.dur);
 const y = j.h * j.t, b = clamp(Math.floor(j.t * 31.99), 0, 31), r = Math.max(0.006, j.prof[b] * (0.55 + 0.45 * Math.abs(Math.sin(j.ang * 3.7))));
 j.ang += dt * 7;
 printer.bed.getWorldPosition(_w); j.plane.constant = _w.y + (0.004 + y) * PRS;
 printer.arm.position.y = bedTop + y + 0.058; printer.head.position.x = Math.cos(j.ang) * r;
 printer.bed.position.z = Math.sin(j.ang) * r * 0.9;
 printer.spool.rotation.x += dt * 0.6;
 printer.nozzle.material.color.setHSL(0.07, 1, 0.6 + 0.2 * Math.sin(now * 30));
 if (AC) { motor.frequency.setTargetAtTime(180 + 90 * Math.sin(j.ang * 2), AC.currentTime, 0.02); motorG.gain.setTargetAtTime(0.012, AC.currentTime, 0.1); }
 if (Math.floor(j.t * 100) !== j.lastPct) { j.lastPct = Math.floor(j.t * 100); drawPrinterDisplay(); screenDirty = true; }
 if (j.t >= 1) finishJob(j);
}
const flights = [];
function finishJob(j) {
 printer.job = null; printsMade++;
 j.mats.forEach(m => { m.clippingPlanes = []; m.needsUpdate = true; });
 [523.3, 659.3, 784].forEach((f, i) => setTimeout(() => pluck('chime', f, 0.9), i * 130));
 let spot = shelfSpots.find(s => !s.piece);
 if (!spot) { spot = shelfSpots[(printsMade - 1) % shelfSpots.length]; SHELF.remove(spot.piece); spot.piece = null; }
 spot.piece = j.group;
 const bw = new THREE.Vector3(); printer.bed.getWorldPosition(bw); const lift = (j.group.position.y - 0.004) * PRS; scene.attach(j.group);
 flights.push({ g: j.group, from: j.group.position.clone(), to: SHELF.localToWorld(spot.pos.clone()).add(new THREE.Vector3(0, lift, 0)), q0: j.group.quaternion.clone(), q1: SHELF.quaternion.clone(), t: 0, spot });
 toast('Printed! It is on the shelf on the right.'); drawPrinterDisplay(); screenDirty = true;
}
function updateFlights(dt) {
 for (let i = flights.length - 1; i >= 0; i--) {
  const f = flights[i]; f.t = Math.min(1, f.t + dt / 1.6); const e = f.t * f.t * (3 - 2 * f.t);
  f.g.position.lerpVectors(f.from, f.to, e); f.g.position.y += Math.sin(Math.PI * e) * 0.35; f.g.quaternion.slerpQuaternions(f.q0, f.q1, e);
  if (f.t >= 1) { SHELF.attach(f.g); flights.splice(i, 1); }
 }
}

/* ================= the screen: every modelling parameter, on the machine ================= */
let tool = 'shape', brush = 0.06, spin = 0.35, screenDirty = true, hoverId = null, dragSlider = null;
const PAINTS = ['#ffffff', '#f1cfd0', '#e7a9b0', '#cfe0f4', '#a9c4e6', '#e9dcc4', '#b7b2ab', '#3a3936'];
let paintI = 1; const paintColor = new THREE.Color(PAINTS[1]);
const SLIDERS = {
 petals: { label: 'Petals', min: 0, max: 10, step: 1, get: () => P.petals, set: v => { P.petals = Math.round(v); rebuild(); } },
 height: { label: 'Height', min: 0.4, max: 2.4, get: () => P.height, set: v => { P.height = v; rebuild(); } },
 depth: { label: 'Depth', min: 0, max: 0.6, get: () => P.depth, set: v => { P.depth = v; rebuild(); } },
 twist: { label: 'Twist', min: -4, max: 4, get: () => P.twist, set: v => { P.twist = v; rebuild(); } },
 edge: { label: 'Edges', min: 0.3, max: 2.5, get: () => P.edge, set: v => { P.edge = v; rebuild(); } },
 brush: { label: 'Brush size', min: 0.025, max: 0.14, get: () => brush, set: v => { brush = v; }, fmt: v => Math.round(v * 100) + ' cm' },
 size: { label: 'Size', min: 0.1, max: 0.3, get: () => obj.scale.x, set: v => obj.scale.setScalar(v), fmt: v => Math.round(v * 2 * P.height * 100) + ' cm tall' },
 spin: { label: 'Spin (plays the parts)', min: 0, max: 1, get: () => spin, set: v => { spin = v; }, fmt: v => v < 0.02 ? 'still' : Math.round(v * 100) + '%' }
};
let regions = [];
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawScreen() {
 const c = screenT.ctx, W = 800, H = 1000; regions = [];
 c.setTransform(1, 0, 0, 1, 0, 0);
 { const g = c.createRadialGradient(CW / 2, CH * 0.45, 50, CW / 2, CH / 2, CH * 0.62); g.addColorStop(0, '#5e6168'); g.addColorStop(1, '#3c3e43'); c.fillStyle = g; c.fillRect(0, 0, CW, CH);
   c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 2; for (let r = 0.82; r < 1; r += 0.06) { c.beginPath(); c.ellipse(CW / 2, CH / 2, CW / 2 * r, CH / 2 * r, 0, 0, 7); c.stroke(); }
   c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = `500 22px ${MONO}`; c.textAlign = 'center'; c.fillText('·  STUDILAC  ·', CW / 2, CH - 70); c.textAlign = 'left'; }
 c.setTransform(1, 0, 0, 1, OX, OY);
 { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(93,96,102,0.6)'); g.addColorStop(1, 'rgba(75,78,84,0.6)'); c.fillStyle = g; rrect(c, 0, 0, W, H, 40); c.fill(); }
 c.textBaseline = 'middle';
 c.fillStyle = '#e8eaee'; c.font = `500 26px ${MONO}`; c.fillText('STUDILAC', 36, 46);
 c.fillStyle = '#b9bec7'; c.textAlign = 'right'; c.fillText('C PENTATONIC · ' + styles[styleI].name.toUpperCase(), W - 36, 46); c.textAlign = 'left';
 const btn = (id, label, x, y, w, h, on = false, sub = null) => {
  const hov = hoverId === id; rrect(c, x, y, w, h, 18);
  c.fillStyle = on ? '#f5f3f0' : hov ? '#767a82' : '#666a72'; c.fill();
  c.fillStyle = on ? '#2d2e31' : '#f2f3f5'; c.font = `600 ${sub ? 30 : 32}px ${SANS}`; c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 - (sub ? 12 : 0));
  if (sub) { c.font = `500 21px ${SANS}`; c.fillStyle = on ? '#6b6c70' : '#c5c9cf'; c.fillText(sub, x + w / 2, y + h / 2 + 20); }
  c.textAlign = 'left'; regions.push({ id, x, y, w, h });
 };
 const slider = (key, x, y, w) => {
  const S = SLIDERS[key], v = S.get(), t = (v - S.min) / (S.max - S.min);
  c.fillStyle = '#e8eaee'; c.font = `500 31px ${SANS}`; c.fillText(S.label, x, y + 16);
  c.textAlign = 'right'; c.fillStyle = '#ffffff'; c.font = `600 31px ${SANS}`; c.fillText(S.fmt ? S.fmt(v) : (S.step ? String(Math.round(v)) : v.toFixed(2)), x + w, y + 16); c.textAlign = 'left';
  const ty = y + 54; rrect(c, x, ty - 6, w, 12, 6); c.fillStyle = '#3c3f44'; c.fill(); rrect(c, x, ty - 6, Math.max(12, w * t), 12, 6); c.fillStyle = '#f1cfd0'; c.fill();
  c.beginPath(); c.arc(x + w * t, ty, hoverId === 's:' + key || (dragSlider && dragSlider.key === key) ? 20 : 16, 0, 7); c.fillStyle = '#ffffff'; c.fill();
  regions.push({ id: 's:' + key, x: x - 10, y, w: w + 20, h: 76, slider: key, sx: x, sw: w });
 };
 // tools
 [['shape', 'Shape'], ['sculpt', 'Sculpt'], ['add', 'Add'], ['paint', 'Paint']].forEach(([id, l], i) => btn('t:' + id, l, 30 + i * 187, 86, 175, 80, tool === id));
 let y = 196;
 c.fillStyle = '#d5d8de'; c.font = `500 29px ${SANS}`;
 const hint = { shape: 'Slide here, or drag on the shape itself', sculpt: 'Drag on the shape to pull or push it', add: 'Drag on the shape: each part is a note', paint: 'Drag on the shape to paint it' }[tool];
 c.fillText(hint, 36, y); y += 34;
 if (tool === 'shape') { for (const k of ['petals', 'height', 'depth', 'twist', 'edge']) { slider(k, 40, y, 720); y += 82; } }
 else if (tool === 'sculpt') { slider('brush', 40, y, 720); y += 90; slider('size', 40, y, 720); y += 90; }
 else if (tool === 'add') { PART_TYPES.forEach((t, i) => btn('p:' + t, t[0].toUpperCase() + t.slice(1), 30 + (i % 2) * 375, y + Math.floor(i / 2) * 96, 360, 84, partType === t, { spike: 'short, bright', crystal: 'bell', ring: 'gong', petal: 'soft' }[t])); y += 200; c.fillStyle = '#c9cdd4'; c.font = `500 24px ${SANS}`; c.fillText(`${parts.length} parts on the shape · right-drag it to turn it`, 36, y); }
 else { PAINTS.forEach((col, i) => { const x = 40 + (i % 4) * 182, yy = y + Math.floor(i / 4) * 92; rrect(c, x, yy, 160, 76, 16); c.fillStyle = col; c.fill(); if (paintI === i) { c.lineWidth = 8; c.strokeStyle = '#ffffff'; c.stroke(); } regions.push({ id: 'c:' + i, x, y: yy, w: 160, h: 76 }); }); y += 200; slider('brush', 40, y, 720); }
 // common rows
 y = 640;
 slider('spin', 40, y, 470); btn('style', 'Style', 545, y + 4, 225, 72, false, styles[styleI].name);
 y = 734; [['undo', 'Undo'], ['redo', 'Redo'], ['new', 'New shape']].forEach(([id, l], i) => btn(id, l, 30 + i * 250, y, 235, 76));
 // send to the printer
 const j = printer.job, q = printer.queue.length;
 const st = j ? `printing ${Math.floor(j.t * 100)}%${q ? ' · ' + q + ' waiting' : ''} · you can keep shaping` : printsMade ? `${printsMade} printed · on the shelf` : 'the printer is ready';
 rrect(c, 30, 836, 740, 132, 26); c.fillStyle = hoverId === 'print' ? '#ffffff' : '#f1cfd0'; c.fill();
 if (j) { rrect(c, 30, 836, 740 * j.t, 132, 26); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill(); }
 c.fillStyle = '#2d2e31'; c.font = `600 40px ${SANS}`; c.textAlign = 'center'; c.fillText('Send to the printer  →', 400, 884); c.font = `500 24px ${SANS}`; c.fillStyle = '#5a5b5f'; c.fillText(st, 400, 932); c.textAlign = 'left';
 regions.push({ id: 'print', x: 30, y: 836, w: 740, h: 132 });
 c.setTransform(1, 0, 0, 1, 0, 0); screenT.tex.needsUpdate = true; screenDirty = false;
}
function regionAt(uv) { const x = uv.x * CW - OX, y = (1 - uv.y) * CH - OY; return regions.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) || null; }
function sliderTo(key, uv, sx, sw) { const S = SLIDERS[key], t = clamp((uv.x * CW - OX - sx) / sw, 0, 1); let v = S.min + t * (S.max - S.min); if (S.step) v = Math.round(v); if (v !== S.get()) { S.set(v); screenDirty = true; if (key === 'petals') pluck('click', 660 + v * 40, 0.6); } }
function press(id) {
 initAudio(); pluck('click', 1320);
 if (id.startsWith('t:')) tool = id.slice(2);
 else if (id.startsWith('p:')) partType = id.slice(2);
 else if (id.startsWith('c:')) { paintI = +id.slice(2); paintColor.set(PAINTS[paintI]); }
 else if (id === 'style') { pushUndo(); setStyle(styleI + 1); save(); }
 else if (id === 'undo') undo(); else if (id === 'redo') redo();
 else if (id === 'new') { newObject(); toast('A new shape. The old one stays printing if you sent it.'); }
 else if (id === 'print') sendToPrinter();
 screenDirty = true;
}

/* ================= the shaping engine (the same as the VR one) ================= */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3();
function nearest(worldP) {
 _v.copy(worldP); obj.worldToLocal(_v);
 const p = geo.attributes.position.array; let best = 0, bd = Infinity;
 for (let i = 0; i < N; i++) { const k = i * 3, dx = p[k] - _v.x, dy = p[k + 1] - _v.y, dz = p[k + 2] - _v.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = i; } }
 return { i: best, distW: Math.sqrt(bd) * obj.scale.x, local: _v.clone() };
}
const vpos = i => new THREE.Vector3().fromArray(geo.attributes.position.array, i * 3);
const vnorm = i => new THREE.Vector3().fromArray(geo.attributes.normal.array, i * 3);
function around(i, Rw) {
 const c = vpos(i), R = Rw / obj.scale.x, R2 = R * R, p = geo.attributes.position.array, idx = [], w = [];
 for (let j = 0; j < N; j++) { const k = j * 3, dx = p[k] - c.x, dy = p[k + 1] - c.y, dz = p[k + 2] - c.z, d = dx * dx + dy * dy + dz * dz; if (d < R2) { const f = 1 - d / R2; idx.push(j); w.push(f * f); } }
 return { idx, w };
}
function paintAt(i) { const { idx, w } = around(i, brush); for (let n = 0; n < idx.length; n++) { const k = idx[n] * 3, a = w[n] * 0.35; col[k] += (paintColor.r - col[k]) * a; col[k + 1] += (paintColor.g - col[k + 1]) * a; col[k + 2] += (paintColor.b - col[k + 2]) * a; } geo.attributes.color.needsUpdate = true; }
const H = { pp: new THREE.Vector3(), act: null, side: 'right' };
const head = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
function startAction(hit) {
 if (tool === 'shape') { pushUndo(); H.act = { kind: 'shape', start: H.pp.clone(), p0: { ...P } }; return; }
 const n = nearest(hit); pushUndo();
 if (tool === 'sculpt') { const { idx, w } = around(n.i, brush), sd = new Float32Array(idx.length * 3); idx.forEach((j, m) => { sd[m * 3] = disp[j * 3]; sd[m * 3 + 1] = disp[j * 3 + 1]; sd[m * 3 + 2] = disp[j * 3 + 2]; }); H.act = { kind: 'sculpt', start: n.local, idx, w, sd }; }
 else if (tool === 'add') { const part = makePart({ type: partType, p: vpos(n.i).toArray(), n: vnorm(n.i).toArray(), s: 0.4 }); H.act = { kind: 'add', part, start: H.pp.clone() }; }
 else { H.act = { kind: 'paint' }; paintAt(n.i); }
}
function moveAction() {
 const a = H.act; if (!a) return;
 if (a.kind === 'shape') {
  const k = 0.2 / obj.scale.x * 0.6, d = _a.subVectors(H.pp, a.start), dx = d.dot(right) * k, dy = d.y * k, dz = -d.dot(fwd) * k;
  const before = P.petals + ',' + P.height + ',' + P.depth + ',' + P.twist + ',' + P.edge;
  if (H.side === 'left') { P.twist = clamp(a.p0.twist + dx * 12, -4, 4); P.edge = clamp(a.p0.edge + dy * 8, 0.3, 2.5); }
  else { P.petals = clamp(Math.round(a.p0.petals + dx / 0.035), 0, 10); P.height = clamp(a.p0.height + dy * 5, 0.4, 2.4); P.depth = clamp(a.p0.depth + dz * 3, 0, 0.6); }
  if (before !== P.petals + ',' + P.height + ',' + P.depth + ',' + P.twist + ',' + P.edge) { if (P.petals !== a.lastPet) { a.lastPet = P.petals; pluck('click', 660 + P.petals * 40, 0.6); } rebuild(); }
 } else if (a.kind === 'sculpt') {
  const cur = obj.worldToLocal(H.pp.clone()), d = cur.sub(a.start); if (d.length() > 1.5) d.setLength(1.5);
  a.idx.forEach((j, m) => { const k = j * 3, f = a.w[m]; disp[k] = a.sd[m * 3] + d.x * f; disp[k + 1] = a.sd[m * 3 + 1] + d.y * f; disp[k + 2] = a.sd[m * 3 + 2] + d.z * f; }); rebuild();
 } else if (a.kind === 'add') { const s = clamp(0.35 + 2.2 * H.pp.distanceTo(a.start) / obj.scale.x, 0.2, 3); a.part.mesh.scale.setScalar(s); a.part.s = s; }
 else if (renderer.xr.isPresenting) { const n = nearest(H.pp); if (n.distW < 0.05) paintAt(n.i); } else { const hit = hitObject(); if (hit && hit.object === mesh) paintAt(nearest(hit.point).i); }
}
function endAction() { if (!H.act) return; if (H.act.kind === 'add') pluck(H.act.part.type, partFreq(H.act.part)); H.act = null; save(); screenDirty = true; }

/* ================= walking and looking (mouse + keyboard, like the headset) ================= */
const me = { pos: new THREE.Vector3(0, 1.6, 1.7), yaw: 0, pitch: -0.12, glide: null };
const keys = new Set();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane();
let ptr = null, angVel = new THREE.Vector3(), lastTurn = null, mouseOver = false;
const setNdc = e => ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
function hitObject() { ray.setFromCamera(ndc, camera); return ray.intersectObject(obj, true)[0] || null; }
function hitScreen() { ray.setFromCamera(ndc, camera); return ray.intersectObject(screen, false)[0] || null; }
function hitAny() { ray.setFromCamera(ndc, camera); return ray.intersectObjects([obj, screen, MACH, PR, SHELF], true)[0] || null; }
const SPOTS = { machine: { pos: new THREE.Vector3(-0.26, 1.56, -0.36), look: new THREE.Vector3(-0.4, 1.44, -1.5) }, printer: { pos: new THREE.Vector3(0.62, 1.45, -0.42), look: new THREE.Vector3(1.2, TABLE_H + 0.2, -1.45) }, shelf: { pos: new THREE.Vector3(1.55, 1.5, 0.1), look: new THREE.Vector3(2.75, 0.62, 0.1) }, object: { pos: new THREE.Vector3(-1.0, 1.6, -0.15), look: OBJ_HOME } };
function glideTo(name) {
 const s = SPOTS[name], d = _a.subVectors(s.look, s.pos);
 me.glide = { from: me.pos.clone(), to: s.pos.clone(), y0: me.yaw, p0: me.pitch, y1: Math.atan2(-d.x, -d.z), p1: Math.atan2(d.y, Math.hypot(d.x, d.z)), t: 0 };
 let dy = me.glide.y1 - me.glide.y0; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; me.glide.y1 = me.glide.y0 + dy;
}
const cvs = renderer.domElement;
cvs.addEventListener('contextmenu', e => e.preventDefault());
cvs.addEventListener('pointerdown', e => {
 if (!started) return; initAudio(); setNdc(e);
 try { cvs.setPointerCapture(e.pointerId); } catch (_) { }
 ptr = { x: e.clientX, y: e.clientY, moved: 0, btn: e.button, mode: 'look' };
 const hs = hitScreen(), ho = hitObject();
 if (e.button === 0 && hs && hs.distance < 3) {
  const r = regionAt(hs.uv);
  if (r && r.slider) { pushUndo(); dragSlider = { key: r.slider, sx: r.sx, sw: r.sw }; sliderTo(r.slider, hs.uv, r.sx, r.sw); ptr.mode = 'slider'; return; }
  if (r) { ptr.mode = 'button'; ptr.region = r.id; return; }
 }
 if (ho && e.button === 2) { ptr.mode = 'turn'; angVel.set(0, 0, 0); lastTurn = { t: performance.now(), vx: 0, vy: 0 }; return; }
 if (ho && e.button === 0 && (tool === 'shape' || ho.object === mesh)) {
  if (ho.object !== mesh) { const pt = parts.find(p => p.mesh === ho.object); if (pt) pluck(pt.type, partFreq(pt)); }
  plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(_a).negate(), ho.point);
  H.pp.copy(ho.point); H.side = e.shiftKey ? 'left' : 'right'; startAction(ho.point); ptr.mode = 'tool'; return;
 }
 if (ho && e.button === 0) { const pt = parts.find(p => p.mesh === ho.object); if (pt) pluck(pt.type, partFreq(pt)); }
});
addEventListener('pointermove', e => {
 setNdc(e); mouseOver = true;
 if (!ptr) { updateHover(); return; }
 const mx = e.movementX || 0, my = e.movementY || 0; ptr.moved += Math.abs(mx) + Math.abs(my);
 if (ptr.mode === 'look') { me.yaw += mx * 0.0042; me.pitch = clamp(me.pitch + my * 0.0042, -1.35, 1.35); me.glide = null; }
 else if (ptr.mode === 'slider') { const hs = hitScreen(); if (hs) sliderTo(dragSlider.key, hs.uv, dragSlider.sx, dragSlider.sw); }
 else if (ptr.mode === 'turn') { const t = performance.now(), dt = Math.max(1, t - lastTurn.t) / 1000; obj.quaternion.premultiply(_q.setFromAxisAngle(UP, mx * 0.01)); obj.quaternion.premultiply(_q.setFromAxisAngle(right, my * 0.01)); lastTurn = { t, vx: mx * 0.01 / dt, vy: my * 0.01 / dt }; }
 else if (ptr.mode === 'tool') { ray.setFromCamera(ndc, camera); const p = ray.ray.intersectPlane(plane, _b); if (p) { H.pp.copy(p); moveAction(); } }
});
const _q = new THREE.Quaternion();
addEventListener('pointerup', e => {
 if (!ptr) return; const p = ptr; ptr = null; setNdc(e);
 if (p.mode === 'tool') endAction();
 else if (p.mode === 'slider') { dragSlider = null; save(); screenDirty = true; }
 else if (p.mode === 'button') { const hs = hitScreen(); const r = hs && regionAt(hs.uv); if (r && r.id === p.region) press(r.id); }
 else if (p.mode === 'turn' && lastTurn && performance.now() - lastTurn.t < 90) { angVel.copy(UP).multiplyScalar(lastTurn.vx); angVel.addScaledVector(right, lastTurn.vy); if (angVel.length() > 10) angVel.setLength(10); if (angVel.length() < 0.6) angVel.set(0, 0, 0); }
 else if (p.mode === 'look' && p.moved < 6 && p.btn === 0) {
  // a click on the machine, printer or shelf from afar: walk up to it
  const h = hitAny(); if (!h) return;
  let o = h.object, root = null; while (o) { if (o === MACH) root = 'machine'; if (o === PR) root = 'printer'; if (o === SHELF) root = 'shelf'; o = o.parent; }
  if (root === 'machine' && h.distance > 1.2) glideTo('machine');
  else if (root === 'printer' && h.distance > 1.4) glideTo('printer');
  else if (root === 'shelf' && h.distance > 1.4) glideTo('shelf');
 }
});
function updateHover() {
 if (!started) return;
 let id = null, cur = 'grab';
 const hs = hitScreen();
 if (hs && hs.distance < 3) { const r = regionAt(hs.uv); if (r) { id = r.id; cur = 'pointer'; } }
 else if (hs) cur = 'pointer';
 if (!hs) { const ho = hitObject(); if (ho) cur = tool === 'shape' ? 'ew-resize' : 'crosshair'; else { const h = hitAny(); if (h && h.distance > 1.2) cur = 'pointer'; } }
 if (id !== hoverId) { hoverId = id; screenDirty = true; }
 cvs.style.cursor = cur;
}
addEventListener('keydown', e => {
 if (!started) return;
 const k = e.key.toLowerCase(); keys.add(k);
 if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
 if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); screenDirty = true; return; }
 const map = { '1': 't:shape', '2': 't:sculpt', '3': 't:add', '4': 't:paint' }; if (map[k]) press(map[k]);
 if (k === 'p') press('print'); if (k === 'n') press('new');
 if (k === 'm') glideTo('machine'); if (k === 'o') glideTo('object'); if (k === 'r') glideTo('printer');
 if (k === 'h') $('help').classList.toggle('big');
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
addEventListener('wheel', e => { if (!started) return; const s = clamp(obj.scale.x * Math.exp(-e.deltaY * 0.0008), 0.1, 0.3); obj.scale.setScalar(s); screenDirty = true; }, { passive: true });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const BLOCKS = [{ x: 0, z: -1.75, r: 0.62 }, { x: OBJ_HOME.x, z: OBJ_HOME.z, r: 0.55 }, { x: 1.2, z: -1.45, r: 0.62 }];
function walk(dt) {
 if (me.glide) {
  const g = me.glide; g.t = Math.min(1, g.t + dt / 0.9); const e = g.t * g.t * (3 - 2 * g.t);
  me.pos.lerpVectors(g.from, g.to, e); me.yaw = g.y0 + (g.y1 - g.y0) * e; me.pitch = g.p0 + (g.p1 - g.p0) * e; if (g.t >= 1) me.glide = null;
 }
 const tr = 1.5 * dt;
 if (keys.has('arrowleft')) me.yaw += tr; if (keys.has('arrowright')) me.yaw -= tr;
 if (keys.has('arrowup')) me.pitch = Math.min(1.35, me.pitch + tr); if (keys.has('arrowdown')) me.pitch = Math.max(-1.35, me.pitch - tr);
 const f = _a.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)), r = _b.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
 const sp = (keys.has('shift') ? 2.6 : 1.3) * dt, mv = new THREE.Vector3();
 if (keys.has('w') || keys.has('z')) mv.add(f); if (keys.has('s')) mv.sub(f); if (keys.has('d')) mv.add(r); if (keys.has('a') || keys.has('q')) mv.sub(r);
 if (mv.lengthSq()) { me.glide = null; me.pos.addScaledVector(mv.normalize(), sp); }
 if (keys.has(' ')) me.pos.y = Math.min(2.3, me.pos.y + sp); if (keys.has('c')) me.pos.y = Math.max(0.9, me.pos.y - sp);
 me.pos.x = clamp(me.pos.x, ROOM.x0 + 0.3, ROOM.x1 - 0.3); me.pos.z = clamp(me.pos.z, ROOM.z0 + 0.3, ROOM.z1 - 0.3);
 if (!me.glide) for (const b of BLOCKS) { const dx = me.pos.x - b.x, dz = me.pos.z - b.z, d = Math.hypot(dx, dz); if (d < b.r) { me.pos.x = b.x + dx / (d || 1) * b.r; me.pos.z = b.z + dz / (d || 1) * b.r; } }
 if (me.pos.x > 2.25 && Math.abs(me.pos.z - 0.1) < 1.35) me.pos.x = 2.25;
 if (!renderer.xr.isPresenting) { camera.position.copy(me.pos); camera.quaternion.setFromEuler(new THREE.Euler(me.pitch, me.yaw, 0, 'YXZ')); }
}

/* ================= surface cursor ================= */
const cursor = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false }));
cursor.renderOrder = 10; cursor.visible = false; scene.add(cursor);

/* ================= toasts and help ================= */
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); toastT = 3.2; if (renderer.xr.isPresenting) vrCaption(t); }

/* ================= the loop ================= */
const clock = new THREE.Clock();
let now = 0, waveT = 0, started = false, frames = 0, fpsT = 0, bob = 0;
function update(dt) {
 now += dt;
 vrUpdate(dt); walk(dt);
 camera.getWorldPosition(head); camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize(); right.crossVectors(fwd, UP).normalize();
 // the object floats and turns: its parts play as they pass in front of you
 bob += dt; obj.position.y = OBJ_HOME.y + Math.sin(bob * 0.9) * 0.012;
 if (!ptr || ptr.mode !== 'turn') {
  if (spin > 0.01 && !(H.act)) obj.rotateOnWorldAxis(UP, spin * 0.9 * dt);
  if (angVel.lengthSq() > 0) { const sp = angVel.length(); obj.quaternion.premultiply(_q.setFromAxisAngle(_a.copy(angVel).divideScalar(sp), sp * dt)); angVel.multiplyScalar(Math.exp(-0.45 * dt)); if (angVel.length() < 0.25) angVel.set(0, 0, 0); }
 }
 const toH = _b.subVectors(head, obj.position); toH.y = 0;
 for (const pt of parts) {
  const wp = pt.mesh.getWorldPosition(_v), rel = wp.sub(obj.position); rel.y = 0;
  const side = Math.sign(toH.x * rel.z - toH.z * rel.x), front = rel.dot(toH) > 0;
  if (front && pt.lastSide && side && side !== pt.lastSide && now - pt.lastT > 0.12) { pt.lastT = now; pluck(pt.type, partFreq(pt), 0.8); }
  if (side) pt.lastSide = side;
 }
 // surface cursor
 cursor.visible = false;
 if (started && mouseOver && tool !== 'shape' && (!ptr || ptr.mode === 'tool')) {
  const at = ptr && ptr.mode === 'tool' ? null : hitObject();
  if (at && at.object === mesh) { const n = nearest(at.point); cursor.visible = true; cursor.position.copy(vpos(n.i)).applyMatrix4(obj.matrixWorld); cursor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vnorm(n.i).transformDirection(obj.matrixWorld)); cursor.scale.setScalar(tool === 'add' ? 0.012 : brush); cursor.material.color.set(tool === 'paint' ? paintColor : 0xffffff); }
 }
 updatePrinter(dt); updateFlights(dt);
 // sound
 if (AC) {
  const t = AC.currentTime;
  if (shapeChanged && now - waveT > 0.18) { waveT = now; shapeChanged = false; updateWave(); }
  const dist = head.distanceTo(obj.position);
  droneG.gain.setTargetAtTime(clamp(0.11 - dist * 0.018, 0.03, 0.09), t, 0.3);
  if (H.act && H.act.kind !== 'add') { voice.frequency.setTargetAtTime(clamp(196 * Math.pow(2, (H.pp.y - obj.position.y) / 0.2), 90, 1300), t, 0.05); voiceG.gain.setTargetAtTime(0.04, t, 0.05); }
  else voiceG.gain.setTargetAtTime(0, t, 0.08);
  analyser.getByteTimeDomainData(anBuf); let s = 0; for (let i = 0; i < anBuf.length; i += 4) { const v = (anBuf[i] - 128) / 128; s += v * v; }
  const lvl = Math.min(1, Math.sqrt(s / (anBuf.length / 4)) * 6); for (const sp of speakers) sp.scale.setScalar(1 + lvl * 0.035);
 }
 if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
 if (screenDirty) drawScreen();
 // keep it smooth on slower laptops
 frames++; fpsT += dt;
 if (fpsT > 1.5) { const fps = frames / fpsT; frames = 0; fpsT = 0; const np = fps < 32 ? Math.max(0.6, pxr - 0.15) : fps > 55 ? Math.min(Math.min(devicePixelRatio, 1.25), pxr + 0.05) : pxr; if (Math.abs(np - pxr) > 0.01) { pxr = np; renderer.setPixelRatio(pxr); } if (fps < 24 && renderer.shadowMap.enabled && pxr <= 0.61) { sun.castShadow = false; } }
}

if (!load()) { resetColors(); rebuild(); defaultParts(); } else rebuild();
drawScreen(); walk(0);
/* ================= the headset: Quest 3 with your hands =================
   pinch near the shape: the tool (Shape works anywhere around it) · a finger on the screen: the controls
   a fist on the shape: turn it, two fists: size · touch a part: it rings · walk, or pinch in the air, point at the floor, let go */
const xr = makeXR({ renderer, scene, camera, rig, bounds: { x0: ROOM.x0 + 0.35, x1: ROOM.x1 - 0.35, z0: ROOM.z0 + 0.45, z1: ROOM.z1 - 0.35 },
 blocked: (p) => BLOCKS.some((b) => Math.hypot(p.x - b.x, p.z - b.z) < b.r * 0.8) || (p.x > 2.25 && Math.abs(p.z - 0.1) < 1.35),
 claim: (h) => vrClaim(h), onPinch: (h) => vrPinch(h), onMove: (h) => vrMove(h), onRelease: (h) => vrRelease(h) });
let vrAct = null, vrGrab = null, vrTwo = null;
const nearShape = (p) => p.distanceTo(obj.position) < obj.scale.x * (tool === 'shape' ? 2.6 : 1.7) + 0.12;
function vrClaim(h) { return !!touchUV(screen, SCREEN_W, SCREEN_H, h.pp, 0.05) || nearShape(h.pp); }
function vrPinch(h) {
 if (vrAct || touchUV(screen, SCREEN_W, SCREEN_H, h.pp, 0.05)) return;
 initAudio(); H.pp.copy(h.pp); H.side = h.side === 'left' ? 'left' : 'right';
 if (tool !== 'shape') { const n = nearest(h.pp); if (n.distW > 0.06) return; }
 startAction(h.pp.clone()); if (H.act) vrAct = h;
}
function vrMove(h) { if (vrAct !== h) return; H.pp.copy(h.pp); moveAction(); }
function vrRelease(h) { if (vrAct !== h) return; endAction(); vrAct = null; }
const cap = panel(0.62, 0.11, 1024); camera.add(cap.mesh); cap.mesh.position.set(0, -0.26, -0.75); cap.mesh.visible = false; let capT = 0;
function vrCaption(t) { const { ctx: c, cv } = cap; c.clearRect(0, 0, cv.width, cv.height); c.fillStyle = 'rgba(45,44,42,0.86)'; c.beginPath(); c.roundRect(4, 4, cv.width - 8, cv.height - 8, cv.height / 2 - 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let s = 38; c.font = `500 ${s}px ${SANS}`; while (c.measureText(t).width > cv.width - 60 && s > 20) { s -= 2; c.font = `500 ${s}px ${SANS}`; } c.fillText(t, cv.width / 2, cv.height / 2 + 2); cap.tex.needsUpdate = true; cap.mesh.visible = true; capT = 5; }
const _gq = new THREE.Quaternion();
// a small instruction card in the lower-left corner of your view, only in the headset
function makeVRHint(THREE, camera, title, lines) {
  const W = 640, H = 60 + lines.length * 40, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.fillStyle = 'rgba(30,29,28,0.72)'; c.beginPath(); c.roundRect(0, 0, W, H, 28); c.fill();
  c.fillStyle = '#fff'; c.font = '600 30px Inter, system-ui, sans-serif'; c.fillText(title, 26, 44);
  c.font = '400 25px Inter, system-ui, sans-serif'; c.fillStyle = '#e6e2de'; lines.forEach((l, i) => c.fillText(l, 26, 88 + i * 40));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const w = 0.2, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * H / W), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  m.renderOrder = 1000; m.position.set(-0.2, -0.17, -0.55); m.rotation.set(0.15, 0.3, 0); m.visible = false; camera.add(m); return m;
}
const vrHint = makeVRHint(THREE, camera, 'In the headset', ['Walk, or pinch in the air, point at', '  the floor and let go: move there', 'Finger on the screen: controls', 'Pinch near the shape: shape it', 'Fist on it: turn · two fists: size', 'Touch a part: it rings']);
function vrUpdate(dt) {
 vrHint.visible = renderer.xr.isPresenting;
 if (!renderer.xr.isPresenting) return;
 xr.update(dt);
 if (capT > 0) { capT -= dt; if (capT <= 0) cap.mesh.visible = false; }
 let hov = null;
 for (const h of xr.hands) {
  if (!h.tracked) { h.scr = null; continue; }
  // a finger on the screen
  const uv = touchUV(screen, SCREEN_W, SCREEN_H, h.tip, 0.012), near = !uv && touchUV(screen, SCREEN_W, SCREEN_H, h.tip, 0.05);
  if (near) { const r = regionAt(near); if (r) hov = r.id; }
  if (uv) {
   const r = regionAt(uv); if (r) hov = r.id;
   if (!h.scr && r) { h.scr = { id: r.id }; if (r.slider) { pushUndo(); h.scr.sl = r; sliderTo(r.slider, uv, r.sx, r.sw); } else if (now - (h.pressT || 0) > 0.4) { h.pressT = now; press(r.id); } }
   else if (h.scr && h.scr.sl) sliderTo(h.scr.sl.slider, uv, h.scr.sl.sx, h.scr.sl.sw);
  } else if (h.scr) { if (h.scr.sl) { save(); screenDirty = true; } h.scr = null; }
  // touch a part: it rings
  if (!h.pinch && !h.fist) for (const pt of parts) { if (pt.mesh.getWorldPosition(_v).distanceTo(h.tip) < 0.02 + 0.25 * pt.s * obj.scale.x && now - (pt.lastPoke || 0) > 0.6) { pt.lastPoke = now; initAudio(); pluck(pt.type, partFreq(pt)); } }
 }
 if (hov !== hoverId) { hoverId = hov; screenDirty = true; }
 // fists: one turns the shape, two resize it
 const fists = xr.hands.filter((h) => h.tracked && h.isHand && h.fist && h.pc.distanceTo(obj.position) < obj.scale.x * 2.5 + 0.2);
 if (fists.length === 2) { const d = fists[0].pc.distanceTo(fists[1].pc); if (!vrTwo) vrTwo = { d0: d, s0: obj.scale.x }; else { obj.scale.setScalar(clamp(vrTwo.s0 * d / Math.max(0.03, vrTwo.d0), 0.1, 0.32)); screenDirty = true; } vrGrab = null; }
 else { vrTwo = null; if (fists.length === 1) { const h = fists[0]; if (!vrGrab || vrGrab.h !== h) vrGrab = { h, q0inv: h.q.clone().invert(), oq: obj.quaternion.clone() }; obj.quaternion.multiplyQuaternions(_gq.multiplyQuaternions(h.q, vrGrab.q0inv), vrGrab.oq); angVel.set(0, 0, 0); } else vrGrab = null; }
}
async function enterVR() {
 initAudio(); started = true; $('intro').hidden = true; $('help').hidden = true;
 const ok = await xr.enter({ scale: 0.9, onEnd: () => { rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); $('help').hidden = false; } }).catch((e) => { toast('Could not start VR: ' + (e.message || e)); return false; });
 if (!ok) return;
 rig.position.set(me.pos.x, 0, me.pos.z); rig.rotation.set(0, me.yaw, 0); camera.position.set(0, 0, 0); camera.quaternion.identity();
 vrCaption('Pinch near the shape to shape it · a finger on the screen · pinch in the air and point at the floor to move');
}
xr.supported().then((ok) => { for (const id of ['vrGo', 'vrTop']) { const b = $(id); if (b) { b.hidden = !ok; b.onclick = enterVR; } } });
$('go').addEventListener('click', () => { initAudio(); started = true; $('intro').hidden = true; $('help').hidden = false; toast('Walk up to the machine, or click its screen.'); });
window.STUDIO = { vr: { claim: (h) => vrClaim(h), pinch: (h) => vrPinch(h), move: (h) => vrMove(h), release: (h) => vrRelease(h), screenTouch: (u, v) => regionAt(new THREE.Vector2(u, v)), screenLocal: (id) => { const r = regions.find(q => q.id === id); const u = (OX + r.x + r.w / 2) / CW, v = 1 - (OY + r.y + r.h / 2) / CH; return screen.localToWorld(new THREE.Vector3((u - 0.5) * SCREEN_W, (v - 0.5) * SCREEN_H, 0.004)); } }, uvToClient(id) { const r = regions.find(q => q.id === id); if (!r) return null; const u = (OX + r.x + r.w / 2) / CW, v = 1 - (OY + r.y + r.h / 2) / CH; return this.localToClient(screen, (u - 0.5) * SCREEN_W, (v - 0.5) * SCREEN_H, 0); }, sliderClient(id, t) { const r = regions.find(q => q.id === id); const u = (OX + r.sx + r.sw * t) / CW, v = 1 - (OY + r.y + 54) / CH; return this.localToClient(screen, (u - 0.5) * SCREEN_W, (v - 0.5) * SCREEN_H, 0); }, localToClient(o, x, y, z) { const p = o.localToWorld(new THREE.Vector3(x, y, z)).project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; }, objClient(dx = 0, dy = 0) { const p = obj.position.clone().add(new THREE.Vector3(dx, dy, 0)).project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; }, press, sendToPrinter, printer, obj, mesh, parts, P, me, glideTo, update, camera, renderer, scene, screen, regions: () => regions, keys, get started() { return started; }, set started(v) { started = v; }, shelfSpots, startAction, moveAction, endAction, H, get tool() { return tool; }, flights };
renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); update(dt); renderer.render(scene, camera); });
}
