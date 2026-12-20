import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HandLandmarker } from '@mediapipe/tasks-vision';
{
const $ = id => document.getElementById(id);
const FP = !!window.__FP || new URLSearchParams(location.search).has('vr');   // 'VR on the laptop'
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- renderer and scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.01, 60);
camera.position.set(-0.24, 1.42, 0.7);
camera.lookAt(-0.24, 1.36, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4060, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(1, 3, 2); scene.add(sun);
const backdrop = new THREE.Group();
backdrop.add(new THREE.Mesh(new THREE.SphereGeometry(25, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0b0e17, side: THREE.BackSide })));
backdrop.add(new THREE.GridHelper(24, 48, 0x2a3550, 0x161d30));
scene.add(backdrop);

/* ---------- the object ---------- */
let geo = new THREE.SphereGeometry(1, 128, 96);
geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
geo = mergeVertices(geo);
const N = geo.attributes.position.count;
const dir = new Float32Array(N * 3), th = new Float32Array(N);
const disp = new Float32Array(N * 3), col = new Float32Array(N * 3);
{
 const p = geo.attributes.position.array;
 for (let i = 0; i < N; i++) {
  const k = i * 3, l = Math.hypot(p[k], p[k + 1], p[k + 2]) || 1;
  dir[k] = p[k] / l; dir[k + 1] = p[k + 1] / l; dir[k + 2] = p[k + 2] / l;
  th[i] = Math.atan2(dir[k + 2], dir[k]);
 }
}
geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
const DEFAULTS = { petals: 5, depth: 0.18, twist: 0.4, edge: 1, height: 1.3 };
const P = { ...DEFAULTS };
const cA = new THREE.Color(0x2f6fd6), cB = new THREE.Color(0xa8e3ff);
function resetColors() {
 for (let i = 0; i < N; i++) { const t = (dir[i * 3 + 1] + 1) / 2; col[i * 3] = cA.r + (cB.r - cA.r) * t; col[i * 3 + 1] = cA.g + (cB.g - cA.g) * t; col[i * 3 + 2] = cA.b + (cB.b - cA.b) * t; }
 geo.attributes.color.needsUpdate = true;
}
const styles = [
 { name: 'Clay', mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }) },
 { name: 'Gloss', mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35 }) },
 { name: 'Glow', mat: new THREE.MeshBasicMaterial({ vertexColors: true }) },
 { name: 'Wire', mat: new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true }) }
];
let styleI = 0;
const mesh = new THREE.Mesh(geo, styles[0].mat);
const obj = new THREE.Group(); obj.add(mesh); scene.add(obj);
obj.position.set(0, 1.36, 0); obj.scale.setScalar(0.12);

let shapeChanged = true;
function shapeR(i) {
 if (P.petals <= 0) return 1;
 let c = Math.cos(P.petals * th[i] + P.twist * dir[i * 3 + 1] * Math.PI);
 c = Math.sign(c) * Math.pow(Math.abs(c), P.edge);
 return 1 + P.depth * c;
}
function rebuild() {
 const p = geo.attributes.position.array;
 for (let i = 0; i < N; i++) {
  const k = i * 3, r = shapeR(i);
  p[k] = dir[k] * r + disp[k]; p[k + 1] = dir[k + 1] * P.height + disp[k + 1]; p[k + 2] = dir[k + 2] * r + disp[k + 2];
 }
 geo.attributes.position.needsUpdate = true;
 geo.computeVertexNormals(); geo.computeBoundingSphere();
 shapeChanged = true;
}

/* ---------- parts ---------- */
const partDefs = {
 spike: { geo: new THREE.ConeGeometry(0.13, 0.5, 20).translate(0, 0.25, 0), mat: new THREE.MeshStandardMaterial({ color: 0xdfe6f0, metalness: 0.7, roughness: 0.28 }) },
 crystal: { geo: new THREE.OctahedronGeometry(0.17).scale(1, 1.9, 1).translate(0, 0.3, 0), mat: new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.78, emissive: 0x1d6a85, emissiveIntensity: 0.5 }) },
 ring: { geo: new THREE.TorusGeometry(0.17, 0.045, 12, 40).translate(0, 0.2, 0), mat: new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.9, roughness: 0.25 }) },
 petal: { geo: new THREE.SphereGeometry(0.2, 20, 14).scale(0.6, 1.5, 0.18).translate(0, 0.28, 0), mat: new THREE.MeshStandardMaterial({ color: 0xff8fb1, roughness: 0.6 }) }
};
const PART_TYPES = ['spike', 'crystal', 'ring', 'petal'];
let partType = 'spike';
const parts = [];
const UP = new THREE.Vector3(0, 1, 0);
function makePart(d) {
 const def = partDefs[d.type];
 const m = new THREE.Mesh(def.geo, def.mat);
 m.position.fromArray(d.p);
 m.quaternion.setFromUnitVectors(UP, new THREE.Vector3().fromArray(d.n).normalize());
 m.scale.setScalar(d.s);
 obj.add(m);
 const part = { type: d.type, p: d.p, n: d.n, s: d.s, mesh: m, lastSide: 0, lastT: 0, lastPoke: 0 };
 parts.push(part); return part;
}
function clearParts() { for (const pt of parts) obj.remove(pt.mesh); parts.length = 0; }
const serParts = () => parts.map(pt => ({ type: pt.type, p: pt.p, n: pt.n, s: pt.s }));

/* ---------- undo, redo, autosave ---------- */
const undoS = [], redoS = [];
const snap = () => ({ P: { ...P }, disp: disp.slice(), col: col.slice(), parts: serParts(), style: styleI });
function restore(s) {
 Object.assign(P, s.P); disp.set(s.disp); col.set(s.col); geo.attributes.color.needsUpdate = true;
 clearParts(); s.parts.forEach(makePart); setStyle(s.style); rebuild();
}
function pushUndo() { undoS.push(snap()); if (undoS.length > 30) undoS.shift(); redoS.length = 0; }
function undo() { if (!undoS.length) return; redoS.push(snap()); restore(undoS.pop()); save(); }
function redo() { if (!redoS.length) return; undoS.push(snap()); restore(redoS.pop()); save(); }
function newObject() { pushUndo(); Object.assign(P, DEFAULTS); disp.fill(0); resetColors(); clearParts(); rebuild(); save(); }
const b64 = a => { const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s, arr) => { const b = atob(s), u = new Uint8Array(arr.buffer); if (b.length !== u.length) throw 0; for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); };
const KEY = 'studilac-vr-v1';
function save() { try { localStorage.setItem(KEY, JSON.stringify({ n: N, P, disp: b64(disp), col: b64(col), parts: serParts(), style: styleI })); } catch (e) { } }
function load() {
 try {
  const d = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (!d || d.n !== N) return false;
  const dd = new Float32Array(N * 3), cc = new Float32Array(N * 3);
  unb64(d.disp, dd); unb64(d.col, cc);
  Object.assign(P, DEFAULTS, d.P); disp.set(dd); col.set(cc); geo.attributes.color.needsUpdate = true;
  (d.parts || []).forEach(p => partDefs[p.type] && makePart(p)); setStyle(d.style || 0);
  return true;
 } catch (e) { return false; }
}
function setStyle(i) { styleI = ((i % styles.length) + styles.length) % styles.length; mesh.material = styles[styleI].mat; }

/* ---------- sound ---------- */
let AC = null, master, revIn, drone, drone2, droneG, lp, voice, voiceG;
function initAudio() {
 if (AC) { AC.resume(); return; }
 AC = new (window.AudioContext || window.webkitAudioContext)();
 const comp = AC.createDynamicsCompressor();
 master = AC.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(AC.destination);
 const conv = AC.createConvolver(), len = AC.sampleRate * 2.4, ir = AC.createBuffer(2, len, AC.sampleRate);
 for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
 conv.buffer = ir; revIn = AC.createGain(); revIn.gain.value = 0.32; revIn.connect(conv); conv.connect(master);
 drone = AC.createOscillator(); drone2 = AC.createOscillator(); drone2.type = 'sine';
 const g2 = AC.createGain(); g2.gain.value = 0.25;
 lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.7;
 droneG = AC.createGain(); droneG.gain.value = 0;
 drone.connect(lp); drone2.connect(g2); g2.connect(lp); lp.connect(droneG); droneG.connect(master); droneG.connect(revIn);
 voice = AC.createOscillator(); voice.type = 'sine'; voiceG = AC.createGain(); voiceG.gain.value = 0;
 voice.connect(voiceG); voiceG.connect(master); voiceG.connect(revIn);
 drone.start(); drone2.start(); voice.start();
 updateWave();
}
let spiky = 0;
function updateWave() {
 if (!AC) return;
 const B = 64, sum = new Float32Array(B), cnt = new Float32Array(B), p = geo.attributes.position.array;
 for (let i = 0; i < N; i++) {
  if (Math.abs(dir[i * 3 + 1]) > 0.07) continue;
  const b = Math.floor(((th[i] + Math.PI) / (2 * Math.PI)) * B) % B;
  sum[b] += Math.hypot(p[i * 3], p[i * 3 + 2]); cnt[b]++;
 }
 const w = new Float32Array(B); let mean = 0, last = 1;
 for (let b = 0; b < B; b++) { w[b] = cnt[b] ? sum[b] / cnt[b] : last; last = w[b]; mean += w[b]; }
 mean /= B;
 const H = 24, re = new Float32Array(H + 1), im = new Float32Array(H + 1);
 let hi = 0, all = 0;
 for (let n = 1; n <= H; n++) {
  let r = 0, s = 0;
  for (let b = 0; b < B; b++) { const a = 2 * Math.PI * n * b / B, v = w[b] - mean; r += v * Math.cos(a); s += v * Math.sin(a); }
  re[n] = r / B; im[n] = s / B; const e = re[n] * re[n] + im[n] * im[n]; all += e; if (n > 3) hi += e;
 }
 let mx = 0; for (let n = 1; n <= H; n++) mx = Math.max(mx, Math.hypot(re[n], im[n]));
 const k = mx > 1e-6 ? 0.8 / mx : 0;
 for (let n = 1; n <= H; n++) { re[n] *= k; im[n] *= k; }
 im[1] += 1;
 drone.setPeriodicWave(AC.createPeriodicWave(re, im));
 spiky = all > 1e-8 ? hi / all : 0;
 const f = 82.4 * Math.pow(2, (1.3 - P.height) * 0.8), t = AC.currentTime;
 drone.frequency.setTargetAtTime(f, t, 0.08); drone2.frequency.setTargetAtTime(f * 2.004, t, 0.08);
 lp.frequency.setTargetAtTime(500 + 3200 * Math.min(1, spiky * 1.5 + parts.length * 0.03), t, 0.1);
}
const SCALE = [0, 3, 5, 7, 10];
function partFreq(pt) {
 const t = clamp((pt.p[1] / (P.height * 1.1) + 1) / 2, 0, 1), step = Math.round(t * 9);
 let f = 220 * Math.pow(2, (12 * Math.floor(step / 5) + SCALE[step % 5]) / 12);
 if (pt.s > 1.3) f /= 2; if (pt.s < 0.45) f *= 2; return f;
}
function pluck(type, f, vel = 1) {
 if (!AC) return;
 const t = AC.currentTime, g = AC.createGain(); g.connect(master); g.connect(revIn);
 const set = { crystal: [2.2, 0.2, 0.004], spike: [0.6, 0.15, 0.003], ring: [3, 0.18, 0.004], petal: [1.0, 0.2, 0.02], click: [0.07, 0.07, 0.002] }[type];
 const [dur, peak, att] = set;
 g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * vel, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
 const osc = (wave, fr, gain, dest = g) => { const o = AC.createOscillator(), gg = AC.createGain(); o.type = wave; o.frequency.value = fr; gg.gain.value = gain; o.connect(gg); gg.connect(dest); o.start(t); o.stop(t + dur + 0.05); };
 if (type === 'crystal') { osc('sine', f, 1); osc('sine', f * 2.76, 0.4); osc('sine', f * 5.4, 0.15); }
 else if (type === 'spike') { const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(4200, t); fl.frequency.exponentialRampToValueAtTime(380, t + dur); fl.connect(g); osc('sawtooth', f, 0.7, fl); }
 else if (type === 'ring') { osc('sine', f * 0.5, 1); osc('sine', f * 1.19, 0.45); osc('sine', f * 1.48, 0.55); osc('sine', f * 2.2, 0.25); }
 else if (type === 'petal') { osc('triangle', f, 1); osc('sine', f * 2, 0.2); }
 else osc('sine', f, 1);
}

/* ---------- labels and buttons (canvas textures) ---------- */
function canvasPlane(w, h, pxW = 256) {
 const cv = document.createElement('canvas'); cv.width = pxW; cv.height = Math.round(pxW * h / w);
 const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
 const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
 return { cv, ctx: cv.getContext('2d'), tex, mesh: m, w, h };
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawText(pl, text, opt = {}) {
 const { cv, ctx } = pl; ctx.clearRect(0, 0, cv.width, cv.height);
 rr(ctx, 2, 2, cv.width - 4, cv.height - 4, cv.height * 0.3);
 ctx.fillStyle = opt.bg || 'rgba(14,19,34,0.88)'; ctx.fill();
 ctx.lineWidth = 3; ctx.strokeStyle = opt.border || '#33415f'; ctx.stroke();
 ctx.fillStyle = opt.fg || '#eef1f8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
 let size = opt.size || cv.height * 0.42; ctx.font = `600 ${size}px system-ui, sans-serif`;
 while (ctx.measureText(text).width > cv.width * 0.9 && size > 10) { size -= 2; ctx.font = `600 ${size}px system-ui, sans-serif`; }
 ctx.fillText(text, cv.width / 2, cv.height / 2 + 1); pl.tex.needsUpdate = true;
}
const menu = new THREE.Group(); menu.visible = false; scene.add(menu);
{ const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.205, 0.122), new THREE.MeshBasicMaterial({ color: 0x0b0e17, transparent: true, opacity: 0.72, depthWrite: false })); bg.position.z = -0.003; menu.add(bg); }
const buttons = [];
let tool = 'sculpt', brush = 0.035;
const PAINTS = ['#ff5a5f', '#ffb347', '#ffe66d', '#6bff9e', '#5ad1ff', '#b48cff', '#ffffff', '#20242f'];
let paintColor = new THREE.Color(PAINTS[0]), paintI = 0;
const rows = { shape: new THREE.Group(), sculpt: new THREE.Group(), add: new THREE.Group(), paint: new THREE.Group() };
Object.values(rows).forEach(g => menu.add(g));
function mkBtn(id, label, x, y, w, h, parent = menu, swatch = null) {
 const pl = canvasPlane(w, h); pl.mesh.position.set(x, y, 0); parent.add(pl.mesh);
 const b = { id, label, pl, swatch, parent, hover: false, touching: false }; buttons.push(b); drawBtn(b); return b;
}
function isActive(b) {
 if (['shape', 'sculpt', 'add', 'paint'].includes(b.id)) return tool === b.id;
 if (b.id.startsWith('part:')) return partType === b.id.slice(5);
 if (b.id.startsWith('paint:')) return paintI === +b.id.slice(6);
 return false;
}
function drawBtn(b) {
 const a = isActive(b);
 if (b.swatch) {
  const { cv, ctx } = b.pl; ctx.clearRect(0, 0, cv.width, cv.height); rr(ctx, 6, 6, cv.width - 12, cv.height - 12, 18);
  ctx.fillStyle = b.swatch; ctx.fill(); ctx.lineWidth = a ? 14 : 4; ctx.strokeStyle = a ? '#ffffff' : (b.hover ? '#9aa6bf' : '#33415f'); ctx.stroke(); b.pl.tex.needsUpdate = true; return;
 }
 drawText(b.pl, b.label, a ? { bg: '#5ad1ff', fg: '#001018', border: '#5ad1ff' } : (b.hover ? { bg: '#26345a', border: '#5ad1ff' } : {}));
}
[['shape', 'Shape'], ['sculpt', 'Sculpt'], ['add', 'Add'], ['paint', 'Paint']].forEach(([id, l], i) => mkBtn(id, l, -0.072 + i * 0.048, 0.037, 0.044, 0.026));
PART_TYPES.forEach((t, i) => mkBtn('part:' + t, t[0].toUpperCase() + t.slice(1), -0.072 + i * 0.048, 0, 0.044, 0.026, rows.add));
PAINTS.forEach((c, i) => mkBtn('paint:' + i, '', -0.0805 + i * 0.023, 0, 0.02, 0.026, rows.paint, c));
mkBtn('brush-', 'Brush −', -0.072, 0, 0.044, 0.026, rows.sculpt); mkBtn('brush+', 'Brush +', 0.072, 0, 0.044, 0.026, rows.sculpt);
const brushLbl = canvasPlane(0.09, 0.022); brushLbl.mesh.position.set(0, 0, 0); rows.sculpt.add(brushLbl.mesh);
const shapeLbl = canvasPlane(0.19, 0.026, 512); rows.shape.add(shapeLbl.mesh);
drawText(shapeLbl, 'Pinch in the air: R petals · height · depth   L twist · edges', { size: 22 });
[['undo', 'Undo'], ['redo', 'Redo'], ['style', 'Style'], ['recenter', 'Recenter'], ['new', 'New']].forEach(([id, l], i) => mkBtn(id, l, -0.08 + i * 0.04, -0.037, 0.036, 0.026));
function refreshMenu() {
 for (const k in rows) rows[k].visible = k === tool;
 drawText(brushLbl, `Brush ${Math.round(brush * 100)} cm`, { bg: 'rgba(0,0,0,0)', border: 'rgba(0,0,0,0)', size: 24 });
 buttons.forEach(drawBtn);
 refreshDesk();
}
function press(id) {
 pluck('click', 1320);
 if (['shape', 'sculpt', 'add', 'paint'].includes(id)) tool = id;
 else if (id.startsWith('part:')) partType = id.slice(5);
 else if (id.startsWith('paint:')) { paintI = +id.slice(6); paintColor.set(PAINTS[paintI]); }
 else if (id === 'brush-') brush = clamp(brush - 0.01, 0.015, 0.08);
 else if (id === 'brush+') brush = clamp(brush + 0.01, 0.015, 0.08);
 else if (id === 'undo') undo(); else if (id === 'redo') redo();
 else if (id === 'style') { pushUndo(); setStyle(styleI + 1); save(); }
 else if (id === 'recenter') needRecenter = true;
 else if (id === 'new') newObject();
 refreshMenu();
}
const info = canvasPlane(0.2, 0.026, 512); scene.add(info.mesh); info.mesh.visible = false;
let infoText = '';

/* ---------- laptop toolbar: the same menu as the VR palm menu, as page buttons ---------- */
const desk = $('desk');
function deskBtn(id, label, swatch) {
 const b = document.createElement('button'); b.dataset.id = id; b.type = 'button';
 if (swatch) { b.className = 'sw'; b.style.background = swatch; b.title = 'paint colour'; } else b.textContent = label;
 b.addEventListener('click', () => { initAudio(); press(id); }); return b;
}
const deskRows = {};
if (desk) {
 const main = document.createElement('div'); main.className = 'row';
 [['shape', 'Shape'], ['sculpt', 'Sculpt'], ['add', 'Add'], ['paint', 'Paint']].forEach(([id, l]) => main.append(deskBtn(id, l)));
 const sep = document.createElement('span'); sep.className = 'sep'; main.append(sep);
 [['undo', 'Undo'], ['redo', 'Redo'], ['style', 'Style'], ['new', 'New']].forEach(([id, l]) => main.append(deskBtn(id, l)));
 const sub = document.createElement('div'); sub.className = 'row sub';
 deskRows.add = PART_TYPES.map(t => deskBtn('part:' + t, t[0].toUpperCase() + t.slice(1)));
 deskRows.paint = PAINTS.map((c, i) => deskBtn('paint:' + i, '', c));
 deskRows.sculpt = [deskBtn('brush-', 'Brush −'), Object.assign(document.createElement('span'), { className: 'lbl', id: 'brushTxt' }), deskBtn('brush+', 'Brush +')];
 deskRows.shape = [Object.assign(document.createElement('span'), { className: 'lbl', textContent: 'Drag: sideways = petals · up/down = height · towards = depth · Shift + drag: twist and edges' })];
 Object.values(deskRows).flat().forEach(b => sub.append(b));
 desk.append(main, sub);
}
function refreshDesk() {
 if (!desk) return;
 desk.querySelectorAll('button[data-id]').forEach(b => b.classList.toggle('on', isActive({ id: b.dataset.id })));
 for (const k in deskRows) deskRows[k].forEach(el => { el.style.display = k === tool ? '' : 'none'; });
 const bt = $('brushTxt'); if (bt) bt.textContent = `Brush ${Math.round(brush * 100)} cm`;
}

/* ---------- hands ---------- */
const JN = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) JN.push(f + '-metacarpal', f + '-phalanx-proximal', f + '-phalanx-intermediate', f + '-phalanx-distal', f + '-tip');
const jointGeo = new THREE.SphereGeometry(1, 10, 8);
const hands = [0, 1].map(i => {
 const h = renderer.xr.getHand(i); scene.add(h);
 const viz = new THREE.InstancedMesh(jointGeo, new THREE.MeshStandardMaterial({ color: 0xdfe8ff, roughness: 0.5, transparent: true, opacity: 0.85 }), JN.length);
 viz.frustumCulled = false; viz.visible = false; scene.add(viz);
 const cursor = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: 0x5ad1ff, transparent: true, opacity: 0.9, depthTest: false }));
 cursor.visible = false; cursor.renderOrder = 10; scene.add(cursor);
 const H = { h, viz, cursor, side: null, ok: false, tracked: false, pinch: false, wasPinch: false, fist: false, j: {}, q: new THREE.Quaternion(), pp: new THREE.Vector3(), pn: new THREE.Vector3(), pc: new THREE.Vector3(), act: null };
 for (const n of JN) H.j[n] = new THREE.Vector3();
 h.addEventListener('connected', e => { H.side = e.data.handedness; H.ok = !!e.data.hand; });
 h.addEventListener('disconnected', () => { H.ok = false; H.tracked = false; });
 return H;
});
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
function readHand(H) {
 const js = H.h.joints, w = js && js['wrist'];
 if (!H.ok || !w || !w.visible) { H.tracked = false; H.viz.visible = false; return; }
 H.tracked = true;
 JN.forEach((n, i) => {
  const j = js[n]; if (!j) return; j.getWorldPosition(H.j[n]);
  const r = (j.jointRadius || 0.008) * 0.9; _m.compose(H.j[n], _q.identity(), _s.set(r, r, r)); H.viz.setMatrixAt(i, _m);
 });
 H.viz.instanceMatrix.needsUpdate = true; H.viz.visible = true;
 w.getWorldQuaternion(H.q);
 const W = H.j['wrist'], it = H.j['index-finger-tip'].distanceTo(W), mt = H.j['middle-finger-tip'].distanceTo(W);
 const pd = H.j['thumb-tip'].distanceTo(H.j['index-finger-tip']);
 const pinchCand = it > 0.09 && (H.pinch ? pd < 0.035 : pd < 0.019);
 H.pinch = pinchCand;
 H.fist = !pinchCand && (H.fist ? (it < 0.11 && mt < 0.11) : (it < 0.095 && mt < 0.095));
 H.pp.addVectors(H.j['thumb-tip'], H.j['index-finger-tip']).multiplyScalar(0.5);
 _a.subVectors(H.j['index-finger-phalanx-proximal'], W); _b.subVectors(H.j['pinky-finger-phalanx-proximal'], W);
 H.pn.crossVectors(_a, _b).normalize(); if (H.side === 'left') H.pn.negate();
 H.pc.addVectors(W, H.j['middle-finger-phalanx-proximal']).multiplyScalar(0.5);
 H.viz.material.color.set(H.fist ? 0xffb347 : H.pinch ? 0x5ad1ff : 0xdfe8ff);
}

/* ---------- geometry queries ---------- */
const _v = new THREE.Vector3();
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
function paintAt(i) {
 const { idx, w } = around(i, brush);
 for (let n = 0; n < idx.length; n++) { const k = idx[n] * 3, a = w[n] * 0.35; col[k] += (paintColor.r - col[k]) * a; col[k + 1] += (paintColor.g - col[k + 1]) * a; col[k + 2] += (paintColor.b - col[k + 2]) * a; }
 geo.attributes.color.needsUpdate = true;
}

/* ---------- interaction state ---------- */
const head = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
let needRecenter = false, menuShowT = 0, menuHideT = 0, pokeCool = 0;
let grab = null, two = null;
const angVel = new THREE.Vector3(), dq = new THREE.Quaternion(), qPrev = new THREE.Quaternion();
function recenter() {
 obj.position.copy(head).addScaledVector(fwd, 0.45); obj.position.y = head.y - 0.12;
 angVel.set(0, 0, 0); needRecenter = false;
}
function startAction(H) {
 if (tool === 'shape') { pushUndo(); H.act = { kind: 'shape', start: H.pp.clone(), p0: { ...P } }; return; }
 const n = nearest(H.pp);
 if (n.distW > (tool === 'add' ? 0.05 : 0.04)) return;
 pushUndo();
 if (tool === 'sculpt') {
  const { idx, w } = around(n.i, brush), sd = new Float32Array(idx.length * 3);
  idx.forEach((j, m) => { sd[m * 3] = disp[j * 3]; sd[m * 3 + 1] = disp[j * 3 + 1]; sd[m * 3 + 2] = disp[j * 3 + 2]; });
  H.act = { kind: 'sculpt', start: n.local, idx, w, sd };
 } else if (tool === 'add') {
  const part = makePart({ type: partType, p: vpos(n.i).toArray(), n: vnorm(n.i).toArray(), s: 0.45 });
  H.act = { kind: 'add', part, start: H.pp.clone() };
 } else if (tool === 'paint') { H.act = { kind: 'paint' }; paintAt(n.i); }
}
function moveAction(H) {
 const a = H.act; if (!a) return;
 if (a.kind === 'shape') {
  const d = _a.subVectors(H.pp, a.start), dx = d.dot(right), dy = d.y, dz = -d.dot(fwd);
  const before = JSON.stringify(P);
  if (H.side === 'left') { P.twist = clamp(a.p0.twist + dx * 12, -4, 4); P.edge = clamp(a.p0.edge + dy * 8, 0.3, 2.5); }
  else { P.petals = clamp(Math.round(a.p0.petals + dx / 0.035), 0, 10); P.height = clamp(a.p0.height + dy * 5, 0.4, 2.4); P.depth = clamp(a.p0.depth + dz * 3, 0, 0.6); }
  if (JSON.stringify(P) !== before) rebuild();
 } else if (a.kind === 'sculpt') {
  const cur = obj.worldToLocal(H.pp.clone()), d = cur.sub(a.start); if (d.length() > 1.5) d.setLength(1.5);
  a.idx.forEach((j, m) => { const k = j * 3, f = a.w[m]; disp[k] = a.sd[m * 3] + d.x * f; disp[k + 1] = a.sd[m * 3 + 1] + d.y * f; disp[k + 2] = a.sd[m * 3 + 2] + d.z * f; });
  rebuild();
 } else if (a.kind === 'add') {
  const s = clamp(0.35 + 2.2 * H.pp.distanceTo(a.start) / obj.scale.x, 0.2, 3); a.part.mesh.scale.setScalar(s); a.part.s = s;
 } else if (a.kind === 'paint') { const n = nearest(H.pp); if (n.distW < 0.04) paintAt(n.i); }
}
function endAction(H) {
 if (!H.act) return;
 if (H.act.kind === 'add') pluck(H.act.part.type, partFreq(H.act.part));
 H.act = null; save();
}

/* ---------- the mouse as a hand (laptop) ---------- */
// left button on the object = pinch with the current tool; left button elsewhere = turn the object (let go while moving: it spins);
// in Shape, any drag shapes it (Shift = the left hand: twist and edges); wheel = size; a click on a part rings it
const mouseH = { side: 'right', pp: new THREE.Vector3(), act: null, pinch: false, cursor: hands[1].cursor };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane();
let mouseMode = null, lastMove = null, mouseInside = false;
const setNdc = e => ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
function hitObject() { ray.setFromCamera(ndc, camera); return ray.intersectObject(obj, true)[0] || null; }
function mouseOnPlane() { ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, new THREE.Vector3()); }

/* ---------- per-frame update ---------- */
const clock = new THREE.Clock();
let waveT = 0, now = 0;
function update(dt) {
 now += dt;
 if (renderer.xr.isPresenting) { const xrCam = renderer.xr.getCamera(); xrCam.getWorldPosition(head); xrCam.getWorldDirection(fwd); }
 else { camera.getWorldPosition(head); camera.getWorldDirection(fwd); }
 fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
 right.crossVectors(fwd, UP).normalize();
 if (needRecenter) { if (renderer.xr.isPresenting) recenter(); else { obj.position.set(0, 1.36, 0); angVel.set(0, 0, 0); needRecenter = false; } }
 hands.forEach(readHand);
 const tr = hands.filter(h => h.tracked);
 const L = tr.find(h => h.side === 'left'), R = tr.find(h => h.side === 'right');

 // menu: left palm turned towards the face
 const want = L && !L.fist && !L.pinch && L.pn.dot(_a.subVectors(head, L.pc).normalize()) > 0.55;
 if (want) { menuShowT += dt; menuHideT = 0; } else { menuHideT += dt; menuShowT = 0; }
 if (!menu.visible && menuShowT > 0.2) { menu.visible = true; refreshMenu(); menu.position.copy(L.pc).addScaledVector(L.pn, 0.05).add(_b.set(0, 0.11, 0)); }
 if (menu.visible && menuHideT > 0.4 && !fpMenu) menu.visible = false;
 if (menu.visible && L) {
  _b.copy(L.pc).addScaledVector(L.pn, 0.05); _b.y += 0.11; menu.position.lerp(_b, 0.35); menu.lookAt(head);
  pokeCool -= dt;
  const tip = R && R.j['index-finger-tip'];
  for (const b of buttons) {
   if (!b.parent.visible && b.parent !== menu) { if (b.hover) { b.hover = false; drawBtn(b); } continue; }
   let touch = false, hov = false;
   if (tip) { b.pl.mesh.worldToLocal(_a.copy(tip)); const inside = Math.abs(_a.x) < b.pl.w / 2 + 0.004 && Math.abs(_a.y) < b.pl.h / 2 + 0.004; hov = inside && _a.z < 0.04 && _a.z > -0.03; touch = inside && _a.z < 0.012 && _a.z > -0.03; }
   if (hov !== b.hover) { b.hover = hov; drawBtn(b); }
   if (touch && !b.touching && pokeCool <= 0) { pokeCool = 0.35; press(b.id); }
   b.touching = touch;
  }
 }

 // grabbing: fists
 const fists = tr.filter(h => h.fist);
 if (fists.length === 2) {
  grab = null;
  const d = fists[0].pc.distanceTo(fists[1].pc);
  if (!two) two = { d0: d, s0: obj.scale.x }; else obj.scale.setScalar(clamp(two.s0 * d / Math.max(0.02, two.d0), 0.04, 0.6));
  angVel.set(0, 0, 0);
 } else {
  two = null;
  if (fists.length === 1) {
   const H = fists[0];
   if (!grab || grab.H !== H) {
    grab = { H, q0inv: H.q.clone().invert(), objQ0: obj.quaternion.clone(), objP0: obj.position.clone(), handP0: H.pc.clone(), near: H.pc.distanceTo(obj.position) < 0.28 };
    qPrev.copy(H.q); angVel.set(0, 0, 0);
   }
   dq.multiplyQuaternions(H.q, grab.q0inv);
   obj.quaternion.multiplyQuaternions(dq, grab.objQ0);
   if (grab.near) obj.position.copy(H.pc).add(_a.copy(grab.objP0).sub(grab.handP0).applyQuaternion(dq));
   const qd = _q.multiplyQuaternions(H.q, qPrev.clone().invert());
   if (qd.w < 0) { qd.x = -qd.x; qd.y = -qd.y; qd.z = -qd.z; qd.w = -qd.w; }
   const ang = 2 * Math.acos(clamp(qd.w, -1, 1)), sn = Math.sqrt(Math.max(1e-9, 1 - qd.w * qd.w));
   if (dt > 0) angVel.lerp(_b.set(qd.x / sn, qd.y / sn, qd.z / sn).multiplyScalar(ang / dt), 0.35);
   qPrev.copy(H.q);
  } else if (grab) { grab = null; if (angVel.length() < 0.6) angVel.set(0, 0, 0); }
 }
 if (!grab && !two && mouseMode !== 'turn' && angVel.lengthSq() > 0) {
  const sp = angVel.length(); obj.quaternion.premultiply(dq.setFromAxisAngle(_a.copy(angVel).divideScalar(sp), sp * dt));
  angVel.multiplyScalar(Math.exp(-0.45 * dt)); if (angVel.length() < 0.25) angVel.set(0, 0, 0);
 }

 // tools and cursors
 let voiceH = null;
 for (const H of hands) {
  const active = H.tracked && !H.fist && !menu.visible;
  if (active && H.pinch && !H.wasPinch) startAction(H);
  if (active && H.pinch) moveAction(H);
  if (H.act && (!active || !H.pinch)) endAction(H);
  H.wasPinch = H.tracked && H.pinch;
  if (H.act && H.act.kind !== 'add') voiceH = H;
  if (renderer.xr.isPresenting) H.cursor.visible = false;
  if (active && tool !== 'shape') {
   const n = nearest(H.pp);
   if (n.distW < 0.06) {
    H.cursor.visible = true; H.cursor.position.copy(vpos(n.i)).applyMatrix4(obj.matrixWorld);
    H.cursor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vnorm(n.i).transformDirection(obj.matrixWorld));
    H.cursor.scale.setScalar(tool === 'add' ? 0.01 : brush);
    H.cursor.material.color.set(H.pinch ? 0xffffff : tool === 'paint' ? paintColor : 0x5ad1ff);
   }
  }
 }
 if (!renderer.xr.isPresenting) {
  // the mouse cursor ring on the surface
  const c = mouseH.cursor; c.visible = false;
  if (mouseInside && tool !== 'shape' && mouseMode !== 'turn') {
   const h = mouseMode === 'tool' ? null : hitObject();
   const at = mouseMode === 'tool' ? mouseH.pp : h && h.object === mesh ? h.point : null;
   if (at) { const n = nearest(at); if (n.distW < 0.06) { c.visible = true; c.position.copy(vpos(n.i)).applyMatrix4(obj.matrixWorld); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vnorm(n.i).transformDirection(obj.matrixWorld)); c.scale.setScalar(tool === 'add' ? 0.01 : brush); c.material.color.set(mouseMode === 'tool' ? 0xffffff : tool === 'paint' ? paintColor : 0x5ad1ff); } }
  }
  if (mouseH.act && mouseH.act.kind !== 'add') voiceH = mouseH;
 }

 // music box and touch-to-ring
 const toH = _b.subVectors(head, obj.position); toH.y = 0;
 for (const pt of parts) {
  const wp = pt.mesh.getWorldPosition(new THREE.Vector3()), rel = wp.clone().sub(obj.position); rel.y = 0;
  const side = Math.sign(toH.x * rel.z - toH.z * rel.x), front = rel.dot(toH) > 0;
  if (front && pt.lastSide && side && side !== pt.lastSide && now - pt.lastT > 0.12) { pt.lastT = now; pluck(pt.type, partFreq(pt), 0.8); }
  if (side) pt.lastSide = side;
  for (const H of tr) {
   if (H.fist || H.pinch) continue;
   if (H.j['index-finger-tip'].distanceTo(wp) < 0.02 + 0.25 * pt.s * obj.scale.x && now - pt.lastPoke > 0.7) { pt.lastPoke = now; pluck(pt.type, partFreq(pt)); }
  }
 }

 // sound
 if (AC) {
  const t = AC.currentTime;
  if (shapeChanged && now - waveT > 0.18) { waveT = now; shapeChanged = false; updateWave(); }
  droneG.gain.setTargetAtTime(tr.length || mouseInside ? 0.09 : 0.035, t, 0.3);
  if (voiceH) { voice.frequency.setTargetAtTime(clamp(196 * Math.pow(2, (voiceH.pp.y - obj.position.y) / 0.12), 90, 1300), t, 0.05); voiceG.gain.setTargetAtTime(0.045, t, 0.05); }
  else voiceG.gain.setTargetAtTime(0, t, 0.08);
 }

 // floating label
 const txt = tool === 'shape' ? `Shape · ${P.petals} petals · height ${P.height.toFixed(1)} · twist ${P.twist.toFixed(1)}`
  : tool === 'sculpt' ? `Sculpt · brush ${Math.round(brush * 100)} cm` : tool === 'add' ? `Add · ${partType}` : 'Paint';
 if (txt !== infoText) { infoText = txt; drawText(info, txt, { size: 30 }); const st = $('deskInfo'); if (st) st.textContent = txt; }
 info.mesh.visible = renderer.xr.isPresenting || (FP && $('ui').hidden);
 info.mesh.position.copy(obj.position); info.mesh.position.y += obj.scale.x * P.height + 0.07; info.mesh.lookAt(head);
}

/* ---------- laptop: play with the mouse ---------- */
const cv = renderer.domElement;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerenter', () => { mouseInside = true; });
cv.addEventListener('pointerleave', () => { mouseInside = false; });
function ptrDown(shift, button = 0) {
 const h = hitObject();
 if (h && h.object !== mesh) { const pt = parts.find(p => p.mesh === h.object); if (pt) pluck(pt.type, partFreq(pt)); }
 if (button === 0 && (tool === 'shape' || (h && h.object === mesh))) {
  const at = h && h.object === mesh ? h.point : obj.position.clone();
  plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), at);
  mouseH.side = tool === 'shape' && shift ? 'left' : 'right';
  const onPlane = mouseOnPlane(); mouseH.pp.copy(h && h.object === mesh ? at : onPlane || at); mouseH.pinch = true; mouseMode = 'tool'; startAction(mouseH);
  if (!mouseH.act) mouseMode = 'turn';
 } else mouseMode = 'turn';
 lastMove = { x: ndc.x, y: ndc.y, t: performance.now(), vx: 0, vy: 0 };
 if (mouseMode === 'turn') angVel.set(0, 0, 0);
}
function ptrMove() {
 if (mouseMode === 'tool') { const p = mouseOnPlane(); if (p) { mouseH.pp.copy(p); moveAction(mouseH); } }
 else if (mouseMode === 'turn' && lastMove) {
  const dx = (ndc.x - lastMove.x) * innerWidth / 2, dy = -(ndc.y - lastMove.y) * innerHeight / 2, t = performance.now(), dt = Math.max(1, t - lastMove.t) / 1000;
  obj.quaternion.premultiply(dq.setFromAxisAngle(UP, dx * 0.01)); obj.quaternion.premultiply(dq.setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * 0.01));
  lastMove = { x: ndc.x, y: ndc.y, t, vx: dx * 0.01 / dt, vy: dy * 0.01 / dt };
 }
}
const mouseUp = () => {
 if (mouseMode === 'tool') { endAction(mouseH); mouseH.pinch = false; }
 else if (mouseMode === 'turn' && lastMove && performance.now() - lastMove.t < 80) {
  // let go while moving: it keeps spinning, and its parts ring as they pass the front
  angVel.set(lastMove.vy, lastMove.vx, 0); if (angVel.length() > 12) angVel.setLength(12); if (angVel.length() < 0.6) angVel.set(0, 0, 0);
 }
 mouseMode = null; lastMove = null;
};
cv.addEventListener('pointerdown', e => {
 if (renderer.xr.isPresenting || camOn || FP) return;
 initAudio(); setNdc(e); mouseInside = true;
 try { cv.setPointerCapture(e.pointerId); } catch (_) { }
 ptrDown(e.shiftKey, e.button);
});
cv.addEventListener('pointermove', e => { if (renderer.xr.isPresenting || camOn || FP) return; setNdc(e); ptrMove(); });
const mouseUpEv = () => { if (!camOn && !FP) mouseUp(); };
addEventListener('pointerup', mouseUpEv); addEventListener('pointercancel', mouseUpEv);
addEventListener('wheel', e => { if (!renderer.xr.isPresenting && !FP) obj.scale.setScalar(clamp(obj.scale.x * Math.exp(-e.deltaY * 0.001), 0.05, 0.3)); }, { passive: true });
addEventListener('keydown', e => {
 if (renderer.xr.isPresenting || e.target.tagName === 'INPUT') return;
 const k = e.key.toLowerCase();
 if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); press(e.shiftKey ? 'redo' : 'undo'); return; }
 const map = { '1': 'shape', '2': 'sculpt', '3': 'add', '4': 'paint' }; if (map[k]) { initAudio(); press(map[k]); }
});
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });


/* ---------- laptop: your real hands through the webcam (same engine as HandSynth) ----------
   pinch (thumb + index) = use the tool where your pinch points; fist = hold and turn it, open while moving = it spins;
   Shape: pinch and move, left hand = twist and edges. */
let camOn = false, camLm = null, video = null, camCv = null, camCtx = null, camState = { pinch: false, fist: false, side: 'right' };
const MP_FILES = { mpjs: 'mp/vision_wasm_internal.js', mpwasm: 'mp/vision_wasm_internal.wasm', mpmodel: 'mp/hand_landmarker.task' };
const hasEmb = id => !!document.getElementById(id);
const b2u = (id, type) => { if (!hasEmb(id)) return type ? MP_FILES[id] : null; const s = atob(document.getElementById(id).textContent.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return type ? URL.createObjectURL(new Blob([u], { type })) : u; };
async function startCamera() {
 const st = $('camStatus'); st.textContent = 'starting the camera…';
 try {
  video = document.createElement('video'); video.playsInline = true; video.muted = true;
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
  await video.play();
 } catch (e) { st.textContent = 'the camera was blocked: allow it in the address bar, then press Camera again'; return; }
 st.textContent = 'loading hand tracking…';
 try {
  const fileset = { wasmLoaderPath: b2u('mpjs', 'text/javascript'), wasmBinaryPath: b2u('mpwasm', 'application/wasm') };
  const mdl = hasEmb('mpmodel') ? { modelAssetBuffer: b2u('mpmodel') } : { modelAssetPath: MP_FILES.mpmodel };
  camLm = await HandLandmarker.createFromOptions(fileset, { baseOptions: { ...mdl, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.55, minTrackingConfidence: 0.5 });
 } catch (e) {
  try { const fileset = { wasmLoaderPath: b2u('mpjs', 'text/javascript'), wasmBinaryPath: b2u('mpwasm', 'application/wasm') }; const mdl2 = hasEmb('mpmodel') ? { modelAssetBuffer: b2u('mpmodel') } : { modelAssetPath: MP_FILES.mpmodel }; camLm = await HandLandmarker.createFromOptions(fileset, { baseOptions: { ...mdl2, delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 }); }
  catch (e2) { st.textContent = 'hand tracking could not start (' + (e2.message || e2) + ')'; return; }
 }
 camCv = $('camView'); camCtx = camCv.getContext('2d'); camCv.hidden = false;
 $('deskTips').innerHTML = 'pinch on it: use the tool<br>fist: turn it · open while moving: it spins<br>Shape: pinch and move'; camOn = true; mouseInside = true; st.textContent = 'show your hand · pinch on the object to use the tool · fist to turn it';
 $('camBtn').classList.add('on'); $('camBtn').textContent = 'Camera on';
}
function stopCamera() {
 camOn = false; if (video && video.srcObject) video.srcObject.getTracks().forEach(t => t.stop()); video = null;
 if (camCv) camCv.hidden = true; $('deskTips').innerHTML = 'drag on it: use the tool<br>drag beside it: turn · let go moving: it spins<br>scroll: size · click a part: it rings'; if (mouseMode) mouseUp(); $('camStatus').textContent = ''; $('camBtn').classList.remove('on'); $('camBtn').textContent = 'Camera';
}
let lastVT = -1;
function camFrame() {
 if (!camOn || !video || video.readyState < 2 || !camLm) return;
 const t = performance.now(); if (video.currentTime === lastVT) return; lastVT = video.currentTime;
 const res = camLm.detectForVideo(video, t);
 // little mirror view with the skeleton
 const w = camCv.width, h = camCv.height; camCtx.save(); camCtx.translate(w, 0); camCtx.scale(-1, 1); camCtx.drawImage(video, 0, 0, w, h); camCtx.restore();
 camCtx.fillStyle = 'rgba(11,14,23,.35)'; camCtx.fillRect(0, 0, w, h);
 const hands2 = (res.landmarks || []).map((lm, k) => ({ lm, side: ((res.handednesses || res.handedness || [])[k] || [{}])[0].categoryName === 'Left' ? 'right' : 'left' }));
 for (const hd of hands2) { camCtx.fillStyle = '#5ad1ff'; for (const p of hd.lm) { camCtx.beginPath(); camCtx.arc((1 - p.x) * w, p.y * h, 2.2, 0, 7); camCtx.fill(); } }
 if (!hands2.length) { if (mouseMode) mouseUp(); camState.pinch = camState.fist = false; mouseH.cursor.visible = false; return; }
 // the hand doing something keeps control; otherwise the right hand leads
 const hd = hands2.find(x => x.side === camState.side) || hands2.find(x => x.side === 'right') || hands2[0];
 const L = hd.lm, d = (a, b) => Math.hypot(L[a].x - L[b].x, L[a].y - L[b].y, (L[a].z - L[b].z) * 0.5), size = d(0, 9) || 0.1;
 const pinchD = d(4, 8) / size, curl = (d(8, 0) + d(12, 0) + d(16, 0)) / (3 * size);
 const pinch = camState.pinch ? pinchD < 0.42 : pinchD < 0.28;
 const fist = !pinch && (camState.fist ? curl < 1.25 : curl < 1.05);
 const px = (L[4].x + L[8].x) / 2, py = (L[4].y + L[8].y) / 2, fx = L[9].x, fy = L[9].y;
 const sx = pinch ? px : fist ? fx : px, sy = pinch ? py : fist ? fy : py;
 // map the middle 80% of the camera image to the whole screen, mirrored like a mirror
 ndc.set(clamp(((1 - sx) - 0.5) / 0.4, -1, 1), clamp(-(sy - 0.5) / 0.4, -1, 1));
 camCtx.strokeStyle = pinch ? '#ffffff' : fist ? '#ffb347' : '#5ad1ff'; camCtx.lineWidth = 3; camCtx.beginPath(); camCtx.arc((1 - sx) * w, sy * h, 9, 0, 7); camCtx.stroke();
 const wasActive = !!mouseMode;
 if ((pinch || fist) && !wasActive) { camState.side = hd.side; initAudio(); ptrDown(hd.side === 'left', fist ? 2 : 0); if (fist) mouseMode = 'turn'; }
 else if ((pinch || fist) && wasActive) ptrMove();
 else if (!pinch && !fist && wasActive) mouseUp();
 camState.pinch = pinch; camState.fist = fist;
 $('pointer').style.transform = `translate(${(ndc.x + 1) / 2 * innerWidth - 11}px, ${(1 - ndc.y) / 2 * innerHeight - 11}px)`;
 $('pointer').className = pinch ? 'pinch' : fist ? 'fist' : '';
}


/* ---------- VR on the laptop: mouse = head, left hold = pinch where you look, right hold = fist (turn it), Q = palm menu, WASD = walk ---------- */
let fpYaw = 0, fpPitch = 0, fpMenu = false, fpFist = false;
const fpKeys = new Set();
const fpLocked = () => document.pointerLockElement === renderer.domElement;
function fpStart() {
 camera.position.set(0, 1.5, 0.55); camera.lookAt(0, 1.36, 0); const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); fpYaw = e.y; fpPitch = e.x;
 obj.position.set(0, 1.36, 0); renderer.domElement.requestPointerLock();
}
function fpUpdate(dt) {
 camera.quaternion.setFromEuler(new THREE.Euler(fpPitch, fpYaw, 0, 'YXZ'));
 const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize(); const r = new THREE.Vector3().crossVectors(f, UP);
 const sp = (fpKeys.has('shift') ? 2.2 : 1.1) * dt, mv = new THREE.Vector3();
 if (fpKeys.has('w')) mv.add(f); if (fpKeys.has('s')) mv.sub(f); if (fpKeys.has('d')) mv.add(r); if (fpKeys.has('a')) mv.sub(r);
 if (mv.lengthSq()) camera.position.addScaledVector(mv.normalize(), sp);
 if (fpKeys.has(' ')) camera.position.y += sp; if (fpKeys.has('c')) camera.position.y = Math.max(0.4, camera.position.y - sp);
 ndc.set(0, 0); mouseInside = true;
 if (mouseMode === 'tool') ptrMove();
 // the palm menu floats in front of you while Q is held; aim at a button and click
 if (fpMenu) {
  const head = camera.position.clone(), dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  if (!menu.visible) { menu.visible = true; refreshMenu(); menu.position.copy(head).addScaledVector(dir, 0.32).addScaledVector(up, -0.06).addScaledVector(side, -0.04); menu.lookAt(head); }
  ray.setFromCamera(ndc, camera);
  for (const b of buttons) { const vis = b.parent === menu || b.parent.visible; const hov = vis && ray.intersectObject(b.pl.mesh, false).length > 0; if (hov !== b.hover) { b.hover = hov; drawBtn(b); } }
 } else if (menu.visible) menu.visible = false;
}
if (FP) {
 const cvs = renderer.domElement;
 cvs.addEventListener('mousedown', e => {
  if (!fpLocked()) { cvs.requestPointerLock(); return; }
  initAudio(); ndc.set(0, 0);
  if (fpMenu && e.button === 0) { const b = buttons.find(b => b.hover); if (b) press(b.id); return; }
  if (e.button === 2) { fpFist = true; mouseMode = 'turn'; angVel.set(0, 0, 0); lastMove = { x: 0, y: 0, t: performance.now(), vx: 0, vy: 0 }; return; }
  if (e.button === 0) ptrDown(fpKeys.has('shift'), 0);
 });
 addEventListener('mouseup', e => {
  if (e.button === 2 && fpFist) { fpFist = false; if (lastMove && performance.now() - lastMove.t < 90) { angVel.set(lastMove.vy, lastMove.vx, 0); if (angVel.length() > 10) angVel.setLength(10); if (angVel.length() < 0.6) angVel.set(0, 0, 0); } mouseMode = null; lastMove = null; return; }
  if (e.button === 0 && mouseMode === 'tool') mouseUp();
 });
 addEventListener('mousemove', e => {
  if (!fpLocked()) return;
  if (fpFist) {   // a fist turns the object; the head stays still
   const t = performance.now(), dt = Math.max(1, t - lastMove.t) / 1000;
   obj.quaternion.premultiply(dq.setFromAxisAngle(UP, e.movementX * 0.01)); obj.quaternion.premultiply(dq.setFromAxisAngle(new THREE.Vector3(1, 0, 0), e.movementY * 0.01));
   lastMove = { x: 0, y: 0, t, vx: e.movementX * 0.01 / dt, vy: e.movementY * 0.01 / dt }; return;
  }
  fpYaw -= e.movementX * 0.0022; fpPitch = clamp(fpPitch - e.movementY * 0.0022, -1.45, 1.45);
 });
 addEventListener('keydown', e => { const k = e.key.toLowerCase(); fpKeys.add(k); if (k === 'q') fpMenu = true; if (k === ' ') e.preventDefault(); });
 addEventListener('keyup', e => { const k = e.key.toLowerCase(); fpKeys.delete(k); if (k === 'q') fpMenu = false; });
 addEventListener('wheel', e => { if (fpLocked()) obj.scale.setScalar(clamp(obj.scale.x * Math.exp(-e.deltaY * 0.001), 0.05, 0.3)); }, { passive: true });
}

/* ---------- sessions ---------- */
async function start(mode) {
 initAudio();
 try {
  const s = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
  backdrop.visible = mode === 'immersive-vr';
  await renderer.xr.setSession(s);
  $('ui').hidden = true; desk.hidden = true; $('deskTop').hidden = true; $('deskTips').hidden = true; needRecenter = true; mouseH.cursor.visible = false;
  s.addEventListener('end', () => { $('ui').hidden = false; backdrop.visible = true; menu.visible = false; save(); });
 } catch (e) { $('status').textContent = 'Could not start: ' + (e && e.message ? e.message : e); }
}
$('startAR').addEventListener('click', () => start('immersive-ar'));
$('startVR').addEventListener('click', () => start('immersive-vr'));
const showDesk = on => { desk.hidden = !on; $('deskTop').hidden = !on; $('deskTips').hidden = !on; if (!on && camOn) stopCamera(); };
const deskCam = on => { const x = on ? 0 : -0.24; camera.position.set(x, 1.42, on ? 0.78 : 0.7); camera.lookAt(x, on ? 1.33 : 1.36, 0); };
$('startDesk').addEventListener('click', () => { initAudio(); $('ui').hidden = true; if (FP) { $('fpHud').hidden = false; fpStart(); return; } showDesk(true); deskCam(true); refreshDesk(); });
$('help').addEventListener('click', () => { $('ui').hidden = false; showDesk(false); deskCam(false); });
$('camBtn').addEventListener('click', () => { initAudio(); camOn ? stopCamera() : startCamera(); });
(async () => {
 let ar = false, vr = false;
 if (navigator.xr) { try { ar = await navigator.xr.isSessionSupported('immersive-ar'); } catch (e) { } try { vr = await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) { } }
 $('startAR').hidden = !ar; $('startVR').hidden = !vr;
 if (vr && !ar) $('startVR').classList.add('primary');
 if (ar || vr) $('startDesk').classList.remove('primary');
 $('status').textContent = ar || vr ? 'Headset ready. Press start, then lift your hands.' : 'On this computer: play with the mouse. In a Meta Quest 3, open the same link to play with your hands.';
})();

if (!load()) resetColors();
rebuild(); refreshMenu();
window.STUDILAC = { fpTest: { set yaw(v) { fpYaw = v; }, set pitch(v) { fpPitch = v; }, keys: fpKeys, get menu() { return fpMenu; }, set menu(v) { fpMenu = v; } }, ptrDown, startCamera, camFrame, get camOn() { return camOn; }, update, press, obj, mesh, parts, P, camera, renderer, startAction, moveAction, endAction, mouseH };
renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (FP && !renderer.xr.isPresenting && $('ui').hidden) fpUpdate(dt);
 if (camOn && !renderer.xr.isPresenting) camFrame(); $('pointer').hidden = !camOn || renderer.xr.isPresenting; update(dt); renderer.render(scene, camera); });
}
