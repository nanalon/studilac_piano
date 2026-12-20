// A small WebXR kit for Quest 3: tracked hands (or controllers) as the same kind of "hand",
// pinch, poke, fist, and walking: you walk for real, and to go further you pinch in the air, point at the floor
// and let go (a teleport). Offline: hands are drawn as small joints, no models are downloaded.
import * as THREE from 'three';

const JN = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) JN.push(f + '-metacarpal', f + '-phalanx-proximal', f + '-phalanx-intermediate', f + '-phalanx-distal', f + '-tip');

export function makeXR({ renderer, scene, camera, rig, floorY = 0, bounds = null, blocked = () => false, claim = () => false, onPinch = () => { }, onMove = () => { }, onRelease = () => { }, jointColor = 0xf2e9e4 }) {
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
  const head = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const jointGeo = new THREE.SphereGeometry(1, 10, 8);
  const hands = [0, 1].map((i) => {
    const h = renderer.xr.getHand(i); rig.add(h);
    const ctl = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i); rig.add(ctl); rig.add(grip);
    const viz = new THREE.InstancedMesh(jointGeo, new THREE.MeshStandardMaterial({ color: jointColor, roughness: 0.5, transparent: true, opacity: 0.9 }), JN.length);
    viz.frustumCulled = false; viz.visible = false; scene.add(viz);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.12, 12).rotateX(Math.PI / 2).translate(0, 0, 0.03), new THREE.MeshStandardMaterial({ color: 0x333336, roughness: 0.5 })); stick.visible = false; grip.add(stick);
    const H = { i, h, ctl, grip, viz, stick, side: null, isHand: false, ok: false, tracked: false, pinch: false, wasPinch: false, fist: false, select: false,
      j: {}, pp: new THREE.Vector3(), tip: new THREE.Vector3(), wrist: new THREE.Vector3(), q: new THREE.Quaternion(), pn: new THREE.Vector3(), pc: new THREE.Vector3(), rayO: new THREE.Vector3(), rayD: new THREE.Vector3(), mode: null };
    for (const n of JN) H.j[n] = new THREE.Vector3();
    const conn = (e) => { H.side = e.data.handedness; H.isHand = !!e.data.hand; H.ok = true; };
    h.addEventListener('connected', conn); ctl.addEventListener('connected', conn);
    const disc = () => { H.ok = false; H.tracked = false; }; h.addEventListener('disconnected', disc); ctl.addEventListener('disconnected', disc);
    ctl.addEventListener('selectstart', () => { H.select = true; }); ctl.addEventListener('selectend', () => { H.select = false; });
    return H;
  });
  // the teleport pointer
  const tpLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  tpLine.visible = false; tpLine.frustumCulled = false; scene.add(tpLine);
  const tpRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
  tpRing.visible = false; tpRing.renderOrder = 20; scene.add(tpRing);
  const tpOK = new THREE.Color(0xffffff), tpNO = new THREE.Color(0xff6a6a);
  function read(H) {
    H.tracked = false; H.viz.visible = false; H.stick.visible = false;
    if (!H.ok) return;
    if (H.isHand) {
      const js = H.h.joints, w = js && js['wrist']; if (!w || !w.visible) return;
      H.tracked = true;
      JN.forEach((n, k) => { const jt = js[n]; if (!jt) return; jt.getWorldPosition(H.j[n]); const r = (jt.jointRadius || 0.008) * 0.95; _m.compose(H.j[n], _q.identity(), _s.set(r, r, r)); H.viz.setMatrixAt(k, _m); });
      H.viz.instanceMatrix.needsUpdate = true; H.viz.visible = true; w.getWorldQuaternion(H.q);
      const W = H.j['wrist'], it = H.j['index-finger-tip'].distanceTo(W), mt = H.j['middle-finger-tip'].distanceTo(W), pd = H.j['thumb-tip'].distanceTo(H.j['index-finger-tip']);
      const pinch = it > 0.08 && (H.pinch ? pd < 0.035 : pd < 0.02);
      H.pinch = pinch; H.fist = !pinch && (H.fist ? (it < 0.11 && mt < 0.11) : (it < 0.095 && mt < 0.095));
      H.pp.addVectors(H.j['thumb-tip'], H.j['index-finger-tip']).multiplyScalar(0.5); H.tip.copy(H.j['index-finger-tip']); H.wrist.copy(W);
      _a.subVectors(H.j['index-finger-phalanx-proximal'], W); _b.subVectors(H.j['pinky-finger-phalanx-proximal'], W);
      H.pn.crossVectors(_a, _b).normalize(); if (H.side === 'left') H.pn.negate();
      H.pc.addVectors(W, H.j['middle-finger-phalanx-proximal']).multiplyScalar(0.5);
      // pointing ray: from the shoulder through the pinch (how Quest points with hands)
      H.rayO.copy(head).add(_a.set(H.side === 'left' ? -0.17 : 0.17, -0.18, 0).applyQuaternion(camQ())); H.rayD.subVectors(H.pp, H.rayO).normalize();
    } else {
      H.tracked = true; H.stick.visible = true;
      H.ctl.getWorldPosition(H.rayO); H.ctl.getWorldQuaternion(H.q); H.rayD.set(0, 0, -1).applyQuaternion(H.q);
      H.pp.copy(H.rayO).addScaledVector(H.rayD, 0.06); H.tip.copy(H.pp); H.wrist.copy(H.rayO); H.pc.copy(H.rayO);
      H.pinch = H.select; H.fist = false; H.pn.set(0, 1, 0).applyQuaternion(H.q);
    }
  }
  const xrCam = () => renderer.xr.getCamera();
  const camQ = () => xrCam().getWorldQuaternion(_q.clone());
  let session = null;
  function update(dt) {
    if (!renderer.xr.isPresenting) return;
    xrCam().getWorldPosition(head);
    let aiming = null;
    for (const H of hands) {
      read(H);
      const start = H.tracked && H.pinch && !H.wasPinch, end = H.mode && (!H.tracked || !H.pinch);
      if (start) { H.mode = claim(H) ? 'app' : 'teleport'; if (H.mode === 'app') onPinch(H); }
      if (H.mode === 'app' && H.tracked && H.pinch) onMove(H);
      if (H.mode === 'teleport' && H.tracked && H.pinch) aiming = H;
      if (end) {
        if (H.mode === 'app') onRelease(H);
        else if (H.mode === 'teleport' && H.tpTarget) jump(H.tpTarget);
        H.mode = null; H.tpTarget = null;
      }
      H.wasPinch = H.tracked && H.pinch;
    }
    tpLine.visible = tpRing.visible = false;
    if (aiming) {
      const H = aiming, d = H.rayD;
      if (d.y < -0.05) {
        const t = (floorY - H.rayO.y) / d.y, p = H.rayO.clone().addScaledVector(d, t);
        let ok = t < 12;
        if (bounds) { p.x = Math.max(bounds.x0, Math.min(bounds.x1, p.x)); p.z = Math.max(bounds.z0, Math.min(bounds.z1, p.z)); }
        if (blocked(p)) ok = false;
        tpRing.position.copy(p).setY(floorY + 0.01); tpRing.visible = true; tpRing.material.color.copy(ok ? tpOK : tpNO);
        const pos = tpLine.geometry.attributes.position; pos.setXYZ(0, H.pp.x, H.pp.y, H.pp.z); pos.setXYZ(1, p.x, p.y, p.z); pos.needsUpdate = true; tpLine.visible = true; tpLine.material.color.copy(ok ? tpOK : tpNO);
        H.tpTarget = ok ? p : null;
      } else H.tpTarget = null;
    }
  }
  function jump(p) {   // move the rig so that your head ends up above p
    const off = _a.copy(head).sub(rig.position); off.y = 0;
    rig.position.x = p.x - off.x; rig.position.z = p.z - off.z;
  }
  async function enter(opts = {}) {
    if (!navigator.xr) return false;
    session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
    renderer.xr.setFramebufferScaleFactor(opts.scale || 0.9);
    await renderer.xr.setSession(session);
    try { renderer.xr.setFoveation(1); } catch (e) { }
    session.addEventListener('end', () => { session = null; for (const H of hands) { H.viz.visible = false; H.mode = null; } tpLine.visible = tpRing.visible = false; opts.onEnd && opts.onEnd(); });
    return true;
  }
  async function supported() { try { return !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) { return false; } }
  return { hands, update, enter, supported, head, jump, get on() { return renderer.xr.isPresenting; } };
}

// a canvas panel floating in the world (for VR captions and buttons)
export function panel(w, h, px = 512) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.renderOrder = 15; return { cv, ctx: cv.getContext('2d'), tex: t, mesh: m, w, h };
}
// is a fingertip touching a flat mesh (plane geometry w×h, facing +z)? returns uv or null
const _l = new THREE.Vector3();
export function touchUV(mesh, w, h, tip, depth = 0.015) {
  mesh.worldToLocal(_l.copy(tip)); const sx = mesh.scale.x || 1;
  if (_l.z > depth / sx || _l.z < -0.03 / sx) return null;
  if (Math.abs(_l.x) > w / 2 || Math.abs(_l.y) > h / 2) return null;
  return new THREE.Vector2(_l.x / w + 0.5, _l.y / h + 0.5);
}
