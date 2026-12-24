/* 3D Monitor ผู้ป่วยนอก (OPD) แบบ 2.5D (isometric) — วาดด้วย canvas ล้วน ไม่ใช้ไลบรารีภายนอก
 *
 * เอนจินวาดผัง/หุ่น/ไทม์ไลน์พอร์ตจาก static/flow.js ของ opd-dashboard-wnk
 * Copyright (c) 2569 นายเผด็จชัย สิงหล โรงพยาบาลวังน้ำเขียว — MIT License
 * (Permission is hereby granted, free of charge, ... ดูข้อความเต็มใน opd-dashboard/opd-dashboard-wnk-main/LICENSE)
 *
 * ข้อมูล: api/opd_flow.php?d=YYYY-MM-DD → visits[{i, s:[[นาทีที่เข้า, ลำดับจุด],...], e:นาทีที่ออก, u, g, d, q, a}]
 * ทุกเฟรมคำนวณว่าเวลาจำลอง T แต่ละ visit อยู่จุดไหน แล้วให้หุ่นเดินไปเก้าอี้ว่างของจุดนั้น
 * รายงานในเมนูขวาคำนวณจากข้อมูลชุดเดียวกันในเบราว์เซอร์ (ไม่มีข้อมูลระบุตัวตน)
 */
(function () {
  'use strict';

  var CFG = window.FLOW;
  var $ = function (id) { return document.getElementById(id); };

  // ผังโรงพยาบาล (อาคาร ห้อง ทางเดิน โต๊ะ ทางเชื่อม) อยู่ที่ assets/js/opd_monitor_layout.js
  var LY = window.OPD_LAYOUT;
  var BLD = LY.BLD, LAYOUT = LY.LAYOUT, ZONES = LY.ZONES, AISLES = LY.AISLES, DECOR = LY.DECOR, PROPS = LY.PROPS, LINKS = LY.LINKS;
  function stadium(x0, x1, y0, y1) {   // สี่เหลี่ยมหัวมน (ปลายครึ่งวงกลมทางแกน x)
    var r = (y1 - y0) / 2, cy = y0 + r, pts = [];
    for (var i = 0; i <= 8; i++) { var t = Math.PI / 2 + i * Math.PI / 8; pts.push([x0 + r + r * Math.cos(t), cy + r * Math.sin(t)]); }
    for (var j = 0; j <= 8; j++) { var u = -Math.PI / 2 + j * Math.PI / 8; pts.push([x1 - r + r * Math.cos(u), cy + r * Math.sin(u)]); }
    return pts;
  }
  // ถนน (เทาเข้ม) · วงเวียนรอบหอพระ (RING ถนน, ISLAND เกาะกลางสนามหญ้า) · LANES = เส้นประกลางถนน
  var ROADS = [
    [163, 60, 6, 180],        // ถนนลาดยางชิดอาคารอุบัติเหตุ ปลาย y = 240 คือทางเข้า รพ.
    [10, 178, 153, 6]         // ถนนเลียบอาคารผู้ป่วยนอก (ผ่านด้านบนของวงเวียน)
  ];
  var RING = stadium(54, 112, 178, 210), ISLAND = stadium(60, 106, 184, 204);
  var RING_LANE = stadium(57, 109, 181, 207);
  var LANES = [[[166, 60], [166, 240]], [[10, 181], [70, 181]], [[96, 181], [163, 181]], RING_LANE.concat([RING_LANE[0]])];
  // ทางเท้า: หน้าอาคารผู้ป่วยนอก/อุบัติเหตุ · ริมถนนลาดยาง · วงเวียน → อาคาร ARI · ทางเข้าแผนไทย/กายภาพ
  var WALKS = [[16, 173, 147, 5], [159, 70, 4, 108], [159, 184, 4, 56], [87, 209, 4, 9], [169, 139.5, 5, 5], [169, 167.5, 5, 5]];
  // ทางเดินของหุ่น: กราฟจุดบนทางเท้า/ถนน — เดินตามเส้นที่สั้นที่สุด (route) · S = ทางเข้า รพ. · K–R3 = ตามวงเวียน
  var NODES = {
    S: [161, 240], A: [161, 181], W: [161, 175.5], ERD: [159, 175.5], ERB: [139, 175.5], OPD: [85, 175.5],
    K: [100, 181], R1: [109, 194], R2: [105, 203], R3: [89, 207], ARI: [89, 214], TTM: [161, 170], PT: [161, 142]
  };
  var EDGES = [['S', 'A'], ['A', 'W'], ['W', 'ERD'], ['ERD', 'ERB'], ['ERB', 'OPD'], ['A', 'K'], ['K', 'R1'], ['R1', 'R2'],
    ['R2', 'R3'], ['R3', 'ARI'], ['W', 'TTM'], ['TTM', 'PT']];
  // อาคารอื่นในแผนผัง (ไม่มีจุดบริการ): รูปหลายเหลี่ยม [x, y], สูง h, สี c = [หลังคา, ผนังซ้าย, ผนังขวา]
  var GREY = ['#dfe5ea', '#c3ced8', '#aebbc7'], GOLD = ['#f3d98b', '#dcb75a', '#c79f3f'];
  var SITE = [
    { name: 'อาคารจอดรถ', h: 3.2, c: GREY, sign: [78, 246],
      pts: [[40, 216], [70, 216], [70, 238], [76, 238], [76, 250], [40, 250]] },
    { name: 'อาคารอเนกประสงค์', h: 2.8, c: GREY, sign: [46, 196], pts: [[12, 187], [44, 187], [44, 203], [12, 203]] },
    { name: 'หอพระ', h: 1.2, c: GOLD, sign: [83, 201.5], pts: stadium(71, 95, 188, 200) }
  ];
  // ป้ายทางเข้า รพ. (กำแพงป้ายชื่อ + จอภาพด้านบน + พุ่มไม้) — โมเดล 3D วาดใน drawGate
  var GATE = { x: 156.3, y0: 198, y1: 214 };
  var TREES = [[48, 191], [124, 191], [20, 140], [40, 134],
    [140, 20], [156, 38], [174, 58], [142, 76], [176, 96], [148, 112], [176, 120], [130, 50], [112, 94], [92, 94],
    [26, 214], [30, 230], [82, 256], [100, 240], [116, 236], [124, 214], [118, 200], [140, 200], [182, 222], [146, 230]];
  for (var ty = 190; ty <= 230; ty += 10) TREES.push([172, ty]);   // ริมถนนลาดยางฝั่งตรงข้าม
  // สีพื้นเข้มพอให้แยกห้องได้ชัดบนจอใหญ่ แต่ยังอ่อนกว่าหุ่น
  var FLOOR = {
    hall: '#e8edf2', lab: '#e3dbf7', room: '#d6e5fa', rx: '#d3eedf', xray: '#d9e2ee',
    er: '#f8d8d5', room2: '#d2ecf2', ttm: '#efe3c3', decor: '#dde3ea',
    walk: '#d5efe0', appt: '#d5e3fa', ped: '#f9e3c3', roomA: '#cadcf9', spc: '#f3dcea',
    exit: '#f8ecc4'   // รอรับใบนัด: สีต่างจากรอส่งตรวจให้เห็นเขตชัด
  };
  var WALL_TOP = '#15803d';

  // ------------------------------------------------------------------ แสงตามเวลา
  // แสงกลางวัน 0–1 จากเวลาที่เลือก (นาทีนับจากเที่ยงคืน): สว่างเต็ม 06:50–17:10 · มืดก่อน 05:40 / หลัง 18:20 (ไทย ช่วง พ.ย.)
  function smooth01(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function daylight(T) { var h = T / 60; return Math.min(smooth01((h - 5.7) / 1.1), 1 - smooth01((h - 17.2) / 1.1)); }
  // เสาไฟถนน: ริมทางเท้าหน้าอาคาร และทางเท้าริมถนนลาดยาง
  var LAMPS = [];
  for (var lx = 22; lx <= 155; lx += 15) LAMPS.push([lx, 177.6]);
  for (var ly = 76; ly <= 236; ly += 16) if (ly < 196 || ly > 216) LAMPS.push([160.2, ly]);

  var COL = { ok: '#1fa463', mid: '#f59e0b', high: '#e5484d' };
  var COL_TEXT = { mid: '#b45309', high: '#c9302c' };   // same hues, dark enough for text (>= 4.5:1 on white)
  // ความหนาแน่น = คนในโซน ÷ ที่นั่ง · < 45% ว่าง · 45–79% ปานกลาง · ≥ 80% แน่น
  var DENS = { low: { c: '#1fa463', t: 'ว่าง' }, mid: { c: '#f59e0b', t: 'ปานกลาง' }, full: { c: '#e5484d', t: 'แน่น' } };
  function densLevel(r) { return r >= 0.8 ? 'full' : r >= 0.45 ? 'mid' : 'low'; }
  function median(xs) {
    if (!xs.length) return 0;
    var a = xs.slice().sort(function (p, q) { return p - q; }), m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function pct(xs, p) {
    if (!xs.length) return 0;
    var a = xs.slice().sort(function (x, y) { return x - y; });
    return a[Math.min(a.length - 1, Math.floor(p * a.length))];
  }
  // สีเสื้อ = ความเร่งด่วน (u จาก API) · กางเกง = เพศ
  var SHIRT = { 1: '#dc2626', 2: '#f97316', 3: '#facc15', 4: '#22c55e', 5: '#0d9488', 6: '#8b5cf6' };
  var PANTS = { 1: '#3b82f6', 2: '#a78bfa', 0: '#64748b' };   // หญิง = ม่วงอ่อน ไม่ชนสีชมพูของผู้ป่วยนัด
  // สีตัวหุ่น = ประเภทผู้ป่วย (นัด ชมพู / walk-in เขียว) · ระดับ 1–3 (วิกฤต–เร่งด่วน) คงสีความเร่งด่วนไว้ให้เห็นก่อน
  var SIDE = { 1: '#ec4899', 0: '#0d9488' };
  function shirtOf(p) { return p.u >= 1 && p.u <= 3 ? SHIRT[p.u] : SIDE[p.ap ? 1 : 0]; }
  var MOOD = { mid: '😤', high: '😡' };
  var URG_NAME = { 1: 'วิกฤต', 2: 'ฉุกเฉิน', 3: 'เร่งด่วน', 4: 'กึ่งเร่งด่วน', 5: 'ทั่วไป', 6: 'สูงอายุ / พระภิกษุ / ผู้พิการ' };
  var hover = null;
  function level(mins, target) {
    if (mins <= target) return 'ok';
    return mins >= target * 1.5 ? 'high' : 'mid';
  }
  // รอปิดสิทธิ์ที่ห้องเก็บเงิน 014 (API ส่งนาทีที่เริ่ม) · เกิน CLOSE_MAX นาที = ค้างรอเจ้าหน้าที่ปิดสิทธิ์ ไม่คิดเป็นผู้ป่วยใน รพ./เวลารอ/ความหนาแน่น
  var CLOSE_MAX = 30;   // ผู้ใช้ให้กลับเป็น 30 นาที 15 ธ.ค. 2569 (14 ธ.ค. ลองใช้ 60)
  function closing(p) { return p.cl !== undefined && state.T >= p.cl; }
  // ค้างในระบบ: หลัง 16:30 ไม่มีความเคลื่อนไหวใน HOSxP เกิน 3 ชม. (API ส่งนาทีที่เริ่ม)
  function stuck(p) { return p.k !== undefined && state.T >= p.k; }
  function parked(p) { return stuck(p) || closing(p) && state.T - p.cl > CLOSE_MAX; }
  function isWait(a) { return !a.nowait && !a.L.room; }

  // ------------------------------------------------------------------ สถานะ
  var canvas = $('map'), ctx = canvas.getContext('2d');
  var tlc = $('timeline'), tctx = tlc.getContext('2d');

  var data = null, areas = [], people = new Map(), occ = null;
  var state = {
    date: CFG.date, live: CFG.date === CFG.today, playing: true, speed: 60,
    T: 6 * 60, lastT: null, dep: '', find: null, findAt: 0, track: null, follow: false, followAt: 0
  };

  var cam = { k: 12, ox: 0, oy: 0 };
  var W = 0, H = 0, DPR = 1;
  var C30 = Math.cos(Math.PI / 6), S30 = 0.5, ZK = 0.95;
  function P(x, y, z) {
    return [cam.ox + (x - y) * C30 * cam.k, cam.oy + ((x + y) * S30 - (z || 0) * ZK) * cam.k];
  }
  // จุดบนพื้น (x, y) กว้างราว r เมตร อยู่ในจอไหม — เผื่อด้านล่างให้ของสูง (ผนัง เสาไฟ ~4 ม.) ที่ฐานพ้นจอแต่ยอดยังเห็น
  function onScreen(x, y, r) {
    var s = P(x, y, 0), m = (r + 1) * cam.k;
    return s[0] > -m && s[0] < W + m && s[1] > -m && s[1] < H + m + 4 * cam.k;
  }

  // ------------------------------------------------------------------ เรขาคณิต
  var spare = 0;
  function spareSpot(id) {   // จุดที่ไม่มีในผัง — เรียงหลังอาคารผู้ป่วยนอก
    var L = { r: [90 + spare++ * 7, 92, 6, 6], kind: 'hall', spare: true };
    LAYOUT[id] = L;
    return L;
  }

  // พื้นที่ของโต๊ะคอม (PROPS t: desk) รวมเก้าอี้ผู้ป่วยหน้าโต๊ะและเจ้าหน้าที่ — ขนาดตาม propParts()
  function deskParts(o) {
    var y2 = o.dir === 'y' || o.dir === 'y-';
    return { box: y2 ? [o.x - 1.1, o.y, o.x + 1.1, o.y + 1] : [o.x, o.y - 1.1, o.x + 1, o.y + 1.1],
      pts: y2 ? [[o.x, o.dir === 'y-' ? o.y + 1.6 : o.y - 0.6], [o.x, o.dir === 'y-' ? o.y - 0.7 : o.y + 1.7]]
        : o.dir === 'x-' ? [[o.x - 0.6, o.y], [o.x + 1.7, o.y]] : [[o.x + 1.6, o.y], [o.x - 0.7, o.y]] };
  }
  function onDesk(x, y) {
    return PROPS.some(function (o) {
      if (o.t !== 'desk') return false;
      var d = deskParts(o), b = d.box;
      return (x > b[0] - 0.35 && x < b[2] + 0.35 && y > b[1] - 0.35 && y < b[3] + 0.35) ||
        d.pts.some(function (q) { return Math.hypot(q[0] - x, q[1] - y) < 0.7; });
    });
  }

  function buildAreas() {
    spare = 0;
    areas = data.areas.map(function (a) {
      var L = LAYOUT[a.id] || spareSpot(a.id);
      var r = L.r, x = r[0], y = r[1], w = r[2], d = r[3];
      var bld = BLD[L.b] || BLD.OPD, door = L.door || bld.door;
      // L.seats = วางเก้าอี้เองทีละตัว [x, y, ทิศที่หัน?] แทนการเรียงอัตโนมัติ
      var seats = L.seats ? L.seats.map(function (s) { return s.slice(); }) : [], grid = [];
      if (L.front || L.stand) {
        // หน้าห้องตรวจ: เก้าอี้ชิดด้านประตูห้อง ที่เหลือยืนเรียงเป็นแถว (ใกล้ประตูก่อน) · โถงรอ: ยืนอย่างเดียว
        var fx1 = L.front === 'x+', gap = L.front ? 0.75 : 0.95;
        for (var ci = 0; !L.seats && ci < (L.cap || 0); ci++) seats.push(fx1 ? [x + w - 0.8, y + 0.7 + ci * 1.1] : [x + 0.9 + ci * 1.3, y + d - 0.8]);
        for (var gy = y + (L.counter || L.desk ? 2.2 : 0.6); gy <= y + d - 0.5; gy += gap) {   // มีเคาน์เตอร์: ยืนหน้าเคาน์เตอร์
          for (var gx = x + 0.6; gx <= x + w - 0.5; gx += gap) {
            if (seats.every(function (s) { return Math.hypot(s[0] - gx, s[1] - gy) > 0.7; })) grid.push([gx, gy]);
          }
        }
        grid.sort(function (p, q) { return fx1 ? q[0] - p[0] : L.front === 'y-' ? p[1] - q[1] : q[1] - p[1]; });
      } else if (L.seats) {
        // วางเองแล้ว
      } else if (L.room) {
        // จุดยืนในห้องตรวจ: เก้าอี้ผู้ป่วยหน้าโต๊ะ + ที่ว่างฝั่ง −x (เตียงชิดผนัง +x ด้านหลัง)
        seats = [[x + w / 2, y + d - 3.2], [x + 1.0, y + 1.3], [x + 1.0, y + 2.4], [x + 2.0, y + 1.3], [x + 2.0, y + 2.4]];
      } else if (L.face === 'x-') {   // แถวเก้าอี้หันไปทาง −x: แถวห่างกันตามแกน x ทางเดินกลางตามแกน y
        for (var fx = x + (L.top || 1.2); fx <= x + w - 0.9; fx += 2.0) {
          for (var fy = y + 1.0; fy <= y + d - 0.9; fy += 1.45) {
            if (fy > y + d / 2 - 0.7 && fy < y + d / 2 + 0.5) continue;
            seats.push([fx, fy]);
          }
        }
      } else {
        var top = L.top || (L.counter ? 2.7 : 1.4), sx = 1.45, sy = 2.0;   // top = เว้นแถวหน้าไว้ให้โต๊ะ/เคาน์เตอร์
        for (var yy = y + top; yy <= y + d - 1.0; yy += sy) {
          for (var xx = x + 1.2; xx <= x + w - 0.9; xx += sx) {
            if (xx > x + w / 2 - 0.7 && xx < x + w / 2 + 0.5) continue;   // ทางเดินกลาง
            seats.push([xx, yy]);
          }
        }
      }
      if (L.rev) seats.reverse();
      // ไม่วางเก้าอี้/ที่ยืนทับโต๊ะคอม เก้าอี้ผู้ป่วยหน้าโต๊ะ และเจ้าหน้าที่ (PROPS)
      seats = seats.filter(function (s) { return !onDesk(s[0], s[1]); });
      grid = grid.filter(function (s) { return !onDesk(s[0], s[1]); });
      if (L.cap && !L.room) seats = seats.slice(0, L.cap);   // วาดเก้าอี้ไม่เกินจำนวนจริง (ห้องเล็กวาดได้น้อยกว่า)
      var stand = grid;
      if (!L.front && !L.stand) for (var k = 0; k < 4; k++) {
        var off = [[0.6, 0.85], [0, 0.85], [0.6, 0.0], [0.3, 0.42]][k];
        seats.forEach(function (s) {
          var px = s[0] + off[0], py = s[1] + off[1];
          if (px < x + w - 0.4 && py < y + d - 0.4) stand.push([px, py]);
        });
      }
      return {
        id: a.id, name: a.name, title: a.name.replace(/^หน้า(?=ห้องตรวจ)/, ''),   // title = ชื่อในการ์ด/รายงาน (รวมคนรอและคนในห้อง) · name = ตำแหน่งของผู้ป่วยแต่ละคน
        target: a.target, nowait: !!a.nowait, deps: a.deps || [], L: L,
        x: x, y: y, w: w, d: d, cx: x + w / 2, cy: y + d / 2,
        chairs: L.queue ? [] : L.room ? seats.slice(0, 1) : seats, spots: seats.concat(stand.filter(function (s) { return !onDesk(s[0], s[1]); })), used: [],   // ห้องตรวจ: เก้าอี้ผู้ป่วยตัวเดียว
        door: door, node: L.node || bld.node, n: 0, avg: 0, max: 0
      };
    });
    // ช่วงเปิดบริการของแต่ละจุด = ผู้ป่วยคนแรกเข้า → คนสุดท้ายออก (ใช้แสดงเจ้าหน้าที่ประจำโต๊ะ)
    data.visits.forEach(function (v) {
      v.s.forEach(function (sg, i) {
        var a = areas[sg[1]], end = i + 1 < v.s.length ? v.s[i + 1][0] : v.e;
        if (!a) return;
        a.open = a.open ? [Math.min(a.open[0], sg[0]), Math.max(a.open[1], end)] : [sg[0], end];
      });
    });
  }

  // ------------------------------------------------------------------ จำลอง
  function visible(v) { return !state.dep || v.d === state.dep; }

  function whereAt(v, T) {
    if (T < v.s[0][0] || T >= v.e) return null;
    var seg = v.s[0];
    for (var i = 1; i < v.s.length; i++) {
      if (v.s[i][0] <= T) seg = v.s[i]; else break;
    }
    return seg;
  }

  function freeSpot(a) {
    for (var i = 0; i < a.used.length; i++) if (!a.used[i]) return i;
    return a.used.length;
  }

  function spotPos(a, i) {
    if (i < a.spots.length) return a.spots[i];
    var h = Math.sin(i * 12.9898) * 43758.5453, f = h - Math.floor(h);
    var g = Math.sin(i * 78.233) * 12345.678, e = g - Math.floor(g);
    return [a.x + 0.6 + f * (a.w - 1.2), a.y + 0.6 + e * (a.d - 1.2)];
  }

  // เส้นทางสั้นสุดบนกราฟทางเดินจาก node a ไป b (Dijkstra — กราฟเล็ก คำนวณครั้งเดียวแล้วจำไว้)
  var ROUTES = {};
  function route(a, b) {
    var key = a + '>' + b;
    if (!ROUTES[key]) {
      var dist = {}, prev = {}, todo = Object.keys(NODES);
      todo.forEach(function (n) { dist[n] = Infinity; });
      dist[a] = 0;
      while (todo.length) {
        todo.sort(function (p, q) { return dist[p] - dist[q]; });
        var u = todo.shift();
        if (u === b || dist[u] === Infinity) break;
        EDGES.forEach(function (e) {
          var v = e[0] === u ? e[1] : e[1] === u ? e[0] : null;
          if (!v) return;
          var d = dist[u] + Math.hypot(NODES[u][0] - NODES[v][0], NODES[u][1] - NODES[v][1]);
          if (d < dist[v]) { dist[v] = d; prev[v] = u; }
        });
      }
      var path = [];
      for (var n = b; n; n = prev[n]) path.unshift(NODES[n]);
      ROUTES[key] = path;
    }
    return ROUTES[key].slice();   // p.path ถูก shift ระหว่างเดิน — ห้ามแชร์ array
  }
  // ย้ายอาคาร: ออกประตูจุด a → ทางเดิน → เข้าประตูจุด b · อาคารที่มีทางเดินเชื่อม (LINKS) เดินผ่านทางเชื่อม ไม่ออกถนน
  // อาคาร inner (คลินิกพิเศษ) เข้าออกผ่านอาคารแม่เท่านั้น
  function linkPts(A, B) {
    for (var i = 0; i < LINKS.length; i++) {
      var l = LINKS[i];
      if (l.a === A && l.b === B) return l.pts.slice();
      if (l.a === B && l.b === A) return l.pts.slice().reverse();
    }
    return null;
  }
  function hop(A, B, a, b) {   // a, b = จุดบริการต้นทาง/ปลายทาง (null = ใช้ประตูอาคาร)
    var d = linkPts(A, B);
    if (d) return d;
    var inn, p1, p2;
    if ((inn = BLD[A].inner)) { p1 = linkPts(A, inn); p2 = hop(inn, B, null, b); return p1.concat(navBetween(inn, p1, p2), p2); }
    if ((inn = BLD[B].inner)) { p1 = hop(A, inn, a, null); p2 = linkPts(inn, B); return p1.concat(navBetween(inn, p1, p2), p2); }
    var da = a ? a.door : BLD[A].door, db = b ? b.door : BLD[B].door;
    return [da].concat(route(a ? a.node : BLD[A].node, b ? b.node : BLD[B].node), [db]);
  }
  function link(a, b) { return hop(a.L.b, b.L.b, a, b); }
  function fromGate(ta) {      // เข้า รพ. → จุดแรก
    var inn = BLD[ta.L.b].inner;
    return inn ? route('S', BLD[inn].node).concat([BLD[inn].door], linkPts(inn, ta.L.b)) : route('S', ta.node).concat([ta.door]);
  }
  function toGate(src) {       // ออกจาก รพ.
    var inn = BLD[src.L.b].inner;
    return inn ? linkPts(src.L.b, inn).concat([BLD[inn].door], route(BLD[inn].node, 'S')) : [src.door].concat(route(src.node, 'S'));
  }

  // ------------------------------------------------------------------ เดินในอาคาร
  // ตาราง 0.5 หน่วยต่ออาคาร: ผนังที่วาด (WALLS) กั้นการเดินข้ามช่อง · ช่องประตูเดินผ่านได้ · ในจุดบริการ/ห้องคิดค่าเดินแพงกว่าทางเดิน
  // → คนเดินตามทางเดิน เข้าออกทางประตูห้อง ไม่ทะลุผนัง · ระยะจากทุกช่องไปเป้าหมายคำนวณครั้งเดียว (Dijkstra) แล้วจำไว้
  var WALLS = [], NAV = {}, NAV_CS = 0.5, NAV_AREA_COST = 7;
  function navGrid(b) {
    if (NAV[b]) return NAV[b];
    var r = BLD[b].r, cs = NAV_CS, nx = Math.round(r[2] / cs), ny = Math.round(r[3] / cs), N = nx * ny;
    var g = { x0: r[0], y0: r[1], nx: nx, ny: ny, cost: new Float32Array(N), bR: new Uint8Array(N), bD: new Uint8Array(N), fields: {} };
    var inArea = function (x, y) {
      return areas.some(function (a) { return a.L.b === b && x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.d; });
    };
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
      g.cost[i + j * nx] = inArea(r[0] + (i + 0.5) * cs, r[1] + (j + 0.5) * cs) ? NAV_AREA_COST : 1;
      if (navSolid(b, r[0] + (i + 0.5) * cs, r[1] + (j + 0.5) * cs)) g.cost[i + j * nx] = 90;   // โต๊ะ/เก้าอี้
      else if (navRoom(b, r[0] + (i + 0.5) * cs, r[1] + (j + 0.5) * cs)) g.cost[i + j * nx] = 30;
    }
    // ผนังแนว x (y คงที่) กั้นการเดินลง (j → j+1) · ผนังแนว y (x คงที่) กั้นการเดินขวา (i → i+1)
    WALLS.forEach(function (w) {
      if (w[1] === w[3]) {
        var jw = Math.floor((w[1] - r[1]) / cs - 0.5);
        if (jw < 0 || jw >= ny - 1) return;
        for (var i2 = 0; i2 < nx; i2++) {
          var cx = r[0] + (i2 + 0.5) * cs;
          if (cx >= w[0] - 0.01 && cx <= w[2] + 0.01) g.bD[i2 + jw * nx] = 1;
        }
      } else {
        var iw = Math.floor((w[0] - r[0]) / cs - 0.5);
        if (iw < 0 || iw >= nx - 1) return;
        for (var j2 = 0; j2 < ny; j2++) {
          var cy = r[1] + (j2 + 0.5) * cs;
          if (cy >= w[1] - 0.01 && cy <= w[3] + 0.01) g.bR[iw + j2 * nx] = 1;
        }
      }
    });
    NAV[b] = g;
    return g;
  }
  function navCell(g, x, y) {
    var i = Math.max(0, Math.min(g.nx - 1, Math.floor((x - g.x0) / NAV_CS)));
    var j = Math.max(0, Math.min(g.ny - 1, Math.floor((y - g.y0) / NAV_CS)));
    return [i, j];
  }
  // เดินจาก (i,j) ไป (i+di, j+dj) ได้ไหม — แนวทแยงต้องผ่านได้ทั้งสองทางอ้อม (ไม่ตัดมุมผนัง)
  function navOk(g, i, j, di, dj) {
    var nx = g.nx, i2 = i + di, j2 = j + dj;
    if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= g.ny) return false;
    var h = function (a, b, d) { return d > 0 ? !g.bR[a + b * nx] : !g.bR[a - 1 + b * nx]; };
    var v = function (a, b, d) { return d > 0 ? !g.bD[a + b * nx] : !g.bD[a + (b - 1) * nx]; };
    if (!dj) return h(i, j, di);
    if (!di) return v(i, j, dj);
    return h(i, j, di) && v(i2, j, dj) && v(i, j, dj) && h(i, j2, di);
  }
  var NAV_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function navField(g, tx, ty) {
    var c = navCell(g, tx, ty), key = c[0] + ',' + c[1];
    if (g.fields[key]) return g.fields[key];
    // Float64: Float32 ปัดค่าระยะลง ทำให้ d > dist[k] เป็นจริงแล้วข้ามช่องทิ้ง (เคยค้นได้แค่ ~77 ช่อง → เดินตรงทะลุผนัง)
    var nx = g.nx, N = nx * g.ny, dist = new Float64Array(N).fill(Infinity), heap = [];
    var push = function (d, k) {
      heap.push([d, k]);
      for (var n = heap.length - 1; n > 0;) { var p2 = (n - 1) >> 1; if (heap[p2][0] <= heap[n][0]) break; var t = heap[p2]; heap[p2] = heap[n]; heap[n] = t; n = p2; }
    };
    var pop = function () {
      var top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (var n = 0; ;) {
          var l = 2 * n + 1, rr = l + 1, m = n;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr;
          if (m === n) break;
          var t = heap[m]; heap[m] = heap[n]; heap[n] = t; n = m;
        }
      }
      return top;
    };
    var start = c[0] + c[1] * nx;
    dist[start] = 0; push(0, start);
    while (heap.length) {
      var it = pop(), d = it[0], k = it[1];
      if (d > dist[k]) continue;
      var i = k % nx, j = (k - i) / nx;
      for (var q = 0; q < 8; q++) {
        var di = NAV_DIRS[q][0], dj = NAV_DIRS[q][1];
        if (!navOk(g, i, j, di, dj)) continue;
        var k2 = k + di + dj * nx, nd = d + (di && dj ? 1.414 : 1) * (g.cost[k] + g.cost[k2]) / 2;
        if (nd < dist[k2]) { dist[k2] = nd; push(nd, k2); }
      }
    }
    g.fields[key] = dist;
    return dist;
  }
  // เส้นทางในอาคาร b จาก (sx, sy) ถึง (tx, ty): ไล่ลงตามระยะทีละช่อง แล้วตัดจุดที่อยู่แนวเดียวกันทิ้ง
  function navPath(b, sx, sy, tx, ty) {
    if (!BLD[b]) return [[tx, ty]];
    var g = navGrid(b), dist = navField(g, tx, ty), nx = g.nx;
    var c = navCell(g, sx, sy), i = c[0], j = c[1];
    if (!isFinite(dist[i + j * nx])) return [[tx, ty]];   // ไปไม่ถึง (ผนังปิด) → เดินตรงแบบเดิม
    // เริ่มที่กึ่งกลางช่องของตัวเอง — ไม่งั้นช่วงแรกตัดตรงจากตำแหน่งจริงไปจุดเลี้ยวแรก แล้วเฉียดขอบประตูทะลุผนัง
    var pts = [[g.x0 + (i + 0.5) * NAV_CS, g.y0 + (j + 0.5) * NAV_CS]], pd = null;
    for (var guard = 0; guard < 4000 && dist[i + j * nx] > 0; guard++) {
      var best = null, bd = dist[i + j * nx];
      for (var q = 0; q < 8; q++) {
        var di = NAV_DIRS[q][0], dj = NAV_DIRS[q][1];
        if (!navOk(g, i, j, di, dj)) continue;
        var dd = dist[i + di + (j + dj) * nx];
        if (dd < bd) { bd = dd; best = q; }
      }
      if (best === null) break;
      if (pd !== null && pd !== best) pts.push([g.x0 + (i + 0.5) * NAV_CS, g.y0 + (j + 0.5) * NAV_CS]);   // จุดเลี้ยว
      pd = best; i += NAV_DIRS[best][0]; j += NAV_DIRS[best][1];
    }
    pts.push([tx, ty]);
    return pts;
  }
  // ยังเดินอยู่นอกอาคาร b (บนถนน/ทางเชื่อม) แล้วมีย้ายจุดใหม่ → เดินเส้นเดิมให้จบก่อน แล้วค่อยเริ่มเส้นใหม่จากปลายเส้นเดิม
  // (ไม่งั้นเส้นใหม่เริ่มจากตำแหน่งนอกอาคาร แล้วเดินตรงทะลุผนังนอก)
  function carry(p, b) {
    var r = BLD[b].r, inside = p.x > r[0] && p.x < r[0] + r[2] && p.y > r[1] && p.y < r[1] + r[3];
    if (inside || !p.path || !p.path.length) return { keep: [], s: [p.x, p.y] };
    return { keep: p.path.slice(), s: p.path[p.path.length - 1] };
  }
  // ------------------------------------------------------------------ ตัวตรวจผัง (?navcheck=1)
  // แก้ผังใน opd_monitor_layout.js แล้วเปิดหน้าด้วย ?navcheck=1 → ตรวจทุกเส้นทางระหว่างจุดในอาคารเดียวกัน
  // และจากประตู/ทางเชื่อมเข้าแต่ละจุด ว่าไม่ทะลุผนัง ไปถึงได้ ที่นั่ง/ที่ยืนไม่ทับผนัง และประตูห้องอยู่บนขอบห้อง
  // ผล: console (ตาราง) + window.__navcheck + ชื่อแท็บขึ้นต้น [navcheck OK] หรือ [navcheck FAIL n]
  var NAVCHECK = /[?&]navcheck=1/.test(location.search), navChecked = false;
  function wallHit(p, q) {   // ส่วน p→q ตัดผนังเส้นไหน (ตัดผ่านจริง ไม่นับแตะปลาย)
    for (var i = 0; i < WALLS.length; i++) {
      var w = WALLS[i], t, c;
      if (w[1] === w[3]) {
        if ((p[1] - w[1]) * (q[1] - w[1]) >= 0) continue;
        t = (w[1] - p[1]) / (q[1] - p[1]); c = p[0] + t * (q[0] - p[0]);
        if (c > w[0] + 0.01 && c < w[2] - 0.01) return w;
      } else {
        if ((p[0] - w[0]) * (q[0] - w[0]) >= 0) continue;
        t = (w[0] - p[0]) / (q[0] - p[0]); c = p[1] + t * (q[1] - p[1]);
        if (c > w[1] + 0.01 && c < w[3] - 0.01) return w;
      }
    }
    return null;
  }
  // เดินเลี่ยงเก้าอี้/โต๊ะ และถึงที่นั่งโดยไม่ตัดผ่านแถวเก้าอี้ (เดิม: เดินถึงกลางจุดแล้วตัดตรงไปที่นั่ง)
  function navSolid(b, x, y) {
    var hit = function (bx) { return x > bx[0] - 0.2 && x < bx[2] + 0.2 && y > bx[1] - 0.2 && y < bx[3] + 0.2; }, near = function (c) { return Math.hypot(c[0] - x, c[1] - y) < 0.42; };
    if (PROPS.some(function (o) { if (o.t === 'chair') return near([o.x, o.y]); var d = deskParts(o); return hit(d.box) || d.pts.some(near); })) return true;
    return areas.some(function (a) {
      if (a.L.b !== b || x < a.x - 0.5 || x > a.x + a.w + 0.5 || y < a.y - 0.5 || y > a.y + a.d + 0.5) return false;
      var w = Math.min(a.L.counter ? 7 : 2.8, a.w - (a.L.counter ? 2 : 1.6)), l = a.x + (a.w - w) / 2;
      return a.chairs.some(near) || !!a.L.counter && hit([l, a.y + 0.9, l + w, a.y + 1.6]) || !!a.L.desk && hit([l, a.y + 0.9, l + w, a.y + 2]) || !!a.L.room && hit([l, a.y + a.d - 2.4, l + w, a.y + a.d - 1.3]);
    });
  }
  function navRoom(b, x, y) { return areas.some(function (a) { return a.L.b === b && a.L.room && x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.d; }); }   // ห้องตรวจไม่ใช่ทางผ่าน
  function seatLeg(p, a) {   // เปลี่ยนช่วงสุดท้ายในอาคารปลายทาง ให้เดินถึงที่นั่งของตัวเองโดยตรง
    var r = BLD[a.L.b].r, q = p.path, i = q.length;
    while (i > 0 && q[i - 1][0] >= r[0] - 0.01 && q[i - 1][0] <= r[0] + r[2] + 0.01 && q[i - 1][1] >= r[1] - 0.01 && q[i - 1][1] <= r[1] + r[3] + 0.01) i--;
    var s = i ? q[i] || q[i - 1] : [p.x, p.y];
    return q.slice(0, i ? i + 1 : 0).concat(navPath(a.L.b, s[0], s[1], p.tx, p.ty));
  }
  function navCheck() {
    var bad = [], routes = 0;
    var check = function (b, s, t, label) {
      routes++;
      var pts = [s].concat(navPath(b, s[0], s[1], t[0], t[1]));
      if (pts.length === 2 && wallHit(s, t)) { bad.push({ type: 'ไปไม่ถึง (เดินตรงทะลุผนัง)', where: label }); return; }
      for (var i = 1; i < pts.length; i++) {
        var w = wallHit(pts[i - 1], pts[i]);
        if (w) { bad.push({ type: 'ทะลุผนัง', where: label, wall: w.map(function (v) { return +v.toFixed(2); }).join(',') }); return; }
      }
    };
    areas.forEach(function (a) {
      areas.forEach(function (b) { if (a !== b && a.L.b === b.L.b) check(a.L.b, [a.cx, a.cy], [b.cx, b.cy], a.id + ' → ' + b.id); });
      // ประตูอาคาร + ปลายทางเชื่อมที่อยู่ในอาคารนี้
      var ent = [BLD[a.L.b].door];
      LINKS.forEach(function (l) { if (l.a === a.L.b) ent.push(l.pts[0]); if (l.b === a.L.b) ent.push(l.pts[l.pts.length - 1]); });
      ent.forEach(function (e) {
        check(a.L.b, e, [a.cx, a.cy], 'ประตู ' + e.join(',') + ' → ' + a.id);
        check(a.L.b, [a.cx, a.cy], e, a.id + ' → ประตู ' + e.join(','));
      });
      a.spots.forEach(function (s, i) {
        WALLS.forEach(function (w) {
          var on = w[1] === w[3] ? Math.abs(s[1] - w[1]) < 0.25 && s[0] > w[0] - 0.05 && s[0] < w[2] + 0.05
                                 : Math.abs(s[0] - w[0]) < 0.25 && s[1] > w[1] - 0.05 && s[1] < w[3] + 0.05;
          if (on) bad.push({ type: 'ที่นั่ง/ที่ยืนทับผนัง', where: a.id + ' #' + i, wall: w.join(',') });
        });
      });
      (a.L.gate || []).forEach(function (g) {
        var edge = Math.abs(g[0] - a.x) < 0.01 || Math.abs(g[0] - a.x - a.w) < 0.01 || Math.abs(g[1] - a.y) < 0.01 || Math.abs(g[1] - a.y - a.d) < 0.01;
        if (!edge) bad.push({ type: 'ประตูไม่อยู่บนขอบห้อง', where: a.id + ' gate ' + g.join(',') });
      });
      // จุดทับกัน / อยู่นอกอาคาร
      var br = BLD[a.L.b].r;
      if (a.x < br[0] - 0.01 || a.y < br[1] - 0.01 || a.x + a.w > br[0] + br[2] + 0.01 || a.y + a.d > br[1] + br[3] + 0.01) bad.push({ type: 'จุดเกินอาคาร', where: a.id });
      areas.forEach(function (b) {
        if (b.id <= a.id || b.L.b !== a.L.b) return;
        if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y) > 0.05) bad.push({ type: 'จุดทับกัน', where: a.id + ' / ' + b.id });
      });
      // ที่นั่งทับโต๊ะ/เก้าอี้โต๊ะ/เจ้าหน้าที่ · ที่นั่งชนกันเอง · เดินจากกลางจุดไปที่นั่งไม่ทะลุผนัง
      a.spots.forEach(function (s, i) {
        if (onDesk(s[0], s[1])) bad.push({ type: 'ที่นั่ง/ที่ยืนทับโต๊ะ', where: a.id + ' #' + i });
      });
      a.chairs.forEach(function (s, i) {
        a.chairs.forEach(function (t, k) { if (k > i && Math.hypot(t[0] - s[0], t[1] - s[1]) < 0.75) bad.push({ type: 'ที่นั่งชนกัน', where: a.id + ' #' + i + '/#' + k }); });
        areas.forEach(function (b) {
          if (b !== a && b.L.b === a.L.b) b.chairs.forEach(function (t, k) { if (Math.hypot(t[0] - s[0], t[1] - s[1]) < 0.75 && b.id > a.id) bad.push({ type: 'ที่นั่งชนกัน', where: a.id + ' #' + i + ' / ' + b.id + ' #' + k }); });
        });
        if (s[0] < a.x || s[0] > a.x + a.w || s[1] < a.y || s[1] > a.y + a.d) bad.push({ type: 'ที่นั่งนอกจุด', where: a.id + ' #' + i });
        check(a.L.b, [a.cx, a.cy], s, a.id + ' → ที่นั่ง #' + i);
      });
    });
    var res = { ok: !bad.length, routes: routes, problems: bad.length, list: bad };
    window.__navcheck = res;
    document.title = (res.ok ? '[navcheck OK] ' : '[navcheck FAIL ' + bad.length + '] ') + document.title;
    console.log('navcheck: ตรวจ ' + routes + ' เส้นทาง · ปัญหา ' + bad.length);
    if (bad.length) console.table(bad.slice(0, 200));
  }
  function withNav(pts, ta) {   // เส้นทางนอกอาคาร + เดินในอาคารปลายทางจากจุดสุดท้ายถึงกึ่งกลางจุดบริการ
    var l = pts[pts.length - 1];
    return pts.concat(navPath(ta.L.b, l[0], l[1], ta.cx, ta.cy));
  }
  function navBetween(b, p1, p2) {   // ผ่านอาคารกลางทาง (เช่น คลินิกพิเศษ → OPD → อุบัติเหตุ)
    var s = p1[p1.length - 1], t = p2[0];
    return navPath(b, s[0], s[1], t[0], t[1]);
  }

  function step(dt) {
    var T = state.T;
    // กระโดดเวลา (ลากไทม์ไลน์/เปลี่ยนวัน/เปลี่ยนแผนก) → วางหุ่นใหม่ทันที ไม่ต้องเดิน
    var jump = state.lastT === null || T < state.lastT - 0.01 || T - state.lastT > 20;
    state.lastT = T;
    if (jump) {
      areas.forEach(function (a) { a.used = []; });
      people.forEach(function (p) { p.area = -1; p.spot = -1; p.vis = false; p.path = null; p.leaving = false; });
    }

    var arrivals = [], visits = data.visits;
    var arrived = 0, inside = 0, left = 0, qual = 0;
    for (var i = 0; i < visits.length; i++) {
      var v = visits[i];
      if (!visible(v)) continue;
      var p = people.get(v.i);
      if (!p) {
        p = { id: v.i, area: -1, spot: -1, x: 0, y: 0, vis: false, a: 0, enter: 0, sit: false, v: 0, ph: Math.random() * 6.28 };
        people.set(v.i, p);
      }
      p.seen = true; p.u = v.u; p.g = v.g; p.ap = v.a; p.cl = v.c; p.k = v.k;
      if (T >= v.s[0][0]) { arrived++; qual += v.q; }
      if (T >= v.e) left++;
      var seg = whereAt(v, T);
      var to = seg ? seg[1] : -1;
      var prevEnter = p.enter;
      if (seg) { if (!parked(p)) inside++; p.enter = seg[0]; p.total = v.s[0][0]; }
      if (to !== p.area) {
        // ❤️ ได้รับบริการทันเวลา: ออกจากจุดรอภายในเป้าหมาย
        if (!jump && p.area >= 0 && p.vis) {
          var fa = areas[p.area], leftAt = seg ? seg[0] : v.e;
          if (isWait(fa) && fa.id !== 'REG' && leftAt - prevEnter <= fa.target) p.heart = performance.now();
        }
        if (p.area >= 0 && p.spot >= 0) areas[p.area].used[p.spot] = false;
        var from = p.area;
        p.area = to; p.spot = -1;
        if (to >= 0) {
          arrivals.push(p);
          var ta = areas[to];
          if (from < 0 && !p.vis) {
            p.x = NODES.S[0]; p.y = NODES.S[1];
            p.vis = true; p.a = jump ? 1 : 0; p.path = jump ? null : withNav(fromGate(ta), ta);
          } else if (from >= 0 && !jump && p.vis && areas[from].L.b !== ta.L.b) {
            var lk = link(areas[from], ta), c1 = carry(p, areas[from].L.b);   // ย้ายอาคาร: เดินในอาคารถึงประตู → ทางเดิน → เข้าประตูอาคารใหม่ → เดินถึงจุด
            p.path = c1.keep.concat(navPath(areas[from].L.b, c1.s[0], c1.s[1], lk[0][0], lk[0][1]), withNav(lk, ta));
          } else if (from >= 0 && !jump && p.vis) {
            var c2 = carry(p, ta.L.b);   // อาคารเดียวกัน: เดินตามทางเดิน เข้าทางประตูห้อง
            p.path = c2.keep.concat(navPath(ta.L.b, c2.s[0], c2.s[1], ta.cx, ta.cy));
          }
        } else if (p.vis) {
          var src = from >= 0 ? areas[from] : areas[0];
          if (jump) { p.vis = false; }
          else {
            var out = toGate(src), c3 = carry(p, src.L.b);
            p.path = c3.keep.concat(navPath(src.L.b, c3.s[0], c3.s[1], out[0][0], out[0][1]), out); p.leaving = true;
          }
        }
      }
    }
    people.forEach(function (p, key) { if (!p.seen) people.delete(key); p.seen = false; });

    arrivals.sort(function (a, b) { return a.enter - b.enter; });
    arrivals.forEach(function (p) {
      var a = areas[p.area];
      p.spot = freeSpot(a);
      a.used[p.spot] = true;
      if (p.leaving) { p.path = null; p.leaving = false; }
      var pos = spotPos(a, p.spot);
      p.tx = pos[0]; p.ty = pos[1];
      p.sit = p.spot < a.chairs.length;
      if (jump) { p.x = p.tx; p.y = p.ty; p.path = null; p.a = 1; p.vis = true; } else if (p.path) p.path = seatLeg(p, a);
    });

    // เดินแบบนุ่มนวล: ความเร็วค่อย ๆ เร่ง/ผ่อน (ไม่กระตุก) · ใกล้จุดเลี้ยวเริ่มหันไปจุดถัดไปก่อน (มุมโค้ง) · ชะลอก่อนถึงที่นั่ง
    // ความเร็วเดินคงที่แบบคน: LIVE = 1.4 ม./วินาที (เดินปกติ) · เล่นย้อนหลังเร็วขึ้นตาม √ความเร็ว ไม่เกิน 9
    // (เดิมเร่งตามระยะ dist × 1.8 ทำให้คนไกล ๆ พุ่งเร็วผิดธรรมชาติ)
    var spd = state.live ? 1.4 : Math.min(9, 1.4 * Math.sqrt(state.speed));
    var ease = 1 - Math.exp(-dt * 7);
    people.forEach(function (p) {
      if (!p.vis) return;
      if (p.path && p.path.length > 1) {
        var w0 = p.path[0];
        if (Math.hypot(w0[0] - p.x, w0[1] - p.y) < 0.1) p.path.shift();   // เลี้ยวก่อนถึงจุดเล็กน้อย (มากกว่านี้ตัดมุมขอบประตู)
      }
      var tx = p.tx, ty = p.ty, last = !(p.path && p.path.length);
      if (!last) { tx = p.path[0][0]; ty = p.path[0][1]; last = p.path.length === 1 && p.leaving; }
      else if (p.leaving) { p.vis = false; return; }
      var dx = tx - p.x, dy = ty - p.y, dist = Math.sqrt(dx * dx + dy * dy);
      var want = spd;
      if (last || !p.path || !p.path.length) want = Math.min(want, 0.4 + dist * 2.5);   // ผ่อนก่อนถึง
      p.v += (want - p.v) * ease;
      var mv = p.v * dt;
      if (dist <= Math.max(mv, 0.01)) {
        p.x = tx; p.y = ty; p.v = Math.min(p.v, spd * 0.5);
        if (p.path && p.path.length) p.path.shift();
        p.walking = !!(p.path && p.path.length);
      } else {
        p.x += dx / dist * mv; p.y += dy / dist * mv; p.walking = dist > 0.08;
      }
      p.a = Math.min(1, p.a + dt * 2.5);
    });

    // สถิติรายจุด — เวลารอใช้ "ค่ากลาง" (มัธยฐาน) ไม่ให้คนที่ค้างนานผิดปกติดึงตัวเลข
    areas.forEach(function (a) { a.n = 0; a.waits = []; a.max = 0; a.over2 = 0; a.closing = 0; a.parked = 0; a.stuck = 0; });
    var worst = null, inSum = 0, capSum = 0, allWaits = [], drNow = {};   // HOSxP ลงชื่อแพทย์หลังตรวจเสร็จ → นับจากแพทย์ประจำห้อง · ไม่ได้เข้าสู่ระบบ = นับห้องที่มีผู้ป่วย
    people.forEach(function (p) {
      if (p.area < 0) return;
      var a = areas[p.area], w = T - p.enter;
      p.wait = w;
      p.lv = a.nowait || parked(p) ? 'ok' : level(w, a.target);
      if (stuck(p)) { a.stuck++; return; }   // ไม่นับเป็นคนที่จุดนี้ แสดงแยก
      a.n++;
      if (a.L.room && !names) drNow[a.id] = 1;
      if (closing(p)) a.closing++;
      if (parked(p)) { a.parked++; return; }
      if (!isWait(a)) return;
      a.waits.push(w);
      allWaits.push(w);
      if (w > a.max) a.max = w;
      if (w > 120) a.over2++;   // ป๊อปอัปแจ้งเตือน: รอที่จุดนี้เกิน 2 ชม. (ไม่นับค้างในระบบ/รอปิดสิทธิ์)
      if (!worst || w > worst.w) worst = { w: w, a: a };
    });
    areas.forEach(function (a) {
      a.served = a.L.room ? servedAt(a, T) : 0;
      a.avg = median(a.waits);
      a.lv = a.waits.length ? level(a.avg, a.target) : 'ok';
      a.cap = a.L.queue || a.L.stand ? 0 : Math.max(1, a.L.cap || a.chairs.length);
      // จุดยืนรอ (stand) ไม่มีที่นั่ง → ความหนาแน่นเทียบพื้นที่ยืน 1 คน/ตร.ม. (ใช้ระบายสีพื้น/การ์ด ไม่รวมในความหนาแน่นรวมที่เทียบที่นั่ง)
      a.capD = a.cap || (a.L.stand && !a.L.queue ? Math.max(1, Math.round(a.w * a.d)) : 0);
      a.dens = a.capD ? (a.n - a.parked) / a.capD : 0;
      a.dl = densLevel(a.dens);
      if (isWait(a) && !a.L.queue) { inSum += a.n - a.parked; capSum += a.cap; }
    });
    areas.forEach(function (a) { doctorsIn(a.id).forEach(function (n) { drNow[n] = 1; }); });
    state.stats = {
      arrived: arrived, inside: inside, left: left, worst: worst, qual: qual,
      dens: capSum ? inSum / capSum : 0, inSum: inSum, capSum: capSum, wait: median(allWaits), waitN: allWaits.length, drNow: Object.keys(drNow).length
    };
  }

  // ------------------------------------------------------------------ วาด
  function poly(pts, fill, stroke, lw) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var p = P(pts[i][0], pts[i][1], pts[i][2]);
      if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function rect(x, y, w, d, z, fill, stroke, lw) {
    poly([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], fill, stroke, lw);
  }
  function box(x, y, z, w, d, h, top, left, right) {
    poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], left);
    poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], right);
    poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], top);
  }
  // แท่งรูปหลายเหลี่ยม (อาคารที่ไม่มีจุดบริการ): วาดผนังที่หันหาผู้ชม (normal ชี้ทาง +x+y) จากไกลไปใกล้ แล้วหลังคา
  function prism(pts, h, c) {
    var n = pts.length, area = 0, faces = [];
    for (var i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    var sg = area > 0 ? 1 : -1;
    for (var j = 0; j < n; j++) {
      var a = pts[j], b = pts[(j + 1) % n], nx = (b[1] - a[1]) * sg, ny = (a[0] - b[0]) * sg;
      if (nx + ny > 0.001) faces.push({ a: a, b: b, k: a[0] + a[1] + b[0] + b[1], c: ny >= nx ? c[1] : c[2] });
    }
    faces.sort(function (f, g) { return f.k - g.k; });
    faces.forEach(function (f) {
      poly([[f.a[0], f.a[1], 0], [f.b[0], f.b[1], 0], [f.b[0], f.b[1], h], [f.a[0], f.a[1], h]], f.c, f.c, 0.6);
    });
    poly(pts.map(function (p) { return [p[0], p[1], h]; }), c[0], 'rgba(15,42,92,.25)');
  }
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // วัตถุที่ต้องเรียงความลึก: ผนัง เก้าอี้ เคาน์เตอร์ ต้นไม้ หุ่น
  var statics = [];
  function buildStatics() {
    statics = []; WALLS = []; NAV = {};
    // ผนังกั้นห้องในอาคาร (โปร่งแสง เตี้ย) — ผนังนอกอาคารใช้ฟังก์ชันเดียวกันแต่สูง/หนากว่า และเว้นช่องประตู
    var WH = 1.1;
    var IN = { h: WH, t: 0.12, face: 'rgba(246,249,252,.92)', side: 'rgba(210,221,232,.95)', cap: '#94a6ba' };
    // ผนังเก็บเป็นช่วงต่อเส้นก่อน (ห้องติดกันใช้เส้นเดียวกัน → รวม ไม่วาดซ้ำ) แล้ว emitWalls() เจาะช่องประตูตามระยะจริง
    // และใส่เสาปิดปลายทุกปลาย (มุม/ข้างประตู) ให้รอยต่อชนกันพอดี ไม่เห็นผนังบางเป็นแผ่นกระดาษ
    var RUNS = {}, DOORS = [];
    function addRun(o, c, a, b, st) {
      var key = o + c.toFixed(2) + '|' + st.h;
      (RUNS[key] = RUNS[key] || { o: o, c: c, st: st, iv: [] }).iv.push([a, b]);
    }
    function wallX(x0, x1, y, st) { addRun('x', y, x0, x1, st || IN); }
    function wallY(y0, y1, x, st) { addRun('y', x, y0, y1, st || IN); }
    function onBldEdge(px, py) {
      return Object.keys(BLD).some(function (id) {
        var r = BLD[id].r, inX = px > r[0] - 0.01 && px < r[0] + r[2] + 0.01, inY = py > r[1] - 0.01 && py < r[1] + r[3] + 0.01;
        return (inX && (Math.abs(py - r[1]) < 0.01 || Math.abs(py - r[1] - r[3]) < 0.01)) ||
               (inY && (Math.abs(px - r[0]) < 0.01 || Math.abs(px - r[0] - r[2]) < 0.01));
      });
    }
    function emitWalls() {
      var posts = {};
      function seg(X, c, a, b, st) {
        WALLS.push(X ? [a, c, b, c] : [c, a, c, b]);
        statics.push({ k: (a + b) / 2 + c - 0.05, x: X ? (a + b) / 2 : c, y: X ? c : (a + b) / 2, r: 1, draw: X ? function () {
          poly([[a, c, 0], [b, c, 0], [b, c, st.h], [a, c, st.h]], st.face, null);
          poly([[a, c - st.t, st.h], [b, c - st.t, st.h], [b, c, st.h], [a, c, st.h]], st.cap);
        } : function () {
          poly([[c, a, 0], [c, b, 0], [c, b, st.h], [c, a, st.h]], st.side, null);
          poly([[c - st.t, a, st.h], [c, a, st.h], [c, b, st.h], [c - st.t, b, st.h]], st.cap);
        } });
      }
      // เสาปลายผนัง: สี่เหลี่ยม t×t ด้านใน (−) ของปลาย — ตรงมุมจะเติมช่องว่างระหว่างสันผนัง x กับ y พอดี
      function post(X, c, e, st) {
        var px = X ? e : c, py = X ? c : e, key = px.toFixed(2) + ',' + py.toFixed(2);
        if (posts[key] && posts[key] >= st.h) return;
        if (st === IN && onBldEdge(px, py)) return;   // ชนผนังนอกอาคาร (สูงกว่า) ไม่ต้องมีเสา
        posts[key] = st.h;
        statics.push({ k: px + py - st.t, x: px, y: py, r: 0.5, draw: function () { box(px - st.t, py - st.t, 0, st.t, st.t, st.h, st.cap, st.face, st.side); } });
      }
      Object.keys(RUNS).forEach(function (key) {
        var R = RUNS[key], X = R.o === 'x', c = R.c, m = [];
        R.iv.sort(function (p, q) { return p[0] - q[0]; }).forEach(function (p) {
          var l = m[m.length - 1];
          if (l && p[0] <= l[1] + 0.001) l[1] = Math.max(l[1], p[1]); else m.push(p.slice());
        });
        DOORS.forEach(function (d) {
          if (Math.abs((X ? d[1] : d[0]) - c) > 0.3) return;   // ประตูต้องอยู่บนเส้นผนังนี้
          var g0 = (X ? d[0] : d[1]) - d[2], g1 = (X ? d[0] : d[1]) + d[2], out = [];
          m.forEach(function (p) {
            if (g1 <= p[0] || g0 >= p[1]) { out.push(p); return; }
            if (g0 > p[0] + 0.05) out.push([p[0], g0]);
            if (g1 < p[1] - 0.05) out.push([g1, p[1]]);
          });
          m = out;
        });
        m.forEach(function (p) {
          for (var s = p[0]; s < p[1] - 0.001; s += 1) seg(X, c, s, Math.min(s + 1, p[1]), R.st);
          post(X, c, p[0], R.st); post(X, c, p[1], R.st);
        });
      });
    }
    // กล่องยาว (เคาน์เตอร์/โต๊ะ) แบ่งเป็นท่อนสั้นตามแกนยาว แต่ละท่อนเรียงความลึกเอง — ชิ้นเดียวยาว ๆ จะทับคนที่ยืนหน้าปลายกล่อง
    // extra = ของบนกล่อง [{a, b, draw}] (a–b = ช่วงตามแกนยาว) — ไม่ตัดท่อนกลางของชิ้นนั้น แล้ววาดต่อท้ายท่อนที่อยู่ใต้มัน
    function longBox(x, y, z, w, d, h, c, extra) {
      var X = w >= d, o = X ? x : y, L = X ? w : d, n = Math.max(1, Math.ceil(L / Math.max(0.5, Math.min(1, X ? d : w))));
      var cuts = [0];
      for (var i = 1; i < n; i++) {
        var cu = o + L * i / n;
        if (!(extra || []).some(function (e) { return cu > e.a - 0.05 && cu < e.b + 0.05; })) cuts.push(L * i / n);
      }
      cuts.push(L);
      for (var j = 0; j < cuts.length - 1; j++) {
        (function (a, b) {
          var bx = X ? x + a : x, by = X ? y : y + a, bw = X ? b - a : w, bd = X ? d : b - a;
          var on = (extra || []).filter(function (e) { var m = (e.a + e.b) / 2; return m >= o + a && m < o + b; });
          var ov = b < L - 0.001 ? 0.03 : 0;   // ท่อนถัดไปวาดทับส่วนเกินนี้ → ไม่เห็นรอยต่อเป็นเส้น
          statics.push({ k: bx + bw / 2 + by + bd / 2, c: 'prop', x: bx + bw / 2, y: by + bd / 2, r: Math.max(bw, bd) / 2 + 0.5, draw: function () {
            box(bx, by, z, bw + (X ? ov : 0), bd + (X ? 0 : ov), h, c[0], c[1], c[2]);
            on.forEach(function (e) { e.draw(); });
          } });
        })(cuts[j], cuts[j + 1]);
      }
    }
    // ผนังนอกอาคาร: ด้านหลัง/ซ้ายสูง (เห็นเป็นตัวตึก) · ด้านหน้า/ขวาเป็นขอบเตี้ย (ตัดให้มองเห็นข้างใน)
    var BACK = { h: 2.6, t: 0.35, face: '#edf1f4', side: '#d0d9e1', cap: WALL_TOP };
    var FRONT = { h: 0.45, t: 0.3, face: '#cbd5de', side: '#b6c3cf', cap: WALL_TOP };
    Object.keys(BLD).forEach(function (id) {
      var r = BLD[id].r, dd = function (p, w) { DOORS.push([p[0], p[1], w || 1.7]); };
      dd(BLD[id].door);
      // dw = ความกว้างช่องประตูทางเชื่อม [ฝั่ง a, ฝั่ง b]
      LINKS.forEach(function (l) { if (l.a === id || l.b === id) dd(l.a === id ? l.pts[1] : l.pts[l.pts.length - 2], (l.dw || [])[l.a === id ? 0 : 1]); });
      areas.forEach(function (a) { if (a.L.b === id && a.L.door) dd(a.L.door); });
      wallX(r[0], r[0] + r[2], r[1], BACK);
      wallY(r[1], r[1] + r[3], r[0], BACK);
      wallX(r[0], r[0] + r[2], r[1] + r[3], FRONT);
      wallY(r[1], r[1] + r[3], r[0] + r[2], FRONT);
      var sg = BLD[id].sign;
      if (sg) statics.push({ k: sg[0] + sg[1] + 0.5, draw: function () { drawSign(BLD[id].name, sg[0], sg[1]); } });
      // กันสาดหน้าประตูอาคาร (ประตูที่อยู่ผนังหน้า): เสา 2 ต้น + หลังคาบาง
      var dr = BLD[id].door;
      if (Math.abs(dr[1] - (r[1] + r[3])) < 0.01) {
        statics.push({ k: dr[0] + dr[1] + 3, draw: function () {
          [[-2.6, 2.3], [2.4, 2.3]].forEach(function (o) { box(dr[0] + o[0], dr[1] + o[1], 0, 0.2, 0.2, 2.5, '#cbd5e1', '#94a3b8', '#7c8ca3'); });
          box(dr[0] - 3, dr[1] - 0.2, 2.5, 6, 2.9, 0.18, '#f1f5f9', '#b4c1d1', '#9eadc1');
          if (id === 'ERB') drawErSign();
        } });
      }
    });
    // ช่องประตูห้อง (เสาข้างประตูสร้างใน emitWalls จากปลายผนังจริง)
    areas.forEach(function (a) { (a.L.gate || []).forEach(function (gt) { DOORS.push([gt[0], gt[1], gt[2] || 1.2]); }); });
    DECOR.forEach(function (o) { (o.gate || []).forEach(function (gt) { DOORS.push([gt[0], gt[1], gt[2] || 1.2]); }); });
    // เสาไฟถนน: เสา + แขน + โคม (กลางคืนโคมสว่าง)
    LAMPS.forEach(function (l) {
      statics.push({ k: l[0] + l[1], x: l[0], y: l[1], r: 2, draw: function () { drawLamp(l[0], l[1]); } });
    });
    SITE.forEach(function (s) {
      statics.push({ k: s.sign[0] + s.sign[1] + 0.5, draw: function () { drawSign(s.name, s.sign[0], s.sign[1], 'rgba(100,116,139,.92)'); } });
    });
    statics.push({ k: GATE.x + 1.2 + (GATE.y0 + GATE.y1) / 2, draw: drawGate });
    statics.push({ k: GATE.x + 2.4 + (GATE.y0 + GATE.y1) / 2, draw: drawGateSpots });
    // หลังคาทางเดินเชื่อม: เสา 4 ต้น + หลังคาโปร่งแสง (ยังเห็นคนที่เดินอยู่ข้างใต้)
    var pillars = [];
    LINKS.forEach(function (l) { var roofs = []; l.rs.forEach(function (br) {
      // เสาถอยเข้ามาจากปลายตามแนวยาว 0.7 — ปลายทางเชื่อมชนผนังอาคาร เสาที่มุมจะยืนอยู่ในช่องประตู/ทับผนัง
      // ช่วงต่อหักมุม: ไม่ปักเสาซ้ำติดกัน และตัดหลังคาท่อนหลังไม่ให้ซ้อนท่อนก่อน (หลังคาโปร่งแสงซ้อนแล้วเป็นแถบเข้ม)
      var lx = br[2] >= br[3], ax = lx ? 0.7 : 0.1, ay = lx ? 0.1 : 0.7, ps = [];
      [[ax, ay], [br[2] - 0.2 - ax, ay], [ax, br[3] - 0.2 - ay], [br[2] - 0.2 - ax, br[3] - 0.2 - ay]].forEach(function (o) {
        var px = br[0] + o[0], py = br[1] + o[1];
        if (pillars.some(function (q) { return Math.abs(q[0] - px) < 1 && Math.abs(q[1] - py) < 1; })) return;
        pillars.push([px, py]); ps.push([px, py]);
      });
      var rf = [br[0] - 0.3, br[1] - 0.3, br[0] + br[2] + 0.3, br[1] + br[3] + 0.3];
      roofs.forEach(function (q) {
        if (rf[0] >= q[2] || rf[2] <= q[0] || rf[1] >= q[3] || rf[3] <= q[1]) return;
        var ox = Math.min(rf[2], q[2]) - Math.max(rf[0], q[0]), oy = Math.min(rf[3], q[3]) - Math.max(rf[1], q[1]);
        if (ox <= oy) { if (rf[0] < q[0]) rf[2] = q[0]; else rf[0] = q[2]; }
        else { if (rf[1] < q[1]) rf[3] = q[1]; else rf[1] = q[3]; }
      });
      roofs.push(rf);
      statics.push({ k: br[0] + br[2] + br[1] + br[3], draw: function () {
        ps.forEach(function (p) { box(p[0], p[1], 0, 0.2, 0.2, 2.4, '#cbd5e1', '#94a3b8', '#7c8ca3'); });
        box(rf[0], rf[1], 2.4, rf[2] - rf[0], rf[3] - rf[1], 0.2, 'rgba(110,190,160,.55)', 'rgba(21,128,61,.6)', 'rgba(21,128,61,.5)');
      } });
    }); });
    function counter(x, y, w) {
      var cw = Math.min(w - 2, 7), cx2 = x + (w - cw) / 2, mons = [];
      for (var m = 0; m < 3; m++) {
        (function (mx) { mons.push({ a: mx, b: mx + 0.5, draw: function () { box(mx, y + 1.0, 0.95, 0.5, 0.08, 0.4, '#334155', '#1e293b', '#0f172a'); } }); })(cx2 + 0.8 + m * (cw - 1.6) / 2 - 0.25);
      }
      longBox(cx2, y + 0.9, 0, cw, 0.7, 0.95, ['#f1f5f9', '#b4c1d1', '#9eadc1'], mons);
    }
    // ผนังห้อง: ด้านต่ำ (y, x) เสมอ · ด้านสูงเมื่อ walls4/ห้องตรวจ · ไม่ซ้ำผนังนอกอาคาร · ช่องประตูอยู่ใน DOORS
    function roomWalls(x, y, w, d, b, all) {
      var r = (BLD[b] || {}).r || [-1, -1, 0, 0];
      var eq = function (p, q) { return Math.abs(p - q) < 0.01; };
      if (!eq(y, r[1])) wallX(x, x + w, y);
      if (!eq(x, r[0])) wallY(y, y + d, x);
      if (!all) return;
      if (!eq(y + d, r[1] + r[3])) wallX(x, x + w, y + d);
      if (!eq(x + w, r[0] + r[2])) wallY(y, y + d, x + w);
    }
    DECOR.forEach(function (o) { if (!o.open) roomWalls(o.r[0], o.r[1], o.r[2], o.r[3], o.b || 'OPD', !!o.gate); });
    // ชิ้นส่วนแต่ละชิ้นเรียงความลึกของตัวเอง (เจ้าหน้าที่ / โต๊ะ / เก้าอี้) — วาดรวมก้อนเดียวทำให้ซ้อนผิดชั้นกับของรอบข้าง
    PROPS.forEach(function (o) { propParts(o).forEach(function (pt) { statics.push(pt); }); });
    areas.forEach(function (a) {
      if (!a.L.open) roomWalls(a.x, a.y, a.w, a.d, a.L.b, a.L.room || a.L.walls4);
      if (a.L.counter) counter(a.x, a.y, a.w);
      if (a.L.desk) {   // โต๊ะแบบห้องตรวจ กลับด้าน: เจ้าหน้าที่ฝั่ง −y หันหน้าไปทาง +y (ทางเข้าอาคาร) จอหันเข้าหาเจ้าหน้าที่
        var pw = Math.min(2.8, a.w - 1.6), px = a.x + (a.w - pw) / 2, py = a.y + 0.9;
        longBox(px, py, 0, pw, 1.1, 0.85, ['#f1f5f9', '#c3cedb', '#aebccc'], [{ a: px + pw / 2 - 0.35, b: px + pw / 2 + 0.35, draw: function () {
          box(px + pw / 2 - 0.35, py + 0.1, 0.85, 0.7, 0.1, 0.45, '#334155', '#1e293b', '#0f172a');
        } }]);
        (function (sx, sy, id) { statics.push({ k: sx + sy, c: 'people', x: sx, y: sy, r: 1, draw: function () { if (staffOn(id)) drawStaff(sx, sy); } }); })(a.cx, a.y + 0.35, a.id);
      }      if (a.L.room) {
        var dw = Math.min(2.8, a.w - 1.6), dx = a.x + (a.w - dw) / 2, dy = a.y + a.d - 2.4;
        longBox(dx, dy, 0, dw, 1.1, 0.85, ['#f1f5f9', '#c3cedb', '#aebccc'], [{ a: dx + dw / 2 - 0.35, b: dx + dw / 2 + 0.35, draw: function () {
          box(dx + dw / 2 - 0.35, dy + 0.9, 0.85, 0.7, 0.1, 0.45, '#334155', '#1e293b', '#0f172a');
        } }]);
      }
      a.chairs.forEach(function (c) {
        statics.push({ k: c[0] + c[1] - 0.2, c: 'chair', x: c[0], y: c[1], r: 1, draw: function () { drawChair(c[0], c[1], c[2] || a.L.front || a.L.face); } });
      });
    });
    TREES.forEach(function (t) {
      statics.push({ k: t[0] + t[1], x: t[0], y: t[1], r: 2, draw: function () {
        var b = P(t[0], t[1], 0);
        ctx.fillStyle = 'rgba(0,0,0,.12)';
        ctx.beginPath(); ctx.ellipse(b[0] + 0.5 * cam.k, b[1], 1.0 * cam.k, 0.45 * cam.k, 0, 0, 7); ctx.fill();
        box(t[0] - 0.12, t[1] - 0.12, 0, 0.24, 0.24, 1.0, '#8b5e3c', '#7a5133', '#6b462c');
        var c = P(t[0], t[1], 2.0);
        var gr = ctx.createRadialGradient(c[0] - 0.3 * cam.k, c[1] - 0.4 * cam.k, 0.1 * cam.k, c[0], c[1], 1.1 * cam.k);
        gr.addColorStop(0, '#4ade80'); gr.addColorStop(1, '#15803d');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(c[0], c[1], 1.05 * cam.k, 0, 7); ctx.fill();
      } });
    });
    emitWalls();
    statics.sort(function (a, b) { return a.k - b.k; });   // เรียงครั้งเดียว — ทุกเฟรมเรียงแค่หุ่นแล้ว merge
    if (NAVCHECK && !navChecked) { navChecked = true; setTimeout(navCheck, 0); }
  }

  // เก้าอี้รอตรวจ: ขาโลหะ + เบาะ + พนักพิง (โทนฟ้าอ่อน ไม่แย่งสายตาจากหุ่น)
  // face 'x-' = หันหน้าไปทาง −x (พนักพิงอยู่ด้าน +x) · ปกติหันไปทาง +y
  function drawChair(cx, cy, face) {
    var x = cx - 0.26, y = cy - 0.22;
    var b = P(cx, cy + 0.1, 0);
    ctx.fillStyle = 'rgba(15,42,92,.10)';
    ctx.beginPath(); ctx.ellipse(b[0], b[1], 0.42 * cam.k, 0.2 * cam.k, 0, 0, 7); ctx.fill();
    box(x + 0.05, y + 0.36, 0, 0.05, 0.05, 0.3, '#8291a5', '#6b7a8f', '#566579');
    box(x + 0.42, y + 0.36, 0, 0.05, 0.05, 0.3, '#8291a5', '#6b7a8f', '#566579');
    box(x, y, 0.3, 0.52, 0.44, 0.08, '#6fb0e6', '#3b82c4', '#2f6fae');
    if (face === 'x-' || face === 'x+') {   // พนักพิงอยู่ด้านตรงข้ามกับทิศที่หัน
      var bx = face === 'x-' ? x + 0.48 : x - 0.04;
      box(bx, y + 0.0, 0.38, 0.08, 0.44, 0.4, '#4f97d8', '#3b82c4', '#2f6fae');
      box(bx, y + 0.0, 0.78, 0.08, 0.44, 0.02, '#8cc3ee', '#4f97d8', '#4f97d8');
      return;
    }
    if (face === 'y-') {   // หันไปทาง −y: พนักพิงด้าน +y
      box(x + 0.02, y + 0.4, 0.38, 0.48, 0.08, 0.4, '#4f97d8', '#3b82c4', '#2f6fae');
      box(x + 0.02, y + 0.4, 0.78, 0.48, 0.08, 0.02, '#8cc3ee', '#4f97d8', '#4f97d8');
      return;
    }
    box(x + 0.02, y - 0.04, 0.38, 0.48, 0.08, 0.4, '#4f97d8', '#3b82c4', '#2f6fae');
    box(x + 0.02, y - 0.04, 0.78, 0.48, 0.08, 0.02, '#8cc3ee', '#4f97d8', '#4f97d8');
  }
  // อาคารเปิดไฟ: มีคนอยู่ในอาคาร หรือเป็นอาคารอุบัติเหตุ (เปิด 24 ชม.)
  function bldLit(id) { return id === 'ERB' || areas.some(function (a) { return a.L.b === id && a.n > 0; }); }
  // เสาไฟถนน: แขนยื่นไปทางถนน (ทางเท้าหน้าอาคาร → +y · ริมถนนลาดยาง → +x)
  function drawLamp(x, y) {
    var ax = x > 159 ? 1 : 0, ay = ax ? 0 : 1, on = daylight(state.T) < 0.6;
    box(x - 0.09, y - 0.09, 0, 0.18, 0.18, 3.6, '#64748b', '#475569', '#334155');
    box(x - 0.05, y - 0.05, 3.5, 0.1 + ax * 0.9, 0.1 + ay * 0.9, 0.08, '#64748b', '#475569', '#334155');
    var hx = x + ax * 0.9 - 0.22, hy = y + ay * 0.9 - 0.22;
    box(hx, hy, 3.3, 0.44, 0.44, 0.16, '#475569', '#334155', '#1e293b');
    rect(hx + 0.05, hy + 0.05, 0.34, 0.34, 3.29, on ? '#fff1d6' : '#cbd5e1');
  }
  // ป้าย EMERGENCY บนกันสาดหน้าประตูอาคารอุบัติเหตุ: กล่องแดง ตัวอักษรขาวบนหน้า +y (หันหาถนน)
  function erSign() { var d = BLD.ERB.door; return { x: d[0] - 2.2, y: d[1] + 2.4, z: 2.68, w: 4.4, d: 0.25, h: 0.9 }; }
  function drawErSign() {
    var s = erSign(), night = daylight(state.T) < 0.6;
    box(s.x, s.y, s.z, s.w, s.d, s.h, '#b91c1c', night ? '#ef4444' : '#dc2626', '#991b1b');
    if (cam.k < 4) return;
    var o = P(s.x, s.y + s.d, s.z + s.h), k = cam.k / 20;   // หน่วยย่อย 1/20 บนหน้า +y: u ไปทาง +x, v ลงล่าง
    ctx.save();
    ctx.setTransform(DPR * C30 * k, DPR * S30 * k, 0, DPR * ZK * k, DPR * o[0], DPR * o[1]);
    ctx.font = '700 12px Kanit, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff'; ctx.fillText('EMERGENCY', s.w * 10, s.h * 10 + 1);
    ctx.restore();
  }
  // ไฟส่องป้ายชื่อ รพ.: โคมเตี้ย 2 ดวงหน้ากำแพงป้าย (กลางคืนเลนส์สว่าง)
  function drawGateSpots() {
    var on = daylight(state.T) < 0.6;
    [GATE.y0 + 3, GATE.y1 - 3].forEach(function (y) {
      box(GATE.x + 2.2, y - 0.2, 0, 0.4, 0.4, 0.25, '#475569', '#334155', '#1e293b');
      box(GATE.x + 2.15, y - 0.15, 0.25, 0.1, 0.3, 0.2, on ? '#ffd28a' : '#94a3b8', on ? '#ffbf5e' : '#64748b', on ? '#ffbf5e' : '#64748b');
    });
  }
  // เงาอาคาร/ที่ตั้งบนพื้น: ฉายรอยเท้าอาคารไปตามทิศแสงอาทิตย์ (เช้าเอียงไปทาง −x · บ่ายไปทาง +x) ยาวขึ้นตอนแดดต่ำ
  function hull(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var cr = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [];
    pts.forEach(function (p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    pts.slice().reverse().forEach(function (p) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); });
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function drawShadows(T) {
    var L = daylight(T);
    if (L < 0.05) return;
    var h = T / 60, sx = Math.max(-1.3, Math.min(1.3, (h - 12) / 4.5)), sy = 0.45, m = 0.55 + Math.abs(h - 12) / 8;
    var col = 'rgba(30,41,59,' + (0.16 * L).toFixed(3) + ')';
    var cast = function (pts, ht) {
      var off = pts.map(function (p) { return [p[0] + sx * m * ht, p[1] + sy * m * ht]; });
      poly(hull(pts.concat(off)).map(function (p) { return [p[0], p[1], 0]; }), col);
    };
    var rp = function (r) { return [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]]; };
    Object.keys(BLD).forEach(function (id) { cast(rp(BLD[id].r), 2.6); });
    SITE.forEach(function (s) { cast(s.pts, s.h); });
    LINKS.forEach(function (l) { l.rs.forEach(function (r) { cast(rp(r), 2.4); }); });
  }
  // เงาสัมผัสโคนผนังในอาคาร: แถบเข้มบาง ๆ บนพื้นด้าน +x/+y ของผนังทุกเส้น ให้ห้องดูมีมิติ
  function drawWallAO() {
    var col = 'rgba(15,23,42,.07)';
    WALLS.forEach(function (w) {
      if (w[1] === w[3]) rect(w[0], w[1], w[2] - w[0], 0.35, 0.0025, col);
      else rect(w[0], w[1], 0.35, w[3] - w[1], 0.0025, col);
    });
  }
  // ความมืดกลางคืน: ชั้นมืดบน canvas แยก เจาะรูตรงอาคารที่เปิดไฟ/ใต้เสาไฟ แล้ววางทับ · แสงโทนอุ่นซ้อนแบบ screen
  // ช่วงเช้า/เย็นใส่โทนส้มอ่อน
  var shade = document.createElement('canvas'), sctx = shade.getContext('2d');
  function drawLighting(T) {
    var L = daylight(T), dark = 1 - L, dusk = 1 - Math.abs(2 * L - 1);
    if (dusk > 0.02) { ctx.fillStyle = 'rgba(255,150,80,' + (0.1 * dusk).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    if (dark < 0.02) return;
    if (shade.width !== canvas.width || shade.height !== canvas.height) { shade.width = canvas.width; shade.height = canvas.height; }
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.clearRect(0, 0, W, H);
    sctx.fillStyle = 'rgba(22,30,54,' + (0.6 * dark).toFixed(3) + ')';   // กลางคืนโทนน้ำเงินเทา ไม่ดำสนิท
    sctx.fillRect(0, 0, W, H);
    sctx.globalCompositeOperation = 'destination-out';
    Object.keys(BLD).forEach(function (id) {
      if (!bldLit(id)) return;
      var r = BLD[id].r, c = [P(r[0], r[1], 0), P(r[0] + r[2], r[1], 0), P(r[0] + r[2], r[1] + r[3], 0), P(r[0], r[1] + r[3], 0)];
      sctx.fillStyle = 'rgba(0,0,0,.78)';
      sctx.beginPath(); sctx.moveTo(c[0][0], c[0][1]); for (var i = 1; i < 4; i++) sctx.lineTo(c[i][0], c[i][1]); sctx.closePath(); sctx.fill();
    });
    // เสาไฟ: แขนยื่นไปทางถนน → แสงตกพื้นเป็นวงรีใต้โคม (เอียงไปทางถนน) ไล่ความสว่างนุ่ม ๆ
    var lamps = LAMPS.map(function (l) {
      var ax = l[0] > 159 ? 1 : 0, ay = ax ? 0 : 1, hx = l[0] + ax * 0.9, hy = l[1] + ay * 0.9;
      return { l: l, ax: ax, ay: ay, head: P(hx, hy, 3.28), g: P(hx + ax * 0.6, hy + ay * 0.6, 0) };
    });
    // วงแสงบนพื้นแบบมุมเอียง: บีบทั้งวงและ gradient ตามแกนตั้ง 0.58 ให้จางถึงศูนย์ตรงขอบพอดี (ไม่เกิดขอบวงแข็ง)
    var pool = function (c, g, rr, stops) {
      c.save(); c.translate(g[0], g[1]); c.scale(1, 0.58);
      var gr = c.createRadialGradient(0, 0, 0, 0, 0, rr);
      stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, rr, 0, 7); c.fill();
      c.restore();
    };
    lamps.forEach(function (m) {
      // เจาะความมืดแค่บางส่วน (ไม่งั้นเห็นพื้นเทาสว่างเป็นวงขาว) แล้วให้สีอุ่นด้านล่างเป็นตัวให้แสง
      pool(sctx, m.g, 7 * cam.k, [[0, 'rgba(0,0,0,.5)'], [0.3, 'rgba(0,0,0,.36)'], [0.6, 'rgba(0,0,0,.16)'], [0.85, 'rgba(0,0,0,.04)'], [1, 'rgba(0,0,0,0)']]);
    });
    // ป้ายชื่อ รพ. (หน้ากำแพงป้าย) และป้าย EMERGENCY: เจาะความมืดให้เห็นป้ายสว่าง
    var face = function (pts) { sctx.fillStyle = 'rgba(0,0,0,.85)'; sctx.beginPath(); pts.forEach(function (q, i) { var s = P(q[0], q[1], q[2]); if (i) sctx.lineTo(s[0], s[1]); else sctx.moveTo(s[0], s[1]); }); sctx.closePath(); sctx.fill(); };
    var fx = GATE.x + 1.2;
    face([[fx, GATE.y0, 0], [fx, GATE.y1, 0], [fx, GATE.y1, 2.4], [fx, GATE.y0, 2.4]]);
    var es = erSign();
    face([[es.x, es.y + es.d, es.z], [es.x + es.w, es.y + es.d, es.z], [es.x + es.w, es.y + es.d, es.z + es.h], [es.x, es.y + es.d, es.z + es.h]]);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(shade, 0, 0); ctx.restore();
    var a = function (v) { return (v * dark).toFixed(3); };
    // เงาเสาไฟทอดออกจากโคม (ด้านตรงข้ามแขน) เข้มที่โคนแล้วจางไป
    lamps.forEach(function (m) {
      var b = P(m.l[0], m.l[1], 0), e = P(m.l[0] - m.ax * 3.2, m.l[1] - m.ay * 3.2, 0);
      var gr = ctx.createLinearGradient(b[0], b[1], e[0], e[1]);
      gr.addColorStop(0, 'rgba(15,20,35,' + a(0.45) + ')'); gr.addColorStop(1, 'rgba(15,20,35,0)');
      ctx.strokeStyle = gr; ctx.lineWidth = Math.max(1, cam.k * 0.18); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    });
    // แสงขาวอุ่น (warm white ~3000K): วงแสงบนพื้น + ลำแสงจางจากโคมลงพื้น + โคมเรืองแสง · ซ้อนแบบ screen
    ctx.globalCompositeOperation = 'lighter';   // บวกแสงสีทอง (warm white) ทับพื้น
    lamps.forEach(function (m) {
      pool(ctx, m.g, 7 * cam.k, [[0, 'rgba(255,165,70,' + a(0.42) + ')'], [0.3, 'rgba(255,150,60,' + a(0.26) + ')'], [0.6, 'rgba(255,140,50,' + a(0.1) + ')'], [0.85, 'rgba(255,130,45,' + a(0.03) + ')'], [1, 'rgba(255,130,45,0)']]);
      var h = m.head, g = m.g, rw = 3.2 * cam.k, gr = ctx.createLinearGradient(h[0], h[1], g[0], g[1]);
      gr.addColorStop(0, 'rgba(255,220,165,' + a(0.28) + ')'); gr.addColorStop(1, 'rgba(255,220,165,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(h[0] - 0.25 * cam.k, h[1]); ctx.lineTo(h[0] + 0.25 * cam.k, h[1]);
      ctx.lineTo(g[0] + rw, g[1]); ctx.lineTo(g[0] - rw, g[1]); ctx.closePath(); ctx.fill();
      pool(ctx, h, 1.3 * cam.k, [[0, 'rgba(255,230,190,' + a(0.7) + ')'], [0.4, 'rgba(255,210,150,' + a(0.25) + ')'], [1, 'rgba(255,200,140,0)']]);
    });
    pool(ctx, P(fx, (GATE.y0 + GATE.y1) / 2, 1.2), 9 * cam.k, [[0, 'rgba(255,170,80,' + a(0.5) + ')'], [1, 'rgba(255,170,80,0)']]);
    pool(ctx, P(es.x + es.w / 2, es.y + es.d, es.z + es.h / 2), 4 * cam.k, [[0, 'rgba(255,60,60,' + a(0.7) + ')'], [1, 'rgba(255,60,60,0)']]);
    ctx.globalCompositeOperation = 'source-over';
  }
  // เจ้าหน้าที่นั่งประจำจุด: แสดงเมื่อเวลาที่เลือกอยู่ในช่วงเปิดบริการของจุด on (มีผู้ป่วยคนแรกเข้า → คนสุดท้ายออก)
  function staffOn(id) {
    var a = areas.find(function (q) { return q.id === id; });
    return !!(a && a.open && state.T >= a.open[0] && state.T <= a.open[1]);
  }
  function drawStaff(x, y) {
    if (cam.k * 1.1 < 5) return;
    var b = P(x, y, 0);
    chibi(b[0], b[1], cam.k * 1.1, { shirt: '#38bdf8', pants: '#1e3a8a', sit: true, walk: null });
  }
  var DESK = ['#e7d3b1', '#c9ad83', '#b89a6f'], DARK = ['#334155', '#1e293b', '#0f172a'];
  // โต๊ะคอม → ชิ้นส่วน { k ความลึก, draw } แยกกัน: เจ้าหน้าที่ · โต๊ะ (+จอ CPU คีย์บอร์ด) · เก้าอี้ผู้ป่วย
  // ปกติ: โต๊ะลึก 1 ตามแกน x กว้าง 2.2 ตามแกน y · เจ้าหน้าที่ฝั่ง −x · ผู้ป่วยฝั่ง +x
  // dir 'y'  = โต๊ะยาวตามแกน x · ผู้ป่วยฝั่ง −y · เจ้าหน้าที่ฝั่ง +y
  // dir 'y-' = โต๊ะยาวตามแกน x ชิดผนังหลัง · เจ้าหน้าที่ฝั่ง −y · ผู้ป่วยฝั่ง +y หันหน้าเข้าโต๊ะ
  function propParts(o) {
    var x = o.x, y = o.y, kb = ['#64748b', '#475569', '#334155'];
    var staff = function (sx, sy) { return { k: sx + sy, c: 'people', x: sx, y: sy, r: 1, draw: function () { if (staffOn(o.on)) drawStaff(sx, sy); } }; };
    var chair = function (cx, cy, f) { return { k: cx + cy - 0.2, c: 'chair', x: cx, y: cy, r: 1, draw: function () { drawChair(cx, cy, f); } }; };
    if (o.t === 'chair') return [chair(x, y, o.face)];
    if (o.dir === 'x-') {   // กลับด้าน: เจ้าหน้าที่ฝั่ง +x หันไปทาง −x · ผู้ป่วยฝั่ง −x
      return [
        staff(x + 1.7, y),
        { k: x + 0.5 + y, c: 'prop', x: x, y: y, r: 2, draw: function () {
          box(x, y - 1.1, 0, 1.0, 2.2, 0.75, DESK[0], DESK[1], DESK[2]);
          box(x + 0.37, y - 0.55, 0.75, 0.08, 1.1, 0.6, DARK[0], DARK[1], DARK[2]);
          box(x + 0.15, y + 0.15, 0.75, 0.25, 0.25, 0.35, DARK[0], DARK[1], DARK[2]);
          box(x + 0.6, y - 0.4, 0.75, 0.3, 0.8, 0.03, kb[0], kb[1], kb[2]);
        } },
        chair(x - 0.6, y, 'x+')
      ];
    }
    if (o.dir === 'y' || o.dir === 'y-') {
      var back = o.dir === 'y-', my = back ? y + 0.15 : y + 0.35, ky = back ? y + 0.1 : y + 0.6;
      return [
        chair(x, back ? y + 1.6 : y - 0.6, back ? 'y-' : null),
        { k: x + y + 0.5, c: 'prop', x: x, y: y, r: 2, draw: function () {
          box(x - 1.1, y, 0, 2.2, 1.0, 0.75, DESK[0], DESK[1], DESK[2]);
          box(x - 0.55, my, 0.75, 1.1, 0.08, 0.6, DARK[0], DARK[1], DARK[2]);
          box(x + 0.6, y + 0.4, 0.75, 0.25, 0.25, 0.35, DARK[0], DARK[1], DARK[2]);
          box(x - 0.4, back ? y + 0.6 : ky, 0.75, 0.8, 0.3, 0.03, kb[0], kb[1], kb[2]);
        } },
        staff(x, back ? y - 0.7 : y + 1.7)
      ];
    }
    return [
      staff(x - 0.7, y),
      { k: x + 0.5 + y, c: 'prop', x: x, y: y, r: 2, draw: function () {
        box(x, y - 1.1, 0, 1.0, 2.2, 0.75, DESK[0], DESK[1], DESK[2]);
        box(x + 0.55, y - 0.55, 0.75, 0.08, 1.1, 0.6, DARK[0], DARK[1], DARK[2]);      // จอหันหาเจ้าหน้าที่
        box(x + 0.6, y + 0.15, 0.75, 0.25, 0.25, 0.35, DARK[0], DARK[1], DARK[2]);     // CPU
        box(x + 0.1, y - 0.4, 0.75, 0.3, 0.8, 0.03, kb[0], kb[1], kb[2]);              // คีย์บอร์ด
      } },
      chair(x + 1.6, y, 'x-')
    ];
  }
  // ป้ายชื่ออาคารบนเสา หน้าทางเข้า
  function drawSign(text, x, y, bg) {
    var t = P(x, y, 2.4), g = P(x, y, 0);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = Math.max(1.5, cam.k * 0.07);
    ctx.beginPath(); ctx.moveTo(g[0], g[1]); ctx.lineTo(t[0], t[1]); ctx.stroke();
    var f = Math.round(Math.max(10, Math.min(13, cam.k * 0.75)));
    ctx.font = '500 ' + f + 'px Kanit, sans-serif';
    var w = ctx.measureText(text).width + 14, h = f + 9;
    ctx.fillStyle = 'rgba(15,42,92,.12)'; roundRect(t[0] - w / 2 + 1, t[1] - h + 2, w, h, 5); ctx.fill();
    ctx.fillStyle = bg || 'rgba(31,157,106,.92)'; roundRect(t[0] - w / 2, t[1] - h, w, h, 5); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, t[0], t[1] - h / 2 + 1);
    ctx.textAlign = 'left';
  }

  // วาดลงบนผนังด้าน +x (หันหาถนน) ที่มุมบนซ้าย (x, y, z): u = ไปทาง −y (ซ้ายไปขวาบนจอ), v = ลงล่าง · หน่วย 1/20 เมตร
  function onFaceX(x, y, z, fn) {
    var o = P(x, y, z), s = cam.k / 20;
    ctx.save();
    ctx.setTransform(DPR * C30 * s, -DPR * S30 * s, 0, DPR * ZK * s, DPR * o[0], DPR * o[1]);
    fn();
    ctx.restore();
  }
  // ป้ายทางเข้า รพ. ตามภาพถ่าย: กำแพงป้ายสีครีมชื่อ รพ. (สูง 2.4 ม.) · เสาคู่ + จอภาพกรอบทองด้านบน (ยอดสูง ~9 ม.) · พุ่มไม้ด้านหน้า
  function drawGate() {
    var g = GATE, L = g.y1 - g.y0, T = 1.2, fx = g.x + T, wh = 2.4, sz = 3.6, sh = 5.2;
    var POST = ['#6b7280', '#4b5563', '#374151'];
    box(g.x + 0.45, g.y0 + 2, wh, 0.35, 0.35, sz - wh, POST[0], POST[1], POST[2]);
    box(g.x + 0.45, g.y1 - 2.35, wh, 0.35, 0.35, sz - wh, POST[0], POST[1], POST[2]);
    box(g.x, g.y0, 0, T, L, wh, '#f3e9d2', '#e2d2ac', '#efe3c4');
    box(g.x + 0.35, g.y0 + 1, sz, 0.5, L - 2, sh, '#1f2937', '#111827', '#0b0f19');
    if (cam.k >= 4) {
      onFaceX(fx, g.y1, wh, function () {
        ctx.font = '600 28px Kanit, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#5b4a2e'; ctx.fillText('โรงพยาบาลบ้านบึง', L * 10, 20);
      });
      onFaceX(g.x + 0.85, g.y1 - 1, sz + sh, function () {
        var w = (L - 2) * 20, h = sh * 20;
        ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 5; ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.strokeStyle = 'rgba(201,162,39,.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(14, 14, w - 28, h - 28);
        var gr = ctx.createRadialGradient(w / 2, h / 2, 3, w / 2, h / 2, 38);
        gr.addColorStop(0, '#e0f2fe'); gr.addColorStop(1, '#5aa5c0');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, 27, 35, 0, 0, 7); ctx.fill();
      });
    }
    for (var y = g.y0 + 0.4; y < g.y1 - 1.4; y += 1.8) box(fx + 0.15, y, 0, 1.1, 1.6, 0.5, '#4ade80', '#16a34a', '#15803d');
  }

  // หุ่นแบบ "หมุด" (peg) ตามภาพตัวอย่าง: ตัวทรงแคปซูลสีเสื้อ ฐานสีกางเกง หัวกลมมีไฮไลต์ ไม่มีหน้า
  // วาดด้วย path ธรรมดาไม่กี่ชิ้น ไม่มี gradient — เบาเครื่องแม้มีหลายร้อยตัว
  // o: shirt, pants, sit, walk (เฟสการเดิน หรือ null)
  var SKIN = '#f2c7a0', INK = 'rgba(30,41,59,.45)';
  function capsule(x, top, bottom, w) {   // ด้านบนโค้งครึ่งวงกลม ด้านล่างมนเล็กน้อย
    var r = w / 2, rb = Math.min(w * 0.18, (bottom - top) / 3);
    ctx.beginPath();
    ctx.moveTo(x - r, top + r);
    ctx.arc(x, top + r, r, Math.PI, 0);
    ctx.lineTo(x + r, bottom - rb);
    ctx.quadraticCurveTo(x + r, bottom, x + r - rb, bottom);
    ctx.lineTo(x - r + rb, bottom);
    ctx.quadraticCurveTo(x - r, bottom, x - r, bottom - rb);
    ctx.closePath();
  }
  // หุ่นวาดครั้งเดียวต่อแบบ (สีเสื้อ × กางเกง × นั่ง/ยืน × ท่าเดิน 12 ท่า × ขนาดซูมเป็นขั้น ~9%) เก็บเป็นรูป แล้ววางรูปทุกเฟรม
  // เร็วกว่าวาด path ใหม่ทุกตัวทุกเฟรมหลายเท่า · ขนาดที่ไม่ตรงขั้นย่อ/ขยายรูปไม่เกิน ~4.5%
  var SPR = new Map(), WALK_F = 12, TAU = Math.PI * 2;
  function chibi(x, by, k, o) {
    var ratio = Math.round(k / cam.k * 100) / 100, kb = Math.pow(2, Math.round(Math.log2(k) * 8) / 8), f = -1;
    if (o.walk !== null) f = Math.floor(((o.walk % TAU) + TAU) % TAU / TAU * WALK_F) % WALK_F;
    var key = o.shirt + o.pants + (o.sit ? 's' : '') + f + '|' + kb + '|' + ratio + '|' + DPR, s = SPR.get(key);
    if (!s) {
      if (SPR.size > 800) SPR.clear();
      var w = Math.ceil(kb * 0.6) + 4, h = Math.ceil(kb * 1.55) + 4, cv = document.createElement('canvas');
      cv.width = Math.ceil(w * DPR); cv.height = Math.ceil(h * DPR);
      var main = ctx, mainK = cam.k;
      ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); cam.k = kb / ratio;
      var m = drawChibi(w / 2, h - 2, kb, { shirt: o.shirt, pants: o.pants, sit: o.sit, walk: f < 0 ? null : f / WALK_F * TAU });
      ctx = main; cam.k = mainK;
      s = { cv: cv, w: w, h: h, hy: m.hy - (h - 2), hr: m.hr };
      SPR.set(key, s);
    }
    var sc = k / kb;
    ctx.drawImage(s.cv, x - s.w / 2 * sc, by - (s.h - 2) * sc, s.w * sc, s.h * sc);
    return { hy: by + s.hy * sc, hr: s.hr * sc };
  }
  function drawChibi(x, by, k, o) {
    var z0 = o.sit ? 0.42 : 0;
    var walking = o.walk !== null;
    var bob = walking ? Math.abs(Math.sin(o.walk)) * 0.05 * k : 0;           // เด้งขึ้นลงตอนเดิน
    var sway = walking ? Math.sin(o.walk) * 0.025 * k : 0;                     // โยกซ้ายขวาเล็กน้อย
    var Y = function (z) { return by - bob - (z0 * cam.k + (z - z0) * k) * ZK; };
    var bw = 0.36 * k, top = o.sit ? 1.0 : 1.0, lw = Math.max(1, 0.03 * k);
    var bTop = Y(top), bBot = o.sit ? Y(z0) : by - bob;
    ctx.lineWidth = lw; ctx.strokeStyle = INK;
    // ฐาน/ขา (สีกางเกง = เพศ) แล้วตัวสีเสื้อ (= ความเร่งด่วน) ทับด้านบน
    ctx.fillStyle = o.pants;
    capsule(x, bTop, bBot, bw); ctx.fill(); ctx.stroke();
    var shirtBot = o.sit ? Y(z0 + 0.12) : Y(0.32);
    ctx.fillStyle = o.shirt;
    capsule(x + sway * 0.4, bTop, shirtBot, bw); ctx.fill(); ctx.stroke();
    // แสงสะท้อนด้านซ้าย ให้ดูเป็นทรงกลม 3 มิติ
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    roundRect(x - bw * 0.36 + sway * 0.4, bTop + bw * 0.35, bw * 0.16, (shirtBot - bTop) - bw * 0.55, bw * 0.08); ctx.fill();
    // หัวกลม
    var hr = 0.19 * k, hx = x + sway, hy = bTop - hr * 0.72;
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(hx - hr * 0.35, hy - hr * 0.38, hr * 0.28, 0, 7); ctx.fill();
    return { hy: hy, hr: hr };
  }

  function drawPerson(p) {
    var k = cam.k * 1.25, base = P(p.x, p.y, 0);
    var shirt = shirtOf(p), pants = PANTS[p.g] || PANTS[0];
    var x = base[0], fa = p.a * (focused(p) ? 1 : lodA.people);
    ctx.globalAlpha = fa;
    ctx.fillStyle = 'rgba(15,23,42,.2)';
    ctx.beginPath(); ctx.ellipse(x, base[1], 0.3 * k, 0.15 * k, 0, 0, 7); ctx.fill();
    if (k < 5) {   // ซูมออกไกล: จุดกลมสีเสื้อ ขอบสีกางเกง
      ctx.fillStyle = shirt; ctx.strokeStyle = pants; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, base[1] - 0.7 * k * ZK, Math.max(2, 0.36 * k), 0, 7); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1; return;
    }
    ctx.globalAlpha = fa;
    var h = chibi(x, base[1], k, {
      shirt: shirt, pants: pants, sit: p.sit && !p.walking,
      walk: p.walking ? performance.now() / 95 + p.ph : null
    });
    var hy = h.hy, hr = h.hr;
    ctx.globalAlpha = 1;
    if (camMoving) return;   // ระหว่างลาก/ซูม: ซ่อนอีโมจิชั่วคราว ภาพลื่นขึ้น · หยุดแล้วกลับมาเอง
    var ht = p.heart ? performance.now() - p.heart : 1e9;
    if (ht < 2500 && cam.k >= 4) {
      var f = ht / 2500;
      ctx.globalAlpha = Math.min(1, (1 - f) * 1.6);
      emoji('❤️', Math.round(0.6 * k), x, hy - hr - 0.05 * k - f * 0.9 * k);
      ctx.globalAlpha = 1;
      return;
    }
    var mood = areas[p.area] && isWait(areas[p.area]) ? MOOD[p.lv] : null;
    if (mood && cam.k >= 6 && !p.leaving) {
      var bob = Math.sin(performance.now() / 260 + p.x * 3) * 0.04 * k;
      ctx.globalAlpha = 0.55 * fa;   // จางลง ไม่ให้บังหุ่นและป้าย
      emoji(mood, Math.round((p.lv === 'high' ? 0.44 : 0.36) * k), x, hy - hr - 0.03 * k + bob);
      ctx.globalAlpha = 1;
    }
  }
  // อีโมจิ: วาดตัวอักษรสีครั้งเดียวต่อขนาด เก็บเป็นรูป (fillText อีโมจิทุกเฟรมช้า) · (x, y) = กึ่งกลางด้านล่าง
  var EMO = new Map();
  function emoji(ch, px, x, y) {
    var key = ch + px + '|' + DPR, s = EMO.get(key);
    if (!s) {
      var w = Math.ceil(px * 1.4), h = Math.ceil(px * 1.3), cv = document.createElement('canvas');
      cv.width = Math.ceil(w * DPR); cv.height = Math.ceil(h * DPR);
      var c2 = cv.getContext('2d');
      c2.setTransform(DPR, 0, 0, DPR, 0, 0);
      c2.font = px + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      c2.textAlign = 'center'; c2.textBaseline = 'bottom';
      c2.fillText(ch, w / 2, h);
      s = { cv: cv, w: w, h: h };
      EMO.set(key, s);
    }
    ctx.drawImage(s.cv, x - s.w / 2, y - s.h, s.w, s.h);
  }

  // แพทย์ในห้องตรวจ: หุ่นแบบเดียวกัน เสื้อกาวน์ขาว ฐานเขียวเข้ม นั่งหลังโต๊ะ
  function drawDoctor(a) {
    var b = P(a.x + a.w / 2, a.y + a.d - 0.8, 0), k = cam.k * 1.1;
    if (k < 5) return;
    chibi(b[0], b[1], k, { shirt: '#ffffff', pants: '#0f766e', sit: true, walk: null });
  }

  // พื้นแต่ละจุดผสมสีความหนาแน่น (เขียว/เหลือง/แดง) ให้เห็นความแออัดจากระยะไกล
  function tint(a) {
    if (!a.n || a.nowait || a.L.room || !a.capD) return null;
    var c = DENS[a.dl].c;
    return c + (a.dl === 'low' ? '30' : a.dl === 'mid' ? '4a' : '5c');
  }

  // รายละเอียดตามระดับซูม (cam.k = พิกเซลต่อเมตร เท่ากันทุกขนาดจอ): ไกล = พื้นสีความหนาแน่น + ผนัง + ป้ายอาคาร
  // ซูมเข้าแล้วค่อย ๆ จางเข้า: โต๊ะ/เคาน์เตอร์ → เก้าอี้ → หุ่น · [เริ่มเห็น, ชัดเต็มที่] · ผู้ป่วยที่ติดตาม/ค้นหาเห็นเสมอ
  var LOD_FADE = { prop: [4.5, 5.5], chair: [5.5, 7], people: [6.5, 8] }, lodA = { prop: 1, chair: 1, people: 1 };
  function lodAlpha(c) { var r = LOD_FADE[c]; return Math.max(0, Math.min(1, (cam.k - r[0]) / (r[1] - r[0]))); }
  function focused(p) { return p.id === state.track || (state.find && state.find.indexOf(p.id) >= 0); }
  // กล้องขยับ (ลาก ซูม เลื่อนไปหาจุด) ภายใน 200 ms ล่าสุด → ลดรายละเอียดชั่วคราว
  var camMoving = false, camLast = '', camMovedAt = 0;
  function draw() {
    var ck = cam.k + ',' + cam.ox + ',' + cam.oy, tNow = performance.now();
    if (ck !== camLast) { camLast = ck; camMovedAt = tNow; }
    camMoving = tNow - camMovedAt < 200;
    lodA.prop = lodAlpha('prop'); lodA.chair = lodAlpha('chair'); lodA.people = lodAlpha('people');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#e9efeb'; ctx.fillRect(0, 0, W, H);

    var ROAD_C = '#b9c3cd', z0 = function (p) { return [p[0], p[1], 0]; };
    ROADS.forEach(function (r) { rect(r[0], r[1], r[2], r[3], 0, ROAD_C); });
    poly(RING.map(z0), ROAD_C);
    poly(ISLAND.map(z0), '#cfe6d3', '#9ec9a8', 1);
    // เส้นประกลางถนนทุกเส้น (ความยาวขีดตามระยะซูม)
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1, cam.k * 0.16);
    ctx.setLineDash([cam.k * 1.5, cam.k * 1.5]);
    LANES.forEach(function (ln) {
      ctx.beginPath();
      ln.forEach(function (p, i) { var s = P(p[0], p[1], 0.01); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
      ctx.stroke();
    });
    ctx.setLineDash([]);
    var linkFloor = [];
    LINKS.forEach(function (l) { linkFloor = linkFloor.concat(l.rs); });
    WALKS.concat(linkFloor).forEach(function (w) { rect(w[0], w[1], w[2], w[3], 0, '#d3dae1'); });
    drawShadows(state.T);
    SITE.forEach(function (s) { prism(s.pts, s.h, s.c); });
    Object.keys(BLD).forEach(function (id) {
      var b = BLD[id].r;
      box(b[0], b[1], -0.6, b[2], b[3], 0.6, '#e6ebef', '#a9b7c3', '#93a3b1');
      rect(b[0], b[1], b[2], b[3], 0.001, '#e4e9ed');
    });
    ZONES.forEach(function (z) {
      var r = z.r, c = [P(r[0], r[1], 0.005), P(r[0] + r[2], r[1], 0.005), P(r[0] + r[2], r[1] + r[3], 0.005), P(r[0], r[1] + r[3], 0.005)];
      ctx.fillStyle = z.c + '1c';
      ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (var zi = 1; zi < 4; zi++) ctx.lineTo(c[zi][0], c[zi][1]);
      ctx.closePath(); ctx.fill();
    });
    // พื้นในอาคาร: แบ่งโซนด้วยสี ไม่มีเส้นกรอบ (ขอบ 1px สีเดียวกับพื้น = ปิดรอยต่อ)
    AISLES.forEach(function (r) { rect(r[0], r[1], r[2], r[3], 0.0015, '#f6f3ec', '#f6f3ec', 1); });
    DECOR.forEach(function (o) { rect(o.r[0], o.r[1], o.r[2], o.r[3], 0.002, FLOOR[o.kind], FLOOR[o.kind], 1); });
    areas.forEach(function (a) {
      var fl = FLOOR[a.L.kind] || '#e8edf2';
      rect(a.x, a.y, a.w, a.d, 0.002, fl, fl, 1);
      var t = tint(a);
      if (t) rect(a.x, a.y, a.w, a.d, 0.003, t);
    });
    // เส้นประรอบจุดรอที่ไม่มีผนัง (edge) — แยกเขตรอส่งตรวจ / รอรับใบนัด / รอซักประวัติ ที่อยู่ติดกัน
    // แสดงเฉพาะตอนซูมใกล้ (ระดับเดียวกับป้ายโซน) และจาง ไม่รกตอนดูภาพรวม
    if (cam.k >= LOD_POINT) {
      ctx.setLineDash([4, 4]);
      areas.forEach(function (a) { if (a.L.edge) rect(a.x + 0.1, a.y + 0.1, a.w - 0.2, a.d - 0.2, 0.004, null, 'rgba(100,116,139,.45)', 1); });
      ctx.setLineDash([]);
    }
    drawWallAO();

    var dyn = [];
    people.forEach(function (p) { if (p.vis && (lodA.people || focused(p)) && onScreen(p.x, p.y, 1)) dyn.push({ k: p.x + p.y, p: p }); });   // นอกจอ/ซูมไกลไม่วาด
    if (lodA.people) areas.forEach(function (a) { if (a.L.room && a.n && onScreen(a.cx, a.cy, a.w)) dyn.push({ k: a.x + a.w / 2 + a.y + a.d - 0.8, doc: a }); });
    dyn.sort(function (a, b) { return a.k - b.k; });
    for (var si = 0, di = 0; si < statics.length || di < dyn.length;) {
      if (di < dyn.length && (si >= statics.length || dyn[di].k < statics[si].k)) {
        var it = dyn[di++];
        if (it.p) drawPerson(it.p); else { ctx.globalAlpha = lodA.people; drawDoctor(it.doc); ctx.globalAlpha = 1; }
      } else {
        var st = statics[si++], sa = st.c ? lodA[st.c] : 1;
        if (!sa || (st.x !== undefined && !onScreen(st.x, st.y, st.r))) continue;
        ctx.globalAlpha = sa; st.draw(); ctx.globalAlpha = 1;
      }
    }
    drawLighting(state.T);
    // ป้ายข้อความเล็กและโปร่ง ให้เห็นผังชัด
    var fs = Math.round(Math.max(10, Math.min(12, cam.k * 0.7)));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (cam.k >= LOD_POINT) ZONES.forEach(function (z) {
      var p = P(z.r[0] + 1.2, z.r[1] + z.r[3] / 2, 0.01);
      ctx.font = '500 ' + (fs - 1) + 'px Kanit, sans-serif';
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.strokeText(z.name, p[0], p[1]);
      ctx.fillStyle = z.c; ctx.fillText(z.name, p[0], p[1]);
      ctx.globalAlpha = 1;
    });
    ctx.textAlign = 'left';
    if (cam.k >= 9) DECOR.concat(PROPS.map(function (o) { return { name: o.name, r: [o.x, o.y + 1.2, 0, 0] }; })).forEach(function (o) {
      if (!o.name) return;
      var p = P(o.r[0] + o.r[2] * 0.5, o.r[1] + o.r[3] * 0.5, 0.2);
      ctx.font = '500 ' + (fs - 1) + 'px Kanit, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(71,85,105,.45)'; ctx.fillText(o.name, p[0], p[1]);
      ctx.textAlign = 'left';
    });
    drawLabels(fs);
    if (hover) drawRing(hover, '#0f2a5c');
    if (state.track) {
      var tp = people.get(state.track);
      if (tp && tp.vis) drawRing(tp, '#f59e0b', 1.3 + 0.2 * Math.sin(performance.now() / 300));
    }
    if (state.find) {
      var pulse = (performance.now() - state.findAt) / 600;
      people.forEach(function (p) {
        if (state.find.indexOf(p.id) >= 0 && p.vis) drawRing(p, '#e5484d', 1.2 + 0.25 * Math.sin(pulse * Math.PI));
      });
    }
  }

  var labels = [], hoverArea = null, tapArea = null;   // ป้ายที่วาดอยู่ (กดเปิดรายชื่อได้)
  function labelAt(cx, cy) {
    var b = labels.find(function (b) { return cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h; });
    return b ? b.a : null;
  }
  // ป้ายตามระดับซูม: ไกล (< LOD_SIDE) = ชื่ออาคารบนเสาอย่างเดียว · กลาง = อาคารผู้ป่วยนอกรวมเป็นป้ายรายฝั่ง (ZONES.label)
  // อาคารอื่นแสดงรายจุด · ใกล้ (>= LOD_POINT) = ป้ายทุกจุดบริการ · กดป้ายฝั่ง = ซูมเข้าไปดูรายจุด
  // SKIN = ชุดตกแต่งของฉาก 3 มิติ (opd_monitor_skin.js) · lod = ระดับซูมที่เริ่มเห็นป้ายรายฝั่ง และใช้ป้ายรวมกับทุกอาคาร
  var SKIN = window.OPD_SKIN || {}, LOD_SIDE = SKIN.lod || 6, LOD_POINT = 11;
  function zoneOf(a) {
    return (a.L.b === 'OPD' || SKIN.lod) && ZONES.find(function (z) { var r = z.r; return a.cx > r[0] && a.cx < r[0] + r[2] && a.cy > r[1] && a.cy < r[1] + r[3]; });
  }
  function sideLabel(z, fs) {
    var n = 0, rank = { ok: 0, mid: 1, high: 2 }, lv = 'ok';
    areas.forEach(function (a) {
      if (z.b ? a.L.b !== z.b : zoneOf(a) !== z) return;   // z.b = ป้ายรวมทั้งอาคาร
      n += a.n;
      if (a.n && isWait(a) && a.lv && rank[a.lv] > rank[lv]) lv = a.lv;   // สีป้าย = จุดที่แย่ที่สุดในฝั่ง
    });
    var g = z.lbl = z.lbl || { L: {}, zoomTo: function () { focusXY(z.r[0] + z.r[2] / 2, z.r[1] + z.r[3] / 2, z.k || LOD_POINT + 3); } };
    g.lv = lv;
    var cnt = n + ' คน', nw = textW('500 ' + fs + 'px Kanit, sans-serif', z.label), cw = textW('600 ' + (fs - 2) + 'px Kanit, sans-serif', cnt) + 12;
    var h = fs + 8, p = P(z.r[0] + z.r[2] / 2, z.r[1] + z.r[3] / 2, 1.2);
    var b = { a: g, name: z.label, cnt: cnt, n: n, nw: nw, cw: cw, pad: 7, h: h, w: nw + 14 + cw + 5, ax: p[0], ay: p[1] };
    b.x = Math.max(6, Math.min(W - b.w - 6, p[0] - b.w / 2)); b.y = p[1] - h - 6;
    return b;
  }
  function narrow() { return W < 900 || (H <= 480 && W > H); }   // จอมือถือ รวมแนวนอน — เงื่อนไขเดียวกับ @media ใน opd_monitor.css
  function inView(p) { return p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H; }   // จุดปักป้าย (พิกัดจอ) อยู่ในจอ
  function drawLabels(fs) {
    var boxes = [];
    if (cam.k < LOD_SIDE) { labels = []; return; }
    var sides = cam.k < LOD_POINT;
    if (sides) ZONES.forEach(function (z) { if (z.label && !(z.lod && (cam.k < z.lod[0] || cam.k >= z.lod[1]))) { var sb = sideLabel(z, fs); if (inView([sb.ax, sb.ay])) boxes.push(sb); } });
    areas.forEach(function (a) {
      if (sides && (zoneOf(a) || (SKIN.lod && !a.n))) return;                // ระดับกลาง: จุดในอาคารผู้ป่วยนอกรวมไว้ที่ป้ายฝั่ง
      if (a.L.room && cam.k < 16) return;            // ห้องตรวจ: ป้ายเมื่อซูมเข้า (ยอดรวมอยู่ที่ ห้องตรวจแพทย์)
      if (narrow() && cam.k < 10 && !(a.n + roomsIn(a))) return;   // จอแคบ: ป้ายเฉพาะจุดที่มีคน จนกว่าจะซูมเข้า
      if (a.L.front && !a.n && !roomsIn(a)) return;   // หน้าห้องที่ไม่มีใครรอและไม่มีใครตรวจ
      var p = a.L.tag ? P(a.L.tag[0], a.L.tag[1], 1.2) : P(a.cx, a.cy, 1.2);
      if (!inView(p)) return;                         // จุดหลุดจอ: ไม่ต้องมีป้ายลอยค้างที่ขอบจอ
      var b = measureLabel(a, fs);
      b.a = a;   // tag = จุดปักป้ายเอง (ไม่ให้บังโต๊ะ)   // ปักที่กึ่งกลางจุด ให้ป้ายชี้ตรงตำแหน่ง (ชนกันจะดันขึ้นพร้อมเส้นโยง)
      b.ax = p[0]; b.ay = p[1];
      b.x = Math.max(6, Math.min(W - b.w - 6, p[0] - b.w / 2)); b.y = p[1] - b.h - 6;   // ไม่ล้นขอบจอ
      boxes.push(b);
    });
    if (SKIN.place) {   // จัดป้ายให้อยู่กลางพื้นที่ของจุด
      labels = SKIN.place(boxes, P, labelTop);
      labels.forEach(function (b) {
        if (b.moved) { ctx.strokeStyle = 'rgba(15,61,51,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.ax, b.y + b.h / 2); ctx.lineTo(b.ax, b.ay); ctx.stroke(); }
        renderLabel(b, fs);
      });
      return;
    }
    boxes.sort(function (p, q) { return q.ay - p.ay; });
    var placed = [];
    boxes.forEach(function (b) {
      for (var guard = 0; guard < 12; guard++) {
        var hit = null;
        for (var i = 0; i < placed.length; i++) {
          var o = placed[i];
          if (b.x < o.x + o.w + 4 && b.x + b.w + 4 > o.x && b.y < o.y + o.h + 3 && b.y + b.h + 3 > o.y) { hit = o; break; }
        }
        if (!hit) break;
        b.y = hit.y - b.h - 4;
      }
      if (b.y >= labelTop) placed.push(b);   // จอแคบ: ป้ายที่ดันขึ้นจนทับการ์ดตัวเลข → ซ่อนไว้ ซูมเข้าเพื่อดู
    });
    labels = placed;
    placed.forEach(function (b) {
      ctx.strokeStyle = 'rgba(15,42,92,.16)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(b.ax, b.y + b.h); ctx.lineTo(b.ax, b.ay); ctx.stroke();
      renderLabel(b, fs);
    });
  }

  function labelName(a) { return a.L.short && cam.k < 24 ? a.L.short : a.name; }
  // ความกว้างข้อความ: วัดครั้งเดียวต่อข้อความ+ฟอนต์ (ป้ายเดิมทุกเฟรม) · ฟอนต์โหลดเสร็จแล้ววัดใหม่
  var TW = new Map();
  function textW(font, s) {
    var key = font + '|' + s, w = TW.get(key);
    if (w === undefined) {
      if (TW.size > 3000) TW.clear();
      ctx.font = font; w = ctx.measureText(s).width; TW.set(key, w);
    }
    return w;
  }
  if (document.fonts) document.fonts.addEventListener('loadingdone', function () { TW.clear(); });
  function measureLabel(a, fs) {
    var served = roomsServed(a);
    var dr = doctorsIn(a.id).map(function (n) { return n.replace(/\s+\S+$/, ''); }).join(', ');   // ป้ายบนผัง: ไม่ใส่นามสกุล
    var name = labelName(a) + (dr && ' · ' + dr) + (served && !narrow() ? ' · ตรวจแล้ว ' + served : '');   // จอแคบ: ตัดส่วนท้ายให้ป้ายสั้น
    var n = a.n;      // คนที่กำลังพบแพทย์นับที่ห้องตรวจ
    var cnt = (a.L.front ? 'รอ ' : '') + n + ' คน';
    var nw = textW('500 ' + fs + 'px Kanit, sans-serif', name);   // น้ำหนักเดียวกับตอนวาด (renderLabel) ให้ความกว้างพอดี
    var cw = textW('600 ' + (fs - 2) + 'px Kanit, sans-serif', cnt) + 12;
    var pad = 7, h = fs + 8;
    return { name: name, cnt: cnt, n: n, nw: nw, cw: cw, pad: pad, h: h, w: nw + pad * 2 + cw + 5 };
  }
  function renderLabel(b, fs) {
    var x0 = b.x, y0 = b.y, h = b.h, w = b.w;
    ctx.fillStyle = 'rgba(15,42,92,.12)'; roundRect(x0 + 1, y0 + 2, w, h, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.94)'; roundRect(x0, y0, w, h, 7); ctx.fill();
    if (b.a === hoverArea) { ctx.strokeStyle = '#198754'; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.textBaseline = 'middle';
    ctx.font = '500 ' + fs + 'px Kanit, sans-serif';
    ctx.fillStyle = '#1f2937'; ctx.fillText(b.name, x0 + b.pad, y0 + h / 2 + 1);
    var bx = x0 + b.pad + b.nw + 5;
    var lv = b.a.nowait || !b.n ? 'ok' : b.a.lv;
    ctx.fillStyle = b.n ? (lv === 'ok' ? '#dcf5e7' : lv === 'mid' ? '#fdefd3' : '#fde1e1') : '#e9f6ef';
    roundRect(bx, y0 + 4, b.cw, h - 8, (h - 8) / 2); ctx.fill();
    ctx.font = '600 ' + (fs - 2) + 'px Kanit, sans-serif';
    ctx.fillStyle = lv === 'ok' ? '#15803d' : lv === 'mid' ? '#b45309' : '#b42318';
    ctx.fillText(b.cnt, bx + 6, y0 + h / 2 + 1);
  }
  // ห้องตรวจที่ใช้จุดรอ w (หน้าห้องตรวจ walk-in / ผู้ป่วยนัด / คลินิกเด็ก)
  // ห้องตรวจ x ใช้จุดรอ id (ห้อง 6 มี 2 จุดรอ: คลินิกเด็ก / ฝั่งนัด)
  function waitsAt(x, id) { return x.L.wait === id || x.L.wait2 === id; }
  function roomsServed(w) { var s = 0; areas.forEach(function (a) { if (waitsAt(a, w.id)) s += a.served; }); return s; }
  function roomsIn(w) { var s = 0; areas.forEach(function (a) { if (waitsAt(a, w.id)) s += a.n; }); return s; }

  // แพทย์ที่อยู่ในห้องตรวจ ณ เวลาที่เลือก (ชื่อเต็ม) — มีเฉพาะผู้ที่เข้าสู่ระบบ
  function doctorsIn(room) {
    return (roomDrs[room] || []).filter(function (r) { return state.T >= r[0] && state.T < r[1]; })
      .map(function (r) { return r[2]; }).filter(function (n, i, all) { return all.indexOf(n) === i; });
  }

  // แพทย์ทุกคนที่ออกตรวจทั้งวัน ไม่ขึ้นกับเวลา Replay (ต้อง login) · เวลาตรวจ = เริ่ม → เสร็จ รวมทุกครั้งของผู้ป่วยรายนั้น
  // เกิน 120 นาทีต่อครั้ง = ลืมกดเสร็จ ไม่คิดเวลา (แต่นับจำนวนผู้ป่วย)
  function doctorDay() {
    var g = {};
    exams.forEach(function (x) {
      var r = g[x[0]] = g[x[0]] || { name: x[0], seen: {}, mins: {}, at: {}, from: x[3], to: 0, busy: 0, end: 0 };
      r.seen[x[1]] = 1; r.at[x[2].replace(/^\d+\s*/, '')] = 1; r.to = Math.max(r.to, x[4]);
      if (x[4] - x[3] > 120) return;
      r.mins[x[1]] = (r.mins[x[1]] || 0) + x[4] - x[3];
      r.busy += Math.max(0, x[4] - Math.max(x[3], r.end));   // ตรวจซ้อนกันนับครั้งเดียว (exams เรียงตามเวลาเริ่ม)
      r.end = Math.max(r.end, x[4]);
    });
    return Object.keys(g).map(function (k) {
      var r = g[k];
      r.n = Object.keys(r.seen).length; r.list = Object.keys(r.mins).map(function (v) { return r.mins[v]; }); r.med = median(r.list);
      return r;
    }).sort(function (a, b) { return b.n - a.n; });
  }

  // ------------------------------------------------------------------ ชี้ดูเวลารอรายคน (ไม่มีข้อมูลระบุตัวตน)
  function figureCenter(p) {
    var b = P(p.x, p.y, 0);
    return [b[0], b[1] - 0.85 * cam.k * 1.25 * ZK];
  }
  function pick(cx, cy) {
    var best = null, bd = Math.max(10, 0.5 * cam.k * 1.25);
    people.forEach(function (p) {
      if (!p.vis || p.area < 0 || p.leaving || (lodA.people < 0.5 && !focused(p))) return;
      var c = figureCenter(p), d = Math.hypot(c[0] - cx, c[1] - cy);
      if (d < bd) { bd = d; best = p; }
    });
    return best;
  }
  function drawRing(p, color, scale) {
    if (!p.vis || p.area < 0) return;
    var b = P(p.x, p.y, 0), k = cam.k * 1.25 * (scale || 1);
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(b[0], b[1], 0.5 * k, 0.25 * k, 0, 0, 7); ctx.stroke();
  }

  var tip = $('tip');
  function showTip(p, cx, cy) {
    hover = p;
    if (!p) { tip.hidden = true; return; }
    tip.hidden = false;
    tip.dataset.x = cx; tip.dataset.y = cy;
    updateTip();
  }
  function updateTip() {
    var p = hover;
    if (!p) return;
    if (!p.vis || p.area < 0) { tip.hidden = true; hover = null; return; }
    var a = areas[p.area], w = state.T - p.enter, tot = state.T - p.total, lv = parked(p) ? 'ok' : level(w, a.target);
    var found = state.find && state.find.indexOf(p.id) >= 0 ? '<div class="found">ผู้ป่วยที่ค้นหา</div>' : '';
    tip.innerHTML = found + whoHtml(p.id) + '<b>' + a.name + '</b>' + hosxpHtml(visitById[p.id], state.T) +
      (a.nowait ? '<div>อยู่ห้องฉุกเฉิน · ไม่คิดเวลารอคิว</div>'
        : a.L.room ? '<div>กำลังพบแพทย์ ' + mins(w) + '</div>' + doctorsIn(a.id).map(function (n) { return '<div>' + esc(n) + '</div>'; }).join('')
        : '<div class="w ' + lv + '">' + (MOOD[lv] ? MOOD[lv] + ' ' : '') + 'รอที่จุดนี้ ' + mins(w) + '</div>' +
          '<div>เป้าหมาย ≤ ' + a.target + ' นาที</div>') +
      (closing(p) ? '<div class="closing"><i class="fa-solid fa-id-card" aria-hidden="true"></i> รอปิดสิทธิ์</div>' : '') +
      (stuck(p) ? '<div class="closing"><i class="fa-solid fa-user-clock" aria-hidden="true"></i> ค้างในระบบ</div>' : '') +
      '<div>อยู่ใน รพ. ' + mins(tot) + '</div>' +
      '<div class="u"><i style="background:' + (SHIRT[p.u] || SHIRT[5]) + '"></i>' + (URG_NAME[p.u] || 'ทั่วไป') +
      ' · ' + (p.g === 1 ? 'ชาย' : p.g === 2 ? 'หญิง' : 'ไม่ระบุเพศ') + ' · ' + (p.ap ? 'ผู้ป่วยนัด' : 'Walk-in') + '</div>' +
      '<div class="muted">คลิกเพื่อติดตามผู้ป่วยคนนี้</div>';
    var cx = +tip.dataset.x, cy = +tip.dataset.y, tw = tip.offsetWidth, th = tip.offsetHeight;
    var x = cx + 16, y = cy + 16;
    if (x + tw > W - 8) x = cx - tw - 12;
    if (y + th > H - 8) y = cy - th - 12;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  }

  // ------------------------------------------------------------------ ชื่อผู้ป่วย (ต้อง login) และติดตามรายคน
  var names = null, roomDrs = {}, exams = [], namesAt = 0, visitById = {};
  // ยังไม่ยอมรับข้อตกลง PDPA (templates/pdpa.php) = ไม่โหลดชื่อ/HN
  document.addEventListener('bbh-pdpa', function () { loadNames(); });
  function loadNames() {
    namesAt = Date.now();
    if (!CFG.loggedIn || !window.bbhPdpaOk || !CFG.people) return;
    var d = state.date;
    fetch(CFG.people + '?d=' + encodeURIComponent(d), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.people && d === state.date) { names = j.people; roomDrs = j.doctors || {}; exams = j.exams || []; } })
      .catch(function () {});
  }
  function whoHtml(id) {
    var n = names && names[id];
    return n ? '<div class="who"><b>' + esc(n[1] || '-') + '</b> <span>HN ' + esc(n[0]) + '</span></div>' : '';
  }
  // แผนกปัจจุบันตามคิวใน HOSxP "207 จุดซักประวัติ GP" · ยังไม่มีคิว = แผนกที่ลงทะเบียน
  function hosxpHtml(v, T) {
    if (!v) return '';   // เพิ่งเปลี่ยนวันที่ หุ่นชุดเดิมยังไม่หายไป
    var code = v.d;
    v.h.forEach(function (q) { if (q[0] <= T) code = q[1]; });
    var name = (data.dep_names[code] || '').replace(/^\d+\s*/, '');
    return code ? '<div class="hosxp">Station : <b>' + esc(code) + '</b> ' + esc(name) + '</div>' : '';
  }
  function startTrack(id) {
    state.track = id; state.follow = true;
    var p = people.get(id);
    if (p && p.vis && cam.k < 18) { focusXY(p.x, p.y, 22); state.followAt = performance.now() + 500; }
    renderTrack();
  }
  function stopTrack() { state.track = null; $('track').hidden = true; }
  function followCam(dt) {
    if (!state.track || !state.follow || performance.now() < state.followAt) return;
    var p = people.get(state.track);
    if (!p || !p.vis) return;
    // จอเล็ก: การ์ดติดตามอยู่ครึ่งล่าง — ให้ผู้ป่วยอยู่ช่วงบนของจอ
    var cx = narrow() ? W / 2 : (W - 400) / 2 + 40, cy = narrow() ? H * 0.32 : H / 2 + 20, f = Math.min(1, dt * 4);
    cam.ox += (cx - (p.x - p.y) * C30 * cam.k - cam.ox) * f;
    cam.oy += (cy - (p.x + p.y) * S30 * cam.k - cam.oy) * f;
  }
  function renderTrack() {
    var v = state.track && visitById[state.track];
    if (!v) { $('track').hidden = true; return; }
    var T = state.T, seg = whereAt(v, T), n = names && names[v.i];
    $('trName').textContent = n ? n[1] : 'ผู้ป่วยที่เลือก';
    $('trHn').textContent = n ? 'HN ' + n[0] : (CFG.loggedIn ? '' : 'เข้าสู่ระบบเพื่อดูชื่อ / HN');
    var st = T < v.s[0][0] ? 'ยังไม่มาถึง (มา ' + hhmm(v.s[0][0]) + ' น.)'
      : T >= v.e ? 'ออกจาก รพ. แล้ว ' + hhmm(v.e) + ' น.'
      : 'อยู่ที่ <b>' + esc(areas[seg[1]].name) + '</b> ' + mins(T - seg[0]) + (T >= v.c ? ' · รอปิดสิทธิ์' : T >= v.k ? ' · ค้างในระบบ' : '');
    var rows = v.s.map(function (s, i) {
      var cls = s[0] > T ? 'next' : s === seg ? 'now' : 'done';
      var to = i + 1 < v.s.length ? v.s[i + 1][0] : v.e;
      return '<li class="' + cls + '"><time>' + hhmm(s[0]) + '</time>' + esc(areas[s[1]].name) +
        (cls === 'done' ? ' <small>' + Math.round(to - s[0]) + ' น.</small>' : '') + '</li>';
    }).join('') + (T >= v.e ? '<li class="done"><time>' + hhmm(v.e) + '</time>ออกจาก รพ.</li>' : '');
    $('trBody').innerHTML = '<div class="trst">' + st + '</div>' + (seg ? hosxpHtml(v, T) : '') + '<div class="muted">' + (v.a ? 'ผู้ป่วยนัด' : 'Walk-in') +
      ' · ' + (URG_NAME[v.u] || 'ทั่วไป') + '</div><ol class="route">' + rows + '</ol>';
    $('trFollow').hidden = state.follow;
    $('track').hidden = false;
  }
  $('trClose').onclick = stopTrack;
  $('trFollow').onclick = function () { state.follow = true; state.followAt = 0; renderTrack(); };

  // ------------------------------------------------------------------ กล้อง
  // มุมมองเริ่มต้น: อาคารที่มีจุดบริการทั้งหมด + ป้ายทางเข้า
  function bounds() {
    var xs = [], ys = [];
    Object.keys(BLD).map(function (k) { return BLD[k].r; }).concat([[GATE.x, GATE.y0, 1.2, GATE.y1 - GATE.y0]]).forEach(function (b) {
      [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0], b[1] + b[3]], [b[0] + b[2], b[1] + b[3]]].forEach(function (c) {
        xs.push((c[0] - c[1]) * C30); ys.push((c[0] + c[1]) * S30);
      });
    });
    return [Math.min.apply(0, xs), Math.min.apply(0, ys) - 3 * ZK, Math.max.apply(0, xs), Math.max.apply(0, ys)];
  }
  function fit() {
    zoomGoal = null;
    var mob = narrow(), b = bounds();
    // มือถือ/แท็บเล็ตแนวตั้ง: วางผังต่ำลงให้ป้ายจุดบริการที่ซ้อนขึ้นด้านบนไม่ทับการ์ดตัวเลข
    var padL = mob ? 10 : 80, padR = mob ? 10 : 400, padT = mob ? Math.min(320, H * 0.38) : 210, padB = mob ? 170 : 170;
    var aw = Math.max(100, W - padL - padR), ah = Math.max(100, H - padT - padB);
    cam.k = Math.max(2, Math.min(aw / (b[2] - b[0]), ah / (b[3] - b[1])));
    cam.ox = padL + (aw - (b[2] - b[0]) * cam.k) / 2 - b[0] * cam.k;
    cam.oy = padT + (ah - (b[3] - b[1]) * cam.k) / 2 - b[1] * cam.k;
  }
  function zoomAt(f, px, py) {   // ซูมทันที (pinch)
    var nk = Math.max(2, Math.min(60, cam.k * f));
    f = nk / cam.k;
    cam.ox = px - (px - cam.ox) * f;
    cam.oy = py - (py - cam.oy) * f;
    cam.k = nk;
  }
  // ล้อเมาส์/ปุ่ม +/−: ตั้งเป้าแล้วค่อย ๆ ซูมเข้าหาในแต่ละเฟรม (zoomStep) — หมุนล้อต่อเนื่องจะสะสมเป้า
  var zoomGoal = null;
  function zoomSmooth(f, px, py) {
    zoomGoal = { k: Math.max(2, Math.min(60, (zoomGoal ? zoomGoal.k : cam.k) * f)), px: px, py: py };
  }
  function zoomStep(dt) {
    if (!zoomGoal) return;
    var nk = cam.k + (zoomGoal.k - cam.k) * (1 - Math.exp(-dt * 12));
    if (Math.abs(zoomGoal.k - nk) < cam.k * 0.002) nk = zoomGoal.k;
    zoomAt(nk / cam.k, zoomGoal.px, zoomGoal.py);
    if (nk === zoomGoal.k) zoomGoal = null;
  }
  function tweenCam(to, ms) {
    zoomGoal = null;
    var from = { k: cam.k, ox: cam.ox, oy: cam.oy }, t0 = performance.now();
    (function anim() {
      var t = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - t, 3);   // ease-out cubic
      cam.k = from.k + (to.k - from.k) * e;
      cam.ox = from.ox + (to.ox - from.ox) * e;
      cam.oy = from.oy + (to.oy - from.oy) * e;
      if (t < 1) requestAnimationFrame(anim);
    })();
  }
  function focusXY(x, y, k) {
    var target = Math.max(cam.k, k || (narrow() ? 15 : 22));
    var cx = narrow() ? W / 2 : (W - 400) / 2 + 40, cy = H / 2 + 20;
    var sx = (x - y) * C30, sy = (x + y) * S30;
    tweenCam({ k: target, ox: cx - sx * target, oy: cy - sy * target }, 550);
  }
  var labelTop = -1e9;   // ขอบบนสุดที่ป้ายจุดบริการวางได้ (จอแคบ = ใต้การ์ดตัวเลข)
  function resize() {
    DPR = window.devicePixelRatio || 1;
    W = window.innerWidth; H = window.innerHeight;
    var kp = document.querySelector('.kpis');
    labelTop = narrow() && kp ? kp.getBoundingClientRect().bottom + 6 : -1e9;
    canvas.width = W * DPR; canvas.height = H * DPR;
    layoutPlayer();
    zoomGoal = null;
    fit();
  }
  // ขนาดกราฟเวลา (ซ่อนอยู่ตอนข้อมูลสด = กว้าง 0) และระยะการ์ดล่าง (--pb) ให้แผงจุดบริการ/คำอธิบายสีลอยเหนือตัวเล่นพอดี
  function layoutPlayer() {
    var r = tlc.getBoundingClientRect();
    if (r.width) { tlc.width = r.width * DPR; tlc.height = r.height * DPR; }
    document.body.style.setProperty('--pb', (document.querySelector('.player').offsetHeight + 24) + 'px');
  }

  var ptrs = new Map(), pinch = null, downAt = null;
  canvas.addEventListener('pointerdown', function (e) {
    downAt = [e.clientX, e.clientY];
    tapArea = null;
    canvas.style.cursor = '';
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.classList.add('drag');
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!ptrs.has(e.pointerId)) {
      if (e.pointerType === 'mouse') {
        hoverArea = labelAt(e.clientX, e.clientY);   // ป้ายวาดทับหุ่น จึงได้ก่อน
        canvas.style.cursor = hoverArea ? 'pointer' : '';
        showTip(hoverArea ? null : pick(e.clientX, e.clientY), e.clientX, e.clientY);
      }
      return;
    }
    var prev = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) {
      var pts = Array.from(ptrs.values());
      var dd = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      zoomGoal = null;
      if (pinch) zoomAt(dd / pinch, (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
      pinch = dd;
      return;
    }
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) state.follow = false;   // ลากผังเอง = หยุดกล้องตาม
    cam.ox += e.clientX - prev[0]; cam.oy += e.clientY - prev[1];
  });
  function up(e) {
    if (downAt && e.type === 'pointerup' && ptrs.size === 1 &&
        Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) {
      tapArea = labelAt(e.clientX, e.clientY);
      var hit = tapArea ? null : pick(e.clientX, e.clientY);
      showTip(e.pointerType === 'mouse' ? hit : null, e.clientX, e.clientY);   // จอสัมผัส: การ์ดติดตามบอกข้อมูลเดียวกัน ไม่ให้กล่องค้างบนจอ
      if (hit) startTrack(hit.id);
    }
    downAt = null;
    ptrs.delete(e.pointerId); pinch = null;
    if (!ptrs.size) canvas.classList.remove('drag');
  }
  canvas.addEventListener('pointerup', up);
  // เปิดตอน click (หลัง pointerup) กันการแตะครั้งเดียวกันไปโดน popup ที่เพิ่งเปิด
  canvas.addEventListener('click', function () { if (tapArea) { if (tapArea.zoomTo) tapArea.zoomTo(); else areaPopup(tapArea); } });
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !ptrs.size) { hoverArea = null; showTip(null); } });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    zoomSmooth(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
  }, { passive: false });
  $('zIn').onclick = function () { zoomSmooth(1.35, W / 2, H / 2); };
  $('zOut').onclick = function () { zoomSmooth(1 / 1.35, W / 2, H / 2); };
  $('zFit').onclick = function () {
    var from = { k: cam.k, ox: cam.ox, oy: cam.oy };
    fit();
    var to = { k: cam.k, ox: cam.ox, oy: cam.oy };
    cam.k = from.k; cam.ox = from.ox; cam.oy = from.oy;
    tweenCam(to, 600);
  };
  // ซ่อน/แสดงเมนู (ปุ่มรูปตา หรือกด H) · จำค่าไว้ในเครื่องนี้
  function setUi(off) {
    document.body.classList.toggle('ui-off', off);
    var b = $('zUi');
    b.setAttribute('aria-pressed', off ? 'true' : 'false');
    b.title = off ? 'แสดงเมนู (H)' : 'ซ่อนเมนู (H)';
    b.setAttribute('aria-label', off ? 'แสดงเมนู' : 'ซ่อนเมนู');
    b.innerHTML = '<i class="fa-solid ' + (off ? 'fa-eye' : 'fa-eye-slash') + '"></i>';
    layoutPlayer();   // ความสูงตัวเล่นเปลี่ยนตอนซ่อน/แสดง
    try { localStorage.setItem('opd-monitor-ui-off', off ? '1' : '0'); } catch (e) { /* โหมดส่วนตัว: ไม่จำก็ได้ */ }
  }
  $('zUi').onclick = function () { setUi(!document.body.classList.contains('ui-off')); };
  // จอแคบ: ปุ่มซ่อนเมนูวางชิดซ้ายการ์ดเวลา (CSS อ่าน --cw)
  if (window.ResizeObserver) new ResizeObserver(function (en) {
    document.documentElement.style.setProperty('--cw', en[0].target.offsetWidth + 'px');
  }).observe(document.querySelector('.clockcard'));
  document.addEventListener('keydown', function (e) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || $('modal').open) return;
    if (e.key === 'h' || e.key === 'H') setUi(!document.body.classList.contains('ui-off'));
    if ((e.key === 'r' || e.key === 'R') && data) { if (state.live) replay(); else REPORTS.live(); }
  });
  try { if (localStorage.getItem('opd-monitor-ui-off') === '1') setUi(true); } catch (e) { /* ไม่มีที่เก็บ: เริ่มแบบแสดงเมนู */ }
  $('zFull').onclick = function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  };

  // ------------------------------------------------------------------ ไทม์ไลน์
  var DAY = 24 * 60, TL0 = 0, TL1 = DAY;
  function buildServed() {
    areas.forEach(function (a) { a.entries = []; });
    data.visits.forEach(function (v) {
      if (!visible(v)) return;
      v.s.forEach(function (seg) { var a = areas[seg[1]]; if (a) a.entries.push(seg[0]); });
    });
    areas.forEach(function (a) { a.entries.sort(function (p, q) { return p - q; }); });
  }
  function servedAt(a, T) {
    var lo = 0, hi = a.entries.length;
    while (lo < hi) { var m = (lo + hi) >> 1; if (a.entries[m] <= T) lo = m + 1; else hi = m; }
    return lo;
  }
  function buildOcc() {
    buildServed();
    occ = new Float32Array(DAY + 1);
    data.visits.forEach(function (v) {
      if (!visible(v)) return;
      var a = Math.max(0, Math.floor(v.s[0][0])), b = Math.min(DAY, Math.ceil(v.c === undefined ? v.e : Math.min(v.e, v.c + CLOSE_MAX)));   // ไม่นับผู้ที่รอปิดสิทธิ์เกิน CLOSE_MAX นาที และคนค้างในระบบ
      if (v.k !== undefined) b = Math.min(b, Math.ceil(v.k));
      for (var t = a; t < b; t++) occ[t]++;
    });
    var first = -1, last = -1;
    for (var t = 0; t <= DAY; t++) if (occ[t] >= 2) { if (first < 0) first = t; last = t; }
    TL0 = first < 0 ? 6 * 60 : Math.max(0, Math.min(6 * 60, Math.floor(first / 60) * 60));
    TL1 = last < 0 ? 20 * 60 : Math.min(24 * 60, Math.max(17 * 60, Math.ceil(last / 60) * 60));
  }
  function drawTimeline() {
    var w = tlc.width / DPR, h = tlc.height / DPR, c = tctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, w, h);
    if (!occ) return;
    var axis = 6, ch = h - axis, mx = 1;
    for (var t = TL0; t <= TL1; t++) mx = Math.max(mx, occ[t]);
    var X = function (t) { return (t - TL0) / (TL1 - TL0) * w; };
    c.beginPath(); c.moveTo(0, ch);
    for (var t2 = TL0; t2 <= TL1; t2 += 2) c.lineTo(X(t2), ch - occ[t2] / mx * (ch - 4));
    c.lineTo(w, ch); c.closePath();
    var g = c.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, 'rgba(25,135,84,.45)'); g.addColorStop(1, 'rgba(25,135,84,.06)');
    c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(25,135,84,.7)'; c.lineWidth = 1.2; c.stroke();
    var xn = X(Math.min(state.T, TL1));
    c.fillStyle = '#e5ece8'; c.fillRect(0, ch + 1, w, 4);
    c.fillStyle = '#198754'; c.fillRect(0, ch + 1, xn, 4);
    c.beginPath(); c.arc(Math.max(7, Math.min(w - 7, xn)), ch + 3, 7, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(Math.max(7, Math.min(w - 7, xn)), ch + 3, 3, 0, 7); c.fill();
  }
  function scrub(e) {
    var r = tlc.getBoundingClientRect();
    var f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    setLive(false);
    state.T = Math.min(TL0 + f * (TL1 - TL0), maxT());
  }
  var scrubbing = false;
  tlc.addEventListener('pointerdown', function (e) { scrubbing = true; tlc.setPointerCapture(e.pointerId); scrub(e); });
  tlc.addEventListener('pointermove', function (e) { if (scrubbing) scrub(e); });
  tlc.addEventListener('pointerup', function () { scrubbing = false; });

  // ------------------------------------------------------------------ ตัวควบคุม
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
  function maxT() { return state.date === CFG.today ? nowMin() : 24 * 60 - 0.01; }
  function hhmm(t) {
    t = Math.max(0, Math.floor(t));
    return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  }
  function mins(m) {
    m = Math.round(m);
    return m >= 60 ? Math.floor(m / 60) + ' ชม. ' + (m % 60) + ' นาที' : m + ' นาที';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  function setLive(on) {
    state.live = on && state.date === CFG.today;
    $('mLive').setAttribute('aria-pressed', state.live);
    $('mReplay').setAttribute('aria-pressed', !state.live);
    if (state.live) state.playing = true;
    // ข้อมูลสด: ซ่อนแถบเลื่อนเวลา (CSS body.is-live) แล้ววางผังใหม่ตามพื้นที่ที่ได้คืน
    if (document.body.classList.contains('is-live') !== state.live) {
      document.body.classList.toggle('is-live', state.live);
      layoutPlayer();
    }
    syncButtons();
  }
  function syncButtons() {
    var playing = state.playing && !state.live;
    $('btnPlay').innerHTML = state.live ? '<i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> ดูย้อนหลัง'
      : '<i class="fa-solid fa-' + (playing ? 'pause' : 'play') + '" aria-hidden="true"></i>';
    $('btnPlay').setAttribute('aria-label', state.live ? 'ดูย้อนหลัง' : playing ? 'หยุด' : 'เล่น');
    $('btnPlay').title = state.live ? 'เล่นย้อนหลังวันนี้ (แสดงแถบเลื่อนเวลา)' : 'เล่น / หยุด';
    document.querySelectorAll('#speeds button').forEach(function (b) {
      b.classList.toggle('on', !state.live && +b.dataset.s === state.speed);
    });
  }
  // เล่นย้อนหลังตั้งแต่คนเริ่มมา (อยู่ใน รพ. ถึง 10 คน) ไม่ต้องรอช่วงดึกที่ผังว่าง
  function dayStart() { for (var t = TL0; t < TL1; t++) if (occ[t] >= 10) return t; return TL0; }
  function replay() { setLive(false); state.playing = true; state.T = dayStart(); syncButtons(); }
  $('mReplay').onclick = function () { if (data && state.live) replay(); };
  $('mLive').onclick = function () { if (data && !state.live) REPORTS.live(); };
  document.querySelectorAll('#jumps button').forEach(function (b) {
    b.onclick = function () { state.T = Math.max(TL0, Math.min(maxT() - 0.1, state.T + +b.dataset.j)); };
  });
  $('btnPlay').onclick = function () {
    if (state.live) { replay(); return; }
    state.playing = !state.playing;
    if (state.playing && state.T >= maxT() - 0.05) state.T = dayStart();
    syncButtons();
  };
  document.querySelectorAll('#speeds button').forEach(function (b) {
    b.onclick = function () {
      state.speed = +b.dataset.s;
      if (state.live) replay();
      state.playing = true;
      syncButtons();
    };
  });
  function setDate(v) {
    if (!v || v > CFG.today) return;
    state.date = v; state.dep = ''; state.find = null; exams = []; panelResetState();
    stopTrack();
    try { history.replaceState(null, '', '?d=' + v); } catch (e) {}
    load(true);
  }

  // popup เลือกวันที่ ลอยใต้เมนู
  function iso(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
  function opts(from, to, text) {
    for (var h = '', i = from; from <= to ? i <= to : i >= to; i += from <= to ? 1 : -1) h += '<option value="' + i + '">' + (text ? text(i) : i) + '</option>';
    return h;
  }
  var thisYear = +CFG.today.slice(0, 4);
  $('dpD').innerHTML = opts(1, 31);
  $('dpM').innerHTML = opts(1, 12, function (m) { return new Date(2026, m - 1, 1).toLocaleDateString('th-TH', { month: 'long' }); });
  $('dpY').innerHTML = opts(thisYear, thisYear - 4, function (y) { return y + 543; });
  function dpValue() {
    var y = +$('dpY').value, m = +$('dpM').value;
    return iso(y, m, Math.min(+$('dpD').value, new Date(y, m, 0).getDate()));   // 31 ก.พ. → วันสุดท้ายของเดือน
  }
  function dpCheck() {
    $('dpGo').disabled = dpValue() > CFG.today;
    $('dpGo').title = $('dpGo').disabled ? 'ยังไม่ถึงวันนี้ เลือกได้ไม่เกินวันปัจจุบัน' : '';
  }
  function dpClose() { $('datePop').hidden = true; }
  function dpPick(v) { dpClose(); setDate(v); }
  $('dpD').onchange = $('dpM').onchange = $('dpY').onchange = dpCheck;
  $('dpGo').onclick = function () { dpPick(dpValue()); };
  $('dpClose').onclick = dpClose;
  document.querySelectorAll('#datePop [data-back]').forEach(function (b) {
    b.onclick = function () {
      var d = new Date(CFG.today + 'T12:00:00');
      d.setDate(d.getDate() - b.dataset.back);
      dpPick(iso(d.getFullYear(), d.getMonth() + 1, d.getDate()));
    };
  });
  document.addEventListener('pointerdown', function (e) {
    if (!e.target.closest('#datePop, [data-act="date"]')) dpClose();
  });

  // ------------------------------------------------------------------ แผงจุดบริการ
  var rowEls = [], heads = {};
  function buildPanel() {
    rowEls = []; heads = {};
    areas.forEach(function (a) {
      if (a.L.room) return;           // ห้องตรวจรวมอยู่ในแถวหน้าห้องตรวจของห้องนั้น
      if (!heads[a.L.b]) {
        heads[a.L.b] = document.createElement('div');
        heads[a.L.b].className = 'bhead'; heads[a.L.b].textContent = (BLD[a.L.b] || {}).name || 'อื่น ๆ';
      }
      var wrap = document.createElement('div');
      wrap.className = 'arow-wrap';
      wrap.innerHTML = '<button type="button" class="arow"><span class="n">' + esc(a.title) + '</span><span class="c"></span><span class="dr"></span>' +
        '<span class="v"></span><span class="d"></span><span class="trk"><i></i></span></button>' +
        '<button type="button" class="ago" title="ดูบนผัง" aria-label="ดู ' + esc(a.title) + ' บนผัง"><i class="fa-solid fa-location-crosshairs" aria-hidden="true"></i></button>';
      wrap.firstChild.onclick = function () { areaPopup(a); };
      wrap.lastChild.onclick = function () { $('panel').classList.remove('open'); focusXY(a.cx, a.cy); };
      rowEls.push({ wrap: wrap, el: wrap.firstChild, a: a });
    });
    var old = $('fBld').value;
    $('fBld').innerHTML = '<option value="">ทุกอาคาร</option>' + Object.keys(heads).map(function (b) {
      return '<option value="' + esc(b) + '">' + esc(heads[b].textContent) + '</option>';
    }).join('');
    $('fBld').value = heads[old] ? old : '';
    orderRows(true);
  }
  // กรองอาคาร + เรียงลำดับ · ระหว่างชี้/โฟกัสในรายการไม่สลับแถว (กันกดผิดแถว)
  function orderRows(force) {
    var box = $('rows'), b = $('fBld').value, k = $('fSort').value;
    if (!force && (!k || box.matches(':hover') || box.contains(document.activeElement))) return;
    var rs = rowEls.filter(function (r) { return !b || r.a.L.b === b; }), seq = [], last = null;
    if (k) {
      var key = k.replace('-', ''), dir = k[0] === '-' ? -1 : 1;
      rs.sort(function (p, q) {
        return (key === 'name' ? p.a.title.localeCompare(q.a.title, 'th') : (p.a[key] || 0) - (q.a[key] || 0)) * dir || q.a.n - p.a.n;
      });
    }
    rs.forEach(function (r) {
      if (!k && r.a.L.b !== last) { last = r.a.L.b; seq.push(heads[last]); }
      seq.push(r.wrap);
    });
    if (seq.length !== box.children.length || seq.some(function (e, i) { return box.children[i] !== e; })) box.replaceChildren.apply(box, seq);
    if (force) box.scrollTop = 0;
  }
  function panelResetState() { $('panelReset').disabled = !($('fBld').value || $('fSort').value || state.dep); }
  $('fBld').onchange = $('fSort').onchange = function () { orderRows(true); panelResetState(); };
  $('panelReset').onclick = function () {
    $('fBld').value = $('fSort').value = '';
    if (state.dep) setDep('');
    orderRows(true); panelResetState();
  };
  $('panelCsv').onclick = function () {
    if (!state.stats) return;
    saveCsv('จุดบริการ', ['จุดบริการ', 'อาคาร', 'คนที่อยู่', 'รอ ค่ากลาง (นาที)', 'เป้า (นาที)', 'ที่นั่ง', 'ความหนาแน่น (%)', 'กำลังพบแพทย์', 'ตรวจแล้ว'],
      rowEls.filter(function (r) { return r.wrap.isConnected; }).map(function (r) {
        var a = r.a;
        return [a.title, (BLD[a.L.b] || {}).name || '', a.n, a.nowait ? '' : Math.round(a.avg), a.nowait ? '' : a.target, a.cap || '', a.capD ? Math.round(a.dens * 100) : '', a.L.front ? roomsIn(a) : '', a.L.front ? roomsServed(a) : ''];
      }));
  };
  $('panelClose').onclick = function () { $('panel').classList.remove('open'); };
  $('depTag').onclick = function () { setDep(''); };
  function updatePanel() {
    rowEls.forEach(function (r) {
      // แถวบน: ชื่อจุด + จำนวนคนตอนนี้ · แถวล่าง: เวลารอ/ตรวจแล้ว + ความหนาแน่นเทียบที่นั่ง
      var a = r.a, el = r.el, v = [], served = a.nowait ? servedAt(a, state.T) : roomsServed(a), inRoom = roomsIn(a);
      if (a.waits.length) v.push('<b class="' + a.lv + '">รอ ' + mins(a.avg) + '</b>');
      if (a.closing) v.push('รอปิดสิทธิ์ ' + a.closing);
      if (a.stuck) v.push('ค้างในระบบ ' + a.stuck);
      if (inRoom) v.push('พบแพทย์ ' + inRoom);
      if (served) v.push(a.nowait ? 'วันนี้ ' + served + ' ราย' : 'ตรวจแล้ว ' + served);
      var put = function (c, html) { var e = el.querySelector(c); if (e.innerHTML !== html) e.innerHTML = html; };
      put('.c', (a.L.front ? 'รอ ' : '') + '<b>' + a.n + '</b> คน');
      put('.v', v.join(' · '));
      put('.d', a.n && a.capD && !a.nowait ? DENS[a.dl].t + ' ' + Math.round(a.dens * 100) + '%' : '');
      var room = a.L.front && areas.find(function (x) { return waitsAt(x, a.id); });
      put('.dr', room ? doctorsIn(room.id).map(esc).join(', ') : '');
      el.classList.toggle('zero', !a.n);
      var bar = el.querySelector('i');
      bar.parentNode.hidden = !a.capD;   // ต่อแถว (queue) = ไม่มีความหนาแน่น
      bar.style.transform = 'scaleX(' + Math.min(1, a.dens) + ')';
      bar.style.background = a.nowait ? '#94a3b8' : DENS[a.dl].c;
      el.title = a.title + ' — กดเพื่อดูรายชื่อผู้ป่วย';
    });
    orderRows();
    var s = state.stats || {};
    var remoteN = 0;
    (data.remote || []).forEach(function (t) { if (t <= state.T) remoteN++; });
    $('remote').textContent = data.admitted ? 'Admit ' + data.admitted + ' ราย (ทั้งวัน) — ไม่แสดงในผัง' : '';
    $('kIn').textContent = s.inside || 0;
    $('kWait').textContent = Math.round(s.wait || 0);
    var dl = densLevel(s.dens || 0);
    $('kDens').textContent = Math.round((s.dens || 0) * 100) + '%';
    $('kDensT').textContent = DENS[dl].t;
    $('kDensT').className = 'chip ' + dl;
    $('kLeft').textContent = s.left || 0;
    $('kPcu').textContent = remoteN;
    $('kQual').textContent = s.arrived ? Math.round(s.qual * 100 / s.arrived) + '%' : '–';
    $('kQualSub').textContent = s.arrived ? s.qual + '/' + s.arrived : '';
    $('chipDr').textContent = 'แพทย์ ' + (s.drNow || 0) + ' คน (ทั้งวัน ' + (data.doctors || 0) + ')';
    var nRx = 0;
    areas.forEach(function (a) { if (a.id === 'RX' || a.id === 'CASH' || a.id === 'SRX' || a.id === 'SCASH') nRx += a.n - a.parked; });
    $('chipRx').textContent = 'ห้องยา/การเงิน: รอ ' + nRx + ' คน';
    $('tlTime').textContent = hhmm(state.T) + ' น. / ' + hhmm(maxT()) + ' น.';
  }

  // ------------------------------------------------------------------ ค้นหา HN / เลขคิว (ต้อง login)
  $('search').onsubmit = function (e) {
    e.preventDefault();
    var q = $('q').value.trim();
    if (!q || !CFG.loggedIn) return;
    toast('กำลังค้นหา…');
    fetch(CFG.find + '?d=' + encodeURIComponent(state.date) + '&q=' + encodeURIComponent(q), { cache: 'no-store' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); })
      .then(function (j) {
        if (!j.ids.length) { state.find = null; toast('ไม่พบ visit ของวันที่เลือก'); return; }
        state.find = j.ids; state.findAt = performance.now();
        var v = data.visits.filter(function (x) { return j.ids.indexOf(x.i) >= 0; })[0];
        if (!v) { toast('พบ visit แต่ไม่อยู่ในผัง (Admit / Telemed / PCU)'); return; }
        if (state.dep && v.d !== state.dep) setDep('');
        if (state.T < v.s[0][0] || state.T >= v.e) {
          setLive(false); state.playing = false; syncButtons();
          state.T = Math.min(v.s[0][0] + 1, maxT());
          toast('ย้ายเวลาไปตอนที่ผู้ป่วยมาถึง ' + hhmm(v.s[0][0]) + ' น.');
        } else toast('พบผู้ป่วย — วงแดงบนผัง');
        setTimeout(function () {
          var p = people.get(v.i);
          startTrack(v.i);
          if (p && p.vis) showTip(p, W / 2, H / 2);
        }, 120);
      })
      .catch(function (err) { toast('ค้นหาไม่สำเร็จ: ' + err.message); });
  };

  var toastT = 0;
  function toast(msg) {
    $('note').textContent = msg;
    toastT = Date.now();
  }

  // ------------------------------------------------------------------ กรองแผนก
  function setDep(code) {
    state.dep = code;
    panelResetState();
    var d = (data.deps || []).filter(function (x) { return x.code === code; })[0];
    $('depTag').hidden = !code;
    $('depTag').textContent = d ? d.name + ' ✕' : '';
    state.lastT = null;
    people.clear();
    buildOcc();
    if (state.track && !visible(visitById[state.track] || {})) stopTrack();
  }

  // ------------------------------------------------------------------ เมนูรายงาน (คำนวณจากข้อมูลในหน้า)
  function openModal(title, html, icon, sub) {
    $('modalTitle').textContent = title;
    $('modalSub').textContent = sub || '';
    $('modalIcon').className = 'fa-solid ' + (icon || 'fa-circle-question');
    $('modalBody').innerHTML = html;
    tableTools();
    if (!$('modal').open) $('modal').showModal();
    $('modalBody').scrollTop = 0;
  }
  function closeModal() { $('modal').close(); }
  $('modalClose').onclick = closeModal;
  $('modal').onclick = function (e) { if (e.target === this) closeModal(); };   // กดพื้นหลัง
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('modal').open) { if ($('datePop').hidden) stopTrack(); else dpClose(); } });   // dialog ปิดเองด้วย Esc

  // แถบค้นหา + ปุ่มกรอง ของตารางใน popup · chips: [ป้าย, ข้อความ, จำนวน] ตรงกับคำใน data-t ของแถว
  // by: [คีย์, ข้อความ "ทั้งหมด", ค่าของทุกแถว] = ตัวเลือกกรองตาม data-คีย์ ของแถว
  function filterBar(ph, chips, by) {
    return '<div class="ftools"><input type="search" class="fq" placeholder="' + ph + '" aria-label="' + ph + '"><div class="fchips">' + chips.map(function (c, i) {
      return '<button type="button" data-f="' + c[0] + '" aria-pressed="' + !i + '">' + c[1] + '<b>' + c[2] + '</b></button>';
    }).join('') + '</div><div class="fsel">' + (by || []).map(function (s) {
      var cnt = {};
      s[2].forEach(function (v) { cnt[v] = (cnt[v] || 0) + 1; });
      var ks = Object.keys(cnt).sort(function (a, b) { return a.localeCompare(b, 'th'); });
      return ks.length < 2 ? '' : '<select data-by="' + s[0] + '" aria-label="กรอง ' + s[1] + '"><option value="">' + s[1] + '</option>' + ks.map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(k) + ' (' + cnt[k] + ')</option>';
      }).join('') + '</select>';
    }).join('') + '</div></div>';
  }
  // ทุก popup ที่มีตาราง: เติมตัวเรียงลำดับ + ปุ่ม CSV (ไม่มีแถบค้นหา = สร้างให้)
  function tableTools() {
    var b = $('modalBody'), t = b.querySelector('.rt');
    csv = null;
    if (!t || !t.tBodies[0].rows.length) return;
    if (!b.querySelector('.ftools')) t.insertAdjacentHTML('beforebegin', filterBar('ค้นหาในตาราง', []));
    b.querySelector('.fsel').insertAdjacentHTML('beforeend', '<select class="fsort" aria-label="เรียงลำดับ"><option value="">เรียงลำดับ</option>' +
      Array.from(t.tHead.rows[0].cells).map(function (th, i) {
        var n = esc(th.textContent), w = th.classList.contains('num') ? ['น้อย → มาก', 'มาก → น้อย'] : ['ก → ฮ', 'ฮ → ก'];
        return '<option value="' + i + ':1">' + n + ': ' + w[1] + '</option><option value="' + i + ':0">' + n + ': ' + w[0] + '</option>';
      }).join('') + '</select><button type="button" class="mbtn" data-reset disabled><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ล้างตัวกรอง</button><button type="button" class="mbtn" data-csv title="บันทึกทุกหน้าตามตัวกรองเป็นไฟล์ (เปิดด้วย Excel)"><i class="fa-solid fa-download" aria-hidden="true"></i> CSV</button>');
    t.insertAdjacentHTML('afterend', '<nav class="pager" aria-label="เปลี่ยนหน้า"><span aria-live="polite"></span><button type="button" class="mbtn" data-pg="-1">ก่อนหน้า</button><button type="button" class="mbtn" data-pg="1">ถัดไป</button></nav>');
    applyFilter();
  }
  // แสดงหน้าละ 10 แถว · hidden = ไม่ตรงตัวกรอง, .off = อยู่หน้าอื่น (CSV ยังได้ครบทุกหน้า)
  var PAGE = 10, page = 0;
  function showPage(p) {
    var b = $('modalBody'), nav = b.querySelector('.pager'), from = p * PAGE;
    var rows = Array.from(b.querySelector('.rt').tBodies[0].rows).filter(function (r) { return !r.hidden; });
    page = p;
    rows.forEach(function (r, i) { r.classList.toggle('off', i < from || i >= from + PAGE); });
    nav.hidden = rows.length <= PAGE;
    nav.firstChild.textContent = (from + 1) + '–' + Math.min(from + PAGE, rows.length) + ' จาก ' + rows.length + ' รายการ';
    nav.children[1].disabled = !p;
    nav.children[2].disabled = from + PAGE >= rows.length;
  }
  function applyFilter() {
    if (!$('modalBody').querySelector('[data-reset]')) return;   // ตารางว่าง
    var b = $('modalBody'), q = b.querySelector('.fq').value.trim().toLowerCase(), chip = b.querySelector('.fchips [aria-pressed="true"]'), f = chip && chip.dataset.f, n = 0;
    var by = Array.from(b.querySelectorAll('[data-by]')).filter(function (s) { return s.value; });
    Array.from(b.querySelector('.rt').tBodies[0].rows).forEach(function (tr) {
      tr.hidden = !((!f || tr.dataset.t.split(' ').indexOf(f) >= 0) && tr.textContent.toLowerCase().indexOf(q) >= 0 &&
        by.every(function (s) { return tr.dataset[s.dataset.by] === s.value; }));
      if (!tr.hidden) n++;
    });
    b.querySelector('.fnone').hidden = n > 0;
    showPage(0);
    b.querySelector('[data-reset]').disabled = !(q || f || by.length || b.querySelector('.rt th[aria-sort]'));
  }
  function resetFilter() {
    var b = $('modalBody'), body = b.querySelector('.rt').tBodies[0];
    b.querySelectorAll('.fq, .fsel select').forEach(function (x) { x.value = ''; });
    b.querySelectorAll('.fchips button').forEach(function (x, i) { x.setAttribute('aria-pressed', !i); });
    b.querySelectorAll('.rt th').forEach(function (x) { x.removeAttribute('aria-sort'); });
    Array.from(body.rows).sort(function (p, q) { return p.dataset.i - q.dataset.i; }).forEach(function (r) { body.appendChild(r); });
    applyFilter();
    b.querySelector('.fq').focus();
  }
  $('modalBody').addEventListener('input', function (e) {
    if (e.target.matches('.fq, [data-by]')) applyFilter();
    else if (e.target.matches('.fsort') && e.target.value) {
      var v = e.target.value.split(':');
      sortTable($('modalBody').querySelectorAll('.rt th')[v[0]], v[1] === '1');
    }
  });

  // ---------- CSV: ทุกแถวที่ตรงตัวกรอง (ทุกหน้า) ตามลำดับบนจอ · csv = { head, rows } ถ้าตารางบนจอรวมหลายค่าไว้ในช่องเดียว
  var csv = null;
  function saveCsv(title, head, rows) {
    var cell = function (v) {
      v = String(v);
      if (/^0\d+$/.test(v)) v = '="' + v + '"';                          // HN: Excel ไม่ตัด 0 หน้า
      else if (/^[=+\-@\t]/.test(v) && isNaN(v)) v = "'" + v;            // กันข้อความถูกอ่านเป็นสูตร
      return '"' + v.replace(/"/g, '""') + '"';
    };
    var text = '\ufeff' + [head].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = title.replace(/[\\/:*?"<>|]/g, '') + ' ' + state.date + ' ' + hhmm(state.T).replace(':', '') + '.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function tableCsv() {
    var t = $('modalBody').querySelector('.rt'), rows = Array.from(t.tBodies[0].rows).filter(function (r) { return !r.hidden; });
    if (csv) return saveCsv($('modalTitle').textContent, csv.head, rows.map(function (r) { return csv.rows[r.dataset.i]; }));
    var head = Array.from(t.tHead.rows[0].cells).map(function (th, i) {
      var all = rows.map(function (r) { return r.cells[i].textContent; }).join(' ');
      return th.textContent + (!th.classList.contains('num') || /\(/.test(th.textContent) && !/ค่ากลาง/.test(th.textContent) ? '' : /นาที|ชม\./.test(all) ? ' (นาที)' : /%/.test(all) ? ' (%)' : '');
    });
    saveCsv($('modalTitle').textContent, head, rows.map(function (r) {
      return Array.from(r.cells).map(function (c) {
        if (c.textContent === '–') return '';
        return c.classList.contains('num') ? Math.round(c.dataset.v * 10) / 10 : Array.from(c.childNodes).map(function (x) { return x.textContent; }).filter(Boolean).join(' · ');
      });
    }));
  }
  $('modalBody').addEventListener('click', function (e) {
    var pg = e.target.closest('[data-pg]'), chip = e.target.closest('.fchips button'), th = e.target.closest('.rt th'), tr = e.target.closest('tr[data-go]'), tab = e.target.closest('[data-tab]');
    if (tab) { REPORTS.bydep(tab.dataset.tab); $('modalBody').querySelector('[aria-selected="true"]').focus(); }
    else if (pg) { showPage(page + +pg.dataset.pg); this.scrollTop = 0; }
    else if (e.target.closest('[data-csv]')) tableCsv();
    else if (e.target.closest('[data-reset]')) resetFilter();
    else if (chip) {
      chip.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === chip); });
      applyFilter();
    } else if (th) sortTable(th);
    else if (tr) { closeModal(); if (tr.dataset.kind === 'dep') setDep(tr.dataset.go); else startTrack(tr.dataset.go); }
  });
  function sortTable(th, down) {   // ตัวเลข: กดครั้งแรกมาก → น้อย · ข้อความ: ก → ฮ · กดซ้ำสลับทาง
    var i = th.cellIndex, num = th.classList.contains('num'), was = th.getAttribute('aria-sort');
    var desc = down !== undefined ? down : was ? was === 'ascending' : num, body = th.closest('table').tBodies[0];
    th.parentNode.querySelectorAll('th').forEach(function (x) { x.removeAttribute('aria-sort'); });
    th.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
    Array.from(body.rows).sort(function (p, q) {
      var a = p.cells[i], b = q.cells[i];
      return (num ? a.dataset.v - b.dataset.v : a.textContent.localeCompare(b.textContent, 'th')) * (desc ? -1 : 1);
    }).forEach(function (r) { body.appendChild(r); });
    var sel = $('modalBody').querySelector('.fsort');
    if (sel) sel.value = i + ':' + (desc ? 1 : 0);
    applyFilter();
  }
  function shownVisits() { return data.visits.filter(visible); }
  // ระยะเวลาที่อยู่แต่ละจุด (เฉพาะช่วงที่จบก่อนเวลาจำลอง T)
  function segDurations(vs, T) {
    var out = {};
    vs.forEach(function (v) {
      for (var i = 0; i < v.s.length; i++) {
        var t0 = v.s[i][0], t1 = i + 1 < v.s.length ? v.s[i + 1][0] : v.e;
        if (t1 > T) break;
        (out[v.s[i][1]] = out[v.s[i][1]] || []).push(t1 - t0);
      }
    });
    return out;
  }
  // head: '#' นำหน้า = คอลัมน์ตัวเลข (ชิดขวา), '~' = ซ่อนบนมือถือ · เซลล์ = ข้อความ หรือ [html, ค่าที่ใช้เรียง] · attrs(i) = แอตทริบิวต์ของแถว
  function table(head, rows, attrs) {
    var cls = head.map(function (h) { return ((/^~?#/.test(h) ? 'num ' : '') + (h[0] === '~' ? 'opt' : '')).trim(); });
    return '<table class="rt"><thead><tr>' + head.map(function (h, i) {
      return '<th class="' + cls[i] + '"><button type="button">' + h.replace(/^[~#]+/, '') + '</button></th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(function (r, j) {
      return '<tr data-i="' + j + '"' + (attrs ? ' ' + attrs(j) : '') + '>' + r.map(function (c, i) {
        var pair = Array.isArray(c);
        return '<td class="' + cls[i] + '" data-v="' + (pair ? c[1] : parseFloat(c) || 0) + '">' + (pair ? c[0] : c) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table>' + '<p class="fnone"' + (rows.length ? ' hidden' : '') + '>ไม่มีรายการตรงกับเงื่อนไข</p>';
  }
  function barCell(txt, v, max, color) {
    return [txt + '<span class="bar"><i style="width:' + Math.round(max ? v * 100 / max : 0) + '%' + (color ? ';background:' + color : '') + '"></i></span>', v];
  }
  function statTiles(xs) {
    return '<div class="stats">' + xs.map(function (x) { return '<div><small>' + x[0] + '</small><b>' + x[1] + '</b> <span>' + (x[2] || '') + '</span></div>'; }).join('') + '</div>';
  }
  function asOf(all) { return data.date_label + ' · ณ ' + hhmm(state.T) + ' น.' + (state.dep && !all ? ' · เฉพาะแผนกที่เลือก' : ''); }

  // รายชื่อผู้ป่วยที่จุดบริการ (รวมคนที่อยู่ในห้องตรวจของจุดนั้น) — ชื่อ/HN เฉพาะผู้ที่เข้าสู่ระบบ
  // การ์ดจุดที่มีผู้ป่วยรอเกิน 2 ชม. ณ เวลาที่ดู (แสดงตลอด ใต้แถว KPI ซ้าย)
  var alertHtml = null;
  function updateAlert() {
    var hot = areas.filter(function (a) { return a.over2; }).sort(function (p, q) { return q.max - p.max; });
    var html = hot.length ? hot.map(function (a) {
      var m = Math.round(a.max);
      return '<li><button type="button" data-al="' + a.id + '" title="ดูรายชื่อผู้ป่วย"><b>' + esc(a.title) + '</b><span>' + a.over2 + ' คน · นานสุด ' +
        Math.floor(m / 60) + ' ชม. ' + (m % 60) + ' น.</span></button></li>';
    }).join('') : '<li class="none">ไม่มีจุดที่รอเกิน 2 ชม.</li>';
    if (html === alertHtml) return;
    alertHtml = html;
    $('waList').innerHTML = html;
    $('waCount').textContent = hot.length ? hot.length + ' จุด' : 'ไม่มี';
    $('waitAlert').classList.toggle('ok', !hot.length);
  }
  // กล่องแจ้งเตือนแสดงแค่จำนวนจุด · กดหัวกล่องเพื่อกาง/พับรายการด้านล่าง
  $('waToggle').onclick = function () {
    var open = this.getAttribute('aria-expanded') !== 'true';
    this.setAttribute('aria-expanded', open);
    $('waList').hidden = !open;
  };
  $('waitAlert').onclick = function (e) {
    var b = e.target.closest('[data-al]');
    if (b) areaPopup(areas.find(function (a) { return a.id === b.dataset.al; }));
  };

  // ไม่ส่ง a = ทุกคนใน รพ. (นับเหมือนการ์ด "ผู้ป่วยใน รพ.")

  function areaPopup(a) {
    var ps = [], cnt = { over: 0, appt: 0, walk: 0 }, dname = {};
    data.deps.forEach(function (d) { dname[d.code] = d.name.replace(/^\d+\s*/, ''); });
    people.forEach(function (p) {
      var x = areas[p.area];
      if (!x || (a ? x !== a && !waitsAt(x, a.id) : parked(p))) return;
      var room = a ? x !== a : !!x.L.room, over = isWait(x) && !parked(p) && p.lv !== 'ok', t = [p.ap ? 'appt' : 'walk'];
      if (over) t.push('over');
      t.forEach(function (k) { cnt[k]++; });
      ps.push({ p: p, x: x, dep: dname[(visitById[p.id] || {}).d] || 'ไม่ระบุแผนก', urg: URG_NAME[p.u] || 'ทั่วไป', w: state.T - p.enter, room: room, t: t.join(' '),
        st: stuck(p) ? ['', 'ค้างในระบบ'] : room ? ['ok', 'กำลังพบแพทย์'] : closing(p) ? ['', 'รอปิดสิทธิ์'] : x.nowait ? ['', 'ในห้องฉุกเฉิน'] : over ? [p.lv, 'รอเกินเป้า'] : ['ok', 'รอตามเวลา'] });
    });
    ps.sort(function (m, n) { return (a ? n.room - m.room : 0) || n.w - m.w; });
    var rows = ps.map(function (r, i) {
      var p = r.p, n = names && names[p.id];
      return ['<button type="button" class="golink">' + (n ? esc(n[1] || '-') : 'ผู้ป่วยคนที่ ' + (i + 1)) + '</button>' + (n ? '<small>HN ' + esc(n[0]) + '</small>' : ''),
        '<span class="st ' + r.st[0] + '">' + r.st[1] + '</span>' + (a ? '' : '<small>' + esc(r.x.name) + '</small>'),
        ['<b class="' + (r.st[1] === 'รอเกินเป้า' ? p.lv : '') + '">' + mins(r.w) + '</b><small>ตั้งแต่ ' + hhmm(p.enter) + ' น.</small>', r.w],
        [mins(state.T - p.total), state.T - p.total],
        '<i class="urg" style="background:' + (SHIRT[p.u] || SHIRT[5]) + '"></i>' + r.urg + '<small>' + (p.ap ? 'ผู้ป่วยนัด' : 'Walk-in') + '</small>'];
    });
    var drs = !a ? [] : areas.filter(function (x) { return waitsAt(x, a.id); }).reduce(function (o, x) { return o.concat(doctorsIn(x.id)); }, []);
    var tiles = !a ? [['อยู่ใน รพ.', ps.length, 'คน'], ['กำลังพบแพทย์', ps.filter(function (r) { return r.room; }).length, 'คน'], ['รอเกินเป้า', cnt.over, 'คน'], ['รอ (ค่ากลาง)', Math.round(state.stats.wait), 'นาที']]
      : [[a.L.front ? 'รอตรวจ' : 'อยู่ที่จุดนี้', a.n, 'คน']];
    if (a && a.L.front) tiles.push(['พบแพทย์ / ตรวจแล้ว', roomsIn(a) + ' / ' + roomsServed(a), 'คน']);
    if (a && a.stuck) tiles.push(['ค้างในระบบ', a.stuck, 'คน']);
    if (a && !a.nowait) tiles.push(['รอ (ค่ากลาง)', Math.round(a.avg), 'นาที · เป้า ≤ ' + a.target]);
    if (a && a.capD && !a.nowait) tiles.push(['ความหนาแน่น', Math.round(a.dens * 100) + '%', DENS[a.dl].t + ' · ' + (a.cap ? a.cap + ' ที่นั่ง' : 'ยืนได้ราว ' + a.capD + ' คน')]);
    openModal(a ? a.title : 'ผู้ป่วยใน รพ.', statTiles(tiles) +
      (ps.length ? filterBar(!a ? (names ? 'ค้นหาชื่อ HN หรือจุดบริการ' : 'ค้นหาจุดบริการ') : names ? 'ค้นหาชื่อ หรือ HN' : 'ค้นหาในรายการ', [['', 'ทั้งหมด', ps.length], ['over', 'รอเกินเป้า', cnt.over], ['appt', 'นัด', cnt.appt], ['walk', 'Walk-in', cnt.walk]],
        [['dep', 'ทุกแผนก', ps.map(function (r) { return r.dep; })], ['at', 'ทุกจุดบริการ', ps.map(function (r) { return r.x.name; })], ['urg', 'ทุกความเร่งด่วน', ps.map(function (r) { return r.urg; })]]) +
        table(['ผู้ป่วย', 'สถานะ', '#อยู่จุดนี้มา', '~#อยู่ใน รพ.', '~ประเภท'], rows, function (i) { return 'data-go="' + ps[i].p.id + '" data-t="' + ps[i].t + '" data-dep="' + esc(ps[i].dep) + '" data-at="' + esc(ps[i].x.name) + '" data-urg="' + esc(ps[i].urg) + '"'; }) +
        '<p class="muted">กดที่รายชื่อเพื่อติดตามบนผัง' + (names ? '' : ' · เข้าสู่ระบบเพื่อดูชื่อและ HN') + '</p>'
        : '<p class="fnone">ไม่มีผู้ป่วยในเวลาที่เลือก</p>') +
      '<details class="src"><summary>ที่มาของข้อมูล</summary>' + (a ? areaInfo(a) : infoHtml(KPI_INFO.kIn[1], COMMON)) + '</details>',
      a ? 'fa-location-dot' : 'fa-hospital-user', (drs.length ? drs.join(', ') + ' · ' : '') + asOf());
    csv = { head: ['ชื่อ-สกุล', 'HN', 'จุดบริการ', 'สถานะ', 'อยู่จุดนี้ตั้งแต่', 'อยู่จุดนี้มา (นาที)', 'ลงทะเบียน', 'อยู่ใน รพ. (นาที)', 'แผนกหลัก', 'ความเร่งด่วน', 'ประเภท'],
      rows: ps.map(function (r, i) {
        var n = names && names[r.p.id] || ['ผู้ป่วยคนที่ ' + (i + 1), ''];
        return [names ? n[1] : n[0], names ? n[0] : '', r.x.name, r.st[1], hhmm(r.p.enter), Math.round(r.w), hhmm(r.p.total), Math.round(state.T - r.p.total), r.dep, r.urg, r.p.ap ? 'นัด' : 'Walk-in'];
      }) };
  }

  var REPORTS = {
    date: function () {
      var pop = $('datePop'), r = $('menu').getBoundingClientRect(), v = state.date.split('-');
      if (!pop.hidden) { dpClose(); return; }
      $('dpY').value = +v[0]; $('dpM').value = +v[1]; $('dpD').value = +v[2];
      dpCheck();
      pop.style.top = r.bottom + 8 + 'px';
      pop.style.right = Math.max(12, innerWidth - r.right) + 'px';
      pop.hidden = false;
      $('dpD').focus();
    },
    dep: function () {
      var g = {}, tot = 0, ins = 0, mx = 1, cnt = { 'in': 0, clinic: 0, other: 0 };
      data.visits.forEach(function (v) {
        if (v.s[0][0] > state.T) return;
        var r = g[v.d] = g[v.d] || { n: 0, inside: 0 };
        r.n++; tot++;
        if (state.T < v.e && !parked({ cl: v.c, k: v.k })) { r.inside++; ins++; }
      });
      var ds = data.deps.filter(function (d) { return d.code && g[d.code]; }).map(function (d) {
        var r = g[d.code], t = [/คล[ิี]นิ[กค]/.test(d.name) ? 'clinic' : 'other'];
        if (r.inside) t.push('in');
        t.forEach(function (k) { cnt[k]++; });
        mx = Math.max(mx, r.n);
        return { d: d, r: r, t: t.join(' ') };
      }).sort(function (a, b) { return b.r.inside - a.r.inside || b.r.n - a.r.n; });
      openModal('กรองตามแผนก', '<div class="mrow"><button type="button" class="mbtn' + (state.dep ? '' : ' on') + '" id="depAll">แสดงทุกแผนก</button>' +
        '<span class="muted">อยู่ใน รพ. ' + ins + ' คน · มาแล้ว ' + tot + ' คน</span></div>' +
        filterBar('ค้นหาชื่อหรือรหัสแผนก', [['', 'ทั้งหมด', ds.length], ['in', 'มีคนไข้อยู่', cnt['in']], ['clinic', 'คลินิก', cnt.clinic], ['other', 'อื่น ๆ', cnt.other]]) +
        table(['แผนก', '#อยู่ใน รพ.', '#มาแล้ววันนี้'], ds.map(function (x) {
          return ['<button type="button" class="golink">' + esc(x.d.name.replace(/^\d+\s*/, '')) + '</button><small>รหัส ' + esc(x.d.code) + '</small>',
            ['<b>' + x.r.inside + '</b>', x.r.inside], barCell(x.r.n, x.r.n, mx)];
        }), function (i) {
          return 'data-kind="dep" data-go="' + esc(ds[i].d.code) + '" data-t="' + ds[i].t + '"' + (ds[i].d.code === state.dep ? ' class="on"' : '');
        }) + '<p class="muted">แผนกหลักของการมารับบริการ (ovst.main_dep)</p>', 'fa-filter', 'เลือกแผนกเพื่อแสดงเฉพาะผู้ป่วยของแผนกนั้นบนผัง');
      $('depAll').onclick = function () { closeModal(); setDep(''); };
    },
    staff: function () {
      var s = state.stats || {};
      var rows = areas.filter(function (a) { return a.L.room; }).map(function (a) {
        var dr = doctorsIn(a.id);
        return { on: dr.length || a.n, c: [a.name, dr.map(esc).join('<br>') || '<span class="muted">–</span>',
          '<span class="st ' + (a.n ? 'ok' : '') + '">' + (a.n ? 'มีผู้ป่วย' : 'ว่าง') + '</span>', [a.served + ' ราย', a.served]] };
      }).sort(function (p, q) { return !!q.on - !!p.on; }).map(function (r) { return r.c; });
      var day = doctorDay(), seen = day.reduce(function (s, r) { return s + r.n; }, 0);
      openModal('แพทย์', statTiles([['อยู่ห้องตรวจ 1–11, 14 ขณะนี้', s.drNow || 0, 'คน'], ['ออกตรวจทั้งวัน', data.doctors, 'คน'],
        ['ผู้ป่วยต่อแพทย์ (เฉลี่ย)', day.length ? (seen / day.length).toFixed(1) : '–', 'คน']]) +
        table(['ห้องตรวจ', 'แพทย์', 'ขณะนี้', '#ตรวจแล้ว'], rows) +
        '<details class="src"><summary>ที่มาของข้อมูล</summary><p class="muted">ชื่อแพทย์ในห้อง = ผู้บันทึกตรวจล่าสุดในห้องนั้น (ovst_service_time) ขึ้นหลังตรวจรายแรกเสร็จ และหายไปเมื่อไม่มีรายใหม่เกิน 30 นาที · แสดงเฉพาะผู้ที่เข้าสู่ระบบ · ออกตรวจทั้งวัน = ทุกห้องรวม ER / ARI / คลินิกพิเศษ ดูรายคนที่เมนู สรุป → แพทย์ที่ออกตรวจ · ห้องตรวจจากชื่อแผนก "ห้องตรวจ N" ในคิว ไม่มีเลขห้อง = จัดห้องตามรหัสแพทย์ · ข้อมูลพยาบาลยังไม่มีใน HOSxP ส่วนที่ใช้</p></details>',
        'fa-user-doctor', asOf());
    },
    bydep: function (tab) {
      var tabs = '<div class="tabs" role="tablist">' + [['', 'ตามแผนก'], ['dr', 'แพทย์ที่ออกตรวจ']].map(function (t) {
        return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (t[0] === (tab || '')) + '">' + t[1] + '</button>';
      }).join('') + '</div>';
      if (tab) {
        var day = doctorDay(), pts = {};
        day.forEach(function (r) { Object.assign(pts, r.seen); });   // ตรวจกับแพทย์ 2 คน = ผู้ป่วยรายเดียว
        var all = day.reduce(function (o, r) { return o.concat(r.list); }, []), top = day.length ? day[0].n : 1;
        openModal('สรุป', tabs + (CFG.loggedIn ? statTiles([['แพทย์ออกตรวจ', day.length, 'คน'], ['ตรวจผู้ป่วยแล้ว', Object.keys(pts).length, 'ราย'],
          ['เวลาตรวจต่อราย (ค่ากลาง)', all.length ? median(all).toFixed(1) : '–', 'นาที']]) +
          table(['แพทย์', '#ตรวจแล้ว (ราย)', '#ต่อราย (ค่ากลาง)', '~#เวลาตรวจรวม', '~ช่วงที่ตรวจ'], day.map(function (r) {
            return [esc(r.name) + '<small>' + Object.keys(r.at).map(esc).join(', ') + '</small>', barCell(r.n, r.n, top),
              [r.list.length ? r.med.toFixed(1) + ' นาที' : '–', r.med], [r.list.length ? mins(r.busy) : '–', r.busy], hhmm(r.from) + '–' + hhmm(r.to) + ' น.'];
          })) + '<details class="src"><summary>ที่มาของข้อมูล</summary>' + infoHtml(
            ['เวลาตรวจ = แพทย์เริ่มตรวจ → ตรวจเสร็จ ที่ HOSxP บันทึก (ovst_service_time ประเภท OPD-DOCTOR) · ตรวจรายเดิมหลายครั้งรวมเป็นรายเดียว',
              'ต่อราย (ค่ากลาง) = ครึ่งหนึ่งของผู้ป่วยใช้เวลาไม่เกินค่านี้ · เวลาตรวจรวม = เวลาที่มีผู้ป่วยเปิดตรวจอยู่ ไม่นับช่วงว่างระหว่างราย',
              'เปิดตรวจค้างเกิน 120 นาที ถือว่าลืมกดเสร็จ นับจำนวนผู้ป่วยแต่ไม่คิดเวลา', 'ผู้ป่วยที่ตรวจกับแพทย์ 2 คน นับให้แพทย์ทั้งสองคน แต่ยอดรวมด้านบนนับรายเดียว'],
            ['เฉพาะตำแหน่งแพทย์ ไม่รวมทันตแพทย์ แพทย์แผนไทย และกายภาพบำบัด', 'รวม Telemed และผู้ป่วยที่ Admit ภายหลัง · อัปเดตทุก 5 นาที']) + '</details>'
          : '<p class="fnone">ออกตรวจวันนี้ ' + data.doctors + ' คน · เข้าสู่ระบบเพื่อดูรายชื่อและเวลาตรวจ</p>'), 'fa-user-doctor', data.date_label + (data.is_today ? ' · ตั้งแต่เช้าถึงตอนนี้' : ' · ทั้งวัน'));
        return;
      }
      var g = {};
      data.visits.forEach(function (v) {
        if (v.s[0][0] > state.T) return;
        var r = g[v.d] = g[v.d] || { n: 0, inside: 0, tot: [], q: 0 };
        r.n++; r.q += v.q;
        if (state.T < v.e) r.inside += parked({ cl: v.c, k: v.k }) ? 0 : 1; else r.tot.push(v.e - v.s[0][0]);
      });
      var name = {};
      data.deps.forEach(function (d) { name[d.code] = d.name; });
      var ks = Object.keys(g).sort(function (a, b) { return g[b].n - g[a].n; }), mx = ks.length ? g[ks[0]].n : 1;
      var rows = ks.map(function (k) {
        var r = g[k], m = median(r.tot);
        return [esc(name[k] || 'ไม่ระบุแผนก'), barCell(r.n, r.n, mx), r.inside, [r.tot.length ? mins(m) : '–', m], Math.round(r.q * 100 / r.n) + '%'];
      });
      openModal('สรุป', tabs + table(['แผนก', '#มาแล้ว', '#อยู่ใน รพ.', '~#เวลาใน รพ. (ค่ากลาง)', '~#บันทึกเวลาครบ'], rows) +
        '<p class="muted">เวลาใน รพ. = ลงทะเบียน → ออก (นับเฉพาะผู้ที่ออกแล้ว) · กดหัวคอลัมน์เพื่อเรียงลำดับ</p>', 'fa-chart-column', asOf(true));
    },
    wait: function () {
      var dur = segDurations(shownVisits(), state.T);
      var rows = areas.map(function (a, i) {
        var xs = dur[i] || [], m = median(xs), p = xs.length ? Math.round(xs.filter(function (x) { return x > a.target; }).length * 100 / xs.length) : 0;
        return isWait(a) && xs.length ? [a.title, xs.length, ['<b class="' + level(m, a.target) + '">' + mins(m) + '</b>', m],
          [mins(pct(xs, 0.9)), pct(xs, 0.9)], ['≤ ' + a.target, a.target], barCell(p + '%', p, 100, p >= 50 ? COL.high : p >= 30 ? COL.mid : COL.ok)] : null;
      }).filter(Boolean).sort(function (a, b) { return b[5][1] - a[5][1]; });   // จุดที่เกินเป้ามากสุดขึ้นก่อน
      openModal('รายงานเวลารอ', table(['จุดบริการ', '~#จำนวนครั้ง', '#รอ (ค่ากลาง)', '~#P90', '~#เป้า (นาที)', '#รอเกินเป้า'], rows) +
        '<p class="muted">เวลาที่อยู่แต่ละจุด = เวลาที่บันทึกขั้นถัดไป − เวลาที่เข้าจุด · P90 = 90% ของผู้ป่วยรอไม่เกินค่านี้ · แสดงเฉพาะจุดที่มีผู้ป่วยผ่านแล้ว</p>', 'fa-stopwatch', asOf());
    },
    insight: function () {
      var out = [], vs = shownVisits(), T = state.T;
      if (occ) {
        var best = -1, bh = 0;
        for (var h = 0; h < 24; h++) {
          if (h * 60 > T) break;
          var sum = 0; for (var t = h * 60; t < h * 60 + 60; t++) sum += occ[t];
          if (sum / 60 > best) { best = sum / 60; bh = h; }
        }
        if (best > 0) out.push(['fa-chart-area', 'ช่วงที่คนอยู่ใน รพ. มากที่สุด ' + hhmm(bh * 60) + '–' + hhmm(bh * 60 + 60) + ' น. (เฉลี่ย ' + Math.round(best) + ' คน)',
          'จัดกำลังคน/เปิดช่องบริการเพิ่มในช่วงนี้ และกระจายนัดผู้ป่วยไปช่วงที่ว่างกว่า']);
      }
      var dur = segDurations(vs, T), worst = null;
      areas.filter(isWait).forEach(function (a) {
        var xs = dur[areas.indexOf(a)] || [];
        if (xs.length < 5) return;
        var m = median(xs), over = xs.filter(function (x) { return x > a.target; }).length / xs.length;
        if (!worst || m / a.target > worst.r) worst = { a: a, m: m, r: m / a.target, over: over };
        if (over >= 0.3) out.push(['fa-triangle-exclamation', a.title + ': ผู้ป่วย ' + Math.round(over * 100) + '% รอเกินเป้า ' + a.target + ' นาที',
          'ตรวจลำดับคิวและจำนวนเจ้าหน้าที่ที่ ' + a.title]);
      });
      if (worst && worst.r > 1) out.unshift(['fa-hourglass-half', 'คอขวดหลัก: ' + worst.a.title + ' ค่ากลาง ' + Math.round(worst.m) + ' นาที (เป้า ' + worst.a.target + ')',
        'เริ่มแก้ที่จุดนี้ก่อน จะลดเวลาใน รพ. รวมได้มากที่สุด']);
      areas.forEach(function (a) {
        if (isWait(a) && a.dl === 'full') out.push(['fa-users', a.title + ' แน่นขณะนี้ (' + Math.round(a.dens * 100) + (a.cap ? '% ของที่นั่ง)' : '% ของพื้นที่ยืน)'), 'แจ้งจุดถัดไปให้เร่งรับผู้ป่วย หรือเปิดที่นั่งสำรอง']);
      });
      var s = state.stats || {};
      if (s.arrived && s.qual / s.arrived < 0.7) out.push(['fa-clipboard-check', 'บันทึกเวลาครบคู่เพียง ' + Math.round(s.qual * 100 / s.arrived) + '% ของผู้ป่วย',
        'เวลารอในหน้า OPD อาจคลาดเคลื่อน (หน้านี้ไม่กระทบ) — ย้ำการกดเวลาซักประวัติและเวลาแพทย์เริ่มตรวจใน HOSxP']);
      if (!out.length) out.push(['fa-circle-check', 'ยังไม่พบจุดที่น่ากังวล ณ เวลานี้', 'ทุกจุดอยู่ในเป้าหมาย']);
      openModal('วิเคราะห์ & แนะนำ', '<div class="insights">' + out.map(function (o) {
        return '<div class="ins"><i class="fa-solid ' + o[0] + '"></i><div><b>' + esc(o[1]) + '</b><span>' + esc(o[2]) + '</span></div></div>';
      }).join('') + '</div><p class="muted">ข้อแนะนำสร้างจากกฎง่าย ๆ บนตัวเลขในหน้านี้ ใช้ประกอบการตัดสินใจ ไม่ใช่ข้อสรุป</p>', 'fa-lightbulb', asOf());
    },
    live: function () {
      if (state.date !== CFG.today) { setDate(CFG.today); return; }
      setLive(true); state.T = nowMin();
    },
    panel: function () { $('panel').classList.add('open'); },   // มือถือ
    toggle: function () { $('menu').classList.toggle('collapsed'); }
  };
  document.querySelectorAll('#menu [data-act]').forEach(function (b) {
    b.onclick = function () { 
      if (b.dataset.act !== 'toggle') $('menu').classList.add('collapsed');   // มือถือ: เลือกแล้วพับเมนู
      if (state.stats || b.dataset.act === 'toggle') REPORTS[b.dataset.act]();
    };
  });

  // ------------------------------------------------------------------ ปุ่ม ⓘ: ที่มาของข้อมูล + เงื่อนไขกรอง
  // ชื่อเฉพาะของ HOSxP แสดงคู่คำอธิบายภาษาไทยเสมอ (ผู้ใช้บางคนไม่รู้จักชื่อตาราง/รหัส)
  var Q = 'opd_dep_queue (บันทึกการส่งผู้ป่วยไปแผนก: เวลาส่ง / รับคิว / เสร็จ)';
  var APPT = 'มีนัดที่มาตามนัดใน visit นี้ (oapp.visit_vn = เลข visit) และถูกส่งคิวไป 115 จุดซักประวัติ OPD เฉพาะทาง, 209 จุดซักประวัติ ศัลยกรรม, 191 ศัลยกรรมกระดูก คลินิกพิเศษ หรือ 201 ทำนัด';
  var COMMON = ['นับเป็น visit (การมารับบริการ 1 ครั้ง, ตาราง ovst) ของวันที่เลือก',
    'ไม่รวมผู้ป่วยที่ Admit (มีเลข AN), visit ที่ไม่ได้รับบริการใน รพ. (ovst.pt_subtype ≠ 0) แผนก Telemed / PCU / ส่งยาทางไปรษณีย์ และแผนกที่ไม่ใช่ OPD (หลังคลอด ห้องคลอด ห้องผ่าตัด คลินิกส่งเสริม ไตเทียม ARV แพทย์แผนจีน กิจกรรมบำบัด ควบคุมโรค Nephro เวชปฏิบัติทั่วไป)',
    'ไม่แสดงการส่งคิวไป 107 แพทย์แผนจีน, 124 กิจกรรมบำบัด, 005 ห้องผ่าตัด, 004 ห้องคลอด, 216 เวชปฏิบัติทั่วไป (อาคารอเนกประสงค์ กลุ่มเวชควบคุมโรค), 121 ห้องส่องกล้อง, Ward / ผู้ป่วยพิเศษ, ลงทะเบียน Admit และ 069 ไตเทียม (ผู้ป่วยอยู่ที่จุดเดิม)'];
  var FRONT = ['รอตรวจห้องนี้ = ส่งคิวไปห้องตรวจนี้แล้ว แต่ห้องตรวจยังไม่รับคิว', 'ห้องตรวจรับคิว (เวลารับคิวใน ' + Q + ') = เข้าห้องพบแพทย์ ไม่นับเป็นรอแล้ว',
    'ผู้ที่ถูกส่งไป "หน้าห้องตรวจ" โดยยังไม่ระบุห้อง นับที่ รอส่งตรวจ', 'ชื่อแพทย์ = ผู้บันทึกตรวจล่าสุดในห้องนั้น ขึ้นหลังตรวจรายแรกเสร็จ และหายไปเมื่อไม่มีรายใหม่เกิน 30 นาที (ต้องเข้าสู่ระบบ)',
    'หน้าห้อง 10: 029 หน้าห้องตรวจ 10 ซักประวัติที่โต๊ะหน้าห้องเอง (รถนั่ง/รถนอน) แล้วรอตรวจที่นี่'];
  var ROOM = ['รอส่งตรวจ = ถูกส่งคิวไป 002 หน้าห้องตรวจ 1(ทั่วไป) / 129 หน้าห้องตรวจ3(นัด) (รอผล Lab ก่อนหรือหลังพบแพทย์) · ระบุห้องแล้วย้ายไปรอตรวจห้องนั้น',
    'ฝั่งตาม station ที่ส่งไปจริง: 002 = ฝั่งทั่วไป · 129 = ฝั่งนัด (เช้าเฉพาะผู้ป่วยนัด บ่ายรับทั้งนัดและ Walk-in) · จุดอื่นใช้ฝั่งของผู้ป่วย',
    'ชื่อห้องไม่มีเลข (เช่น ห้องตรวจตา) = รอที่นี่ แล้วจัดห้องตามรหัสแพทย์ ให้แพทย์คนเดียวกันอยู่ห้องเดิมทั้งวัน (ประมาณ)'];
  var EXIT = ['รอรับใบนัด = ส่งคิวไปจุด Exit (076 Exit ทั่วไป = ฝั่งทั่วไป, 131 Exit นัด = ฝั่งนัด) หรือห้องตรวจกดเสร็จแล้วยังไม่มีคิวถัดไป', '201 ทำนัด = ผู้ป่วยฝั่งนัด ซักประวัติที่ 131 Exit นัด แล้วตรวจห้อง 1 (วันจันทร์) รอผล Lab ที่ 002', 'เป้าหมาย 25 นาที (ผู้ใช้กำหนด 15 ธ.ค. 2569)'];
  var AREA_INFO = {
    REG:  ['ลงทะเบียนเปิด visit (ovst.vsttime) แล้วอยู่ที่เวชระเบียน 3 นาที จากนั้นไปรอที่คิวแรก', 'ไม่เห็นคิวแรกใน 3 นาที (HOSxP เขียนเวลาส่งทับเมื่อส่งกลับแผนกเดิม) = ไปรอที่แผนกหลักของ visit (ovst.main_dep)', 'ยืนต่อแถว ไม่มีที่นั่ง · ค้างได้นานสุด 15 นาทีถ้าไม่มีขั้นถัดไป'],
    SCRW: ['ส่งคิวไปจุดซักประวัติทั่วไป (เช่น 207 จุดซักประวัติ GP), OPD นอกเวลา, 230 Fast Track, 224 ตรวจสุขภาพ หรือแผนกที่ไม่เข้ากลุ่มใดบนผัง', 'ผู้ป่วยที่ไม่เข้าเงื่อนไขฝั่งนัดแต่ถูกส่งไป 115 / 209 ก็นับที่นี่'],
    SCRA: ['ส่งคิวไป 115 / 209 และเป็นผู้ป่วยฝั่งนัด: ' + APPT, '191 ศัลยกรรมกระดูก ซักประวัติที่คลินิกกระดูก (อาคารคลินิกพิเศษ)'],
    PED:  ['ส่งคิวไปแผนกที่ชื่อมีคำว่า เด็ก / กุมาร (เช่น 134 จุดซักประวัติคลินิกเด็ก) · ส่งคิวห้อง 6 แล้วไปรอตรวจห้อง 6 ตรวจเสร็จกลับมาที่นี่', 'ช่วงบ่ายห้อง 6 ตรวจผู้ใหญ่ด้วย: คนที่ไม่ได้ผ่านคลินิกเด็ก ตรวจเสร็จไปรอรับใบนัดตามฝั่ง'],
    DRWW: ['ผู้ป่วยฝั่ง Walk-in = ทุกคนที่ไม่เข้าเงื่อนไขฝั่งนัด'].concat(ROOM),
    DRWA: ['ผู้ป่วยฝั่งนัด: ' + APPT].concat(ROOM),
    EXW:  ['ผู้ป่วยฝั่ง Walk-in = ทุกคนที่ไม่เข้าเงื่อนไขฝั่งนัด'].concat(EXIT),
    EXA:  ['ผู้ป่วยฝั่งนัด: ' + APPT].concat(EXIT),
    CASH: ['ส่งคิวไปห้องเก็บเงิน OPD (014) · การเงินคลินิกพิเศษ 225 อยู่ที่อาคารคลินิกพิเศษ, การเงิน ARI / ทันตกรรม / กายภาพ อยู่ที่จุดของตัวเอง', 'รอปิดสิทธิ์ (เฉพาะห้องเก็บเงิน 014) = ขอ Authen แล้ว (รหัสขึ้นต้น PP) แต่ยังไม่มีการปิดสิทธิ์ใน HOSxP · ยังแสดงจนกว่าจะปิดสิทธิ์หรือส่งกลับบ้าน (เฉพาะวันนี้)', 'รอปิดสิทธิ์เกิน 30 นาที ไม่คิดรวมในเวลารอและความหนาแน่น', 'คนที่ไม่ต้องปิดสิทธิ์หรือปิดแล้ว อยู่ได้นานสุด 30 นาทีถ้าไม่มีขั้นถัดไป', 'ไม่มียา: การเงินส่งกลับบ้าน (999) เลยโดยไม่ผ่านห้องยา'],
    RX:   ['ส่งคิวไปห้องจ่ายยา / เภสัชกรรม · 204 ห้องจ่ายยาคลินิกพิเศษ และ 025 จ่ายยาวัณโรค อยู่ที่อาคารคลินิกพิเศษ', 'การเงินส่งชื่อไปห้องจ่ายยา ห้องจ่ายยาจ่ายยาแล้วส่งกลับบ้าน (กระบวนการใหม่ 15 ธ.ค. 2569) · ไม่มีคิวห้องยาแต่ห้องยารับใบสั่งยาแล้ว (OPD-RX-ENTRY) ก็ย้ายมาที่นี่', 'ค้างได้นานสุด 60 นาทีถ้าไม่มีขั้นถัดไป'],
    ER:   ['ส่งคิวไปแผนกที่ชื่อมี ER / ฉุกเฉิน / อุบัติเหตุ', 'ไม่คิดเวลารอ เพราะตรวจตามความเร่งด่วน'],
    LAB:  ['เวลาสั่งแล็บ (lab_head.order_time) ถึงเวลารับสิ่งส่งตรวจ (lab_head.receive_time) แล้วกลับจุดเดิม', 'หรือถูกส่งคิวไปแผนกชันสูตร / เทคนิคการแพทย์'],
    XRAY: ['เวลาส่ง X-Ray (xray_report.request_time) — HOSxP ไม่มีเวลาเสร็จ จึงถือว่าอยู่ 10 นาทีแล้วกลับจุดเดิม'],
    US:   ['เวลาส่ง Ultrasound (xray_report.request_time รายการชื่อมี ultra / u/s / อัลตร้า) — ถือว่าอยู่ 20 นาทีแล้วกลับจุดเดิม'],
    DENT: ['ส่งคิวไปแผนกที่ชื่อมีคำว่า ทันต (รวมห้องบัตร / การเงินทันตกรรม)'],
    WOUND: ['ส่งคิวไป 078 คัดกรองห้องทำแผล หรือ 047 ห้องทำแผล'],
    ARI:  ['ส่งคิวไปแผนกที่ชื่อมีคำว่า ARI (บัตร ซักประวัติ ตรวจ การเงิน ยา Exit อยู่ในอาคาร ARI ทั้งหมด)'],
    TTM:  ['ส่งคิวไปแผนกที่ชื่อมีคำว่า แผนไทย'],
    PT:   ['ส่งคิวไปแผนกที่ชื่อมีคำว่า กายภาพ'],
    SPC:  ['โถงซักประวัติของอาคารคลินิกพิเศษ = ส่งคิวไปคลินิกเฉพาะโรค (แผนกที่ชื่อมีคำว่า คลินิก / คลีนิก / clinic เช่น 039 เบาหวาน, 197 ความดัน, 093 CKD) และยังไม่ซักประวัติ',
      'ส่งคิวห้องตรวจพิเศษ 1–4 (035, 056, 057, 237) ก่อนซักประวัติ = รอซักประวัติที่นี่ก่อน · ซักประวัติเสร็จ (OPD-SCREEN ใน ovst_service_time) แล้วไปรอหน้าห้อง',
      'สูติ-นรีเวช (059, 248, 249) ซักประวัติที่โถงนี้ ห้องตรวจอยู่หลังห้องยา/การเงิน · สุขภาพจิต (007) รอหน้าห้องของตัวเอง · ห้องยา (204, 025) และการเงิน (225) เป็นจุดแยก',
      'ยกเว้น คลินิกเด็ก, ARI, ทันตกรรม ซึ่งนับที่จุดของตัวเอง · คลินิกกระดูก (191, 177 ห้อง 14, 176) นับที่จุดของคลินิกกระดูก',
      'ขนาดอาคาร ห้อง และจำนวนที่นั่ง (40) บนผังเป็นค่าชั่วคราว รอหน่วยงานแจ้งค่าจริง'],
    S10:  ['ส่งคิวไป 029 หน้าห้องตรวจ 10 = รอซักประวัติที่โต๊ะหน้าห้อง 10 (รถนั่ง/รถนอน)', 'ซักประวัติเสร็จ (OPD-SCREEN) แล้วไปรอตรวจห้อง 10 · บ่ายส่งต่อห้อง 6–9 ตามคิว'],
    EKG:  ['ส่งคิวไป 128 ห้องตรวจโรค 12 (ตรวจ EKG) · รอและตรวจในห้อง ตรวจเสร็จกลับจุดเดิม (เช่น 002 / 129 / ARI)', 'ไม่ใช่ห้องแพทย์ · ขนาดห้องบนผังเป็นค่าประมาณ'],
    OSC:  ['ส่งคิวไป 191 ศัลยกรรมกระดูก คลินิกพิเศษ และยังไม่ซักประวัติ = รอที่โต๊ะซักประวัติด้านหน้าคลินิกกระดูก', 'ซักประวัติเสร็จ (OPD-SCREEN) แล้วไปรอตรวจหน้าห้อง 14'],
    OEX:  ['ส่งคิวไป 176 Exit กระดูก หรือห้อง 14 ตรวจเสร็จแล้วยังไม่มีคิวถัดไป = รอรับใบนัดที่โต๊ะด้านหน้า', 'เป้าหมาย 25 นาที'],
    TRT:  ['ส่งคิวไป 061 ห้อง Treatment (พ่นยา) ทั้งผู้ป่วย Walk-in และนัด · ฝั่งนัดติดห้อง 10', 'ขนาดห้องและที่นั่ง (6) บนผังเป็นค่าประมาณ'],
    OBS:  ['ลงทะเบียนหรือส่งคิวไป 059 / 248 / 249 คลินิกสูติ-นรีเวช และยังไม่ซักประวัติ = รอที่โต๊ะซักประวัติหน้าห้องตรวจสูติ', 'ซักประวัติเสร็จ (OPD-SCREEN) แล้วไปรอส่งตรวจ'],
    OBD:  ['ผู้ป่วยสูติ-นรีเวชที่ซักประวัติเสร็จแล้ว รอแพทย์เรียกเข้าห้องตรวจ', 'แพทย์รับคิว 057 = เข้าห้องตรวจสูติ'],
    OBE:  ['แพทย์ตรวจเสร็จ หรือถูกส่งกลับ 059 หลังพบแพทย์ = รอรับใบนัดที่คลินิกสูติ', 'เป้าหมาย 25 นาที · ตำแหน่งบนผังเป็นค่าชั่วคราว'],
    SDR:  ['ผู้ป่วยคลินิกเฉพาะโรคที่ซักประวัติเสร็จแล้ว (OPD-SCREEN ใน ovst_service_time) รอส่งเข้าห้องตรวจ', 'ตำแหน่งบนผังเป็นค่าชั่วคราว'],
    SEX:  ['รอรับใบนัดคลินิกพิเศษ = ส่งคิวไป 206 Exit คลินิกพิเศษ, 213 หลังพบแพทย์ med, 218 หลังพบแพทย์ NCD หรือตรวจเสร็จที่ห้องตรวจพิเศษ 1–4 แล้วยังไม่มีคิวถัดไป', 'เป้าหมาย 25 นาที · ตำแหน่งบนผังเป็นค่าชั่วคราว'],
    SRX:  ['ส่งคิวไป 204 ห้องจ่ายยาคลินิกพิเศษ หรือ 025 จ่ายยาวัณโรค (จุดเดียวกัน) · ค้างได้นานสุด 60 นาทีถ้าไม่มีขั้นถัดไป'],
    SCASH: ['ส่งคิวไป 225 การเงินคลินิกพิเศษ · ไม่มีรอปิดสิทธิ์ (ปิดตามขั้นตอนปกติ) · ไม่มีขั้นถัดไปอยู่ต่อได้ 30 นาที'],
    RIGHT: ['ส่งคิวไป 096 ศูนย์พิทักษ์สิทธิ์', 'ที่นั่ง 6 · โต๊ะบริการ 3 (หน่วยงานแจ้งแล้ว) · ขนาดห้องบนผังยังเป็นค่าประมาณ']
  };
  function infoHtml(def, cond, extra) {
    var li = function (xs) { return '<ul class="how">' + xs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
    return '<p class="ihead">นับอย่างไร</p>' + li(def) + '<p class="ihead">เงื่อนไขกรอง</p>' + li(cond) + (extra || '');
  }
  function areaInfo(a) {
    var deps = a.deps.length ? '<p class="ihead">แผนกในคิววันนี้ที่นับที่จุดนี้</p><p class="idep">' + a.deps.map(esc).join(' · ') + '</p>' : '';
    var show = a.nowait ? ['ตัวเลข = จำนวนคนที่อยู่ ณ เวลาที่เลือก · วันนี้ = จำนวนรายที่ถูกส่งออกจาก ER แล้ว'] :
      ['ตัวเลข = จำนวนคนที่อยู่ ณ เวลาที่เลือก', 'รอ ~ = ค่ากลาง (มัธยฐาน) ของเวลาที่คนในจุดนี้รอมาแล้ว · เป้าหมาย ≤ ' + a.target + ' นาที',
        !a.capD ? 'ไม่คิดความหนาแน่นรายจุด' : !a.cap ? 'สีพื้น/แถบสี = ความหนาแน่น (คนในจุด ÷ พื้นที่ยืน 1 คน/ตร.ม. ราว ' + a.capD + ' คน)' :'แถบสี = ความหนาแน่น (คนในจุด ÷ ที่นั่ง ' + (a.L.cap || a.chairs.length) + ' ที่)'];
    return infoHtml((AREA_INFO[a.id] || (a.L.front && FRONT) || ['ตามคิวส่งแผนกใน ' + Q]).concat(show),
      ['ตำแหน่งตาม ' + Q + ' · เวลาก่อนลงทะเบียนหรือเกิน 10 ชม. หลังลงทะเบียนไม่นับ (ยกเว้นการส่งกลับบ้านในวันเดียวกัน)'].concat(COMMON), deps);
  }
  var KPI_INFO = {
    kIn: ['ผู้ป่วยใน รพ.', ['จำนวน visit ที่ลงทะเบียนแล้วและยังไม่ออกจาก รพ. ณ เวลาที่เลือก', 'ออกจาก รพ. = ส่งคิว "999 กลับบ้าน" ใน ' + Q + ' หรือคิวสุดท้ายเป็นการเงิน (เกิน 30 นาที) / ห้องยา (เกิน 60 นาที)', 'ไม่นับผู้ที่รอปิดสิทธิ์ที่ห้องเก็บเงินเกิน 30 นาที (มักกลับบ้านแล้ว การเงินเคลียร์ช่วงเย็น) แต่ยังแสดงบนผัง', 'รอตรวจนานแค่ไหนก็ยังนับว่าอยู่ เช่น นัดช่วงบ่ายแต่มาเปิดบัตรตั้งแต่เช้า', 'หลัง 16:30 น. ไม่นับคนค้างในระบบ (HOSxP ไม่มีความเคลื่อนไหวเกิน 3 ชม. ไม่รวมห้องฉุกเฉิน)']],
    kWait: ['รอเฉลี่ย', ['ค่ากลาง (มัธยฐาน) ของเวลาที่ผู้ป่วยทุกคนในจุดรอนั่งรอมาแล้ว ณ เวลาที่เลือก', 'ไม่รวมคนค้างในระบบ คนที่อยู่ในห้องตรวจ ห้องฉุกเฉิน และคนที่รอปิดสิทธิ์เกิน 30 นาที']],
    kDens: ['ความหนาแน่น', ['คนในจุดรอทั้งหมด ÷ ที่นั่งรวม (จำนวนที่นั่งจริงที่หน่วยงานแจ้ง)', 'ต่ำกว่า 45% = ว่าง · 45–79% = ปานกลาง · ตั้งแต่ 80% = แน่น', 'ไม่รวมเวชระเบียน (ยืนต่อแถว) ห้องตรวจ ห้องฉุกเฉิน คนค้างในระบบ และคนที่รอปิดสิทธิ์เกิน 30 นาที']],
    kLeft: ['กลับบ้านแล้ววันนี้', ['จำนวน visit ที่ออกจาก รพ. แล้วถึงเวลาที่เลือก (ส่งคิว 999 กลับบ้าน หรือคิวสุดท้ายเป็นการเงิน (เกิน 30 นาที) / ห้องยา (เกิน 60 นาที))']],
    kPcu: ['Telemed / PCU วันนี้', ['visit ที่แผนกหลักเป็น Telemedicine / PCU / ส่งยาทางไปรษณีย์ หรือ ovst.pt_subtype ≠ 0 (ไม่ได้รับบริการใน รพ.) ที่ลงทะเบียนแล้วถึงเวลาที่เลือก', 'นับแยก ไม่แสดงบนผัง']],
    kQual: ['บันทึกเวลาครบคู่', ['% ของ visit ที่ลงทะเบียนแล้ว ซึ่งมีทั้งเวลาซักประวัติ (OPD-SCREEN) และเวลาแพทย์เริ่มตรวจ (OPD-DOCTOR) ในตาราง ovst_service_time (บันทึกเวลาแต่ละขั้นบริการ)', 'นับรวมคนที่ยังไม่ถึงคิวตรวจ และคนที่ไม่ต้องพบแพทย์ ช่วงเช้าจึงต่ำเป็นปกติ', 'ไม่กระทบเวลารอในหน้านี้ (ใช้คิวส่งแผนก) แต่กระทบเวลารอในหน้า OPD']]
  };
  $('kInList').onclick = function () { if (state.stats) areaPopup(); };
  document.querySelectorAll('[data-kinfo]').forEach(function (b) {
    b.onclick = function () {
      var k = KPI_INFO[b.dataset.kinfo];
      openModal(k[0], infoHtml(k[1], k[0] === 'Telemed / PCU วันนี้' ? ['นับเป็น visit (ovst) ของวันที่เลือก'] : COMMON));
    };
  });

  // วิธีคิด: [คำ, ความหมาย, ตัวอย่าง] — แก้กติกาใน opd_flow_lib.php แล้วต้องแก้ที่นี่ด้วย
  REPORTS.how = function () {
    var s = state.stats, now = 'ตอนนี้: ';
    var part = function (title, xs) {
      return '<p class="ihead">' + title + '</p><dl class="hw">' + xs.map(function (x) {
        return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd>' + (x[2] ? '<dd class="ex"><b>ตัวอย่าง</b> ' + x[2] + '</dd>' : '') + '</div>';
      }).join('') + '</dl>';
    };
    openModal('วิธีคิด',
      part('ตัวเลขบนการ์ด', [
        ['ผู้ป่วยใน รพ.', 'คนที่ลงทะเบียนแล้วและยังไม่ออกจาก รพ. รอนานแค่ไหนก็ยังนับ ยกเว้นคนที่รอปิดสิทธิ์ที่ห้องเก็บเงินเกิน 30 นาที และคนค้างในระบบ เพราะมักกลับบ้านแล้ว', now + '<b>' + s.inside + ' คน</b> · คนที่มาเปิดบัตร 07:00 รอตรวจ 13:00 นับว่าอยู่ตลอด'],
        ['รอเฉลี่ย', 'ค่ากลางของเวลาที่แต่ละคนรอมาแล้ว<u>ที่จุดปัจจุบัน</u> ไม่ใช่เวลารวมตั้งแต่มาถึง ไม่นับคนในห้องตรวจและห้องฉุกเฉิน', '3 คนรอ 10, 20 และ 90 นาที แสดง <b>20 นาที</b> คนที่ค้างนานผิดปกติจึงไม่ดึงตัวเลขขึ้น'],
        ['ความหนาแน่น', 'คนในจุดรอทั้งหมด ÷ ที่นั่งทั้งหมด · ต่ำกว่า 45% ว่าง · 45–79% ปานกลาง · 80% ขึ้นไป แน่น', now + s.inSum + ' คน ÷ ' + s.capSum + ' ที่นั่ง = <b>' + Math.round(s.dens * 100) + '%</b>'],
        ['กลับบ้านแล้ว', 'HOSxP ส่งคิว "กลับบ้าน" แล้ว หรือค้างที่การเงินเกิน 30 นาที / ห้องยาเกิน 60 นาที โดยไม่มีขั้นถัดไป', 'ไปถึงห้องยา 10:00 แล้วไม่มีคิวต่อ นับว่ากลับบ้าน <b>11:00</b>'],
        ['เวลาครบคู่', 'สัดส่วนผู้ป่วยที่ HOSxP มีทั้งเวลาซักประวัติและเวลาแพทย์ตรวจ ใช้ดูความครบของการบันทึก ไม่กระทบเวลารอในหน้านี้', now + s.qual + ' จาก ' + s.arrived + ' ราย · ทำฟันหรือทำแผลอย่างเดียวจะไม่ครบคู่ ถือว่าปกติ']
      ]) +
      part('ผู้ป่วยอยู่ตรงไหนบนผัง', [
        ['หลักการ', 'ตามการส่งคิวใน HOSxP: ส่งไปแผนกไหน = ไปรอที่นั่น · ห้องตรวจกดรับคิว = เข้าห้องแล้ว', 'ส่งไปห้อง 4 เวลา 09:10 = <b>รอตรวจห้อง 4</b> → ห้อง 4 รับคิว 09:40 = <b>กำลังพบแพทย์</b> → ตรวจเสร็จ 09:45 = <b>รอส่งตรวจ/รอรับใบนัด</b>'],
        ['ผู้ป่วยนัด', 'ต้องครบ 2 ข้อ: มาตามนัด และถูกส่งไปจุดซักประวัติ 115, 209 หรือ 191 · นอกนั้นอยู่ฝั่งทั่วไป', 'มีนัดแต่ซักประวัติที่จุด GP (207) = แสดง<b>ฝั่งทั่วไป</b>'],
        ['แล็บ / X-Ray / Ultrasound', 'ไปตามเวลาที่สั่งตรวจ แล้วกลับจุดเดิม แล็บกลับเมื่อรับสิ่งส่งตรวจ ส่วน X-Ray และ Ultrasound ไม่มีเวลาเสร็จ จึงประมาณ 10 และ 20 นาที', 'สั่ง X-Ray 10:00 = กลับมารอที่เดิม <b>10:10</b>'],
        ['รอปิดสิทธิ์', 'อยู่ที่ห้องเก็บเงิน OPD (014) และ HOSxP ยังไม่มีการปิดสิทธิ์ ยังเห็นบนผังจนกว่าจะปิดสิทธิ์หรือส่งกลับบ้าน (เฉพาะวันนี้)', 'ป้ายการเงินมี 75 คน แต่รอจ่ายเงินจริงอาจมีแค่ 11 คน'],
        ['ค้างในระบบ', 'หลัง 16:30 น. ถ้า HOSxP ไม่มีความเคลื่อนไหวเกิน 3 ชม. มักกลับไปแล้วแต่ไม่มีใครกดรับคิวหรือส่งกลับบ้าน จึงแสดงแยก ไม่คิดเป็นผู้ป่วยใน รพ. เวลารอ และความหนาแน่น · ไม่รวมห้องฉุกเฉิน', 'ส่งคิวห้อง 4 เวลา 10:25 แล้วไม่มีขั้นถัดไป = ขึ้น "ค้างในระบบ" ตั้งแต่ <b>16:30</b>'],
        ['แผนกที่ไม่มีบนผัง', 'เช่น ไตเทียม แพทย์แผนจีน ห้องผ่าตัด: แสดงที่จุดเดิม และหายไปถ้าไม่มีขั้นถัดไปใน 15 นาที']
      ]) +
      part('สีและสัญลักษณ์', [
        ['สีของเวลารอ', 'ไม่เกินเป้า = เขียว · เกินเป้า = ส้ม · ตั้งแต่ 1.5 เท่าของเป้า = แดง แต่ละจุดมีเป้าของตัวเอง', 'ซักประวัติ เป้า 30 นาที: รอ 25 = <span class="ok">เขียว</span> · 35 = <span class="mid">ส้ม</span> · 45 = <span class="high">แดง</span>'],
        ['แถบใต้ชื่อจุดบริการ', 'ความหนาแน่น (คน ÷ ที่นั่ง) ไม่ใช่เวลารอ', 'แถบเขียวแต่เวลารอแดง = คนน้อย แต่รอนาน'],
        ['❤️', 'ออกจากจุดรอได้ภายในเป้าหมาย'],
        ['ห้องฉุกเฉิน', 'ไม่คิดเวลารอ เพราะตรวจตามความเร่งด่วน ไม่ใช่ตามคิว']
      ]) +
      part('แพทย์', [
        ['ชื่อแพทย์ในห้อง', 'ผู้ที่บันทึกตรวจล่าสุดในห้องนั้น ขึ้นหลังตรวจรายแรกเสร็จ และหายไปเมื่อไม่มีรายใหม่เกิน 30 นาที', 'ตรวจรายล่าสุดเสร็จ 11:30 = ชื่อหายไป <b>12:00</b>'],
        ['เวลาตรวจต่อราย', 'แพทย์เริ่มตรวจ → ตรวจเสร็จ ตามที่ HOSxP บันทึก แสดงเป็นค่ากลาง', 'เริ่ม 09:40 เสร็จ 09:45 = <b>5 นาที</b>']
      ]) +
      part('ใครไม่นับ และอะไรเป็นค่าประมาณ', [
        ['ไม่นับ', 'ผู้ป่วย Admit, Telemed, PCU, ส่งยาทางไปรษณีย์ และแผนกที่ไม่ใช่ OPD (หลังคลอด ห้องคลอด ห้องผ่าตัด คลินิกส่งเสริม ไตเทียม ARV แพทย์แผนจีน กิจกรรมบำบัด ควบคุมโรค Nephro เวชปฏิบัติทั่วไป)'],
        ['นับเป็นครั้ง', 'นับการมารับบริการ (visit) ไม่ใช่จำนวนคน', 'คนเดียวเปิดบัตร 2 ครั้งในวันเดียว = <b>2</b>'],
        ['ห้องตรวจที่ไม่มีเลข', 'เช่น ห้องตรวจตา: จัดให้แพทย์คนเดียวกันอยู่ห้องเดิมทั้งวัน อาจไม่ใช่ห้องจริง · ห้อง 12 รวมกับห้อง 10'],
        ['ดูย้อนหลัง', 'วันก่อนที่ไม่มีการกดส่งกลับบ้าน ประมาณว่าออกหลังขั้นสุดท้าย 2 ชม.'],
        ['ที่นั่งชั่วคราว', 'อาคารคลินิกพิเศษ: โถง (40) ห้องยา (6) การเงิน (6) และขนาดห้อง รอหน่วยงานแจ้งจำนวนจริง']
      ]) +
      '<p class="muted">รายละเอียดรหัสแผนก: กดจุดบริการแล้วเปิด "ที่มาของข้อมูล" · ชื่อและ HN แสดงเฉพาะผู้ที่เข้าสู่ระบบ</p>', 'fa-circle-question', asOf(true));
  };

  // ------------------------------------------------------------------ โหลดข้อมูล
  var loading = false, lastFetch = 0;
  function load(reset) {
    if (loading) return;
    loading = true;
    if (reset) toast('กำลังโหลดข้อมูล…');
    fetch(CFG.api + '?d=' + encodeURIComponent(state.date), { cache: 'no-store' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || j.error) throw new Error(j.error || r.status); return j; }); })
      .then(function (j) {
        var first = !data;
        data = j; lastFetch = Date.now();
        visitById = {};
        j.visits.forEach(function (v) { visitById[v.i] = v; });
        if (first || reset || Date.now() - namesAt > 300000) loadNames();
        if (first || reset) {
          buildAreas(); buildStatics(); buildPanel();
          people.clear();
          state.lastT = null;
          $('depTag').hidden = true;
          buildOcc();
          if (state.date === CFG.today) { setLive(true); state.T = nowMin(); }
          else replay();
          resize();
        } else {
          buildOcc();
        }
        $('dateLabel').textContent = j.date_label;
        if (Date.now() - toastT > 4000 || reset) {
          $('note').textContent = 'ผู้ป่วย ' + j.visits.length + ' ราย · ข้อมูล ณ ' + j.generated + ' น.' +
            (j.is_today ? ' (รีเฟรชทุก 1 นาที)' : '') + (state.live ? '' : ' · ลากกราฟเพื่อเลื่อนเวลา');
        }
      })
      .catch(function (e) { toast('โหลดข้อมูลไม่สำเร็จ (' + e.message + ') — จะลองใหม่อัตโนมัติ'); lastFetch = Date.now(); })
      .then(function () { loading = false; });
  }

  // ------------------------------------------------------------------ วนลูป
  var prev = performance.now(), panelAt = 0, drawMs = 0;
  window.__bbhDrawMs = function () { return Math.round(drawMs * 10) / 10; };
  function frame(now) {
    var dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (data) {
      if (state.live) {
        state.T = nowMin();
        if (Date.now() - lastFetch > 60000) load(false);
      } else if (state.playing) {
        state.T += dt * state.speed / 60;
        var mt = maxT();
        if (state.T >= mt) {
          state.T = mt;
          if (state.date === CFG.today) setLive(true); else { state.playing = false; syncButtons(); }
        }
      }
      step(dt);
      zoomStep(dt);
      followCam(dt);
      var t0 = performance.now();
      draw();
      drawMs += (performance.now() - t0 - drawMs) * 0.1;   // เวลาวาดเฉลี่ยต่อเฟรม (ดูได้ที่ window.__bbhDrawMs())
      if (now - panelAt > 250) { updatePanel(); updateAlert(); drawTimeline(); updateTip(); renderTrack(); panelAt = now; }
      $('clock').textContent = hhmm(state.T);
    } else if (!W) {
      resize();
    }
    requestAnimationFrame(frame);
  }

  // ฉาก 3 มิติ (opd_monitor_scene.js) แทนกล้องและตัววาดด้านบน · ไม่ได้โหลด (เครื่องไม่มี WebGL2 / โหลด three.js ไม่ได้) = ใช้ตัววาด 2.5 มิติเดิม
  if (window.OPD_SCENE) window.OPD_SCENE({
    cam: cam, state: state, people: people, ctx: ctx, map: canvas, tlc: tlc, tctx: tctx,
    BLD: BLD, ZONES: ZONES, AISLES: AISLES, DECOR: DECOR, PROPS: PROPS, LINKS: LINKS, ROADS: ROADS, RING: RING, ISLAND: ISLAND,
    NODES: NODES, EDGES: EDGES, navPath: navPath, seatLeg: seatLeg, route: route, wallHit: wallHit,
    LANES: LANES, WALKS: WALKS, SITE: SITE, GATE: GATE, TREES: TREES, LAMPS: LAMPS, DENS: DENS, PANTS: PANTS,
    get areas() { return areas; }, get walls() { return WALLS; }, get W() { return W; }, get H() { return H; }, get DPR() { return DPR; },
    get occ() { return occ; }, get TL() { return [TL0, TL1]; }, get hover() { return hover; }, get hoverArea() { return hoverArea; }, get tapArea() { return tapArea; },
    visit: function (id) { return visitById[id]; }, stopZoom: function () { zoomGoal = null; },
    daylight: daylight, deskParts: deskParts, staffOn: staffOn, bldLit: bldLit, shirtOf: shirtOf, parked: parked, isWait: isWait, focused: focused,
    doctorsIn: doctorsIn, roomsServed: roomsServed, textW: textW, labelName: labelName, drawLabels: drawLabels, labelAt: labelAt, pick: pick,
    seePeople: function (a) { lodA.people = a; },   // มองไกลไม่เห็นหุ่น ก็ชี้ไม่โดน (pick)
    areaPopup: areaPopup, narrow: narrow, hhmm: hhmm, maxT: maxT, buildStatics: buildStatics,
    use: function (o) {
      P = o.P; fit = o.fit; zoomAt = o.zoomAt; focusXY = o.focusXY; followCam = o.followCam; draw = o.draw; buildStatics = o.buildStatics;
      measureLabel = o.measureLabel; renderLabel = o.renderLabel; drawTimeline = o.drawTimeline;
    }
  });

  window.addEventListener('resize', resize);
  resize();
  load(true);
  requestAnimationFrame(frame);
})();
