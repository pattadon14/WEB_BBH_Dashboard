/* ฉาก 3 มิติของ 3D Monitor (pages/opd_monitor.php) — WebGL / three.js r170
 *
 * ตำแหน่งคน เส้นทาง ตัวเลข เงื่อนไข มาจาก opd_monitor.js ทั้งหมด (E) — ไฟล์นี้มีแค่กล้องกับการวาด
 * สี หุ่น หอพระ โคมไฟ ป้าย = window.OPD_SKIN (opd_monitor_skin.js ต้องโหลดก่อน)
 * มองไกล: แท่งสีสูงตามความหนาแน่น · ซูมเข้า: โต๊ะ → เก้าอี้ → หุ่น ค่อย ๆ โผล่ แท่งสีจางหาย
 * พิกัด: ผัง (x, y, สูง z) → three (X = x, Y = z, Z = y)
 */
window.OPD_SCENE = function (E) {
  'use strict';
  var T3 = window.THREE, $ = function (id) { return document.getElementById(id); };
  var CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var K = window.OPD_SKIN || {}, FONT = K.font || 'Anuphan', INK = K.ink || '#0f3d33';
  var LEVEL = K.level || { low: '#2fa36b', mid: '#f2a31b', full: '#e0443e' };
  Object.keys(LEVEL).forEach(function (k) { E.DENS[k].c = LEVEL[k]; });
  var APPT = '#e23d86', WALK = '#0c8f86';

  var gl = new T3.WebGLRenderer({ canvas: $('scene'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T3.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;   // เงาของนิ่ง ๆ: วาดใหม่เฉพาะตอนแสงหรือผนังเปลี่ยน
  var scene = new T3.Scene(), camera = new T3.PerspectiveCamera(K.fov || 24, 1, 1, 3000);
  var sun = new T3.DirectionalLight('#fff', 2), sky = new T3.HemisphereLight('#fff', '#b9c8c2', 1.8);
  var MID = { x: 97, y: 137 };   // กลางฐานหุ่นจำลอง
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.2; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 700 });
  sun.target.position.set(MID.x, 0, MID.y);
  scene.add(sun, sun.target, sky);

  // ------------------------------------------------------------------ กล้อง
  var rig = { x: MID.x, y: MID.y, k: 7, az: Math.PI / 4, pol: 0.86 }, HOME = K.home || { az: 80 * Math.PI / 180, pol: 0.82 }, tween = null, intro = !CALM;
  var TAN = Math.tan((K.fov || 24) / 2 * Math.PI / 180), VP = new T3.Matrix4(), VPi = new T3.Matrix4(), v3 = new T3.Vector3(), off = { x: 0, y: 0, set: false };
  function free() {   // พื้นที่ว่างที่ไม่โดนแผงทับ (พิกเซล)
    var hidden = document.body.classList.contains('ui-off'), mob = E.narrow();
    var box = function (s) { var e = document.querySelector(s); return e ? e.getBoundingClientRect() : { width: 0, height: 0, bottom: 0 }; };
    if (K.free) return K.free(box, mob, hidden);
    return mob ? { l: 0, r: 0, t: hidden ? 60 : box('.kpis').bottom, b: box('.player').height + 12 } : { l: hidden ? 0 : box('.rail').width, r: 60, t: hidden ? 10 : 70, b: box('.player').height + (hidden ? 6 : 58) };
  }
  var pad = null, padAt = 0;
  function aim(snap) {
    var now = performance.now();
    if (!pad || snap || now - padAt > 300) { pad = free(); padAt = now; }
    var ox = (pad.r - pad.l) / 2, oy = (pad.b - pad.t) / 2, f = snap || !off.set || CALM ? 1 : 0.12;
    off.x += (ox - off.x) * f; off.y += (oy - off.y) * f; off.set = true;
    var W = E.W || innerWidth, H = E.H || innerHeight, dist = H / (2 * rig.k * TAN), s = Math.sin(rig.pol);
    camera.aspect = W / H; camera.near = Math.max(1, dist * 0.25); camera.far = dist * 3 + 400;
    camera.setViewOffset(W, H, off.x, off.y, W, H);
    camera.position.set(rig.x + dist * s * Math.cos(rig.az), dist * Math.cos(rig.pol), rig.y + dist * s * Math.sin(rig.az));
    camera.lookAt(rig.x, 0, rig.y);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); VPi.copy(VP).invert();
  }
  function P(x, y, z) {
    v3.set(x, z || 0, y).applyMatrix4(VP);
    return [(v3.x + 1) / 2 * E.W, (1 - v3.y) / 2 * E.H];
  }
  function ground(px, py) {   // จุดบนพื้นใต้พิกเซล
    var a = new T3.Vector3(px / E.W * 2 - 1, 1 - py / E.H * 2, -1).applyMatrix4(VPi), b = new T3.Vector3(px / E.W * 2 - 1, 1 - py / E.H * 2, 1).applyMatrix4(VPi);
    var t = a.y / (a.y - b.y);
    return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
  }
  function clampRig() { rig.x = Math.max(5, Math.min(190, rig.x)); rig.y = Math.max(20, Math.min(250, rig.y)); }
  function pan(dx, dy) {
    tween = null;
    var c = [E.W / 2, E.H / 2], a = ground(c[0], c[1]), b = ground(c[0] - dx, c[1] - dy);
    rig.x += b[0] - a[0]; rig.y += b[1] - a[1]; clampRig(); aim();
  }
  // เอนจินเดิมเลื่อนผังด้วย cam.ox += dx และอ่านระดับซูมจาก cam.k (พิกเซลต่อเมตร)
  Object.defineProperties(E.cam, {
    k: { get: function () { return rig.k; }, set: function (v) { rig.k = v; } },
    ox: { get: function () { return 0; }, set: function (d) { if (d) pan(d, 0); } },
    oy: { get: function () { return 0; }, set: function (d) { if (d) pan(0, d); } }
  });
  function zoomAt(f, px, py) {
    tween = null;
    var a = ground(px, py);
    rig.k = Math.max(1.6, Math.min(70, rig.k * f)); aim();
    var b = ground(px, py);
    rig.x += a[0] - b[0]; rig.y += a[1] - b[1]; clampRig(); aim();
  }
  function go(to, ms) {
    E.stopZoom();
    if (CALM) { Object.assign(rig, to); tween = null; aim(true); return; }
    tween = { from: Object.assign({}, rig), to: to, t0: performance.now(), ms: ms || 700 };
  }
  function runTween() {
    if (!tween) return;
    var t = Math.min(1, (performance.now() - tween.t0) / tween.ms), e = 1 - Math.pow(1 - t, 4);
    Object.keys(tween.to).forEach(function (k) {
      var a = tween.from[k], b = tween.to[k];
      rig[k] = k === 'k' ? a * Math.pow(b / a, e) : a + (b - a) * e;   // ซูมแบบทวีคูณ ความเร็วสม่ำเสมอตา
    });
    if (t >= 1) tween = null;
  }
  function frameAll() {   // ค่ากล้องที่เห็นทุกอาคารพอดีพื้นที่ว่าง
    var keep = Object.assign({}, rig), pts = [];
    Object.keys(E.BLD).forEach(function (id) { var r = E.BLD[id].r; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c) { pts.push([r[0] + r[2] * c[0], r[1] + r[3] * c[1]]); }); });
    pts.push([E.GATE.x, E.GATE.y0], [E.GATE.x, E.GATE.y1]);
    Object.assign(rig, { x: 105, y: 150, k: 6, az: HOME.az, pol: HOME.pol });
    for (var i = 0; i < 6; i++) {
      aim(true);
      var q = pts.map(function (p) { return P(p[0], p[1], 1); }), xs = q.map(function (p) { return p[0]; }), ys = q.map(function (p) { return p[1]; });
      var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
      var g0 = ground((x0 + x1) / 2, (y0 + y1) / 2);
      rig.x = g0[0]; rig.y = g0[1];
      rig.k *= Math.min((E.W - pad.l - pad.r - 40) / (x1 - x0), (E.H - pad.t - pad.b - 70) / (y1 - y0));
    }
    var out = Object.assign({}, rig);
    Object.assign(rig, keep);
    return out;
  }
  function fit() {
    var to = frameAll();
    if (intro && E.areas.length) {   // เปิดหน้าครั้งแรก: กล้องยกตัวขึ้นจากมุมต่ำครั้งเดียว
      intro = false;
      Object.assign(rig, to, { az: to.az - 0.75, pol: 1.2, k: to.k * 1.5 }); aim(true); go(to, 2200);
    } else { Object.assign(rig, to); tween = null; aim(true); }
  }
  function focusXY(x, y, k) { go({ x: x, y: y, k: Math.max(rig.k, k || (E.narrow() ? 15 : 24)) }, 800); }
  function followCam(dt) {
    var s = E.state, p = s.track && s.follow && performance.now() > s.followAt && E.people.get(s.track);
    if (!p || !p.vis || tween) return;
    var f = Math.min(1, dt * 4);
    rig.x += (p.x - rig.x) * f; rig.y += (p.y - rig.y) * f;
  }
  function turn(d) { var q = Math.PI / 4, to = Math.round(((tween && tween.to.az !== undefined ? tween.to.az : rig.az) + d) / q) * q; go({ az: to }, 600); }
  function topView() {
    var on = $('zTop').getAttribute('aria-pressed') !== 'true';
    go({ pol: on ? 0.02 : HOME.pol }, 700); $('zTop').setAttribute('aria-pressed', on);
  }
  $('zLeft').onclick = function () { turn(Math.PI / 4); };
  $('zRight').onclick = function () { turn(-Math.PI / 4); };
  $('zTop').onclick = topView;
  $('zFit').onclick = function () { $('zTop').setAttribute('aria-pressed', 'false'); E.state.follow = false; var to = frameAll(); aim(true); go(to, 900); };
  document.addEventListener('keydown', function (e) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || $('modal').open) return;
    var k = e.code;
    if (k === 'KeyQ') turn(Math.PI / 4); else if (k === 'KeyE') turn(-Math.PI / 4); else if (k === 'KeyT') topView();
  });
  // หมุนกล้อง: คลิกขวาลาก หรือ Shift + ลาก — ดักก่อนเอนจินเดิมที่ใช้ลากเลื่อนผัง
  var orbit = null, press = null;
  addEventListener('pointerdown', function (e) {
    if (e.target !== E.map) return;
    press = [e.clientX, e.clientY];
    if (e.button !== 2 && !e.shiftKey) return;
    e.stopPropagation(); tween = null; orbit = [e.clientX, e.clientY]; E.map.setPointerCapture(e.pointerId);
  }, true);
  addEventListener('pointermove', function (e) {
    if (!orbit) return;
    e.stopPropagation();
    rig.az += (e.clientX - orbit[0]) * 0.006; rig.pol = Math.max(0.02, Math.min(1.32, rig.pol - (e.clientY - orbit[1]) * 0.005));
    orbit = [e.clientX, e.clientY]; $('zTop').setAttribute('aria-pressed', rig.pol < 0.1);
  }, true);
  ['pointerup', 'pointercancel'].forEach(function (n) { addEventListener(n, function (e) { if (orbit) { e.stopPropagation(); orbit = null; press = null; } }, true); });
  E.map.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  // กดบนพื้นจุดบริการ (ไม่โดนคนหรือป้าย) = เปิดรายชื่อของจุดนั้น
  function areaAt(px, py) {
    var g = ground(px, py), a = E.areas.find(function (q) { return g[0] > q.x && g[0] < q.x + q.w && g[1] > q.y && g[1] < q.y + q.d; });
    return a && a.L.room ? E.areas.find(function (q) { return q.id === a.L.wait; }) || a : a;
  }
  // มองไกล (มือถือเปิดมาระดับนี้): แตะป้ายอาคารหรือตัวอาคาร = ซูมให้อาคารนั้นเต็มจอ
  var bldTags = [];
  function zoomBuilding(px, py) {
    var g = ground(px, py), far = function (b) { return Math.abs(b.y + b.h / 2 - py); };
    var t = bldTags.filter(function (b) { return px > b.x - 6 && px < b.x + b.w + 6 && far(b) < b.h / 2 + 12; }).sort(function (a, b) { return far(a) - far(b); })[0];   // ป้ายติดกัน เอาอันใกล้นิ้วที่สุด
    var id = t ? t.id : Object.keys(E.BLD).find(function (i) { var r = E.BLD[i].r; return g[0] > r[0] && g[0] < r[0] + r[2] && g[1] > r[1] && g[1] < r[1] + r[3]; });
    if (!id) return;
    var r = E.BLD[id].r;
    go({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, k: Math.max(K.lod + 0.4, Math.min(14, (E.W - pad.l - pad.r - 16) / ((r[2] + r[3]) * 0.72))) }, 800);
  }
  E.map.addEventListener('click', function (e) {
    if (!press || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 6 || E.tapArea) return;
    if (rig.k < K.lod) { zoomBuilding(e.clientX, e.clientY); return; }
    if (E.pick(e.clientX, e.clientY) || rig.k < 6) return;
    var a = areaAt(e.clientX, e.clientY);
    if (a) E.areaPopup(a);
  });

  // ------------------------------------------------------------------ รูปทรงพื้นฐาน
  var UNIT = new T3.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5), col = {}, root = null, mats = [];
  function C(hex) { return col[hex] || (col[hex] = new T3.Color((K.paint && K.paint[hex]) || hex)); }
  function boxes(list, mat, cast) {   // กล่อง [x, y, z, กว้าง x, กว้าง y, สูง, สี] ทั้งหมดในการวาดครั้งเดียว
    var m = new T3.InstancedMesh(UNIT, mat, list.length), o = new T3.Matrix4();
    list.forEach(function (b, i) { o.makeScale(b[3], b[5], b[4]).setPosition(b[0], b[2], b[1]); m.setMatrixAt(i, o); m.setColorAt(i, C(b[6])); });
    m.castShadow = cast !== false; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }
  function lam(o) { return new T3.MeshLambertMaterial(o || {}); }
  function shape(pts) { return new T3.Shape(pts.map(function (p) { return new T3.Vector2(p[0], -p[1]); })); }
  function flat(pts, y, color) {
    var m = new T3.Mesh(new T3.ShapeGeometry(shape(pts)).rotateX(-Math.PI / 2), lam({ color: C(color) }));
    m.position.y = y; m.receiveShadow = true; return m;
  }
  function solid(pts, y, h, color) {
    var m = new T3.Mesh(new T3.ExtrudeGeometry(shape(pts), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), lam({ color: C(color) }));
    m.position.y = y; m.castShadow = m.receiveShadow = true; return m;
  }
  function rounded(x, y, w, d, r) {
    var out = [];
    [[x + w - r, y + r, -90], [x + w - r, y + d - r, 0], [x + r, y + d - r, 90], [x + r, y + r, 180]].forEach(function (c) {
      for (var i = 0; i <= 8; i++) { var a = (c[2] + i * 11.25) * Math.PI / 180; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
    });
    return out;
  }
  function merge(parts) {   // [[geometry, สีหรือ null]] → ชิ้นเดียว
    var pos = [], nor = [], cs = [];
    parts.forEach(function (q) {
      var g = q[0].index ? q[0].toNonIndexed() : q[0], c = C(q[1] || '#ffffff');
      pos.push.apply(pos, g.attributes.position.array); nor.push.apply(nor, g.attributes.normal.array);
      for (var i = 0; i < g.attributes.position.count; i++) cs.push(c.r, c.g, c.b);
    });
    var out = new T3.BufferGeometry();
    out.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T3.Float32BufferAttribute(cs, 3));
    return out;
  }
  // ตัวหนังสือสามมิติ: พิมพ์ลงผืนผ้าใบแล้วแปะเป็นแผ่น · hgt = ความสูงแผ่น (เมตร)
  function textPlane(txt, hgt, color, weight, lit) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), f = (weight || 600) + ' 96px ' + FONT + ', sans-serif';
    x.font = f; c.width = Math.ceil(x.measureText(txt).width) + 16; c.height = 150;
    x.font = f; x.fillStyle = color; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(txt, c.width / 2, 82);
    var t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8;
    var o = { map: t, transparent: true, depthWrite: false };
    return new T3.Mesh(new T3.PlaneGeometry(hgt * c.width / c.height, hgt), lit ? new T3.MeshBasicMaterial(o) : lam(o));
  }
  function onFloor(m, x, y, z) { names.push(m); m.rotation.x = -Math.PI / 2; m.position.set(x, z || 0.02, y); m.receiveShadow = true; return m; }
  var FACE = { 'x+': Math.PI / 2, 'x-': -Math.PI / 2, 'y+': 0, 'y-': Math.PI };

  // ------------------------------------------------------------------ สร้างฉาก (ครั้งเดียวต่อการโหลดวัน)
  var chairMesh = null, outer = [], tiles = [], inside = {}, chairMat, screen = null, staff = [], names = [];   // names = ชื่ออาคารบนฐาน (กลางวันเข้ม กลางคืนสว่าง)
  // พื้นดินเจาะช่องตามแนวถนน + ขอบฟุตบาทรอบแนวถนนและเกาะกลางวงเวียน
  function sunkRoad(RZ) {
    var v = E.ROADS[0], h = E.ROADS[1], vx = v[0] + v[2], hy = h[1] + h[3], q = E.RING, cx = [Math.min.apply(0, q.map(function (p) { return p[0]; })), Math.max.apply(0, q.map(function (p) { return p[0]; }))];
    var mid = (cx[0] + cx[1]) / 2, low = q.filter(function (p) { return p[1] > hy; }), r = low.filter(function (p) { return p[0] > mid; }).sort(function (a, b) { return a[1] - b[1] || b[0] - a[0]; }), l = low.filter(function (p) { return p[0] <= mid; }).sort(function (a, b) { return b[1] - a[1] || b[0] - a[0]; });
    var cut = function (p, s) { var ry = (Math.max.apply(0, q.map(function (e) { return e[1]; })) - h[1]) / 2, dy = h[1] + ry - hy; return [(s > 0 ? cx[1] - ry : cx[0] + ry) + s * Math.sqrt(ry * ry - dy * dy), hy]; };   // จุดที่วงเวียนพบขอบถนน
    var hole = [[h[0], h[1]], [v[0], h[1]], [v[0], v[1]], [vx, v[1]], [vx, v[1] + v[3]], [v[0], v[1] + v[3]], [v[0], hy], cut(0, 1)].concat(r, l, [cut(0, -1), [h[0], hy]]);
    var sh = shape(rounded(2, 8, 192, 252, 12)); sh.holes.push(new T3.Path(hole.map(function (p) { return new T3.Vector2(p[0], -p[1]); })));
    var land = new T3.Mesh(new T3.ExtrudeGeometry(sh, { depth: RZ, bevelEnabled: false }).rotateX(-Math.PI / 2), lam({ color: C('#d2e2d5') })); land.position.y = -0.1 - RZ; land.castShadow = land.receiveShadow = true;
    root.add(land, solid(E.ISLAND, -0.1 - RZ, RZ + 0.03, '#bcd6bb'));
    var segs = [], ring = function (p, skip) { p.forEach(function (a, i) { var b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 0.05 && !(skip && skip(a, b))) segs.push([a, b, L]); }); };
    ring(hole, function (a, b) { return (a[0] === h[0] && b[0] === h[0]) || (a[1] === b[1] && (a[1] === v[1] || a[1] === v[1] + v[3])); }); ring(E.ISLAND);   // ปลายถนนไม่มีขอบ
    var m = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), lam({ color: K.kerb || '#ffffff' }), segs.length), o = new T3.Object3D();
    segs.forEach(function (s, i) { o.position.set((s[0][0] + s[1][0]) / 2, -0.1 - RZ + (RZ + 0.075) / 2, (s[0][1] + s[1][1]) / 2); o.rotation.y = -Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]); o.scale.set(s[2] + 0.12, RZ + 0.075, 0.34); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m);
  }
  // แสงนุ่มรูปวงกลม (แสงไฟบนพื้น / แสงฟุ้งรอบป้าย)
  function glowMat(rgb, a) {
    var c = document.createElement('canvas'), x; c.width = c.height = 128; x = c.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(0.45, 'rgba(' + rgb + ',' + a * 0.38 + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(c), transparent: true, depthWrite: false, blending: T3.AdditiveBlending, opacity: 0 });
  }
  var nights = [];   // ฟังก์ชันปรับแสงของชิ้นที่ติดไฟกลางคืน (dark 0–1)
  function night(fn) { nights.push(fn); }
  var KIT = { boxes: boxes, lam: lam, merge: merge, textPlane: textPlane, onFloor: onFloor, glowMat: glowMat, night: night };
  function build() {
    E.buildStatics0();   // ได้ผนังหลังเจาะประตู (E.walls) ที่ใช้คำนวณทางเดิน — วาดจากชุดเดียวกัน จึงไม่มีใครเดินทะลุผนังที่เห็น
    if (root) { scene.remove(root); root.traverse(function (o) { if (o.geometry && o.geometry !== UNIT) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
    root = new T3.Group(); scene.add(root); outer = []; tiles = []; inside = {}; staff = []; names = []; nights = [];
    var out = [], furn = false, add = function (id, b) { if (furn) id += '|f'; (inside[id] = inside[id] || { list: [] }).list.push(b); };

    // ฐานหุ่นจำลอง ถนน ทางเท้า
    var ROAD = '#9fb0b3', RZ = K.road || 0;   // RZ = ถนนต่ำกว่าทางเท้ากี่เมตร (0 = ระดับเดียวกัน)
    root.add(solid(rounded(2, 8, 192, 252, 12), -3.6, 3.5 - RZ, '#d2e2d5'), solid(rounded(2.6, 8.6, 190.8, 250.8, 11.5), -4.4, 0.8, '#8fa79b'));
    E.ROADS.forEach(function (r) { out.push([r[0], r[1], -0.1 - RZ, r[2], r[3], 0.03, ROAD]); });
    root.add(flat(E.RING, -0.06 - RZ, ROAD));
    if (RZ) sunkRoad(RZ); else root.add(flat(E.ISLAND, -0.05, '#bcd6bb'));
    E.LANES.forEach(function (ln) {
      for (var i = 1, carry = 0; i < ln.length; i++) {
        var a = ln[i - 1], b = ln[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (var s = carry; s < L; s += 3.2) {
          var e = Math.min(L, s + 1.6), q = lam({ color: '#f3f7f6' }), m = new T3.Mesh(UNIT, q);
          m.scale.set(e - s, 0.02, 0.18); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
          m.position.set(a[0] + (b[0] - a[0]) * s / L, -0.05 - RZ, a[1] + (b[1] - a[1]) * s / L); root.add(m);
        }
        carry = 0;
      }
    });
    E.WALKS.forEach(function (w) { out.push([w[0], w[1], -0.1, w[2], w[3], 0.07, '#e9eeeb']); });

    // อาคาร: พื้น ทางเดิน จุดบริการ
    Object.keys(E.BLD).forEach(function (id) { var r = E.BLD[id].r; add(id, [r[0] - 0.3, r[1] - 0.3, -0.3, r[2] + 0.6, r[3] + 0.6, 0.3, '#dbe4e1']); });
    var bldOf = function (x, y) { return Object.keys(E.BLD).find(function (id) { var r = E.BLD[id].r; return x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]; }) || 'OPD'; };
    var frame = function (id, x, y, w, d, t, z, c) {
      add(id, [x, y, z, w, t, 0.012, c]); add(id, [x, y + d - t, z, w, t, 0.012, c]); add(id, [x, y, z, t, d, 0.012, c]); add(id, [x + w - t, y, z, t, d, 0.012, c]);
    };
    E.AISLES.forEach(function (r) { add(bldOf(r[0] + r[2] / 2, r[1] + r[3] / 2), [r[0], r[1], 0, r[2], r[3], 0.015, '#f7f4ec']); });
    E.DECOR.forEach(function (o) { add(o.b, [o.r[0], o.r[1], 0, o.r[2], o.r[3], 0.02, '#eef3f3']); });
    E.areas.forEach(function (a) {
      add(a.L.b, [a.x, a.y, 0, a.w, a.d, 0.03, a.L.room ? '#dfe9ee' : '#f1f5f3']);
      if (!a.L.room) frame(a.L.b, a.x, a.y, a.w, a.d, K.line || 0.07, 0.03, '#b7c7c3');
      // แผ่นสีความหนาแน่น + กล่องความหนาแน่น (สีไม่ขึ้นกับแสงกลางวัน/กลางคืน)
      if (a.L.room || (a.nowait && !K.far)) return;
      var g = new T3.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5), mk = function (geo) { return new T3.Mesh(geo, new T3.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); };
      var t = { a: a, floor: mk(g), box: mk(UNIT), lid: mk(g), h: 0, c: new T3.Color(LEVEL.low), o: 0 };
      t.floor.scale.set(a.w, 1, a.d); t.floor.position.set(a.x, 0.045, a.y);
      if (K.round) { t.floor.geometry = new T3.ShapeGeometry(shape(rounded(a.x + 0.15, a.y + 0.15, a.w - 0.3, a.d - 0.3, Math.min(K.round, a.w / 3, a.d / 3)))).rotateX(-Math.PI / 2); t.floor.scale.set(1, 1, 1); t.floor.position.set(0, 0.045, 0); } t.box.position.set(a.x + 0.15, 0.06, a.y + 0.15);
      t.lid.scale.set(a.w - 0.3, 1, a.d - 0.3);
      t.box.renderOrder = 5; t.lid.renderOrder = 6;
      root.add(t.floor, t.box, t.lid); tiles.push(t);
    });
    if (K.place) E.areas.forEach(function (a) { delete a.L.tag; });   // ป้ายอยู่ในพื้นที่ของจุดเสมอ (ประชาสัมพันธ์เคยปักนอกพื้นที่)
    // กรอบสีบนพื้นรอบฝั่ง: ชมพู = ฝั่งนัด · เขียวน้ำทะเล = ฝั่งทั่วไป (สีเดียวกับหุ่นผู้ป่วย)
    E.ZONES.forEach(function (z) {
      if (!z.label || z.plain) return;
      z.c = /นัด/.test(z.name) ? APPT : WALK;
      frame('OPD', z.r[0] + 0.05, z.r[1] + 0.05, z.r[2] - 0.1, z.r[3] - 0.1, K.zone ? K.zone.w : 0.22, 0.05, K.zone ? K.zone[/นัด/.test(z.name) ? 'นัด' : 'ทั่วไป'] : z.c);
    });

    // ผนัง: รวมช่วงที่ต่อกันบนเส้นเดียว แล้วแยกผนังนอก (รายด้าน ลดระดับเมื่อหันหากล้อง) กับผนังห้อง
    var runs = {};
    E.walls.forEach(function (w) {
      var X = w[1] === w[3], k = (X ? 'x' : 'y') + (X ? w[1] : w[0]).toFixed(2);
      (runs[k] = runs[k] || { X: X, c: X ? w[1] : w[0], iv: [] }).iv.push(X ? [w[0], w[2]] : [w[1], w[3]]);
    });
    var sides = {}, all = [];
    Object.keys(runs).forEach(function (k) {
      var R = runs[k], m = R.m = [];
      R.iv.sort(function (p, q) { return p[0] - q[0]; }).forEach(function (p) { var l = m[m.length - 1]; if (l && p[0] <= l[1] + 0.01) l[1] = Math.max(l[1], p[1]); else m.push(p.slice()); });
      m.forEach(function (p) { all.push({ X: R.X, c: R.c, p: p, out: Object.keys(E.BLD).some(function (id) { var r = E.BLD[id].r, lo = R.X ? r[1] : r[0]; return Math.abs(R.c - lo) < 0.01 || Math.abs(R.c - lo - (R.X ? r[3] : r[2])) < 0.01; }) }); });
    });
    // ปลายผนังห้อง: ชนผนังนอกพอดี · ชนกลางผนังอื่นหยุดที่ผิวผนัง · มุมห้องให้ผนังแนว x เติมมุมด้านเดียว → ไม่มีเนื้อผนังซ้อนกัน
    function tip(R, e, u) {
      var q = all.find(function (w) { return w.X !== R.X && Math.abs(w.c - e) < 0.02 && R.c > w.p[0] - 0.02 && R.c < w.p[1] + 0.02; });
      return !q || q.out ? 0 : R.c > q.p[0] + 0.05 && R.c < q.p[1] - 0.05 ? -u : R.X ? u : -u;
    }
    Object.keys(runs).forEach(function (k) {
      var R = runs[k];
      R.m.forEach(function (p) {
        var mid = (p[0] + p[1]) / 2, hit = null;
        Object.keys(E.BLD).forEach(function (id) {
          var r = E.BLD[id].r, lo = R.X ? r[1] : r[0], hi = lo + (R.X ? r[3] : r[2]), a = R.X ? r[0] : r[1], b = a + (R.X ? r[2] : r[3]);
          if (mid < a || mid > b) return;
          if (Math.abs(R.c - lo) < 0.01) hit = { id: id, s: -1, a: a, b: b }; else if (Math.abs(R.c - hi) < 0.01) hit = { id: id, s: 1, a: a, b: b };
        });
        if (hit) {
          var key = hit.id + (R.X ? 'y' : 'x') + hit.s, S = sides[key] = sides[key] || { n: R.X ? [0, hit.s] : [hit.s, 0], id: hit.id, list: [] }, t = K.outerT || 0.32, oh = K.outerH || 2.55;
          var p0 = R.X && p[0] <= hit.a + 0.01 ? p[0] - t : p[0], p1 = R.X && p[1] >= hit.b - 0.01 ? p[1] + t : p[1], c0 = hit.s < 0 ? R.c - t : R.c;
          [[0, oh, '#fbfdfc'], [oh, 0.15, K.cap || '#198754']].forEach(function (h) { S.list.push(R.X ? [p0, c0, h[0], p1 - p0, t, h[1], h[2]] : [c0, p0, h[0], t, p1 - p0, h[1], h[2]]); });
        } else {
          var id = R.X ? bldOf(mid, R.c) : bldOf(R.c, mid), u = K.innerT || 0.07, ih = K.innerH || 1.2, a0 = p[0] - tip(R, p[0], u), a1 = p[1] + tip(R, p[1], u);
          [[0, ih, '#ffffff'], [ih, 0.06, '#9db3ad']].forEach(function (h) { add(id, R.X ? [a0, R.c - u, h[0], a1 - a0, 2 * u, h[1], h[2]] : [R.c - u, a0, h[0], 2 * u, a1 - a0, h[1], h[2]]); });
        }
      });
    });
    Object.keys(sides).forEach(function (k) {
      var S = sides[k], m = boxes(S.list, lam()); m.userData = { n: S.n, id: S.id }; m.scale.y = 1; root.add(m); outer.push(m);
    });

    // เฟอร์นิเจอร์: โต๊ะคอม เคาน์เตอร์ โต๊ะแพทย์ (ตำแหน่งและขนาดตามผังเดิม)
    var WOOD = '#d9b98a', PALE = '#f8fbfa', DARK = '#24363a', chairs = [];
    furn = true;
    var desk = function (id, x, y, w, d, top) { add(id, [x, y, 0.68, w, d, 0.08, top]); add(id, w > d ? [x + 0.08, y + 0.1, 0, 0.08, d - 0.2, 0.68, PALE] : [x + 0.1, y + 0.08, 0, w - 0.2, 0.08, 0.68, PALE]); add(id, w > d ? [x + w - 0.16, y + 0.1, 0, 0.08, d - 0.2, 0.68, PALE] : [x + 0.1, y + d - 0.16, 0, w - 0.2, 0.08, 0.68, PALE]); };
    E.PROPS.forEach(function (o) {
      if (o.t === 'chair') { chairs.push([o.x, o.y, o.face]); return; }
      var d = E.deskParts(o), b = d.box, id = bldOf(o.x, o.y), y2 = o.dir === 'y' || o.dir === 'y-', f = o.dir === 'y' ? 'y+' : o.dir === 'y-' ? 'y-' : o.dir === 'x-' ? 'x-' : 'x+';
      desk(id, b[0], b[1], b[2] - b[0], b[3] - b[1], WOOD);
      add(id, y2 ? [o.x - 0.5, o.y + 0.45, 0.8, 1, 0.07, 0.55, DARK] : [o.x + 0.45, o.y - 0.5, 0.8, 0.07, 1, 0.55, DARK]);
      chairs.push([d.pts[0][0], d.pts[0][1], f]);   // เก้าอี้ผู้ป่วยหันเข้าโต๊ะ
      staff.push({ x: d.pts[1][0], y: d.pts[1][1], face: { 'x+': 'x-', 'x-': 'x+', 'y+': 'y-', 'y-': 'y+' }[f], on: o.on });
    });
    // โต๊ะปกติ: เจ้าหน้าที่ฝั่ง −x หันหา +x · deskParts คืน [ผู้ป่วย, เจ้าหน้าที่] ทิศจึงคำนวณจากตำแหน่งจริงให้ตรงทุกแบบ
    staff.forEach(function (s, i) { var c = chairs.filter(function (q) { return Math.hypot(q[0] - s.x, q[1] - s.y) < 2.6; })[0]; if (c) s.yaw = Math.atan2(c[0] - s.x, c[1] - s.y); });
    E.PROPS.forEach(function (o) {
      if (o.t !== 'desk') return;
      var p = E.deskParts(o).pts, c = chairs.find(function (q) { return q[0] === p[0][0] && q[1] === p[0][1]; });
      if (c) c[2] = Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1]);
    });
    E.areas.forEach(function (a) {
      var id = a.L.b;
      if (a.L.counter) {
        var cw = Math.min(a.w - 2, 7), cx = a.x + (a.w - cw) / 2;
        add(id, [cx, a.y + 0.9, 0, cw, 0.7, 0.9, PALE]); add(id, [cx - 0.08, a.y + 0.84, 0.9, cw + 0.16, 0.82, 0.07, '#198754']);
        for (var m = 0; m < 3; m++) add(id, [cx + 0.55 + m * (cw - 1.6) / 2, a.y + 1.05, 0.97, 0.55, 0.07, 0.42, DARK]);
      }
      if (a.L.desk) {
        var pw = Math.min(2.8, a.w - 1.6), px = a.x + (a.w - pw) / 2;
        desk(id, px, a.y + 0.9, pw, 1.1, PALE); add(id, [px + pw / 2 - 0.35, a.y + 1.05, 0.76, 0.7, 0.07, 0.45, DARK]);
        staff.push({ x: a.cx, y: a.y + 0.35, yaw: 0, on: a.id });
      }
      if (a.L.room) {
        var dw = Math.min(2.8, a.w - 1.6), dx = a.x + (a.w - dw) / 2, dy = a.y + a.d - 2.4;
        desk(id, dx, dy, dw, 1.1, PALE); add(id, [dx + dw / 2 - 0.35, dy + 0.85, 0.76, 0.7, 0.07, 0.45, DARK]);
      }
      a.chairs.forEach(function (c) { chairs.push([c[0], c[1], c[2] || a.L.front || a.L.face]); });
    });
    Object.keys(inside).forEach(function (id) { var g = inside[id]; g.mat = lam(); root.add(g.mesh = boxes(g.list, g.mat)); });
    furn = false;

    // เก้าอี้
    var B = function (w, h, d, x, y, z) { return new T3.BoxGeometry(w, h, d).translate(x, y, z); }, SEAT = '#7fb0c4', LEG = '#74868a';
    var chairG = merge([[B(0.52, 0.07, 0.48, 0, 0.4, 0), SEAT], [B(0.52, 0.42, 0.06, 0, 0.66, -0.23), SEAT], [B(0.05, 0.38, 0.05, -0.2, 0.19, 0.18), LEG], [B(0.05, 0.38, 0.05, 0.2, 0.19, 0.18), LEG], [B(0.05, 0.38, 0.05, -0.2, 0.19, -0.2), LEG], [B(0.05, 0.38, 0.05, 0.2, 0.19, -0.2), LEG]]);
    chairMat = lam({ vertexColors: true });
    var cm = new T3.InstancedMesh(chairG, chairMat, chairs.length), o4 = new T3.Matrix4();
    chairs.forEach(function (c, i) { o4.makeRotationY(typeof c[2] === 'number' ? c[2] : FACE[c[2]] || 0).setPosition(c[0], 0.03, c[1]); cm.setMatrixAt(i, o4); });
    cm.castShadow = cm.receiveShadow = true; cm.frustumCulled = false; root.add(cm); chairMesh = cm;

    // ทางเชื่อมมีหลังคากระจก · กันสาดหน้าอาคาร
    var glass = [], mast = '#c9d5d2';
    E.LINKS.forEach(function (l) { l.rs.forEach(function (r) {
      out.push([r[0], r[1], -0.12, r[2], r[3], 0.13, '#eef2ef']);
      var lx = r[2] >= r[3], ax = lx ? 0.7 : 0.1, ay = lx ? 0.1 : 0.7;
      [[ax, ay], [r[2] - 0.2 - ax, ay], [ax, r[3] - 0.2 - ay], [r[2] - 0.2 - ax, r[3] - 0.2 - ay]].forEach(function (q) { out.push([r[0] + q[0], r[1] + q[1], 0, 0.16, 0.16, 2.5, mast]); });
      glass.push([r[0] - 0.2, r[1] - 0.2, 2.5, r[2] + 0.4, r[3] + 0.4, 0.1, '#5fb99a']);
    }); });
    if (glass.length) { var gm = boxes(glass, lam({ transparent: true, opacity: 0.32, depthWrite: false }), false); gm.renderOrder = 4; root.add(gm); }
    ['OPD', 'ERB'].forEach(function (id) {
      var dr = E.BLD[id].door;
      out.push([dr[0] - 2.6, dr[1] + 2.4, 0, 0.18, 0.18, 2.7, mast], [dr[0] + 2.4, dr[1] + 2.4, 0, 0.18, 0.18, 2.7, mast], [dr[0] - 3, dr[1] + 0.35, 2.7, 6, 2.5, 0.16, '#ffffff']);
      if (id !== 'ERB') return;
      out.push([dr[0] - 3.1, dr[1] + 2.42, 2.86, 6.2, 0.2, 1.62, '#ffffff']);
      var face = new T3.Mesh(new T3.BoxGeometry(5.96, 1.38, 0.16), new T3.MeshBasicMaterial({ color: '#d12f2a' })); face.position.set(dr[0], 3.67, dr[1] + 2.66);
      var es = textPlane('EMERGENCY', 1.42, '#ffffff', 700, true); es.position.set(dr[0], 3.64, dr[1] + 2.77); es.renderOrder = 9;
      var halo = new T3.Mesh(new T3.PlaneGeometry(13, 6.5), glowMat('255,52,40', 0.85)), spill = new T3.Mesh(new T3.PlaneGeometry(15, 9).rotateX(-Math.PI / 2), glowMat('255,60,45', 0.8));
      halo.position.set(dr[0], 3.67, dr[1] + 2.8); spill.position.set(dr[0], 0.06, dr[1] + 4.6); halo.renderOrder = 8; spill.renderOrder = 3; root.add(face, es, halo, spill);
      night(function (d) { halo.material.opacity = d * 0.75; spill.material.opacity = d * 0.4; face.material.color.set(d > 0.4 ? '#ff2a1f' : '#dc2f28'); });
    });

    // อาคารอื่น ป้ายทางเข้า ต้นไม้ เสาไฟ
    E.SITE.forEach(function (s) {
      if (s.name === 'หอพระ') K.shrine(root, T3, KIT); else root.add(solid(s.pts, -0.05, s.h, '#e8eeec'));
    });
    var G = E.GATE, GL = G.y1 - G.y0;
    var gate = K.led ? [] : out; gate.push([G.x, G.y0, 0, 1.2, GL, 2.4, '#f7f1e1'], [G.x + 0.45, G.y0 + 2, 2.4, 0.35, 0.35, 1.2, '#5b6b6c'], [G.x + 0.45, G.y1 - 2.35, 2.4, 0.35, 0.35, 1.2, '#5b6b6c'], [G.x + 0.35, G.y0 + 1, 3.6, 0.5, GL - 2, 5.2, '#14302b']);
    var gn = textPlane('โรงพยาบาลบ้านบึง', 1.7, '#0f3d33', 700, !!K.led); gn.rotation.y = Math.PI / 2; gn.position.set(G.x + 1.22, 1.2, (G.y0 + G.y1) / 2); root.add(gn);
    // จอหน้าโรงพยาบาลแสดงจำนวนผู้ป่วยจริงตอนนี้
    var sc = document.createElement('canvas'), SX = K.led ? 2 : 1; sc.width = 560 * SX; sc.height = 200 * SX;
    screen = { ctx: sc.getContext('2d'), tex: new T3.CanvasTexture(sc), last: '' }; screen.tex.colorSpace = T3.SRGBColorSpace; screen.tex.anisotropy = 8;
    var sm = new T3.Mesh(new T3.PlaneGeometry(GL - 2.4, 4.8), new T3.MeshBasicMaterial({ map: screen.tex })); sm.rotation.y = Math.PI / 2; sm.position.set(G.x + 0.87, 6.2, (G.y0 + G.y1) / 2); root.add(sm);
    if (K.led) K.led.build(root, T3, KIT, G, gate);
    var trunk = new T3.InstancedMesh(new T3.CylinderGeometry(0.16, 0.22, 1.6, 6).translate(0, 0.8, 0), lam({ color: '#8d6e57' }), E.TREES.length);
    var leaf = new T3.InstancedMesh(K.leaf ? K.leaf(T3) : merge([[new T3.IcosahedronGeometry(1.5, 1).translate(0, 2.7, 0)], [new T3.IcosahedronGeometry(1.05, 1).translate(0.6, 3.9, 0.3)]]), lam({ flatShading: !K.leaf }), E.TREES.length);
    E.TREES.forEach(function (t, i) {
      var s = 0.85 + (i * 37 % 10) / 18; o4.makeRotationY(i * 2.1).scale(new T3.Vector3(s, s, s)).setPosition(t[0], -0.1, t[1]);
      trunk.setMatrixAt(i, o4); leaf.setMatrixAt(i, o4); leaf.setColorAt(i, C(['#7fb98a', '#69a97c', '#93c48f'][i % 3]));
    });
    trunk.castShadow = leaf.castShadow = true; root.add(trunk, leaf);
    K.lamps(root, T3, KIT, E.LAMPS);
    root.add(boxes(out, lam()));
    if (K.extra) K.extra(root, T3, lam, boxes, RZ);

    // ชื่ออาคารสลักบนฐาน หน้าอาคารแต่ละหลัง
    [['OPD', 66, 175.6, 3.4], ['ERB'].concat(K.erbSign || [123.5, 175.6, 3.1]), ['SPC', 58, 110.6, 3.4], ['ARI', 97, 228.6, 2.8], ['TTM', 183.5, 174, 1.9], ['PT', 183.5, 147, 1.9], ['RIGHT', 76.5, 124.4, 1.7]].forEach(function (s) {
      root.add(onFloor(textPlane(E.BLD[s[0]].name, s[3], '#ffffff', 600, true), s[1], s[2], 0.03));
    });
    E.SITE.forEach(function (s) { if (s.mute) return; root.add(onFloor(textPlane(s.name, 2.6, '#ffffff', 500, true), s.sign[0], s.sign[1] + (s.name === 'หอพระ' ? 1 : 3), 0.03)); });
    lit = null; gl.shadowMap.needsUpdate = true;
  }

  // ------------------------------------------------------------------ หุ่นคน (instanced: ทุกคนใช้รูปทรงเดียวกัน)
  var MAX = 2400, fig = {}, figMat = lam();
  function mk(name, geo, n, mat) {
    var m = fig[name] = new T3.InstancedMesh(geo, mat || figMat, n); m.setColorAt(0, C('#ffffff')); m.frustumCulled = false; m.count = 0;
    m.instanceMatrix.setUsage(T3.DynamicDrawUsage); m.instanceColor.setUsage(T3.DynamicDrawUsage); scene.add(m);
  }
  function put(m, x, y, z, yaw, s, pitch, c) {
    var i = m.count, a = m.instanceMatrix.array, o = i * 16, k = Math.cos(yaw) * s, n = Math.sin(yaw) * s, cp = pitch ? Math.cos(pitch) : 1, sp = pitch ? Math.sin(pitch) : 0, q = m.instanceColor.array;
    if (o + 16 > a.length) return;
    a[o] = k; a[o + 1] = 0; a[o + 2] = -n; a[o + 3] = 0; a[o + 4] = n * sp; a[o + 5] = cp * s; a[o + 6] = k * sp; a[o + 7] = 0;
    a[o + 8] = n * cp; a[o + 9] = -sp * s; a[o + 10] = k * cp; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = z; a[o + 14] = y; a[o + 15] = 1;
    q[i * 3] = c.r; q[i * 3 + 1] = c.g; q[i * 3 + 2] = c.b; m.count = i + 1;
  }
  var SKIN = ['#f0c49c', '#e3ad82', '#d39a6e'], HAIR = ['#2c2320', '#3a2d28', '#1f1c1f'], BASE = { ok: '#ffffff', mid: '#f2a31b', high: '#e0443e' };
  var person = K.dolls({ T3: T3, mk: mk, put: put, fig: fig, C: C, merge: merge, rig: rig, MAX: MAX, CALM: CALM });
  function drawFigures(dt) {
    Object.keys(fig).forEach(function (k) { fig[k].count = 0; });
    var see = K.far ? fade(K.far.people[0], K.far.people[1]) : 1;   // มองไกล: ไม่มีหุ่น เหลือแท่งสี · ซูมเข้าหุ่นค่อย ๆ โตขึ้น (คนที่ค้นหา/ติดตามเห็นเสมอ)
    E.seePeople(see);
    var t = performance.now() / 95;
    E.people.forEach(function (p) {
      if (!p.vis) return;
      var sz = E.focused(p) ? 1 : see; if (sz < 0.03) { p._x = p.x; p._y = p.y; return; }
      var a = E.areas[p.area], want, off = E.parked(p), h = 0, i;
      if (p.walking && p._x !== undefined && (p.x !== p._x || p.y !== p._y)) want = Math.atan2(p.x - p._x, p.y - p._y);
      else { var ch = a && a.chairs[p.spot]; want = FACE[(ch && ch[2]) || (a && (a.L.front || a.L.face))] || 0; }
      p._x = p.x; p._y = p.y;
      if (p.yaw === undefined) p.yaw = want;
      p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 9);
      if (p.hue === undefined) { for (i = 0; i < String(p.id).length; i++) h = (h * 31 + String(p.id).charCodeAt(i)) % 997; p.hue = h; }
      var shirt = E.shirtOf(p), lv = a && E.isWait(a) && !p.leaving ? p.lv : 'ok';
      shirt = shirt === '#ec4899' ? APPT : shirt === '#0d9488' ? WALK : shirt;
      person(p.x, p.y, p.yaw, p.sit && !p.walking, p.walking ? t + p.ph : null, off ? '#a9b6b3' : shirt, off ? '#87968f' : E.PANTS[p.g] || E.PANTS[0], HAIR[p.hue % 3], SKIN[p.hue % 3], off ? '#94a39f' : BASE[lv] || BASE.ok, p.g === 2, p.a * sz);
    });
    if (see >= 0.03) staff.forEach(function (s) { if (E.staffOn(s.on)) person(s.x, s.y, s.yaw || 0, true, null, '#5cc0ea', '#27507a', HAIR[1], SKIN[0], null, true, 0.95 * see); });
    if (see >= 0.03) E.areas.forEach(function (a) { if (a.L.room && a.n) person(a.cx, a.y + a.d - 0.8, Math.PI, true, null, '#ffffff', '#0f6e5f', HAIR[0], SKIN[0], null, false, see); });
    Object.keys(fig).forEach(function (k) { fig[k].instanceMatrix.needsUpdate = true; fig[k].instanceColor.needsUpdate = true; });
  }
  // วงแหวน + ลำแสงของคนที่ชี้ ค้นหา หรือติดตาม
  function ring(color, beam) {
    var g = new T3.Group(), m = new T3.Mesh(new T3.TorusGeometry(0.62, 0.07, 6, 28).rotateX(Math.PI / 2), new T3.MeshBasicMaterial({ color: color })); m.position.y = 0.14; g.add(m);
    if (beam) { var b = new T3.Mesh(new T3.CylinderGeometry(0.55, 0.55, 9, 20, 1, true).translate(0, 4.5, 0), new T3.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.22, depthWrite: false, side: T3.DoubleSide })); b.renderOrder = 7; g.add(b); }
    g.visible = false; scene.add(g); return g;
  }
  var hoverRing = ring('#0f3d33'), trackRing = ring('#f2a31b', true), findRing = ring('#e0443e', true);
  function mark(g, p) { g.visible = !!(p && p.vis); if (g.visible) g.position.set(p.x, 0, p.y); }

  // ------------------------------------------------------------------ แสงตามเวลาจริง
  var lit = null;
  function light() {
    var T = E.state.T, key = Math.round(T / 4);
    if (lit === key) return;
    lit = key;
    var L = E.daylight(T), dark = 1 - L, h = T / 60, dusk = 1 - Math.abs(2 * L - 1), mix = function (a, b, t) { return new T3.Color(a).lerp(new T3.Color(b), t); };
    var sx = Math.max(-1.1, Math.min(1.1, (12 - h) / 5));   // เช้าแดดจาก +x บ่ายจาก −x (ทิศเดียวกับหน้าปัจจุบัน)
    sun.position.set(MID.x + sx * 260, 300, MID.y + 130);
    sun.color.copy(mix(mix('#fff3df', '#9db8ff', dark), '#ffb27a', dusk * 0.6)); sun.intensity = 0.35 + 1.6 * L;
    sky.color.copy(mix('#ffffff', '#8ea6d8', dark)); sky.groundColor.copy(mix(K.ground || '#9db5b0', '#2c3a52', dark)); sky.intensity = 0.75 + (0.75 + (K.bright || 0)) * L;
    names.forEach(function (m) { m.material.color.copy(mix(INK, '#cfe0ea', dark)); });
    var LT = K.lit || { on: 1.9, off: 0, chair: 1.9, wall: 0 }, up = 1 + dark * LT.on;   // กลางคืน: ในอาคารที่เปิดไฟสว่างกว่าภายนอก
    Object.keys(inside).forEach(function (id) { var u = E.bldLit(id.split('|')[0]) ? up : 1 + dark * LT.off; var w = LT.tint || [0.35, 0.05, -0.35]; inside[id].mat.color.setRGB(u * (1 + dark * w[0]), u * (1 + dark * w[1]), u * (1 + dark * w[2])); });
    outer.forEach(function (m) { m.material.color.setScalar(1 + dark * (E.bldLit(m.userData.id) ? LT.wall : LT.wall * 0.5)); });
    if (chairMat) chairMat.color.setScalar(1 + dark * LT.chair); figMat.color.setScalar(1 + dark * (K.night || 1.4));
    nights.forEach(function (fn) { fn(dark); });
    var top = mix(mix((K.sky || ['#e6eff0'])[0], '#16243a', dark), '#f6c9a4', dusk * 0.5), bot = mix(mix((K.sky || [0, '#c5d6d5'])[1], '#0d1727', dark), '#d9b6a6', dusk * 0.4);
    document.body.style.background = 'linear-gradient(#' + top.getHexString() + ', #' + bot.getHexString() + ')';
    document.body.classList.toggle('is-night', dark > 0.6);
    gl.shadowMap.needsUpdate = true;
  }

  // ------------------------------------------------------------------ วาดแต่ละเฟรม
  var last = performance.now();
  function fade(a, b) { return Math.max(0, Math.min(1, (rig.k - a) / (b - a))); }
  function draw() {
    var now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    runTween(); aim(); light();
    // ผนังนอกด้านที่หันหากล้องลดลง ให้มองเห็นข้างในจากทุกมุม
    var cx = Math.cos(rig.az), cy = Math.sin(rig.az);
    outer.forEach(function (m) {
      var want = m.userData.n[0] * cx + m.userData.n[1] * cy > 0.12 ? 0.17 : 1, d = want - m.scale.y;
      if (Math.abs(d) < 0.004) return;
      m.scale.y = Math.abs(d) < 0.02 || CALM ? want : m.scale.y + d * Math.min(1, dt * 7); gl.shadowMap.needsUpdate = true;
    });
    // ความหนาแน่น
    if (K.far) {
      var pf = fade(K.far.prop[0], K.far.prop[1]), cf = fade(K.far.chair[0], K.far.chair[1]), grow = function (m, f) { if (!m || Math.abs(m.scale.y - Math.max(0.001, f)) < 0.004) return; m.scale.y = Math.max(0.001, f); m.visible = f > 0.01; gl.shadowMap.needsUpdate = true; };
      Object.keys(inside).forEach(function (id) { if (/f$/.test(id)) grow(inside[id].mesh, pf); }); grow(chairMesh, cf);
    }
    var far = K.round ? 0 : 1 - (K.far ? fade(K.far.bar[0], K.far.bar[1]) : fade(9, 14));   // ชุดที่ใช้ลูกโป่งไม่มีกล่องความหนาแน่น
    tiles.forEach(function (t) {
      var a = t.a, on = a.n && a.capD ? 1 : 0, f = Math.min(1, dt * 4), h = on ? Math.min(6.5, 0.35 + a.dens * 2.6) : 0;
      if (on) t.c.copy(C(LEVEL[a.dl]));   // สีตรงระดับเสมอ ไม่ไล่สี (เขียว→แดงผ่านสีน้ำตาลที่ไม่มีความหมาย)
      t.h += (h - t.h) * (CALM ? 1 : f); t.o += (on - t.o) * (CALM ? 1 : f);
      [t.floor, t.box, t.lid].forEach(function (m) { m.material.color.copy(t.c); });
      var low = a.dl === 'low', w = Math.min(1, a.dens / 0.45);   // จุดว่าง: สีจางตามจำนวนคน ให้ตาไปที่จุดแน่นก่อน
      t.floor.material.opacity = t.o * (low ? 0.1 + 0.24 * w : 0.55) * (K.tint || 1); t.floor.visible = t.o > 0.02;
      t.box.visible = t.lid.visible = far > 0.01 && t.h > 0.05;
      t.box.scale.set(a.w - 0.3, Math.max(0.01, t.h), a.d - 0.3); t.box.material.opacity = (K.far ? (low ? 0.3 + 0.2 * w : 0.62) : low ? 0.1 * w : 0.34) * far * t.o;
      t.lid.position.set(a.x + 0.15, 0.065 + t.h, a.y + 0.15); t.lid.material.opacity = (K.far ? (low ? 0.6 : 0.92) : low ? 0.3 * w : 0.7) * far * t.o;
    });
    drawFigures(dt);
    var s = E.state;
    mark(hoverRing, E.hover); mark(trackRing, s.track && E.people.get(s.track)); mark(findRing, s.find && !s.track && E.people.get(s.find[0]));
    if (screen && s.stats) {
      var txt = String(s.stats.inside || 0);
      if (txt !== screen.last) {
        var c = screen.ctx; screen.last = txt;
        if (K.led) { K.led.draw(c, txt); screen.tex.needsUpdate = true; } else {
        c.fillStyle = K.ink || '#0b2621'; c.fillRect(0, 0, 560, 200); c.textBaseline = 'middle'; c.textAlign = 'left';
        c.fillStyle = '#bfe9d3'; c.font = '500 44px ' + FONT + ', sans-serif'; c.fillText('ผู้ป่วยใน รพ.', 34, 60); c.fillText('คน', 34, 140);
        c.fillStyle = '#ffffff'; c.font = '700 150px ' + FONT + ', sans-serif'; c.textAlign = 'right'; c.fillText(txt, 528, 112); screen.tex.needsUpdate = true; }
      }
    }
    gl.render(scene, camera);
    overlay();
  }

  // ------------------------------------------------------------------ ชั้นข้อความ 2 มิติทับฉาก (ป้าย เส้นทางคนที่ติดตาม หัวใจ)
  function overlay() {
    var x = E.ctx, s = E.state;
    x.setTransform(E.DPR, 0, 0, E.DPR, 0, 0); x.clearRect(0, 0, E.W, E.H);
    var ha = E.hoverArea && E.hoverArea.w ? E.hoverArea : null;
    if (ha) {
      x.beginPath(); [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(function (c, i) { var p = P(ha.x + ha.w * c[0], ha.y + ha.d * c[1], 0.05); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); });
      x.closePath(); x.lineWidth = 2.5; x.strokeStyle = '#0f3d33'; x.stroke();
    }
    var v = s.track && E.visit(s.track);
    if (v) {   // เส้นทางที่เดินผ่านมาแล้ววันนี้
      var pts = v.s.filter(function (q) { return q[0] <= s.T; }).map(function (q) { return E.areas[q[1]]; }).filter(function (a, i, all) { return a && a !== all[i - 1]; });
      x.lineWidth = 3; x.strokeStyle = '#f2a31b'; x.setLineDash([2, 7]); x.lineCap = 'round';
      for (var i = 1; i < pts.length; i++) {
        var A = pts[i - 1], B = pts[i], hgt = Math.min(14, 2 + Math.hypot(A.cx - B.cx, A.cy - B.cy) * 0.22); x.beginPath();
        for (var t = 0; t <= 20; t++) { var u = t / 20, p = P(A.cx + (B.cx - A.cx) * u, A.cy + (B.cy - A.cy) * u, 4 * hgt * u * (1 - u)); if (t) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }
        x.stroke();
      }
      x.setLineDash([]); x.lineCap = 'butt';
    }
    if (K.overlay) K.overlay(E, P, rig);
    x.textAlign = 'left'; x.textBaseline = 'middle';
    E.drawLabels(K.fs ? K.fs(rig.k) : Math.round(Math.max(11, Math.min(14, 9 + rig.k * 0.25))));
    bldTags = [];
    if (rig.k < K.lod) {   // จอเล็ก/ไกลมาก: ชื่ออาคารบนฐานอ่านไม่ออก ใช้ป้าย + จำนวนคนรายอาคาร
      Object.keys(E.BLD).forEach(function (id) {
        var r = E.BLD[id].r, n = 0, p = P(r[0] + r[2] / 2, r[1] + r[3] / 2, 1); E.areas.forEach(function (a) { if (a.L.b === id) n += a.n; });
        if (!n) return;
        var nm = E.BLD[id].name.replace('อาคาร', ''), f = '600 11px ' + FONT + ', sans-serif', cnt = String(n), cw = E.textW(f, cnt) + 12, nw = E.textW(f, nm);
        var bt = { id: id, x: Math.max(6, Math.min(E.W - cw - nw - 20, p[0] - (cw + nw + 14) / 2)), y: p[1] - 24, w: cw + nw + 14, h: 20, ax: p[0], ay: p[1], cw: cw, name: nm, cnt: cnt, n: n, a: { lv: 'ok' } };
        bldTags.push(bt); (K.label || tag)(bt, 11);
      });
    }
    E.people.forEach(function (p) {
      var ht = p.heart ? performance.now() - p.heart : 1e9;
      if (ht > 2200 || !p.vis || rig.k < 5 || CALM) return;
      var f = ht / 2200, q = P(p.x, p.y, 2.4 + f * 1.4);
      x.globalAlpha = Math.min(1, (1 - f) * 1.6); x.fillStyle = APPT; x.textAlign = 'center'; x.font = '700 ' + Math.round(Math.max(12, rig.k * 0.8)) + 'px "Segoe UI Symbol", sans-serif'; x.fillText('♥', q[0], q[1]); x.globalAlpha = 1; x.textAlign = 'left';
    });
  }
  function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }
  // ป้าย: จำนวนคนขึ้นก่อน (สี = เวลารอเทียบเป้า) ตามด้วยชื่อจุด
  function tag(b, fs) {
    if (K.slim && !b.n && !b.a.zoomTo) return bare(b, fs);
    var x = E.ctx, lv = b.a.nowait || !b.n ? 'ok' : b.a.lv, hot = lv !== 'ok', hov = b.a === E.hoverArea;
    if (!K.place || b.moved) { x.fillStyle = '#0f3d33'; x.beginPath(); x.arc(b.ax, b.ay, 2.5, 0, 7); x.fill(); }
    x.shadowColor = 'rgba(8,38,32,.28)'; x.shadowBlur = 8; x.shadowOffsetY = 2;
    x.fillStyle = '#ffffff'; rr(x, b.x, b.y, b.w, b.h, 6); x.fill(); x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
    x.fillStyle = !b.n ? '#e4ebe8' : lv === 'high' ? '#c4312b' : lv === 'mid' ? '#f2a31b' : '#0f3d33'; rr(x, b.x, b.y, b.cw, b.h, [6, 0, 0, 6]); x.fill();
    if (hov) { x.strokeStyle = '#0f3d33'; x.lineWidth = 2; rr(x, b.x, b.y, b.w, b.h, 6); x.stroke(); }
    x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '600 ' + fs + 'px ' + FONT + ', sans-serif';
    x.fillStyle = !b.n ? '#5b6f69' : lv === 'mid' ? '#2b1c00' : '#ffffff'; x.fillText(b.cnt, b.x + (b.cw - E.textW(x.font, b.cnt)) / 2, b.y + b.h / 2 + 1);
    x.fillStyle = hot || b.n ? '#12332b' : '#5b6f69'; x.fillText(b.name, b.x + b.cw + (K.slim ? 5 : 7), b.y + b.h / 2 + 1);
  }
  function bare(b, fs) {   // จุดที่ไม่มีคน: ชื่ออย่างเดียว พื้นโปร่ง ไม่แย่งสายตาจากจุดที่มีคน
    var x = E.ctx;
    x.fillStyle = b.a === E.hoverArea ? '#ffffff' : 'rgba(255,255,255,.72)'; rr(x, b.x, b.y, b.w, b.h, 5); x.fill();
    x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '500 ' + fs + 'px ' + FONT + ', sans-serif'; x.fillStyle = '#4a5f58'; x.fillText(b.name, b.x + 6, b.y + b.h / 2 + 1);
  }
  function measureLabel(a, fs) {
    var far = rig.k > (K.detail || 17), dr = far ? E.doctorsIn(a.id).map(function (n) { return n.replace(/\s+\S+$/, ''); }).join(', ') : '', served = far ? E.roomsServed(a) : 0;
    var f = '600 ' + fs + 'px ' + FONT + ', sans-serif', name = E.labelName(a) + (dr && ' ' + dr) + (served ? ' ตรวจแล้ว ' + served : ''), cnt = String(a.n), cw = K.slim ? (a.n ? E.textW(f, cnt) + 9 : 0) : Math.max(fs + 10, E.textW(f, cnt) + 12), nw = E.textW(f, name);
    return { name: name, cnt: cnt, n: a.n, nw: nw, cw: cw, pad: 7, h: fs + (K.slim || 11), w: cw + nw + (K.slim ? 11 : 14) };
  }
  function renderLabel(b, fs) {
    if (b.a.zoomTo) {   // ป้ายรวมรายฝั่ง
      var f = '600 ' + fs + 'px ' + FONT + ', sans-serif'; b.cnt = String(b.n); b.cw = E.textW(f, b.cnt) + 12; b.w = b.cw + E.textW(f, b.name) + 14; b.h = fs + (K.slim || 11); b.x = b.ax - b.w / 2;
    }
    tag(b, fs);
  }

  // ------------------------------------------------------------------ กราฟคนใน รพ. ตลอดวัน
  function drawTimeline() {
    var c = E.tctx, d = E.DPR, w = E.tlc.width / d, h = E.tlc.height / d, occ = E.occ, t0 = E.TL[0], t1 = E.TL[1], s = E.state, peak = 1, pt = t0, t;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    if (!occ || !w) return;
    var ax = 16, ch = h - ax, X = function (t) { return (t - t0) / (t1 - t0) * w; }, Y = function (n) { return ch - n / peak * (ch - 5); };
    for (t = t0; t <= t1; t++) if (occ[t] > peak) { peak = occ[t]; pt = t; }
    var area = function (a, b) { c.beginPath(); c.moveTo(X(a), ch); for (var q = a; q <= b; q += 2) c.lineTo(X(q), Y(occ[Math.floor(q)])); c.lineTo(X(b), ch); c.closePath(); };
    var T = Math.min(s.T, t1);
    area(t0, t1); c.fillStyle = '#d5e2dd'; c.fill();
    if (T > t0) { area(t0, T); c.fillStyle = '#198754'; c.fill(); }
    c.font = '500 11px ' + FONT + ', sans-serif'; c.textBaseline = 'middle'; c.fillStyle = '#4f665f';
    var gap = Math.ceil(46 / (w / ((t1 - t0) / 60)));
    for (t = Math.ceil(t0 / 60) * 60; t <= t1; t += 60 * gap) { c.textAlign = t === t0 ? 'left' : t >= t1 ? 'right' : 'center'; c.fillText(E.hhmm(t), X(t), h - 6); }
    if (peak > 5) { c.textAlign = X(pt) > w - 120 ? 'right' : 'left'; c.lineWidth = 4; c.strokeStyle = '#ffffff'; c.lineJoin = 'round'; c.strokeText('สูงสุด ' + Math.round(peak) + ' คน', X(pt) + (X(pt) > w - 120 ? -6 : 6), 7); c.fillStyle = '#12332b'; c.fillText('สูงสุด ' + Math.round(peak) + ' คน', X(pt) + (X(pt) > w - 120 ? -6 : 6), 7); }
    var xn = Math.max(2, Math.min(w - 2, X(T)));
    c.fillStyle = '#e23d86'; c.fillRect(xn - 1, 0, 2, ch); c.beginPath(); c.arc(xn, ch, 5, 0, 7); c.fill();
  }

  // ------------------------------------------------------------------ ต่อเข้ากับเอนจิน
  E.buildStatics0 = E.buildStatics;
  if (K.connect) K.connect(E, { P: P, focusXY: focusXY, rig: rig, LEVEL: LEVEL });
  E.use({ P: P, fit: fit, zoomAt: zoomAt, focusXY: focusXY, followCam: followCam, draw: draw, buildStatics: build, measureLabel: K.measure || measureLabel, renderLabel: K.label || renderLabel, drawTimeline: K.timeline || drawTimeline, sideLabel: K.side });
  var size = function () { gl.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); gl.setSize(innerWidth, innerHeight, false); };
  addEventListener('resize', size); size();
  // ฟอนต์มาทีหลังฉาก → พิมพ์ป้ายสลักใหม่
  if (document.fonts) Promise.all([document.fonts.load('600 40px ' + FONT, 'ก'), document.fonts.load('700 40px ' + FONT, 'กE0'), document.fonts.load('700 40px Anuphan', 'กE0')]).then(function () { if (root) build(); });
  window.__opdScene = { info: gl.info, rig: rig, home: HOME, frameAll: frameAll, go: go, draw: draw, gl: gl, sun: sun, fig: fig, E: E };   // ไว้ตรวจความเร็ว/มุมกล้องตอนทดสอบ
};
