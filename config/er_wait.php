<?php

/*
 * นิยามเวลารอคอย ER (แท็บ "ระยะเวลารอคอย & คุณภาพบริการ" ของ ER_detail) — ใช้ร่วมกัน:
 *   api/er_wait.php (ตัวเลข/กราฟ) และ api/er_wait_list.php (รายชื่อ) — ตัวเลขกับรายชื่อจึงตรงกันเสมอ
 * จุดเวลาและเหตุผลของแต่ละนิยามอยู่ใน comment หัวไฟล์ api/er_wait.php
 */

require_once __DIR__ . '/er.php';

// เกณฑ์แกนหลักของ สป. (นาที): เข้า ER ถึงแพทย์ตรวจ 20 · ตรวจถึงตรวจเสร็จ 70 · ตรวจเสร็จถึงออกจาก ER 30 · รวม 120
const ER_WAIT_TARGET = ['door' => 20, 'exam' => 70, 'exit' => 30, 'total' => 120];
// ช่วงที่นับได้ต่อขั้น (นาที) — เกินนี้ = ลืมกด/บันทึกผิด
const ER_WAIT_MAX = ['triage' => 240, 'wait' => 240, 'exam' => 720, 'exit' => 720, 'total' => 1440, 'lab' => 720, 'admit' => 720];

// SQL ต่อ visit (พารามิเตอร์ :d1 :d2 :unit) — คืนนาทีนับจากเข้า ER ของแต่ละจุด ให้ er_wait_steps() คำนวณขั้น
function er_wait_sql(): string
{
    $level = ER_LEVEL_SQL;
    $dch   = ER_DCH_SQL;
    $d2d   = ER_D2D_SQL;
    $alive = ER_NOT_BLACK_SQL;
    $doc   = opd_physician_sql('x') . ' AND ' . opd_ignore_sql('x.depcode');
    $min   = fn(string $a, string $b) => "(EXTRACT(EPOCH FROM ($b - $a)) / 60)";
    return "
        WITH v AS (
            SELECT e.vn, e.vstdate, e.enter_er_time AS t0, e.leave_datetime AS lv,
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
              AND COALESCE(e.er_pt_type, 0) NOT IN (4, 5) AND $alive
        )
        SELECT vn, vstdate, TO_CHAR(DATE_TRUNC(:unit, vstdate), 'YYYY-MM-DD') AS bucket, EXTRACT(HOUR FROM t0)::int AS h,
               lvl, dch, d2d, lo IS NOT NULL AS has_lab, has_xray,
               {$min('t0', 'tri')} AS tri_m,
               {$min('t0', 'lv')} AS lv_m,
               {$min('t0', "CASE WHEN dch = 3 THEN COALESCE(adm, docend) WHEN dch = 2 THEN COALESCE(ref, docend) ELSE docend END")} AS dec_m,
               {$min('lrc', 'lr')} AS lab_m,
               {$min('adm', 'lv')} AS adm_m
        FROM v
    ";
}

// ตัวกรองจาก query string: ระดับ (?lvl=1,2 · ว่าง = ทุกระดับรวมไม่ระบุ) และ Lab/X-ray (?lab=all|yes|no)
function er_wait_params(): array
{
    $lvls = array_values(array_unique(array_filter(
        array_map('intval', explode(',', (string)($_GET['lvl'] ?? ''))),
        fn($v) => $v >= 1 && $v <= 5
    )));
    sort($lvls);
    $lab = $_GET['lab'] ?? 'all';
    return [$lvls, in_array($lab, ['all', 'yes', 'no'], true) ? $lab : 'all'];
}

/*
 * แถวจาก er_wait_sql() → null เมื่อไม่ผ่านตัวกรอง หรือ
 * [lv, has_lab, has_xray, admit, steps => [triage, wait, door, exam, exit, total, lab, admit]] (นาที · null = ไม่นับในขั้นนั้น)
 */
function er_wait_steps(array $r, array $lvls, string $lab): ?array
{
    $lv = $r['lvl'] === null ? 0 : (int)$r['lvl'];
    $hasLab = (bool)$r['has_lab'];
    $hasX = (bool)$r['has_xray'];
    if (($lvls && !in_array($lv, $lvls, true))
        || ($lab === 'yes' && !$hasLab && !$hasX) || ($lab === 'no' && ($hasLab || $hasX))) {
        return null;
    }
    $num = fn($v) => $v === null ? null : round((float)$v);   // นาทีเต็มตั้งแต่ต้นทาง: การ์ด รายชื่อ และ Length of Stay ตัดสินเกินเกณฑ์ตรงกัน
    $in = fn($v, string $k) => $v !== null && $v >= 0 && $v <= ER_WAIT_MAX[$k] ? $v : null;
    $tri = $num($r['tri_m']);
    $doc = $num($r['d2d']);   // ER_D2D_SQL นับ 0-240 อยู่แล้ว
    $dec = $num($r['dec_m']);
    $out = $num($r['lv_m']);
    // แพทย์ทำก่อนเริ่มคัดกรอง → จุดคัดกรอง = เวลาแพทย์ (รอคัดกรอง + รอตรวจ = Door-to-Doctor เสมอ)
    if ($doc !== null && $tri !== null) {
        $tri = min($tri, $doc);
    }
    $admit = (int)$r['dch'] === 3;
    return [
        'lv' => $lv, 'has_lab' => $hasLab, 'has_xray' => $hasX, 'admit' => $admit,
        'steps' => [
            'triage' => $in($tri, 'triage'),
            'wait'   => $tri !== null && $doc !== null ? $in($doc - $tri, 'wait') : null,
            'door'   => $doc,
            'exam'   => $doc !== null && $dec !== null ? $in($dec - $doc, 'exam') : null,
            // ออกก่อนเวลาตัดสินใจไม่เกิน 1 นาที = ออกพร้อมกัน (0) · เกินกว่านั้น = ผิดลำดับ ไม่นับ
            'exit'   => $dec !== null && $out !== null && $dec <= $out + 1 ? $in(max(0, $out - $dec), 'exit') : null,
            'total'  => $in($out, 'total'),
            'lab'    => $in($num($r['lab_m']), 'lab'),
            'admit'  => $admit ? $in($num($r['adm_m']), 'admit') : null,
        ],
    ];
}
