<?php
require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();   // ข้อมูลของหน้าที่ต้อง login (ยอดรวมเท่านั้น ไม่มีข้อมูลรายคน)

/*
 * ระยะเวลารอคอยและคุณภาพบริการ ER (แท็บที่ 2 ของ ER_detail) — รูปแบบแกนหลัก สป. 20 + 70 + 30 = 120 นาที
 * GET ?d1=YYYY-MM-DD&d2=YYYY-MM-DD หรือ ?year=2570 (config/period.php) · &lvl=1,2 (ระดับที่เลือก ว่าง = ทุกระดับรวมไม่ระบุ)
 *     · &lab=all|yes|no (มีสั่ง Lab หรือ X-ray ระหว่างอยู่ ER)
 *
 * ผู้ป่วยที่นับ: er_regist ของช่วงวันที่ (ไม่เกินวันนี้) มีเวลาเข้า ER ไม่นับงานบริการ (er_pt_type 4, 5 ทำแผล/ฉีดยา/ใบรับรองแพทย์)
 *   และไม่นับ Black (er_emergency_type 6) — ชุดเดียวกับ LOS ของแท็บภาพรวม (api/er_los.php)
 * จุดเวลา (นิยามของบ้านบึง ตรวจกับข้อมูลจริง 18 พ.ย.-18 ธ.ค. 2569):
 *   เข้า ER      = er_regist.enter_er_time
 *   เริ่มคัดกรอง = ovst_service_time OPD-ER ที่จุดคัดกรอง ER (011) เริ่มครั้งแรก (ลง 98%, Median 3 นาทีหลังเข้า ER, คัดกรอง ~4 นาที)
 *                  ไม่ใช้ er_regist.triage_datetime: เป็นเวลาบันทึกคัดกรองเสร็จ (ตรงกับ OPD-ER 011 เสร็จ ต่างกัน Median 0.7 นาที)
 *   แพทย์ตรวจ    = เข้า ER + Door-to-Doctor (ER_D2D_SQL ชุดเดียวกับแท็บภาพรวม: แพทย์กดเริ่มตรวจ / สั่ง Lab / X-ray / ยา ที่เร็วสุด)
 *   รอคัดกรอง + รอตรวจ = Door-to-Doctor พอดี: แพทย์ทำก่อนเริ่มคัดกรอง (~19% เช่น ระดับ 1 แพทย์รับทันที) → รอคัดกรอง = ถึงแพทย์, รอตรวจ = 0
 *   ตรวจเสร็จ    = เวลาที่แพทย์ตัดสินใจจำหน่าย (ER_DCH_SQL): Admit = ลงทะเบียน Admit (ipt.regdate + regtime)
 *                  · Refer = ใบส่งต่อใบแรกที่ไม่ยกเลิก (referout.refer_date + refer_time)
 *                  · อื่น ๆ หรือไม่มีเวลาข้างต้น = แพทย์บันทึกตรวจครั้งสุดท้ายเสร็จ (ovst_service_time OPD-DOCTOR ของแพทย์ service_end ล่าสุด)
 *                  er_regist.disposition_decision_datetime ใช้ไม่ได้: ตรงกับเวลาออกจาก ER (±1 นาที) 99%
 *   ออกจาก ER    = er_regist.leave_datetime (ลง 87%)
 *   รอผล Lab     = นิยามเดียวกับ OPD: ห้อง Lab รับสิ่งส่งตรวจใบแรก → รายงานผลใบสุดท้าย (ยืนยันผลครบทุกใบ confirm_report = Y)
 *                  ของใบที่สั่งระหว่างอยู่ ER (6 ชม. แรก) · สั่งถึงห้อง Lab รับ Median 5 นาที ไม่รวมในขั้นนี้
 *   รอ X-ray     = ไม่มีข้อมูล: xray_report ไม่ลงเวลาถ่ายภาพ (examined) และเวลารายงานผล (ลงแค่ 1 ราย/เดือน) มีแค่เวลารับใบสั่ง
 *   Admit → ออกจาก ER = ลงทะเบียน Admit → ออกจาก ER (Median 14 นาที) — ไม่ใช่ "สั่ง Admit → เข้าหอผู้ป่วย" ของ สป. (ไม่มีเวลาเข้าหอในระบบ)
 * แต่ละขั้นนับเฉพาะรายที่มีเวลาครบทั้งสองจุดและอยู่ในช่วงที่สมเหตุผล (ติดลบ = บันทึกย้อน/ผิดลำดับ ไม่นับ)
 * เป้าหมาย = เกณฑ์ สป. (ER_WAIT_TARGET) · ได้ตามเป้า = เวลา ≤ เป้า ต่อรายที่มีเวลาขั้นนั้น
 */

header('Content-Type: application/json; charset=utf-8');

require_once '../config/period.php';
require_once '../config/cache.php';
require_once '../config/er.php';

// เกณฑ์แกนหลักของ สป. (นาที): เข้า ER ถึงแพทย์ตรวจ 20 · ตรวจถึงตรวจเสร็จ 70 · ตรวจเสร็จถึงออกจาก ER 30 · รวม 120
const ER_WAIT_TARGET = ['door' => 20, 'exam' => 70, 'exit' => 30, 'total' => 120];
// ช่วงที่นับได้ต่อขั้น (นาที) — เกินนี้ = ลืมกด/บันทึกผิด
const ER_WAIT_MAX = ['triage' => 240, 'wait' => 240, 'exam' => 720, 'exit' => 720, 'total' => 1440, 'lab' => 720, 'admit' => 720];

try {
    $p = bbh_period();
    $end = min($p['end'], date('Y-m-d'));

    $lvls = array_values(array_unique(array_filter(
        array_map('intval', explode(',', (string)($_GET['lvl'] ?? ''))),
        fn($v) => $v >= 1 && $v <= 5
    )));
    sort($lvls);
    $lab = in_array($_GET['lab'] ?? 'all', ['all', 'yes', 'no'], true) ? ($_GET['lab'] ?? 'all') : 'all';

    api_cache('er_wait_v3_' . $p['key'] . '_' . implode('', $lvls) . '_' . $lab, 5 * 60);
    require_once '../config/database.php';

    $level = ER_LEVEL_SQL;
    $dch   = ER_DCH_SQL;
    $d2d   = ER_D2D_SQL;
    $doc   = opd_physician_sql('x') . ' AND ' . opd_ignore_sql('x.depcode');
    $min   = fn(string $a, string $b) => "(EXTRACT(EPOCH FROM ($b - $a)) / 60)";

    // ต่อ visit: เวลาแต่ละจุด (นาทีนับจากเข้า ER) แล้วรวมใน PHP ตามตัวกรอง
    $sql = "
        WITH v AS (
            SELECT e.vstdate, e.enter_er_time AS t0, e.leave_datetime AS lv,
                   (SELECT MIN(x.service_begin_datetime) FROM ovst_service_time x
                     WHERE x.vn = e.vn AND x.ovst_service_time_type_code = 'OPD-ER' AND x.depcode = '011'
                       AND x.service_begin_datetime >= e.enter_er_time) AS tri,
                   $level AS lvl, $dch AS dch, $d2d AS d2d,
                   (SELECT MIN(i.regdate::date + i.regtime) FROM ipt i WHERE i.vn = e.vn AND i.regtime IS NOT NULL) AS adm,
                   (SELECT MIN(r.refer_date::date + r.refer_time) FROM referout r
                     WHERE r.vn = e.vn AND COALESCE(r.cancel_status, '') <> 'Y') AS ref,
                   (SELECT MAX(x.service_end_datetime) FROM ovst_service_time x
                     WHERE x.vn = e.vn AND x.ovst_service_time_type_code = 'OPD-DOCTOR' AND $doc
                       AND x.service_begin_datetime >= e.enter_er_time) AS docend,
                   l.lo, l.lrc, l.lr,
                   EXISTS (SELECT 1 FROM xray_report xr WHERE xr.vn = e.vn
                            AND (xr.request_date::date + xr.request_time) BETWEEN e.enter_er_time AND e.enter_er_time + interval '6 hours') AS has_xray
            FROM er_regist e
            LEFT JOIN er_emergency_type et ON et.er_emergency_type = e.er_emergency_type
            LEFT JOIN LATERAL (
                SELECT MIN(x.order_date::date + x.order_time) AS lo, MIN(x.receive_date::date + x.receive_time) AS lrc,
                       CASE WHEN BOOL_AND(x.confirm_report = 'Y') THEN MAX(x.report_date::date + x.report_time) END AS lr
                FROM lab_head x WHERE x.vn = e.vn
                 AND (x.order_date::date + x.order_time) BETWEEN e.enter_er_time AND e.enter_er_time + interval '6 hours'
            ) l ON TRUE
            WHERE e.vstdate BETWEEN :d1 AND :d2 AND e.enter_er_time IS NOT NULL
              AND COALESCE(e.er_pt_type, 0) NOT IN (4, 5) AND COALESCE(e.er_emergency_type, 0) <> 6
        )
        SELECT TO_CHAR(DATE_TRUNC(:unit, vstdate), 'YYYY-MM-DD') AS bucket, EXTRACT(HOUR FROM t0)::int AS h,
               lvl, dch, d2d, lo IS NOT NULL AS has_lab, has_xray,
               {$min('t0', 'tri')} AS tri_m,
               {$min('t0', 'lv')} AS lv_m,
               {$min('t0', "CASE WHEN dch = 3 THEN COALESCE(adm, docend) WHEN dch = 2 THEN COALESCE(ref, docend) ELSE docend END")} AS dec_m,
               {$min('lrc', 'lr')} AS lab_m,
               {$min('adm', 'lv')} AS adm_m
        FROM v
    ";
    $st = $conn->prepare($sql);
    $st->execute([':d1' => $p['start'], ':d2' => $end, ':unit' => $p['unit']]);

    $ok = fn($v, int $max) => $v !== null && $v >= 0 && $v <= $max;
    $S = ['triage' => [], 'wait' => [], 'door' => [], 'exam' => [], 'exit' => [], 'total' => [], 'lab' => [], 'admit' => []];
    $n = 0;
    $admitN = 0;
    $admitLos = [];
    $byLvl = [];
    $byHour = array_fill(0, 24, ['n' => 0, 'wait' => []]);
    $byBucket = [];
    $labSeen = 0;
    $xraySeen = 0;
    $lvlTimed = 0;
    $lvlWithin = 0;

    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $lv = $r['lvl'] === null ? 0 : (int)$r['lvl'];
        if ($lvls && !in_array($lv, $lvls, true)) {
            continue;
        }
        $hasLab = (bool)$r['has_lab'];
        $hasX = (bool)$r['has_xray'];
        if (($lab === 'yes' && !$hasLab && !$hasX) || ($lab === 'no' && ($hasLab || $hasX))) {
            continue;
        }
        $n++;
        $labSeen += $hasLab ? 1 : 0;
        $xraySeen += $hasX ? 1 : 0;

        $tri = $r['tri_m'] === null ? null : (float)$r['tri_m'];
        $doc = $r['d2d'] === null ? null : (float)$r['d2d'];
        $dec = $r['dec_m'] === null ? null : (float)$r['dec_m'];
        $out = $r['lv_m'] === null ? null : (float)$r['lv_m'];
        // แพทย์ทำก่อนเริ่มคัดกรอง → จุดคัดกรอง = เวลาแพทย์ (รอคัดกรอง + รอตรวจ = Door-to-Doctor เสมอ)
        if ($doc !== null) {
            $tri = $tri === null ? null : min($tri, $doc);
        }
        $wait = $tri !== null && $doc !== null ? $doc - $tri : null;

        $ok($tri, ER_WAIT_MAX['triage']) && $S['triage'][] = $tri;
        $ok($wait, ER_WAIT_MAX['wait']) && $S['wait'][] = $wait;
        $doc !== null && $S['door'][] = $doc;   // ER_D2D_SQL นับ 0-240 อยู่แล้ว
        // เป้าพบแพทย์ตามระดับของ รพ. (ER_D2D_TARGET ชุดเดียวกับแท็บภาพรวม) — แสดงคู่กับเกณฑ์ สป. 20 นาที
        if ($doc !== null && isset(ER_D2D_TARGET[$lv])) {
            $lvlTimed++;
            $lvlWithin += $doc <= ER_D2D_TARGET[$lv] ? 1 : 0;
        }
        $doc !== null && $dec !== null && $ok($dec - $doc, ER_WAIT_MAX['exam']) && $S['exam'][] = $dec - $doc;
        $dec !== null && $out !== null && $dec <= $out + 1 && $ok(max(0, $out - $dec), ER_WAIT_MAX['exit']) && $S['exit'][] = max(0, $out - $dec);
        $ok($out, ER_WAIT_MAX['total']) && $S['total'][] = $out;
        $r['lab_m'] !== null && $ok((float)$r['lab_m'], ER_WAIT_MAX['lab']) && $S['lab'][] = (float)$r['lab_m'];

        $isAdmit = (int)$r['dch'] === 3;
        if ($isAdmit) {
            $admitN++;
            $ok($out, ER_WAIT_MAX['total']) && $admitLos[] = $out;
            $r['adm_m'] !== null && $ok((float)$r['adm_m'], ER_WAIT_MAX['admit']) && $S['admit'][] = (float)$r['adm_m'];
        }

        // กราฟ: รอตรวจตามระดับ · ผู้ป่วยตามชั่วโมงที่มาถึง · แนวโน้มตามช่วงเวลา
        $L = &$byLvl[$lv];
        $L['n'] = ($L['n'] ?? 0) + 1;
        $L['labx'] = ($L['labx'] ?? 0) + ($hasLab || $hasX ? 1 : 0);
        $L['admit'] = ($L['admit'] ?? 0) + ($isAdmit ? 1 : 0);
        $ok($wait, ER_WAIT_MAX['wait']) && $L['wait'][] = $wait;
        $doc !== null && $L['door'][] = $doc;
        unset($L);

        $h = (int)$r['h'];
        $byHour[$h]['n']++;
        $ok($wait, ER_WAIT_MAX['wait']) && $byHour[$h]['wait'][] = $wait;

        $B = &$byBucket[$r['bucket']];
        $B['n'] = ($B['n'] ?? 0) + 1;
        $ok($tri, ER_WAIT_MAX['triage']) && $B['triage'][] = $tri;
        $ok($wait, ER_WAIT_MAX['wait']) && $B['wait'][] = $wait;
        unset($B);
    }

    $avg = fn(array $a) => $a ? round(array_sum($a) / count($a), 1) : null;
    $med = function (array $a) {
        if (!$a) {
            return null;
        }
        sort($a);
        $c = count($a);
        return round($c % 2 ? $a[intdiv($c, 2)] : ($a[$c / 2 - 1] + $a[$c / 2]) / 2, 1);
    };
    $step = function (string $k) use ($S, $avg, $med, $n) {
        $a = $S[$k];
        $t = ER_WAIT_TARGET[$k] ?? null;
        return [
            'n' => count($a), 'avg' => $avg($a), 'median' => $med($a),
            'share' => $n ? round(count($a) * 100 / $n, 1) : 0,
            'target' => $t,
            'within' => $t === null ? null : count(array_filter($a, fn($v) => $v <= $t)),
        ];
    };

    $peak = null;
    foreach ($byHour as $h => $x) {
        if ($x['n'] && ($peak === null || $x['n'] > $byHour[$peak]['n'])) {
            $peak = $h;
        }
    }

    $levels = [];
    foreach ([1, 2, 3, 4, 5, 0] as $lv) {
        $x = $byLvl[$lv] ?? null;
        if (!$x) {
            continue;
        }
        $levels[] = [
            'level' => $lv, 'n' => $x['n'], 'wait' => $avg($x['wait'] ?? []), 'wait_n' => count($x['wait'] ?? []),
            'door' => $avg($x['door'] ?? []), 'labx_pct' => round($x['labx'] * 100 / $x['n'], 1),
            'admit_pct' => round($x['admit'] * 100 / $x['n'], 1),
        ];
    }

    $trend = [];
    foreach (bbh_period_buckets(['start' => $p['start'], 'end' => $end, 'unit' => $p['unit']]) as $bucket => $label) {
        $x = $byBucket[$bucket] ?? [];
        $trend[] = ['label' => $label, 'n' => $x['n'] ?? 0, 'triage' => $avg($x['triage'] ?? []), 'wait' => $avg($x['wait'] ?? [])];
    }

    $admitWithin = count(array_filter($admitLos, fn($v) => $v <= ER_WAIT_TARGET['total']));
    echo json_encode([
        'start' => $p['start'], 'end' => $end, 'unit' => $p['unit'], 'lvl' => $lvls, 'lab' => $lab,
        'n' => $n, 'lab_n' => $labSeen, 'xray_n' => $xraySeen,
        'door_lvl' => ['timed' => $lvlTimed, 'within' => $lvlWithin, 'targets' => ER_D2D_TARGET],
        'steps' => [
            'door' => $step('door'), 'exam' => $step('exam'), 'exit' => $step('exit'), 'total' => $step('total'),
            'triage' => $step('triage'), 'wait' => $step('wait'), 'lab' => $step('lab'), 'admit' => $step('admit'),
        ],
        'admit' => [
            'n' => $admitN, 'pct' => $n ? round($admitN * 100 / $n, 1) : 0,
            'los_avg' => $avg($admitLos), 'los_n' => count($admitLos),
            'within' => $admitWithin, 'within_pct' => $admitLos ? round($admitWithin * 100 / count($admitLos), 1) : null,
        ],
        'peak' => $peak === null ? null : ['hour' => $peak, 'n' => $byHour[$peak]['n']],
        'levels' => $levels,
        'hours' => array_map(fn($x, $h) => ['hour' => $h, 'n' => $x['n'], 'wait' => $avg($x['wait'])], $byHour, array_keys($byHour)),
        'trend' => $trend,
    ], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    api_fail($e, 'er_wait');
}
