/* ชุดตกแต่งของ 3D Monitor (ใช้กับ opd_monitor_scene.js) — ข้อสรุปจากผู้ใช้ 22–24 ธ.ค. 2569
 * โครงผัง V2 โทนสว่าง · มุมกล้องเริ่มต้นเท่าหน้าหลัก (isometric) · หุ่นหมุดตัวเล็ก + อีโมจิแสดงเวลารอแบบหน้าหลัก · หอพระตามภาพจริง
 */
(function () {
  'use strict';
  var FONT = 'Kanit', ISO = Math.acos(0.5 / Math.cos(Math.PI / 6));   // มุมก้มของหน้าหลัก: แกนตั้ง 0.5 ต่อแกนนอน 0.866

  function dolls(A) {
    var T3 = A.T3, put = A.put, F = A.fig, C = A.C;
    var prof = [[0, 0], [0.2, 0], [0.235, 0.05], [0.235, 0.16], [0.2, 0.4], [0.15, 0.62], [0.08, 0.72], [0, 0.73]].map(function (p) { return new T3.Vector2(p[0], p[1]); });
    var cap = function () { return new T3.SphereGeometry(0.2, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.5); };
    A.mk('shade', new T3.CircleGeometry(0.32, 14).rotateX(-Math.PI / 2), A.MAX, new T3.MeshBasicMaterial({ color: '#0f2b26', transparent: true, opacity: 0.16, depthWrite: false }));
    A.mk('foot', new T3.CylinderGeometry(0.24, 0.25, 0.13, 12), A.MAX);
    A.mk('peg', new T3.LatheGeometry(prof, 12), A.MAX);
    A.mk('head', new T3.SphereGeometry(0.185, 12, 8), A.MAX);
    A.mk('short', cap(), A.MAX);
    A.mk('bun', A.merge([[cap()], [new T3.SphereGeometry(0.095, 8, 6).translate(0, 0.17, -0.13)]]), A.MAX);
    return function (x, y, yaw, sit, phase, shirt, pants, hair, skin, base, long, s) {
      var S = 1.3 * s, z = (sit ? 0.42 : 0.05) + (phase === null || A.CALM ? 0 : Math.abs(Math.sin(phase * 0.8)) * 0.1);
      put(F.shade, x, y, 0.06, 0, s, 0, C('#0f2b26'));
      put(F.foot, x, y, z + 0.08, 0, S, 0, C(pants));   // ฐาน = เพศ · ตัว = นัด / Walk-in (หรือสีเร่งด่วนระดับ 1–3)
      put(F.peg, x, y, z + 0.08, 0, S, 0, C(shirt));
      put(F.head, x, y, z + 0.08 + 0.86 * S, yaw, S, 0, C(skin));
      put(long ? F.bun : F.short, x, y, z + 0.08 + 0.87 * S, yaw, S, 0, C(hair));
    };
  }

  // อีโมจิเวลารอเหนือหัว (ชุดเดียวกับหน้าหลัก): 😤 เกินเป้า · 😡 เกิน 1.5 เท่าของเป้า — วาดเก็บเป็นรูปครั้งเดียวต่อขนาด
  var EMO = {}, ICON = { mid: '😤', high: '😡' };
  function emoji(ch, px, dpr) {
    var k = ch + px + dpr, c = EMO[k], x;
    if (c) return c;
    c = EMO[k] = document.createElement('canvas'); c.width = Math.ceil(px * 1.4 * dpr); c.height = Math.ceil(px * 1.35 * dpr);
    x = c.getContext('2d'); x.scale(dpr, dpr); x.font = px + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'bottom'; x.fillText(ch, px * 0.7, px * 1.3);
    return c;
  }
  function overlay(E, P, rig) {
    if (rig.k < 10.5) return;
    var x = E.ctx, now = performance.now(), px = Math.round(Math.min(22, rig.k * 0.5)), fade = Math.min(1, (rig.k - 10.5) / 2);
    E.people.forEach(function (p) {
      var a = E.areas[p.area], ch = a && p.vis && !p.leaving && E.isWait(a) && !E.parked(p) && ICON[p.lv];
      if (!ch) return;
      var q = P(p.x, p.y, 1.75 + (p.sit && !p.walking ? 0.4 : 0));
      if (q[0] < -30 || q[0] > E.W + 30 || q[1] < -30 || q[1] > E.H + 30) return;
      var c = emoji(ch, px, E.DPR), w = c.width / E.DPR, h = c.height / E.DPR;
      x.globalAlpha = 0.9 * fade * p.a; x.drawImage(c, q[0] - w / 2, q[1] - h + Math.sin(now / 260 + p.x * 3) * 0.05 * rig.k, w, h);
    });
    x.globalAlpha = 1;
  }

  // ศาลพระพรหม หน้าอาคารอุบัติเหตุฉุกเฉิน ใกล้ทางเข้า รพ. (ผู้ใช้แจ้ง 23 ธ.ค. 2569 · ตำแหน่งยืนยันแล้ว 24 ธ.ค. 2569)
  // อิง Google Street View ธ.ค. 2560: ศาลปูนขาวยอดแหลมซ้อนชั้น องค์สีทอง ซุ้มขอบทอง ผ้าแพรหลากสี พวงมาลัยดาวเรือง
  // โต๊ะบูชาหินอ่อน 3 ด้าน แจกันปูนขาว เสารั้วเตี้ยปลายทอง ทางเดินอิฐ แปลงดาวเรือง · ขยาย 1.7 เท่าให้มองเห็นจากภาพรวม
  function brahma(root, T3, h) {
    var X = 146, Y = 191.2, L = [], D = [], W = '#ffffff', M = '#eef0ee', GOLD = '#e2b13c', k = 1.7, g = new T3.Group();
    var b = function (x, y, z, w, d, ht, c) { D.push([(x - w / 2) * k, (y - d / 2) * k, z * k, w * k, d * k, ht * k, c]); }, top = new T3.Group();
    var add = function (geo, c, x, y, z) { var m = new T3.Mesh(geo, h.lam({ color: c })); m.position.set(x * k, z * k, y * k); m.castShadow = m.receiveShadow = true; top.add(m); return m; };
    var post = function (x, y, z, w, ht, c) { L.push([X + (x - w / 2) * k, Y + (y - w / 2) * k, z * k, w * k, w * k, ht * k, c]); };
    add(new T3.CylinderGeometry(3.5 * k, 3.6 * k, 0.16 * k, 8), '#e6ddcf', 0, 0, 0.05);
    // ทางเดินอิฐเข้าจากถนน
    L.push([X - 0.95, 184.2, -0.1, 1.9, 1.7, 0.1, '#cf9a80']);
    for (var i = 0; i < 20; i++) {   // เสารั้วเตี้ย ปลายทอง เว้นช่องทางเข้า
      var t = i / 20 * Math.PI * 2; if (Math.abs(Math.cos(t)) < 0.2 && Math.sin(t) < 0) continue;
      post(Math.cos(t) * 3.2, Math.sin(t) * 3.2, 0.1, 0.09, 0.55, '#c3cbd0'); post(Math.cos(t) * 3.2, Math.sin(t) * 3.2, 0.65, 0.1, 0.08, GOLD);
    }
    // ฐาน
    b(0, 0, 0.1, 1.5, 1.5, 0.25, M); b(0, 0, 0.35, 1.2, 1.2, 0.7, W); b(0, 0, 1.05, 1.42, 1.42, 0.12, W); b(0, 0, 1.17, 1.32, 1.32, 0.16, '#d63c34'); b(0, 0, 1.33, 1.42, 1.42, 0.08, W);
    // โต๊ะบูชาหินอ่อน + แจกัน
    [[0, -1.35, 1.7, 0.6], [1.35, 0, 0.6, 1.7], [-1.35, 0, 0.6, 1.7]].forEach(function (q) {
      b(q[0], q[1], 0.86, q[2], q[3], 0.08, W);
      [-1, 1].forEach(function (s) { b(q[0] + (q[2] > q[3] ? s * 0.6 : 0), q[1] + (q[3] > q[2] ? s * 0.6 : 0), 0.1, 0.3, 0.3, 0.76, M); });
    });
    [[-1.15, -1.45], [1.15, -1.45], [-1.45, 1.15], [1.45, 1.15]].forEach(function (q) { add(new T3.CylinderGeometry(0.2 * k, 0.13 * k, 0.32 * k, 10), W, q[0], q[1], 1.1); b(q[0], q[1], 0.1, 0.26, 0.26, 0.84, W); });
    // พวงมาลัยดาวเรือง
    for (i = 0; i < 14; i++) add(new T3.SphereGeometry(0.1 * k, 6, 5), i % 4 ? '#f58a1f' : '#ec5aa0', (i % 7 - 3) * 0.15, i < 7 ? -0.78 : 0.78, 1.02 + (i % 3) * 0.12);
    // องค์พระสีทอง
    add(new T3.SphereGeometry(0.24 * k, 10, 6).scale(1.15, 0.55, 1), GOLD, 0, 0, 1.52); add(new T3.CylinderGeometry(0.11 * k, 0.19 * k, 0.4 * k, 10), GOLD, 0, 0, 1.76); add(new T3.SphereGeometry(0.11 * k, 10, 8), GOLD, 0, 0, 2.04); add(new T3.ConeGeometry(0.06 * k, 0.18 * k, 8), GOLD, 0, 0, 2.2);
    // เสา 4 ต้น ผ้าแพร ซุ้มขอบทอง
    [[-1, -1, '#e8463e'], [1, -1, '#f6c92e'], [1, 1, '#3f7fd6'], [-1, 1, '#3fae6b']].forEach(function (q) {
      b(q[0] * 0.5, q[1] * 0.5, 1.41, 0.15, 0.15, 1.05, W); b(q[0] * 0.6, q[1] * 0.5, 1.45, 0.05, 0.12, 0.95, q[2]); b(q[0] * 0.5, q[1] * 0.6, 1.45, 0.12, 0.05, 0.95, q[2]);
    });
    b(0, 0, 2.46, 1.3, 1.3, 0.12, GOLD); b(0, 0, 2.58, 1.16, 1.16, 0.1, W);
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (q) { var m = add(new T3.ConeGeometry(0.34 * k, 0.4 * k, 4), GOLD, q[0] * 0.6, q[1] * 0.6, 2.66); m.scale.set(q[0] ? 0.25 : 1, 1, q[1] ? 0.25 : 1); });
    // ยอดปรางค์ซ้อนชั้น
    for (i = 0; i < 8; i++) { var w = 1.02 - i * 0.105; b(0, 0, 2.68 + i * 0.17, w, w, 0.1, W); b(0, 0, 2.78 + i * 0.17, w * 0.84, w * 0.84, 0.07, '#dfe4e2'); }
    add(new T3.SphereGeometry(0.13 * k, 8, 6), W, 0, 0, 4.08); add(new T3.ConeGeometry(0.06 * k, 0.5 * k, 8), GOLD, 0, 0, 4.38);
    top.add(h.boxes(D, h.lam())); top.position.set(X, 0, Y); top.rotation.y = Math.PI / 4; g.add(top, h.boxes(L, h.lam()));
    // แสงไฟกลางคืน: ตัวศาลสว่างอุ่น + แสงฟุ้งบนพื้น
    var pool = new T3.Mesh(new T3.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), h.glowMat('255,200,120', 0.95)); pool.position.set(X, 0.12, Y); pool.renderOrder = 3; g.add(pool);
    // โคมส่องศาล 4 มุม + แสงฟุ้งรอบองค์ (หันตามกล้องเอง)
    var lampM = new T3.MeshBasicMaterial(), halo = new T3.Sprite(new T3.SpriteMaterial({ map: pool.material.map, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, opacity: 0 }));
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) { var m = new T3.Mesh(new T3.BoxGeometry(0.34, 0.3, 0.34), lampM); m.position.set(X + q[0] * 3.9, 0.35, Y + q[1] * 3.9); g.add(m); var s = new T3.Mesh(new T3.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), pool.material); s.position.set(X + q[0] * 3.6, 0.13, Y + q[1] * 3.6); s.renderOrder = 3; g.add(s); });
    halo.position.set(X, 4.6, Y); halo.scale.set(10, 12, 1); halo.renderOrder = 8; g.add(halo);
    h.night(function (d) { pool.material.opacity = d; halo.material.opacity = d * 0.42; lampM.color.set('#e9e4d2').lerp(new T3.Color('#ffe3a6'), d); g.traverse(function (m) { if (m.material && m.material.isMeshLambertMaterial) { m.userData.c = m.userData.c || m.material.color.clone(); m.material.color.copy(m.userData.c).multiply(new T3.Color(1 + d * 7, 1 + d * 5, 1 + d * 2.4)); } }); });
    root.add(g);
  }

  // หอพระหน้าอาคารผู้ป่วยนอก ตามภาพถ่ายที่ผู้ใช้ส่ง 23 ธ.ค. 2569: อาคารปูนเปลือยทรงจั่ว ซุ้มหน้าลึก ช่องประตูสูงยอดแหลม
  // พระพุทธรูปขาวด้านใน พวงมาลัยดาวเรือง พรมแดง ทางเดินคอนกรีต เสาไฟเตี้ย 2 ต้น ขอบสวนอิฐส้ม ต้นดอกเหลือง ธงชาติด้านหลัง
  // ของจริงหันหน้าเข้าหาอาคารผู้ป่วยนอก (−y) · บนผังหันออก +y ให้เห็นด้านหน้าจากมุมกล้องเริ่มต้น — FACE = -1 ถ้าต้องการทิศจริง
  function chapel(root, T3, h) {
    var X = 83, Y = 194, FACE = 1, k = 1.5, g = new T3.Group(), out = new T3.Group();
    var V = function (p) { return new T3.Vector2(p[0], p[1]); }, gable = function (i) { return [[-2.1 + i, 0], [2.1 - i, 0], [2.1 - i, 3.5 - i * 0.4], [0, 5.9 - i * 1.5], [-2.1 + i, 3.5 - i * 0.4]].map(V); };
    var plaster = function () {   // ผิวปูนขัดมันเป็นด่างอ่อน ๆ
      var c = document.createElement('canvas'), x, i, rnd = function (n) { var v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); }; c.width = c.height = 128; x = c.getContext('2d'); x.fillStyle = '#a3a6a6'; x.fillRect(0, 0, 128, 128);
      for (i = 0; i < 90; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(40,46,48,.035)'; x.beginPath(); x.ellipse(rnd(i) * 128, rnd(i + 200) * 128, 6 + rnd(i + 400) * 20, 4 + rnd(i + 600) * 9, rnd(i) * 3, 0, 7); x.fill(); }
      var t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(0.4, 0.4); return t;
    };
    var wallM = h.lam({ map: plaster() }), slab = function (pts, hole, z, d) {
      var s = new T3.Shape(pts); if (hole) s.holes.push(new T3.Path(hole));
      var m = new T3.Mesh(new T3.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), wallM); m.position.z = z; m.castShadow = m.receiveShadow = true; out.add(m);
    };
    var add = function (geo, mat, x, y, z) { var m = new T3.Mesh(geo, mat); m.position.set(x, y, z + 0.55); m.castShadow = true; out.add(m); return m; }, box = function (w, ht, d) { return new T3.BoxGeometry(w, ht, d); };
    slab(gable(0), gable(0.24), -2, 4);                                                                                      // เปลือกอาคาร + ซุ้มหน้า
    slab(gable(0.24), [[-0.62, 0.01], [0.62, 0.01], [0.62, 3.05], [0, 3.7], [-0.62, 3.05]].map(V), 1.3, 0.16);   // ผนังหน้า ช่องประตูยอดแหลม
    slab(gable(0.24), null, -2, 0.16);
    var inM = new T3.MeshBasicMaterial({ color: '#3a3431' }), stone = h.lam({ color: '#f4f1ea' }), gold = h.lam({ color: '#f28a1c' });
    add(new T3.PlaneGeometry(1.9, 3.7), inM, 0, 1.85, -0.75);                                                               // ฉากหลังองค์พระ (กลางคืน = ไฟในหอ)
    add(box(1.5, 0.75, 0.7), h.lam({ color: '#7d5a42' }), 0, 0.38, -0.1);
    // พระพุทธรูปปางสมาธิ
    add(box(0.9, 0.16, 0.55), stone, 0, 0.84, -0.1); add(new T3.SphereGeometry(0.4, 14, 8).scale(1.1, 0.42, 0.7), stone, 0, 1.04, -0.05); add(new T3.CylinderGeometry(0.2, 0.27, 0.55, 12), stone, 0, 1.35, -0.12);
    add(new T3.SphereGeometry(0.25, 10, 6).scale(1.15, 0.5, 0.7), stone, 0, 1.6, -0.12); add(new T3.SphereGeometry(0.17, 12, 10), stone, 0, 1.88, -0.1); add(new T3.ConeGeometry(0.08, 0.26, 8), stone, 0, 2.1, -0.1);
    for (var i = 0; i < 8; i++) add(new T3.SphereGeometry(0.1, 6, 5), gold, (i % 4 - 1.5) * 0.2, 0.62 + (i > 3 ? 0.18 : 0), 0.34);
    add(box(0.94, 0.04, 1.1), h.lam({ color: '#c4323a' }), 0, 0.05, 0.75); add(box(1.7, 0.03, 0.7), h.lam({ color: '#35548a' }), 0, 0.05, 1.6);
    add(box(4.6, 0.08, 4.4), h.lam({ color: '#b9bcba' }), 0, 0, 0);
    // ธงชาติด้านหลัง
    add(new T3.CylinderGeometry(0.035, 0.045, 7.4, 6), h.lam({ color: '#eef1f2' }), -0.9, 3.7, -2.7);
    [['#d8343f', 1], ['#ffffff', 1], ['#2d3a7c', 2], ['#ffffff', 1], ['#d8343f', 1]].reduce(function (y, q) { add(box(1.6, 0.16 * q[1], 0.03), h.lam({ color: q[0] }), -0.08, y - 0.08 * q[1], -2.7); return y - 0.16 * q[1]; }, 7.35);
    out.scale.setScalar(k); out.rotation.y = FACE > 0 ? 0 : Math.PI; out.position.set(X, 0, Y - 1 * FACE); g.add(out);
    // ทางเดินคอนกรีตจากถนนถึงประตู + เสาไฟเตี้ย 2 ต้น
    var L = [], y0 = Y + FACE * 2, y1 = Y + FACE * 10, a = Math.min(y0, y1), at = function (d) { return Y + FACE * d; };
    L.push([X - 1.25, a, -0.12, 2.5, 8, 0.13, '#c3c6c4']); for (i = 0; i < 6; i++) L.push([X - 1.25, a + 0.9 + i * 1.25, 0.01, 2.5, 0.06, 0.008, '#9ea3a1']);
    [-1.7, 1.7].forEach(function (q) { L.push([X + q - 0.09, at(9.2) - 0.09, 0, 0.18, 0.18, 1.35, '#a7a294']); });
    // ขอบสวนอิฐส้มตามแนวเกาะกลาง เว้นช่องทางเดิน (เกาะ x 60–106, y 184–204)
    var R = 9.3, pts = [], n; for (n = 0; n <= 40; n++) { var t = n / 40 * Math.PI; pts.push([96 + R * Math.sin(t), Y - R * Math.cos(t)]); } for (n = 0; n <= 40; n++) { t = n / 40 * Math.PI; pts.push([70 - R * Math.sin(t), Y + R * Math.cos(t)]); }
    var seg = []; pts.forEach(function (p, m) { var q = pts[(m + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len > 5) { var gap = (p[1] - Y) * FACE > 0; (gap ? [[p[0], X + 2.1 * Math.sign(p[0] - X)], [X - 2.1 * Math.sign(p[0] - X), q[0]]] : [[p[0], q[0]]]).forEach(function (e) { seg.push([[e[0], p[1]], [e[1], p[1]]]); }); } else if (len > 0.01) seg.push([p, q]); });
    var o3 = new T3.Object3D(), rim = function (w, y, ht, c) { var m = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), h.lam({ color: c }), seg.length); seg.forEach(function (e, n) { var dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1]; o3.position.set((e[0][0] + e[1][0]) / 2, y + ht / 2, (e[0][1] + e[1][1]) / 2); o3.rotation.y = -Math.atan2(dy, dx); o3.scale.set(Math.hypot(dx, dy) + 0.04, ht, w); o3.updateMatrix(); m.setMatrixAt(n, o3.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); };
    rim(0.42, -0.1, 0.52, '#d99a7c'); rim(0.62, 0.42, 0.13, '#eab89d');
    // ต้นไม้และพุ่มไม้ตามภาพ: ต้นใหญ่ใบเขียวด้านหนึ่ง ต้นดอกเหลืองอีกด้าน ปาล์ม ไม้ดัด พุ่มเตี้ย
    var o = new T3.Matrix4(), inst = function (list, c, geo, y) { var m = new T3.InstancedMesh(geo || new T3.IcosahedronGeometry(1, 1), h.lam({ color: c, flatShading: !geo }), list.length); list.forEach(function (q, n) { o.makeScale(q[2], q[2] * (q[4] || 1), q[2]).setPosition(q[0], q[3] === undefined ? q[2] * (y || 0.5) : q[3], q[1]); m.setMatrixAt(n, o); }); m.castShadow = true; g.add(m); }, trunk = [];
    var E1 = X - 9.5 * FACE, W1 = X + 9.5 * FACE;   // ขวามือของคนยืนหน้าหอ = ต้นดอกเหลือง
    var crown = function (x, y, z, s, c) { inst([[x, y, 1.9 * s, z], [x + 1.4 * s, y + 0.5 * s, 1.45 * s, z - 0.4 * s], [x - 1.4 * s, y - 0.3 * s, 1.5 * s, z - 0.3 * s], [x + 0.2 * s, y - 1.2 * s, 1.35 * s, z + 0.5 * s], [x - 0.3 * s, y + 1.3 * s, 1.3 * s, z - 0.5 * s], [x + 0.3 * s, y, 1.3 * s, z + 1.4 * s]], c); trunk.push([x, y, 0.24 * s, z]); };
    var yel = X + 9.5 * FACE, gre = X - 9.5 * FACE; crown(yel, at(1), 4, 1.15, '#f6c21c'); crown(gre, at(0.5), 4.8, 1.3, '#6fae62');
    inst([[yel + 1.2, at(2.6), 0.8, 3.2], [yel - 1.6, at(2.2), 0.7, 3], [yel, at(-1.4), 0.8, 3.1]], '#8dbb55');
    trunk.forEach(function (q) { var m = new T3.Mesh(new T3.CylinderGeometry(q[2] * 0.7, q[2], q[3], 7), h.lam({ color: '#8b6f58' })); m.position.set(q[0], q[3] / 2 - 0.1, q[1]); m.castShadow = true; g.add(m); });
    [[X + 16 * FACE, at(-3)], [X - 17 * FACE, at(-2)]].forEach(function (q) {   // ปาล์ม
      var m = new T3.Mesh(new T3.CylinderGeometry(0.16, 0.28, 4.6, 7), h.lam({ color: '#a08367' })); m.position.set(q[0], 2.2, q[1]); m.castShadow = true; g.add(m);
      for (var f = 0; f < 9; f++) { var leaf = new T3.Mesh(new T3.ConeGeometry(0.32, 2.7, 4).scale(1, 1, 0.25).translate(0, 1.35, 0), h.lam({ color: '#7eb56a' })); leaf.position.set(q[0], 4.4, q[1]); leaf.rotation.set(0, f * 0.7, -1.15 - (f % 3) * 0.28, 'YXZ'); leaf.castShadow = true; g.add(leaf); }
    });
    var low = [], v = function (n) { var z = Math.sin(n * 127.1) * 43758.5453; return z - Math.floor(z); };
    for (i = 0; i < 46; i++) { var bx = 63.5 + v(i) * 39, by = 187 + v(i + 500) * 14, ex = Math.max(0, 70 - bx, bx - 96); if (Math.hypot(ex, by - Y) > 8 || (Math.abs(bx - X) < 4.8 && Math.abs(by - Y) < 5) || Math.abs(bx - X) < 2.3) continue; low.push([bx, by, 0.45 + v(i + 90) * 0.5]); }
    inst(low.filter(function (q, n) { return n % 2; }), '#7fbf6c'); inst(low.filter(function (q, n) { return !(n % 2); }), '#5fa468');
    [-3, 3].forEach(function (q) { inst([[X + q, at(4.6), 0.5, 0.6], [X + q, at(4.6), 0.42, 1.4], [X + q, at(4.6), 0.34, 2.1]], '#4f9560'); inst([[X + q * 1.05, at(6.4), 0.75], [X + q * 1.5, at(6.9), 0.65]], '#a5cf57'); });
    var LB = h.boxes(L, h.lam()); g.add(LB);
    // ไฟกลางคืน: ไฟในหอ ไฟส่องผนัง หัวเสาไฟเตี้ย แสงบนพื้น
    var tips = [-1.7, 1.7].map(function (q) { var m = new T3.Mesh(new T3.BoxGeometry(0.2, 0.3, 0.2), new T3.MeshBasicMaterial()); m.position.set(X + q, 1.45, at(9.2)); g.add(m); return m; });
    var pool = [[X, at(4.6), 15, 0.95], [X - 1.7, at(9.2), 5, 0.8], [X + 1.7, at(9.2), 5, 0.8], [yel, at(1), 11, 0.5], [gre, at(0.5), 11, 0.4]].map(function (q) { var m = new T3.Mesh(new T3.PlaneGeometry(q[2], q[2]).rotateX(-Math.PI / 2), h.glowMat('255,200,120', 0.9)); m.position.set(q[0], 0.1, q[1]); m.renderOrder = 3; m.userData.o = q[3]; g.add(m); return m; });
    var warm = new T3.Mesh(new T3.PlaneGeometry(3.4, 5.4), h.glowMat('255,190,100', 0.8)); warm.position.set(0, 2.2, 1.5); warm.renderOrder = 4; out.add(warm);
    h.night(function (d) {
      wallM.color.setRGB(1 + d * 6, 1 + d * 4.2, 1 + d * 2); inM.color.set('#3a3431').lerp(new T3.Color('#ffc266'), d); stone.color.set('#f4f1ea').multiplyScalar(1 + d * 2.2); gold.color.set('#f28a1c').multiplyScalar(1 + d * 2);
      tips.forEach(function (m) { m.material.color.set('#e9e4d2').lerp(new T3.Color('#ffe3a6'), d); }); pool.forEach(function (m) { m.material.opacity = d * m.userData.o; }); warm.material.opacity = d * 0.55;
    });
    var glowing = [out, LB, warm, tips[0], tips[1]].concat(pool);   // ต้นไม้ พุ่มไม้ ขอบสวน: สว่างขึ้นตามไฟส่องสวน
    g.children.forEach(function (m) { if (glowing.indexOf(m) < 0 && m.material) m.userData.c = m.material.color.clone(); });
    h.night(function (d) { g.children.forEach(function (m) { if (m.userData.c) m.material.color.copy(m.userData.c).multiply(new T3.Color(1 + d * 2.6, 1 + d * 1.8, 1 + d * 0.7)); }); });
    root.add(g);
  }

  // เสาไฟถนน LED แขนโค้ง ยื่นเหนือถนน · กลางคืน: หัวโคมสว่าง ลำแสงจาง ๆ และแสงอุ่นบนพื้น
  function lamps(root, T3, h, list) {
    var POLE = '#4b6059', tube = new T3.TubeGeometry(new T3.CatmullRomCurve3([[0, 4.2, 0], [0, 4.85, 0.1], [0, 5.2, 0.6], [0, 5.3, 1.5]].map(function (p) { return new T3.Vector3(p[0], p[1], p[2]); })), 12, 0.05, 6);
    var pole = h.merge([[new T3.CylinderGeometry(0.05, 0.1, 4.3, 8).translate(0, 2.15, 0), POLE], [new T3.CylinderGeometry(0.17, 0.22, 0.4, 8).translate(0, 0.2, 0), POLE], [new T3.CylinderGeometry(0.09, 0.09, 0.1, 8).translate(0, 1.3, 0), '#2f9e6b'], [tube, POLE], [new T3.BoxGeometry(0.4, 0.1, 1.15).translate(0, 5.32, 1.95), POLE]]);
    var fade = document.createElement('canvas'); fade.width = 4; fade.height = 64; var x = fade.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,214,150,.5)'); gr.addColorStop(1, 'rgba(255,214,150,0)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
    var poleM = h.lam({ vertexColors: true }), led = new T3.MeshBasicMaterial(), ray = new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(fade), transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide }), pool = h.glowMat('255,190,110', 0.7);
    var o = new T3.Matrix4(); [[pole, poleM, 0], [new T3.BoxGeometry(0.32, 0.05, 1).translate(0, 5.25, 1.95), led, 0], [new T3.CylinderGeometry(0.3, 2.3, 5.2, 18, 1, true).translate(0, 2.6, 1.95), ray, 5], [new T3.PlaneGeometry(11, 11).rotateX(-Math.PI / 2).translate(0, 0.05, 1.95), pool, 3]].forEach(function (q) {
      var m = new T3.InstancedMesh(q[0], q[1], list.length); list.forEach(function (l, i) { o.makeRotationY(l[0] > 159 ? Math.PI / 2 : 0).setPosition(l[0], 0, l[1]); m.setMatrixAt(i, o); });
      m.frustumCulled = false; m.renderOrder = q[2]; m.castShadow = q[1] === poleM; root.add(m);
    });
    h.night(function (d) { led.color.set('#eef2ee').lerp(new T3.Color('#fff0c8'), d); ray.opacity = d * 0.4; pool.opacity = d * 0.75; ray.visible = pool.visible = d > 0.02; poleM.color.setScalar(1 + d * 1.2); });
  }

  // ป้าย 3 ระดับของอาคารคลินิกพิเศษ: ไกล = ชื่ออาคาร → กลาง = ชื่อคลินิก → ใกล้ = จุดบริการ (ผู้ใช้กำหนด 23 ธ.ค. 2569)
  // ป้ายคลินิกแบ่งตามตำแหน่งบนผัง · อาคารต้องอยู่ท้ายสุด ให้ zoneOf เจอคลินิกก่อน
  var SPC_NEAR = 8.5, SPC_ZONES = [['คลินิกกระดูก', [40, 99, 20, 9]], ['สุขภาพจิต', [60, 99, 4, 9]], ['ห้องตรวจพิเศษ 1–4', [64, 99, 16, 9]], ['ห้องยา / การเงิน', [40, 84, 12, 11]], ['ซักประวัติ / รอตรวจ', [52, 84, 22, 11]], ['สูติ-นรีเวช', [40, 76, 32, 8]]]
    .map(function (z) { return { name: z[0], label: z[0], r: z[1], plain: true, lod: [SPC_NEAR, 99] }; }).concat({ name: 'คลินิกพิเศษ', label: 'อาคารคลินิกพิเศษ', r: [40, 76, 40, 32], plain: true, b: 'SPC', lod: [0, SPC_NEAR], k: SPC_NEAR + 1 });

  // ป้ายวางกลางพื้นที่ของจุดนั้นพอดี · ชนกันขยับขึ้น/ลงเท่าที่จำเป็นพร้อมเส้นโยง · จุดว่างที่ไม่มีที่วางหรือป้ายกว้างกว่าพื้นที่มาก = ซ่อนจนกว่าจะซูมเข้า
  function place(list, P, top) {
    var out = [], hit = function (b, y) { return out.some(function (o) { return b.x < o.x + o.w + 3 && b.x + b.w + 3 > o.x && y < o.y + o.h + 2 && y + b.h + 2 > o.y; }); };
    list.forEach(function (b) {
      var a = b.a; b.x = b.ax - b.w / 2; b.big = !!a.zoomTo; b.span = 1e9;
      if (a.w) { var xs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(function (c) { return P(a.x + a.w * c[0], a.y + a.d * c[1], 0)[0]; }); b.span = Math.max.apply(0, xs) - Math.min.apply(0, xs); }
    });
    list.sort(function (p, q) { return (q.big - p.big) || ((q.n > 0) - (p.n > 0)) || p.ay - q.ay; });
    list.forEach(function (b) {
      if (!b.n && !b.big && b.w > b.span * 1.2) return;
      var y0 = b.ay - b.h / 2, step = b.h / 2 + 1, max = b.n || b.big ? 8 : 1, y = null;
      for (var i = 0; i <= max && y === null; i++) { if (!hit(b, y0 - i * step)) y = y0 - i * step; else if (i && !hit(b, y0 + i * step)) y = y0 + i * step; }
      if (y === null || y < top) return;
      b.y = y; b.moved = Math.abs(y - y0) > b.h * 0.6; out.push(b);
    });
    return out;
  }

  // ป้ายหน้า รพ. = ป้ายไฟ LED: ตัวเลขเม็ดไฟสีอำพัน กรอบไฟเขียว กลางคืนมีแสงฟุ้งและไฟส่องชื่อโรงพยาบาล
  var led = {
    draw: function (c, n) {
      var W = 1120, H = 400, i; c.setTransform(1, 0, 0, 1, 0, 0); c.shadowBlur = 0; c.fillStyle = '#06120f'; c.fillRect(0, 0, W, H);
      c.strokeStyle = '#2fe08f'; c.lineWidth = 10; c.shadowColor = '#2fe08f'; c.shadowBlur = 26; c.strokeRect(16, 16, W - 32, H - 32);
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#8dffc6'; c.shadowBlur = 16; c.font = '600 92px ' + FONT + ', sans-serif'; c.fillText('ผู้ป่วยใน รพ.', 62, 128); c.fillText('คน', 62, 276);
      c.fillStyle = '#ffc53d'; c.shadowColor = '#ff9d1c'; c.shadowBlur = 34; c.textAlign = 'right'; c.font = '700 310px ' + FONT + ', sans-serif'; c.fillText(n, W - 56, 222); c.shadowBlur = 0;
      c.fillStyle = 'rgba(3,10,8,.5)'; for (i = 0; i < W; i += 8) c.fillRect(i, 0, 2, H); for (i = 0; i < H; i += 8) c.fillRect(0, i, W, 2);   // ตารางเม็ดไฟ
    },
    build: function (root, T3, h, G, list) {
      var mat = h.lam(), cy = (G.y0 + G.y1) / 2, L = G.y1 - G.y0; root.add(h.boxes(list, mat));
      var add = function (geo, m, x, y, z, o) { var p = new T3.Mesh(geo, m); p.position.set(x, z, y); p.renderOrder = o || 0; root.add(p); return p; };
      var halo = add(new T3.PlaneGeometry(L * 1.7, 15).rotateY(Math.PI / 2), h.glowMat('70,235,150', 0.7), G.x + 1.4, cy, 6, 8), wall = add(new T3.PlaneGeometry(L * 1.25, 5).rotateY(Math.PI / 2), h.glowMat('255,214,140', 0.9), G.x + 1.3, cy, 1.2, 8);
      var pool = add(new T3.PlaneGeometry(11, L * 1.35).rotateX(-Math.PI / 2), h.glowMat('255,208,130', 0.8), G.x + 3.4, cy, 0.12, 3), spotM = new T3.MeshBasicMaterial();
      for (var i = 0; i < 4; i++) add(new T3.BoxGeometry(0.4, 0.3, 0.7), spotM, G.x + 2.4, G.y0 + L * (i + 0.5) / 4, 0.12);
      h.night(function (d) { mat.color.setRGB(1 + d * 4.4, 1 + d * 3.3, 1 + d * 1.7); halo.material.opacity = d * 0.5; wall.material.opacity = d * 0.35; pool.material.opacity = d * 0.8; spotM.color.set('#dfe3df').lerp(new T3.Color('#ffe9b8'), d); });
    }
  };

  function landscapePhone() { return innerHeight <= 480 && innerWidth > innerHeight; }

  window.OPD_SKIN = {
    font: FONT, level: { low: '#33b67a', mid: '#ffb020', full: '#f0524b' }, home: { az: Math.PI / 4, pol: ISO }, fov: 11, bright: 0.2, ground: '#c6d3cf', lod: 4.6, line: 0.04, zone: { w: 0.1, 'นัด': '#f7c9dc', 'ทั่วไป': '#b9e0dc' },
    sky: ['#f3f8f7', '#dfeae8'], night: 3,
    lit: { tint: [0.6, 0.08, -0.48], on: 4.4, off: 1.6, chair: 3, wall: 2.4 }, road: 0.28, kerb: '#eef1ef', erbSign: [140, 176.5, 2.9],
    far: { bar: [9, 13], prop: [6.5, 8], chair: [7.5, 9.5], people: [9, 11.5] },   // แท่งสีจางหาย / โต๊ะ / เก้าอี้ / หุ่น ค่อย ๆ โผล่ (พิกเซลต่อเมตร)
    place: place, led: led, slim: 6, detail: 24, fs: function (k) { return k < 11 ? 12 : 11; },
    paint: {
      '#d2e2d5': '#d9e9e0', '#8fa79b': '#bcd6c6', '#9fb0b3': '#c4cfd4', '#bcd6bb': '#c6e2c8', '#e9eeeb': '#f1f4f2', '#dbe4e1': '#eef3f1', '#f7f4ec': '#f7f5ef', '#eef3f3': '#f8fbfb',
      '#dfe9ee': '#e4effa', '#f1f5f3': '#fbfdfc', '#b7c7c3': '#e4ebe8', '#9db3ad': '#c3d3ce', '#7fb0c4': '#93c3dc', '#74868a': '#a9b8bc', '#198754': '#2f9e6b', '#e8eeec': '#edf2f1', '#5fb99a': '#8fd3b9',
      '#d9b98a': '#ecd0a4', '#7fb98a': '#93cf9d', '#69a97c': '#7fc291', '#93c48f': '#a9d9a2', '#24363a': '#46595f'
    },
    free: function (box, mob, hidden) {
      if (mob && landscapePhone()) return { l: hidden ? 0 : 250, r: 6, t: hidden ? 10 : box('.kpis').bottom - 10, b: 14 };   // มือถือแนวนอน: การ์ดอยู่ซ้าย ผังอยู่ขวา
      return mob ? { l: 6, r: 6, t: hidden ? 70 : box('.kpis').bottom + 56, b: box('.player').height + 84 } : { l: hidden ? 60 : 72, r: hidden ? 20 : 402, t: hidden ? 20 : 138, b: hidden ? 20 : box('.player').height + 34 };
    },
    connect: function (E) {
      // ทางเดินไปอาคาร ARI: เดิมเดินกลางถนนรอบวงเวียน → ข้ามทางม้าลายหน้าอาคารผู้ป่วยนอก แล้วเดินทางเท้ารอบนอกวงเวียน
      Object.assign(E.NODES, { X1: [113.8, 175.5], X2: [113.8, 186], X3: [113.8, 212.3], X4: [89, 212.3] });
      E.EDGES.splice(0, E.EDGES.length, ['S', 'A'], ['A', 'W'], ['W', 'ERD'], ['ERD', 'ERB'], ['ERB', 'X1'], ['X1', 'OPD'], ['X1', 'X2'], ['X2', 'X3'], ['X3', 'X4'], ['X4', 'ARI'], ['W', 'TTM'], ['TTM', 'PT']);
      E.WALKS.find(function (w) { return w[0] === 87 && w[1] === 209; }).splice(1, 3, 210.2, 4, 7.8);   // ทางเท้าไม่ล้ำลงถนนวงเวียน
      E.WALKS.push([112.6, 184, 2.4, 29.5], [86.8, 211.1, 25.8, 2.4]);
      E.SITE.find(function (s) { return s.name === 'หอพระ'; }).mute = true;   // ไม่แสดงชื่อ (ผู้ใช้กำหนด 24 ธ.ค. 2569)
      // ศาลพระพรหมและทางเดินใหม่ใช้ที่ของต้นไม้เดิม
      for (var i = E.TREES.length - 1; i >= 0; i--) if (Math.hypot(E.TREES[i][0] - 146, E.TREES[i][1] - 191.2) < 12) E.TREES.splice(i, 1);
      E.LAMPS.splice(E.LAMPS.findIndex(function (l) { return l[0] === 142; }), 1);   // ต้นที่บังป้าย EMERGENCY และชื่ออาคาร
      E.ZONES.splice(E.ZONES.findIndex(function (z) { return z.name === 'คลินิกกระดูก'; }), 1);   // แทนด้วยชุดที่มีป้าย (zoneOf ใช้ตัวแรกที่เจอ)
      E.ZONES.push.apply(E.ZONES, SPC_ZONES);
    },
    extra: function (root, T3, lam, boxes, RZ) {   // ทางม้าลายทุกจุดที่ผู้ป่วยข้ามถนน ยกระดับเสมอทางเท้า
      var L = [], i, z;
      [[112.6, 178, 2.4, 6], [159.8, 178, 2.4, 6], [163, 139.8, 6, 4.4], [163, 167.8, 6, 4.4]].forEach(function (r) {
        L.push([r[0], r[1], -0.1 - RZ, r[2], r[3], RZ + 0.085, '#8f9ba0']);
        for (i = 0; i < 6; i++) L.push(r[3] === 6 ? [r[0], r[1] + 0.25 + i, -0.015, r[2], 0.5, 0.012, '#ffffff'] : [r[0] + 0.25 + i, r[1], -0.015, 0.5, r[3], 0.012, '#ffffff']);
      });
      root.add(boxes(L, lam(), false));
    },
    shrine: function (root, T3, h) { chapel(root, T3, h); brahma(root, T3, h); }, lamps: lamps, dolls: dolls, overlay: overlay
  };
})();
