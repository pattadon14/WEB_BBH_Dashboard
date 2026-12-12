<?php
/*
 * รายชื่อผู้มารับบริการของตำบลที่คลิกบนแผนที่หน้าแรก (assets/js/home_area.js → bbh_drill.js แสดงหน้าละ 50 คน)
 * GET api/home_area_list.php?tmb=200201&p=30d|month|fy
 *  นิยามเดียวกับ api/home_area.php: ทุก visit ใน ovst ช่วงเดียวกัน · พื้นที่ = ที่อยู่ปัจจุบันในทะเบียน (patient.chw+amp+tmb)
 *  1 แถว = 1 คน (HN) → จำนวนแถว = ยอด "คน" ของตำบลนั้นบนการ์ด · visits = จำนวนครั้งในช่วง · pttype = สิทธิของครั้งล่าสุดในช่วง
 *  ข้อมูลส่วนบุคคล (PDPA): ต้อง login Provider ID · ไม่ cache ลงดิสก์ · แสดงหมู่ที่ ไม่แสดงบ้านเลขที่
 */
require_once __DIR__ . '/../auth/provider.php';

header('Content-Type: application/json; charset=utf-8');

if (!provider_is_logged_in()) {
    http_response_code(401);
    echo json_encode(['error' => 'กรุณาเข้าสู่ระบบ Provider ID เพื่อดูรายชื่อผู้ป่วย'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/period.php';   // เวลาไทย
require_once __DIR__ . '/../config/api.php';

$tmb = (string) ($_GET['tmb'] ?? '');
$p = in_array($_GET['p'] ?? '', ['30d', 'month', 'fy'], true) ? $_GET['p'] : '30d';
if (!preg_match('/^\d{6}$/', $tmb)) {
    http_response_code(400);
    echo json_encode(['error' => 'รหัสตำบลไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
    exit;
}
// ช่วงวันที่ต้องตรงกับ api/home_area.php
$today = date('Y-m-d');
$d1 = match ($p) {
    'month' => date('Y-m-01'),
    'fy' => (date('n') >= 10 ? date('Y') : date('Y') - 1) . '-10-01',
    default => date('Y-m-d', strtotime('-29 days')),
};
require_once __DIR__ . '/../config/database.php';

try {
    $stmt = $conn->prepare("
        SELECT p.hn, TRIM(CONCAT(p.pname, p.fname, ' ', p.lname)) AS name,
          CASE p.sex WHEN '1' THEN 'ชาย' WHEN '2' THEN 'หญิง' ELSE '' END AS sex,
          EXTRACT(YEAR FROM AGE(v.last_visit, p.birthday))::int AS age,
          NULLIF(TRIM(p.moopart), '') AS moo,
          v.visits, v.first_visit, v.last_visit, COALESCE(pt.name, v.pttype) AS pttype
        FROM (
          SELECT o.hn, COUNT(*) visits, MIN(o.vstdate) first_visit, MAX(o.vstdate) last_visit,
            (ARRAY_AGG(o.pttype ORDER BY o.vstdate DESC, o.vsttime DESC))[1] pttype   -- สิทธิของครั้งล่าสุดในช่วง
          FROM ovst o
          WHERE o.vstdate BETWEEN :d1 AND :d2
          GROUP BY o.hn
        ) v
        JOIN patient p ON p.hn = v.hn
        LEFT JOIN pttype pt ON pt.pttype = v.pttype
        WHERE p.chwpart = :chw AND p.amppart = :amp AND p.tmbpart = :tmb
          AND COALESCE(p.death, 'N') <> 'Y' AND p.deathday IS NULL   -- เฉพาะผู้ที่ยังมีชีวิต ตรงกับ home_area.php
        ORDER BY v.visits DESC, v.last_visit DESC");
    $stmt->execute([':d1' => $d1, ':d2' => $today, ':chw' => substr($tmb, 0, 2), ':amp' => substr($tmb, 2, 2), ':tmb' => substr($tmb, 4, 2)]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as &$r) {
        $r['visits'] = (int) $r['visits'];
        $r['age'] = $r['age'] === null ? null : (int) $r['age'];
        $r['moo'] = $r['moo'] === null ? '' : ltrim($r['moo'], '0');
    }
    unset($r);
    echo json_encode(['tmb' => $tmb, 'period' => $p, 'd1' => $d1, 'd2' => $today, 'rows' => $rows], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    api_fail($e, 'home_area_list');
}
