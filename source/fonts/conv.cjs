const opentype = require('opentype.js'), fs = require('fs');
const [,, src, out, rev] = process.argv; const REV = rev === 'rev';
const font = opentype.loadSync(src), scale = 1000 / font.unitsPerEm, R = (v) => Math.round(v * scale);
const chars = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~·—–’‘“”éèàçüöğışÉ°→';
const glyphs = {};
for (const ch of chars) {
  const g = font.charToGlyph(ch); if (!g) continue;
  const p = g.getPath(0, 0, font.unitsPerEm); let o = '';
  // split into contours, then (for PostScript outlines) reverse every contour so three.js sees TrueType winding
  const contours = []; let cur = null;
  for (const c of g.path.commands) { if (c.type === 'M') { cur = { start: [c.x, c.y], segs: [] }; contours.push(cur); } else if (c.type === 'Z') { } else cur.segs.push(c); }
  for (const ct of contours) {
    if (!REV) { o += `m ${R(ct.start[0])} ${R(ct.start[1])} `; for (const c of ct.segs) { if (c.type === 'L') o += `l ${R(c.x)} ${R(c.y)} `; else if (c.type === 'Q') o += `q ${R(c.x)} ${R(c.y)} ${R(c.x1)} ${R(c.y1)} `; else if (c.type === 'C') o += `b ${R(c.x)} ${R(c.y)} ${R(c.x1)} ${R(c.y1)} ${R(c.x2)} ${R(c.y2)} `; } continue; }
    const pts = [ct.start, ...ct.segs.map((c) => [c.x, c.y])];
    let n = pts.length - 1; o += `m ${R(pts[n][0])} ${R(pts[n][1])} `;
    for (let k = ct.segs.length - 1; k >= 0; k--) { const c = ct.segs[k], to = pts[k];
      if (c.type === 'L') o += `l ${R(to[0])} ${R(to[1])} `; else if (c.type === 'Q') o += `q ${R(to[0])} ${R(to[1])} ${R(c.x1)} ${R(c.y1)} `; else if (c.type === 'C') o += `b ${R(to[0])} ${R(to[1])} ${R(c.x2)} ${R(c.y2)} ${R(c.x1)} ${R(c.y1)} `; }
  }
  glyphs[ch] = { ha: R(g.advanceWidth), x_min: R(g.xMin || 0), x_max: R(g.xMax || 0), o };
}
const bb = font.tables.head;
fs.writeFileSync(out, JSON.stringify({ glyphs, familyName: font.names.fontFamily.en, ascender: R(font.ascender), descender: R(font.descender), underlinePosition: R(font.tables.post.underlinePosition), underlineThickness: R(font.tables.post.underlineThickness), boundingBox: { yMin: R(bb.yMin), xMin: R(bb.xMin), yMax: R(bb.yMax), xMax: R(bb.xMax) }, resolution: 1000, original_font_information: { format: 0 } }));
console.log(out, fs.statSync(out).size);
