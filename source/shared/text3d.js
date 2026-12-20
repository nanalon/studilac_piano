// Text that belongs to the place: extruded letters (titles) and engraved / etched lettering (labels, plaques, glass).
import * as THREE from 'three';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import serifJ from '../fonts/serif.json';
import serifItJ from '../fonts/serif_it.json';
import sansJ from '../fonts/sans.json';

export const FONTS = { serif: new Font(serifJ), serifIt: new Font(serifItJ), sans: new Font(sansJ) };

// extruded letters, standing proud of a surface. align: 'left' | 'center' | 'right'. Returns a mesh whose origin is on the baseline.
export function extruded(str, { font = 'serif', size = 0.2, depth = 0.02, mat, align = 'left', bevel = true, curve = 6 } = {}) {
  const g = new TextGeometry(str, { font: FONTS[font], size, depth, curveSegments: curve, bevelEnabled: bevel, bevelThickness: depth * 0.2, bevelSize: size * 0.006, bevelSegments: 2 });
  g.computeBoundingBox(); const bb = g.boundingBox, w = bb.max.x - bb.min.x;
  g.translate(align === 'center' ? -bb.min.x - w / 2 : align === 'right' ? -bb.max.x : -bb.min.x, 0, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = false; m.userData.width = w; return m;
}
export function textWidth(str, font = 'serif', size = 1) { const g = new TextGeometry(str, { font: FONTS[font], size, depth: 0.001, curveSegments: 2, bevelEnabled: false }); g.computeBoundingBox(); const w = g.boundingBox.max.x - g.boundingBox.min.x; g.dispose(); return w; }

// engraved into a surface: a decal plane whose letters are cut in (bump + a darker, slightly glossier floor of the groove).
// lines: [{ text, font (css), color? , y? }] laid out top-down in a canvas; w,h in metres.
export function engraved(lines, { w = 1, h = 0.2, px = 1024, base = '#f4f3f0', groove = null, depth = 1.6, align = 'left', etched = false, opacity = 1 } = {}) {
  const ph = Math.round(px * h / w), cv = document.createElement('canvas'); cv.width = px; cv.height = ph;
  const bm = document.createElement('canvas'); bm.width = px; bm.height = ph;
  const c = cv.getContext('2d'), b = bm.getContext('2d');
  if (etched) c.clearRect(0, 0, px, ph); else { c.fillStyle = base; c.fillRect(0, 0, px, ph); }
  b.fillStyle = '#ffffff'; b.fillRect(0, 0, px, ph);
  let y = 0;
  for (const L of lines) {
    const size = L.size * ph; y = L.y !== undefined ? L.y * ph : y + size * 1.25;
    c.font = L.font.replace('%', size + 'px'); b.font = c.font; c.textBaseline = 'alphabetic'; c.textAlign = b.textAlign = L.align || align;
    const x = (L.align || align) === 'center' ? px / 2 : (L.align || align) === 'right' ? px - (L.pad ?? 0.02) * px : (L.pad ?? 0.02) * px;
    if (L.spacing) { c.letterSpacing = b.letterSpacing = L.spacing + 'px'; } else { c.letterSpacing = b.letterSpacing = '0px'; }
    c.fillStyle = etched ? (L.color || 'rgba(255,255,255,0.72)') : (L.color || groove || shade(base, -0.16)); c.fillText(L.text, x, y);
    // the groove's lit lip (light from above) and its shadowed lip
    if (!etched && !L.color) { c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillText(L.text, x, y - Math.max(1, size * 0.03)); c.fillStyle = L.color || groove || shade(base, -0.12); c.fillText(L.text, x, y); }
    b.fillStyle = '#000'; b.fillText(L.text, x, y);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const bt = new THREE.CanvasTexture(bm); bt.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: t, bumpMap: bt, bumpScale: etched ? 0.6 : depth, roughness: etched ? 0.35 : 0.7, transparent: etched || opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: !etched });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = true; return m;
}
function shade(hex, k) { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + k))); return '#' + c.getHexString(); }
