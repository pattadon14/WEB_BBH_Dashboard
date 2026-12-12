<?php
/*
 * ผู้มารับบริการตามพื้นที่ (ตำบล) — การ์ดแผนที่หน้าแรก (assets/js/home_area.js)
 *  นิยาม: ทุก visit ใน ovst (ทุกจุดบริการ) ในช่วงที่เลือก · พื้นที่ = ที่อยู่ปัจจุบันในทะเบียนผู้ป่วย (patient.chwpart+amppart+tmbpart)
 *         ไม่ใช่ที่อยู่ ณ วันที่มารับบริการ · ไม่นับผู้เสียชีวิตแล้ว (patient.death='Y' หรือมี deathday — ปีงบ 2570 ตรงกับตาราง death ทุกคน)
 *         คน = HN ไม่ซ้ำ (1 คน มีที่อยู่เดียว ยอดคนทุกตำบลรวมกัน = คนทั้งหมด)
 *  ?p=30d (30 วันล่าสุด รวมวันนี้, ค่าเริ่มต้น) | month (เดือนนี้) | fy (ปีงบนี้ ต.ค.–วันนี้)
 *  ยอดรวมเท่านั้น ไม่มีรายชื่อ แต่ต้อง login (ตำบลไกลที่มี 1–2 คนอาจพอเดาตัวได้)
 *  ตำบลนอกแผนที่ (assets/geo/banbueng_tambon.geojson) ที่มีน้อยกว่า SMALL_N คน รวมเป็น "อื่น ๆ"
 *  ตรวจกับ SQL ตรง 12 ธ.ค. 2569: 12 พ.ย.–11 ธ.ค. ต.บ้านบึง 6,345 คน 10,283 ครั้ง
 */
require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();

header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/../config/period.php';   // เวลาไทย + bbh_is_date
require_once __DIR__ . '/../config/api.php';
require_once __DIR__ . '/../config/cache.php';

const AREA_PERIODS = ['30d', 'month', 'fy'];
const AREA_SMALL_N = 5;
const AREA_HOME_AMP = '2002';   // อ.บ้านบึง จ.ชลบุรี

$p = in_array($_GET['p'] ?? '', AREA_PERIODS, true) ? $_GET['p'] : '30d';
$today = date('Y-m-d');
$d1 = match ($p) {
    'month' => date('Y-m-01'),
    'fy' => (date('n') >= 10 ? date('Y') : date('Y') - 1) . '-10-01',
    default => date('Y-m-d', strtotime('-29 days')),
};
api_cache("home_area_v2_{$p}_{$today}", 600);
require_once __DIR__ . '/../config/database.php';

try {
    // ชุดตำบลบนแผนที่ (อ.บ้านบึง + ตำบลที่ติดกัน) — ไม่ถูกรวมเป็น "อื่น ๆ" แม้มีน้อย
    $geo = json_decode((string) file_get_contents(__DIR__ . '/../assets/geo/banbueng_tambon.geojson'), true);
    $onMap = array_flip(array_map(fn($f) => $f['properties']['code'], $geo['features'] ?? []));

    $stmt = $conn->prepare("
        SELECT COALESCE(p.chwpart, '') || COALESCE(p.amppart, '') || COALESCE(p.tmbpart, '') code,
          MAX(t.full_name) full_name, COUNT(DISTINCT o.hn) persons, COUNT(*) visits
        FROM ovst o
        JOIN patient p ON p.hn = o.hn
        LEFT JOIN thaiaddress t ON t.codetype = '3' AND t.chwpart = p.chwpart AND t.amppart = p.amppart AND t.tmbpart = p.tmbpart
        WHERE o.vstdate BETWEEN :d1 AND :d2
          AND COALESCE(p.death, 'N') <> 'Y' AND p.deathday IS NULL   -- เฉพาะผู้ที่ยังมีชีวิต (ผู้ใช้กำหนด 12 ธ.ค. 2569)
        GROUP BY 1");
    $stmt->execute([':d1' => $d1, ':d2' => $today]);

    $rows = [];
    $other = ['persons' => 0, 'visits' => 0, 'areas' => 0];
    $tot = ['persons' => 0, 'visits' => 0];
    $home = ['persons' => 0, 'visits' => 0];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $n = (int) $r['persons'];
        $v = (int) $r['visits'];
        $tot['persons'] += $n;
        $tot['visits'] += $v;
        if (substr($r['code'], 0, 4) === AREA_HOME_AMP) {
            $home['persons'] += $n;
            $home['visits'] += $v;
        }
        // ไม่มีชื่อในตารางที่อยู่ (รหัสว่าง/ผิด) หรือนอกแผนที่และมีน้อย → อื่น ๆ
        if ($r['full_name'] === null || (!isset($onMap[$r['code']]) && $n < AREA_SMALL_N)) {
            $other['persons'] += $n;
            $other['visits'] += $v;
            $other['areas']++;
            continue;
        }
        $rows[] = ['code' => $r['code'], 'name' => trim($r['full_name']), 'persons' => $n, 'visits' => $v];
    }
    usort($rows, fn($a, $b) => $b['persons'] <=> $a['persons'] ?: $b['visits'] <=> $a['visits']);

    echo json_encode(['period' => $p, 'd1' => $d1, 'd2' => $today, 'total' => $tot, 'home' => $home,
        'home_amp' => AREA_HOME_AMP, 'small_n' => AREA_SMALL_N, 'rows' => $rows, 'other' => $other], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    api_fail($e, 'home_area');
}
