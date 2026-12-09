<?php
/*
 * คุณภาพบริการ OPD (เวลารอ / SLA / Patient Flow / รอเกิน 2 ชม. / Alert) — GET api/opd_service_kpi.php?d1=YYYY-MM-DD&d2=YYYY-MM-DD
 *
 * นิยาม (ตามการบันทึกของบ้านบึง · เป้า SLA จากหัวหน้าทีมนำคุณภาพ 9 ธ.ค. 2569):
 *  - นับเป็น visit (ovst.vn) · ไม่รวม visit ที่ admit (ovst.an), pt_subtype ≠ 0 และแผนก Telemed/PCU/ส่งยาไปรษณีย์
 *    (flow_remote_deps) — ชุดเดียวกับ 3D Monitor
 *  - ขั้น SLA (SK_SLA) — ช่วงที่ติดลบหรือเกิน 360 นาที = กดผิด/ลืมกด ไม่นับ · นับเฉพาะ visit ที่บันทึกครบทั้งสองจุดของขั้นนั้น
 *    รอซักประวัติ = ลงทะเบียน → OPD-SCREEN ครั้งแรก (ไม่นับที่จุด Exit)
 *    รอตรวจ      = OPD-SCREEN เสร็จครั้งสุดท้ายก่อนพบแพทย์ → OPD-DOCTOR ครั้งแรกเริ่ม (แพทย์ค้น QN/HN เรียกชื่อ)
 *    พบแพทย์     = OPD-DOCTOR ครั้งแรก เริ่ม → เสร็จ (แพทย์กดบันทึก ส่งออกจากห้องตรวจ)
 *    รอผล Lab    = lab_head สั่งใบแรก → รายงานผลใบสุดท้าย (ต้องยืนยันผลครบทุกใบ confirm_report = 'Y')
 *    Exit        = opd_dep_queue ส่งคิวถึงจุด Exit → จุด Exit กดเสร็จ (ออกใบนัด)
 *    การเงิน     = opd_dep_queue ส่งคิวถึงการเงิน → การเงินกดเสร็จ · เกิน 60 นาที (SK_CASH_MAX) = ผู้ป่วยออกไปแล้ว การเงินปิดคิวภายหลัง ไม่นับ
 *    รับยา       = OPD-RX-ENTRY ครั้งแรก → OPD-RX-DISPENSE เสร็จครั้งสุดท้าย
 *  - แต่ละขั้นคืน Min / ค่ากลาง (มัธยฐาน) / เฉลี่ย / Max · ทันเป้า/เกินเป้า เทียบค่าเฉลี่ย
 *  - กลุ่ม: all = ทุก visit · proc = มีหัตถการ (doctor_operation นอกแผนก ER หรือส่งคิวไป 078 ห้องทำแผล / 061 Treatment)
 *          lab = มี Lab / X-ray / Ultrasound (lab_head, xray_report หรือส่งคิวไปแผนก Ultrasound) — visit อยู่ได้หลายกลุ่ม
 *  - รอเกิน 2 ชม. = visit ที่ขั้นใดขั้นหนึ่งเกิน 120 นาที (ไม่เกิน 360) แยกตามขั้น × แผนกส่งคิวแรก (main_dep)
 *  - เวลารวม = ลงทะเบียน → ขั้นสุดท้ายที่บันทึกเสร็จ นับเฉพาะ 1–600 นาที
 *  - ส่งชำระเงิน = มี OPD-FINANCE หรือมีคิวส่งไปแผนกการเงิน
 *  - ผู้ป่วยนัด = มี oapp.visit_vn = vn (เหมือน opd_visit_today.php)
 * ไม่มีข้อมูลรายบุคคลในผลลัพธ์ จึงไม่ต้อง login (หน้าแรกใช้การ์ดเวลารอ)
 */

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/opd_flow_lib.php';
require_once __DIR__ . '/../config/opd.php';

const SK_MAX_GAP = 360;
// การเงินบ้านบึงปิดคิวที่ค้างตอนเย็น (ห้องทำแผลส่งบัตรตอนปิดห้อง) — 1–5 ธ.ค. 2569: เวลาคิวลดลงเรื่อย ๆ ถึง ~45 นาที แล้วกลับเพิ่ม
// (60–120 นาที 279 ราย, 120–360 นาที 522 ราย ครึ่งหนึ่งปิดหลัง 16:00 และรับคิว→เสร็จในไม่กี่วินาที) = ไม่ใช่เวลารอจริง
const SK_CASH_MAX = 60;
const SK_MAX_TOTAL = 600;
const SK_OVER = 120;            // รอเกิน 2 ชม.
// [key, ชื่อขั้น, จาก → ถึง, เป้าหมายนาที, แนวทางเมื่อเกินเป้า] — key = คอลัมน์นาทีใน CTE w ของ sk_query()
const SK_SLA = [
    ['wait_scr', 'รอซักประวัติ', 'ลงทะเบียน → เริ่มซักประวัติ', 30, 'เพิ่มจุด/เจ้าหน้าที่ซักประวัติช่วงพีค'],
    ['wait_dr', 'รอตรวจ', 'ซักประวัติเสร็จ → แพทย์ค้น QN/HN เรียกชื่อ', 30, 'เกลี่ยแพทย์ออกตรวจให้ตรงช่วงผู้ป่วยมาก เริ่มตรวจตรงเวลา'],
    ['dr', 'พบแพทย์', 'แพทย์เรียกชื่อ → กดบันทึกส่งออกจากห้องตรวจ', 5, 'ดูแผนกที่ใช้เวลาตรวจนาน / กดบันทึกเสร็จทันทีหลังตรวจ'],
    ['lab', 'รอผล Lab', 'สั่ง Lab → ผล Lab ออก ยืนยันผลครบ', 40, 'เร่งรับสิ่งส่งตรวจและยืนยันผลช่วงพีค'],
    ['exit', 'Exit (รอใบนัด)', 'ส่งคิวถึงจุด Exit → จุด Exit กดเสร็จ', 10, 'เพิ่มเจ้าหน้าที่จุดออกใบนัดช่วงพีค'],
    ['cash', 'การเงิน', 'ส่งคิวถึงการเงิน → การเงินกดเสร็จ', 10, 'เปิดช่องรับเงินเพิ่มช่วงพีค'],
    ['rx', 'รับยา', 'รับใบสั่งยา → จ่ายยาเสร็จ', 20, 'เพิ่มเภสัชกร/ช่องจ่ายยาช่วงพีค'],
];
const SK_GROUPS = ['all' => 'ทั้งหมด', 'proc' => 'มีหัตถการ', 'lab' => 'Lab / X-ray / Ultrasound'];
const SK_PROC_DEPS = ['078', '061'];   // 078 คัดกรองห้องทำแผล/ฉีดยา, 061 ห้อง Treatment (พ่นยา) — คลินิก ARI คีย์หัตถการอย่างเดียว
const SK_ER_DEPS = ['011', '040', '065'];   // ชุดเดียวกับ ER_DEPCODES (config/er.php) — หัตถการของ ER ไม่นับในกลุ่มหัตถการ OPD
const SK_TARGET_D2D = 45;       // Door-to-Doctor (ลงทะเบียน → พบแพทย์) ค่าตั้งต้นเดิม ยังไม่มีเป้าจากทีมคุณภาพ
const SK_TARGET_TOTAL = 120;    // เวลารวมเฉลี่ยต่อราย (นาที)
const SK_TARGET_DONE = 80;      // % จบบริการภายใน 2 ชม.
const SK_TARGET_NOSHOW = 10;    // % ผิดนัด
const SK_HOUR_FROM = 6;
const SK_HOUR_TO = 20;

function sk_date(string $key, string $default): string
{
    $d = $_GET[$key] ?? $default;
    return (preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && strtotime($d)) ? $d : $default;
}

/**
 * คำสั่งเดียว: คำนวณนาทีแต่ละขั้นต่อ visit (CTE w) แล้วสรุป 3 แบบเป็น JSON
 *  rows  = แผนก × ชั่วโมง × นัด/walk-in (รวมต่อใน PHP)  · stats = Min/ค่ากลาง/เฉลี่ย/Max ต่อกลุ่ม · over = รอเกิน 2 ชม.
 */
function sk_query(PDO $conn, array $deps, string $d1, string $d2, array $remote, ?array $scope): array
{
    // รหัสแผนกเป็นตัวเลข/ตัวอักษรล้วน — ส่งเป็น array literal ของ PostgreSQL
    $lit = fn(array $cs) => '{' . implode(',', array_filter(array_map('strval', $cs), fn($c) => preg_match('/^\w+$/', $c))) . '}';
    $codes = fn($rx) => $lit(array_keys(array_filter($deps, fn($x) => preg_match($rx, $x['name']))));
    $ty = fn($code) => "t.ovst_service_time_type_code = '$code'";
    $min = fn($a, $b, $max = SK_MAX_GAP) => "CASE WHEN EXTRACT(EPOCH FROM ($b - $a))/60.0 BETWEEN 0 AND $max THEN EXTRACT(EPOCH FROM ($b - $a))/60.0 END";
    $steps = ['wait_scr' => ['reg', 'scr'], 'wait_dr' => ['scre', 'dr'], 'dr' => ['dr', 'dre'], 'lab' => ['lo', 'lr'],
        'exit' => ['eq', 'ef'], 'cash' => ['cq', 'cf'], 'rx' => ['rxin', 'rxout'], 'd2d' => ['reg', 'dr']];
    // คอลัมน์นาทีของแต่ละขั้น = m_<key> (ไม่ชนชื่อเวลาเช่น dr)
    $max = ['cash' => SK_CASH_MAX];
    $mcols = implode(', ', array_map(fn($k, $ab) => $min("v.{$ab[0]}", "v.{$ab[1]}", $max[$k] ?? SK_MAX_GAP) . " m_$k", array_keys($steps), $steps));
    $stat = [];
    foreach (SK_SLA as [$k, , , $target]) {
        $stat[] = "MIN(m_$k) {$k}_min, percentile_cont(0.5) WITHIN GROUP (ORDER BY m_$k) {$k}_p50, AVG(m_$k) {$k}_avg, MAX(m_$k) {$k}_max,
          COUNT(m_$k) {$k}_n, COUNT(*) FILTER (WHERE m_$k <= $target) {$k}_k";
    }
    $vals = implode(', ', array_map(fn($k) => "('$k', w.m_$k)", array_column(SK_SLA, 0)));
    $tt = "EXTRACT(EPOCH FROM (w.fin - w.reg))/60.0";
    $sql = "
        WITH p AS (
          SELECT CAST(:exits AS text[]) exits, CAST(:cash AS text[]) cash, CAST(:us AS text[]) us,
            CAST(:proc AS text[]) proc, CAST(:er AS text[]) er, CAST(:rm AS text[]) rm, CAST(:sc AS text[]) sc
        ), o AS (
          SELECT o.vn, o.main_dep md, o.vstdate + o.vsttime reg, EXTRACT(HOUR FROM o.vsttime)::int h,
            EXISTS (SELECT 1 FROM oapp a WHERE a.visit_vn = o.vn) ap, COALESCE(o.main_dep, '') = ANY(p.rm) rm
          FROM ovst o CROSS JOIN p
          WHERE o.vstdate BETWEEN :d1 AND :d2 AND (o.an IS NULL OR o.an = '')
            AND COALESCE(o.pt_subtype::text, '0') = '0'
            AND (cardinality(p.sc) = 0 OR o.main_dep = ANY(p.sc))
        ), t AS (
          SELECT t.vn,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND NOT t.depcode = ANY(p.exits)) scr,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-DOCTOR')}) dr,
            (ARRAY_AGG(t.service_end_datetime ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-DOCTOR')}))[1] dre,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-RX-ENTRY')}) rxin,
            MAX(t.service_end_datetime) FILTER (WHERE {$ty('OPD-RX-DISPENSE')}) rxout,
            MAX(t.service_end_datetime) FILTER (WHERE t.ovst_service_time_type_code IN
              ('OPD-SCREEN', 'OPD-DOCTOR', 'OPD-RX-ENTRY', 'OPD-RX-DISPENSE', 'OPD-FINANCE', 'OPD-DENTAL', 'OPD-ER')) fin,
            BOOL_OR({$ty('OPD-FINANCE')}) fi
          FROM ovst_service_time t CROSS JOIN p
          WHERE t.service_date BETWEEN :s1 AND :s2 AND t.vn IN (SELECT vn FROM o)
          GROUP BY t.vn
        ), se AS (
          -- ซักประวัติเสร็จ = OPD-SCREEN (ไม่ใช่จุด Exit) ที่เสร็จหลังสุดก่อนแพทย์เรียก
          SELECT x.vn, MAX(x.service_end_datetime) scre
          FROM ovst_service_time x JOIN t ON t.vn = x.vn CROSS JOIN p
          WHERE x.service_date BETWEEN :s3 AND :s4 AND x.ovst_service_time_type_code = 'OPD-SCREEN'
            AND NOT x.depcode = ANY(p.exits) AND x.service_end_datetime <= t.dr
          GROUP BY x.vn
        ), lb AS (
          SELECT vn, MIN(order_date + order_time) lo,
            CASE WHEN BOOL_AND(confirm_report = 'Y' AND report_date IS NOT NULL AND report_time IS NOT NULL)
              THEN MAX(report_date + report_time) END lr
          FROM lab_head WHERE vn IN (SELECT vn FROM o) GROUP BY vn
        ), q AS (
          SELECT q.vn,
            MIN(q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.exits)) eq, MIN(q.finish_datetime) FILTER (WHERE q.depcode = ANY(p.exits)) ef,
            MIN(q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.cash)) cq, MIN(q.finish_datetime) FILTER (WHERE q.depcode = ANY(p.cash)) cf,
            BOOL_OR(q.depcode = ANY(p.proc)) pq, BOOL_OR(q.depcode = ANY(p.us)) uq
          FROM opd_dep_queue q CROSS JOIN p WHERE q.vn IN (SELECT vn FROM o) GROUP BY q.vn
        ), op AS (
          SELECT DISTINCT d.vn FROM doctor_operation d CROSS JOIN p
          WHERE d.vn IN (SELECT vn FROM o) AND NOT COALESCE(d.depcode, '') = ANY(p.er)
        ), xr AS (
          SELECT DISTINCT vn FROM xray_report WHERE vn IN (SELECT vn FROM o)
        ), v AS (
          SELECT o.*, t.scr, t.dr, t.dre, t.rxin, t.rxout, t.fin, se.scre, lb.lo, lb.lr, q.eq, q.ef, q.cq, q.cf,
            (COALESCE(t.fi, false) OR q.cq IS NOT NULL) paid,
            (op.vn IS NOT NULL OR COALESCE(q.pq, false)) is_proc,
            (lb.vn IS NOT NULL OR xr.vn IS NOT NULL OR COALESCE(q.uq, false)) is_lab
          FROM o LEFT JOIN t ON t.vn = o.vn LEFT JOIN se ON se.vn = o.vn LEFT JOIN lb ON lb.vn = o.vn
            LEFT JOIN q ON q.vn = o.vn LEFT JOIN op ON op.vn = o.vn LEFT JOIN xr ON xr.vn = o.vn
        ), w AS (
          SELECT v.*, $mcols, EXTRACT(EPOCH FROM (v.cf - v.cq))/60.0 > " . SK_CASH_MAX . " cash_late FROM v
        )
        SELECT
          (SELECT json_agg(r) FROM (
            SELECT w.md, w.h, w.ap, COUNT(*) c,
              COUNT(*) FILTER (WHERE w.scr IS NOT NULL) scr, COUNT(*) FILTER (WHERE w.dr IS NOT NULL) seen,
              COUNT(*) FILTER (WHERE w.rxin IS NOT NULL OR w.rxout IS NOT NULL) rx, COUNT(*) FILTER (WHERE w.paid) paid,
              SUM(w.m_d2d) d2d_s, COUNT(w.m_d2d) d2d_n, COUNT(*) FILTER (WHERE w.m_d2d <= " . SK_TARGET_D2D . ") d2d_k,
              SUM(w.m_rx) rx_s, COUNT(w.m_rx) rx_n,
              SUM($tt) FILTER (WHERE $tt BETWEEN 1 AND " . SK_MAX_TOTAL . ") tts,
              COUNT(*) FILTER (WHERE $tt BETWEEN 1 AND " . SK_MAX_TOTAL . ") ttn,
              COUNT(*) FILTER (WHERE $tt BETWEEN 1 AND 120) done
            FROM w GROUP BY w.md, w.h, w.ap) r) rows_json,
          (SELECT json_agg(r) FROM (
            SELECT g.g, COUNT(*) c, COUNT(*) FILTER (WHERE w.cash_late) cash_late, " . implode(', ', $stat) . "
            FROM w CROSS JOIN LATERAL unnest(ARRAY['all']
              || CASE WHEN w.is_proc THEN ARRAY['proc'] ELSE '{}'::text[] END
              || CASE WHEN w.is_lab THEN ARRAY['lab'] ELSE '{}'::text[] END) g(g)
            WHERE NOT w.rm GROUP BY g.g) r) stats_json,
          (SELECT json_agg(r) FROM (
            SELECT s.k, w.md, GROUPING(s.k, w.md) gs, COUNT(DISTINCT w.vn) n, MAX(s.m) mx, percentile_cont(0.5) WITHIN GROUP (ORDER BY s.m) p50
            FROM w CROSS JOIN LATERAL (VALUES $vals) s(k, m)
            WHERE s.m > " . SK_OVER . " AND NOT w.rm
            GROUP BY GROUPING SETS ((s.k, w.md), (s.k), ())) r) over_json";
    $s2 = date('Y-m-d', strtotime("$d2 +1 day"));
    $stmt = $conn->prepare($sql);
    $stmt->execute([':d1' => $d1, ':d2' => $d2, ':s1' => $d1, ':s2' => $s2, ':s3' => $d1, ':s4' => $s2,
        ':exits' => $codes(FLOW_EXIT_RX), ':cash' => $codes(FLOW_CASH_RX), ':us' => $codes('/ultrasound|อัลตร้า/iu'),
        ':proc' => $lit(SK_PROC_DEPS), ':er' => $lit(SK_ER_DEPS), ':rm' => $lit($remote), ':sc' => $lit($scope ?? [])]);
    $r = $stmt->fetch(PDO::FETCH_ASSOC);
    $dec = fn($j) => json_decode($j ?? 'null', true) ?: [];
    return ['rows' => $dec($r['rows_json']), 'stats' => $dec($r['stats_json']), 'over' => $dec($r['over_json'])];
}

/** รวมแถว (แผนก × ชั่วโมง × นัด) ที่ผ่าน filter → ค่าเฉลี่ย/นับ */
function sk_sum(array $rows, ?callable $keep = null): array
{
    $t = array_fill_keys(['c', 'scr', 'seen', 'rx', 'paid', 'd2d_s', 'd2d_n', 'd2d_k', 'rx_s', 'rx_n', 'tts', 'ttn', 'done'], 0.0);
    foreach ($rows as $r) {
        if ($keep && !$keep($r)) {
            continue;
        }
        foreach ($t as $k => $_) {
            $t[$k] += (float) ($r[$k] ?? 0);
        }
    }
    $avg = fn($s, $n) => $n ? (int) round($s / $n) : null;
    $pct = fn($a, $b) => $b ? round($a * 100 / $b, 1) : null;
    return ['count' => (int) $t['c'], 'scr' => (int) $t['scr'], 'seen' => (int) $t['seen'], 'rx' => (int) $t['rx'],
        'paid' => (int) $t['paid'], 'fin' => (int) $t['ttn'], 'total' => $avg($t['tts'], $t['ttn']),
        'done' => $pct($t['done'], $t['ttn']), 'd2d' => $avg($t['d2d_s'], $t['d2d_n']), 'd2d_n' => (int) $t['d2d_n'],
        'd2d_ok' => $pct($t['d2d_k'], $t['d2d_n']), 'rx_avg' => $avg($t['rx_s'], $t['rx_n'])];
}

/** แถวสถิติของกลุ่มหนึ่ง (ไม่แยกแผนก) → ขั้น SLA พร้อม Min/ค่ากลาง/เฉลี่ย/Max */
function sk_steps(?array $s): array
{
    $r = fn($v) => $v === null ? null : (int) round((float) $v);
    $out = [];
    foreach (SK_SLA as [$k, $label, $desc, $target]) {
        $n = (int) ($s["{$k}_n"] ?? 0);
        $out[] = ['key' => $k, 'label' => $label, 'desc' => $desc, 'target' => $target, 'n' => $n,
            'min' => $r($s["{$k}_min"] ?? null), 'p50' => $r($s["{$k}_p50"] ?? null), 'avg' => $r($s["{$k}_avg"] ?? null),
            'max' => $r($s["{$k}_max"] ?? null), 'ok_pct' => $n ? round(($s["{$k}_k"] ?? 0) * 100 / $n, 1) : null]
            + ($k === 'cash' ? ['late' => (int) ($s['cash_late'] ?? 0), 'late_min' => SK_CASH_MAX] : []);
    }
    return $out;
}

$today = date('Y-m-d');
$d2 = min(sk_date('d2', $today), $today);
$d1 = min(sk_date('d1', $d2), $d2);
if ((strtotime($d2) - strtotime($d1)) / 86400 > 92) {
    $d1 = date('Y-m-d', strtotime("$d2 -92 days"));
}
$days = (int) round((strtotime($d2) - strtotime($d1)) / 86400) + 1;
$p2 = date('Y-m-d', strtotime("$d1 -1 day"));
$p1 = date('Y-m-d', strtotime("$p2 -" . ($days - 1) . " days"));

// scope=general|special = เฉพาะ visit ของแท็บนั้น (config/opd.php) · ไม่ส่ง = ทุกแผนก (แท็บเวลารอ)
$scopeDeps = in_array($_GET['scope'] ?? '', ['general', 'special'], true) ? opd_dep_list($_GET['scope']) : null;
$cacheFile = __DIR__ . "/../storage/cache/opd_service_kpi_v5_{$d1}_{$d2}" . ($scopeDeps ? '_' . $_GET['scope'] : '') . ".json";
$ttl = $d2 === $today ? 300 : 3600;
if (!bbh_sql_view() && is_file($cacheFile) && time() - filemtime($cacheFile) < $ttl) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    readfile($cacheFile);
    exit;
}

try {
    $deps = flow_deps($conn);
    // ผู้ป่วยไม่ได้มา รพ. (Telemed, PCU, ส่งยาไปรษณีย์) — ตัดด้วยกฎเดียวกับ 3D Monitor · บ้านบึงไม่ได้ใช้ pt_subtype
    $remote = flow_remote_deps($deps);
    $md = fn($r) => (string) ($r['md'] ?? '');
    // scope ตัดใน SQL แล้ว · แถวรายแผนกยังมี Telemed/PCU (นับจำนวนที่ตัดออก) — สถิติขั้น SLA/รอเกิน 2 ชม. ตัดใน SQL
    $inHosp = fn($rs) => array_values(array_filter($rs, fn($r) => !in_array($md($r), $remote, true)));
    $q = sk_query($conn, $deps, $d1, $d2, $remote, $scopeDeps);
    $rows = $inHosp($q['rows']);
    $remoteN = sk_sum($q['rows'])['count'] - sk_sum($rows)['count'];
    $cur = sk_sum($rows);
    $prev = sk_sum($inHosp(sk_query($conn, $deps, $p1, $p2, $remote, $scopeDeps)['rows']));
    $delta = fn($a, $b) => ($a === null || !$b) ? null : round(($a - $b) * 100 / $b, 1);
    $apptN = sk_sum($rows, fn($r) => !empty($r['ap']))['count'];

    $sla = [];
    $slaN = [];
    foreach (SK_GROUPS as $g => $_) {
        $s = current(array_filter($q['stats'], fn($x) => $x['g'] === $g)) ?: null;
        $sla[$g] = sk_steps($s);
        $slaN[$g] = (int) ($s['c'] ?? 0);
    }

    // รอเกิน 2 ชม.: gs 0 = ขั้น × แผนก, 1 = รวมทั้งขั้น, 3 = จำนวน visit ทั้งหมดที่เกิน (นับครั้งเดียวแม้เกินหลายขั้น)
    $label = array_column(SK_SLA, 1, 0);
    $overRows = [];
    $overSteps = [];
    $overN = 0;
    foreach ($q['over'] as $o) {
        if ($o['gs'] === 3) {
            $overN = (int) $o['n'];
        } elseif ($o['gs'] === 1) {
            $overSteps[] = ['key' => $o['k'], 'label' => $label[$o['k']], 'n' => (int) $o['n'], 'max' => (int) round($o['mx']),
                'p50' => (int) round($o['p50'])];
        } else {
            $overRows[] = ['key' => $o['k'], 'code' => $md($o), 'name' => $deps[$md($o)]['name'] ?? ($md($o) ?: 'ไม่ระบุแผนก'),
                'n' => (int) $o['n'], 'max' => (int) round($o['mx']), 'p50' => (int) round($o['p50'])];
        }
    }
    usort($overSteps, fn($a, $b) => $b['n'] <=> $a['n'] ?: $b['max'] <=> $a['max']);
    usort($overRows, fn($a, $b) => $b['n'] <=> $a['n'] ?: $b['max'] <=> $a['max']);

    // ชั่วโมงลงทะเบียน: walk-in / นัด
    $hours = [];
    for ($h = SK_HOUR_FROM; $h <= SK_HOUR_TO; $h++) {
        $hours[$h] = ['h' => $h, 'walkin' => 0, 'appt' => 0];
    }
    $off = 0;
    foreach ($rows as $r) {
        $h = (int) $r['h'];
        if (!isset($hours[$h])) {
            $off += (int) $r['c'];
            continue;
        }
        $hours[$h][empty($r['ap']) ? 'walkin' : 'appt'] += (int) $r['c'];
    }

    // รายแผนก (main_dep = แผนกส่งคิวแรก)
    $depRows = [];
    foreach (array_unique(array_map($md, $rows)) as $code) {
        $s = sk_sum($rows, fn($r) => $md($r) === $code);
        $depRows[] = ['code' => $code, 'name' => $deps[$code]['name'] ?? ($code ?: 'ไม่ระบุแผนก'), 'count' => $s['count'],
            'seen' => $s['seen'], 'd2d' => $s['d2d'], 'd2d_ok' => $s['d2d_ok'], 'rx' => $s['rx_avg'], 'total' => $s['total']];
    }
    usort($depRows, fn($a, $b) => $b['count'] <=> $a['count']);

    // นัดหมาย: วันที่ผ่านไปแล้วเท่านั้น (นัดวันนี้ยังมาได้อีก แยกแสดง)
    $stmt = $conn->prepare("
        SELECT COUNT(*) FILTER (WHERE a.nextdate < :t1) booked,
          COUNT(*) FILTER (WHERE a.nextdate < :t2 AND EXISTS (SELECT 1 FROM ovst o WHERE o.hn = a.hn AND o.vstdate = a.nextdate)) came,
          COUNT(*) FILTER (WHERE a.nextdate >= :t3) tb,
          COUNT(*) FILTER (WHERE a.nextdate >= :t4 AND EXISTS (SELECT 1 FROM ovst o WHERE o.hn = a.hn AND o.vstdate = a.nextdate)) tc
        FROM oapp a WHERE a.nextdate BETWEEN :d1 AND :d2");
    // PDO pgsql ไม่ให้ใช้ชื่อ parameter ซ้ำ
    $stmt->execute([':t1' => $today, ':t2' => $today, ':t3' => $today, ':t4' => $today, ':d1' => $d1, ':d2' => $d2]);
    $a = array_map('intval', $stmt->fetch(PDO::FETCH_ASSOC));
    $noshowRate = $a['booked'] ? round(($a['booked'] - $a['came']) * 100 / $a['booked'], 1) : null;

    // Alert & Action — เกินเป้ามากสุดขึ้นก่อน (ratio ≥ 1.5 = เร่งด่วน)
    $alerts = [];
    $add = function ($issue, $value, $target, $bad, $ratio, $action) use (&$alerts) {
        $alerts[] = ['issue' => $issue, 'value' => $value, 'target' => $target, 'action' => $action,
            'level' => $bad ? ($ratio >= 1.5 ? 'high' : 'mid') : 'ok', 'ratio' => $bad ? $ratio : 0];
    };
    $action = array_column(SK_SLA, 4, 0);
    foreach ($sla['all'] as $s) {
        if ($s['avg'] !== null) {
            $add($s['label'], "{$s['avg']} นาที", "≤ {$s['target']} นาที", $s['avg'] > $s['target'], $s['avg'] / $s['target'], $action[$s['key']]);
        }
    }
    if ($cur['total'] !== null) {
        $add('เวลารวมต่อราย', "{$cur['total']} นาที", '≤ ' . SK_TARGET_TOTAL . ' นาที', $cur['total'] > SK_TARGET_TOTAL,
            $cur['total'] / SK_TARGET_TOTAL, 'ดูขั้นที่เกินเป้ามากสุดในตาราง SLA');
    }
    if ($cur['done'] !== null) {
        $add('จบบริการภายใน 2 ชม.', "{$cur['done']}%", '≥ ' . SK_TARGET_DONE . '%', $cur['done'] < SK_TARGET_DONE,
            $cur['done'] ? SK_TARGET_DONE / $cur['done'] : 2, 'ลดเวลารอขั้นที่เกินเป้า');
    }
    if ($noshowRate !== null) {
        $add('อัตราผิดนัด', "$noshowRate%", '≤ ' . SK_TARGET_NOSHOW . '%', $noshowRate > SK_TARGET_NOSHOW,
            $noshowRate / SK_TARGET_NOSHOW, 'โทร/SMS เตือนก่อนวันนัด');
    }
    $scrPct = $cur['count'] ? round($cur['scr'] * 100 / $cur['count'], 1) : null;
    if ($scrPct !== null) {
        $add('บันทึกเวลาซักประวัติ', "$scrPct%", '≥ 90%', $scrPct < 90, $scrPct ? 90 / $scrPct : 2,
            'ย้ำจุดซักประวัติกดเวลาใน HOSxP ทุกราย (ตัวเลขเวลารอเชื่อได้มากขึ้น)');
    }
    usort($alerts, fn($x, $y) => $y['ratio'] <=> $x['ratio']);

    $f = fn($label, $v) => ['label' => $label, 'value' => $v, 'pct' => $cur['count'] ? round($v * 100 / $cur['count']) : 0];
    $data = [
        'period' => ['d1' => $d1, 'd2' => $d2, 'days' => $days, 'prev_d1' => $p1, 'prev_d2' => $p2,
            'label' => $d1 === $d2 ? flow_thai_date($d1) : flow_thai_date($d1) . ' – ' . flow_thai_date($d2)],
        'kpi' => [
            // วันนี้ยังไม่จบวัน — จำนวน visit เทียบช่วงก่อนที่ครบวันไม่ได้
            'visits' => $cur['count'], 'visits_delta' => $d2 === $today ? null : $delta($cur['count'], $prev['count']),
            'appt' => $apptN, 'walkin' => $cur['count'] - $apptN, 'remote' => $remoteN,
            'total' => $cur['total'], 'total_delta' => $delta($cur['total'], $prev['total']),
            'd2d' => $cur['d2d'], 'd2d_delta' => $delta($cur['d2d'], $prev['d2d']),
            'done' => $cur['done'], 'done_prev' => $prev['done'], 'fin' => $cur['fin'],
            'noshow' => $noshowRate,
        ],
        // Door-to-Doctor แยกจากขั้น SLA (เป้าเดิม) — หน้าแรกใช้
        'd2d' => ['label' => 'Door-to-Doctor', 'target' => SK_TARGET_D2D, 'avg' => $cur['d2d'], 'n' => $cur['d2d_n'], 'ok_pct' => $cur['d2d_ok']],
        'steps' => $sla['all'],
        'sla' => $sla,
        'groups' => array_map(fn($g, $name) => ['key' => $g, 'name' => $name, 'count' => $slaN[$g]], array_keys(SK_GROUPS), SK_GROUPS),
        'over2' => ['visits' => $overN, 'steps' => $overSteps, 'rows' => array_slice($overRows, 0, 30)],
        'funnel' => [$f('ลงทะเบียน', $cur['count']), $f('ซักประวัติ', $cur['scr']), $f('พบแพทย์', $cur['seen']),
            $f('ห้องยา', $cur['rx']), $f('ส่งชำระเงิน', $cur['paid']), $f('จบบริการ', $cur['fin'])],
        'hours' => array_values($hours),
        'off_hours' => $off,
        'deps' => array_slice($depRows, 0, 20),
        'appt' => ['booked' => $a['booked'], 'came' => $a['came'], 'noshow' => $a['booked'] - $a['came'],
            'today_booked' => $a['tb'], 'today_came' => $a['tc']],
        'alerts' => array_slice($alerts, 0, 10),
        'targets' => ['total' => SK_TARGET_TOTAL, 'done' => SK_TARGET_DONE, 'noshow' => SK_TARGET_NOSHOW, 'd2d' => SK_TARGET_D2D],
        'generated' => date('H:i'),
    ];
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    @file_put_contents($cacheFile, $json, LOCK_EX);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $json;
} catch (PDOException $e) {
    error_log('opd_service_kpi: ' . $e->getMessage());
    flow_json(['error' => 'โหลดข้อมูลไม่สำเร็จ'], 500);
}
