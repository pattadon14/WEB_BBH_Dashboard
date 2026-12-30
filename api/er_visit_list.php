<?php
/*
 * รายชื่อผู้ป่วยเบื้องหลังตัวเลขบนการ์ดสรุป ER (ER_detail.php)
 * GET api/er_visit_list.php?date=YYYY-MM-DD&type=<ชนิด>  หรือ ?d1=&d2=&type=<ชนิด>[&v=<ค่า>] (กราฟสถิติตามช่วงเวลา)
 *
 * ข้อมูลส่วนบุคคล (PDPA): ต้อง login Provider ID · ไม่ cache ลงดิสก์
 * นับเป็นครั้ง (แถว er_regist ของวันนั้น) · เงื่อนไขแต่ละ type ต้องตรงกับ er_today_summary.php
 * (ใช้ ER_LEVEL_SQL / ER_DCH_SQL ชุดเดียวกันใน config/er.php — ถ้าแก้ที่หนึ่ง ให้แก้อีกที่ด้วย)
 * type=check&v=<เรื่อง|all|done> = กระดิ่งแจ้งเตือน (config/er_check.php ชุดเดียวกับ api/er_check.php) · 1 แถว = 1 เรื่องของ visit นั้น
 */

require_once __DIR__ . '/../auth/provider.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');   // รายชื่อผู้ป่วย: ไม่ให้ browser/proxy เก็บสำเนา

if (!provider_is_logged_in()) {
    http_response_code(401);
    echo json_encode(['error' => 'กรุณาเข้าสู่ระบบ Provider ID เพื่อดูรายชื่อผู้ป่วย'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/er.php';
require_once __DIR__ . '/../config/er_check.php';
require_once __DIR__ . '/../config/period.php';
date_default_timezone_set('Asia/Bangkok');

// วันเดียว ?date= (การ์ดสรุปรายวัน) หรือช่วง ?d1=&d2= (กราฟสถิติตามช่วงเวลา ไม่เกิน 400 วัน)
// ปีงบที่ยังไม่จบส่ง d2 เป็นวันสิ้นปีงบ → ตัดที่วันนี้
$date = (string)($_GET['date'] ?? date('Y-m-d'));
$d1 = (string)($_GET['d1'] ?? $date);
$d2 = (string)($_GET['d2'] ?? $date);
$ok = bbh_is_date($d1) && bbh_is_date($d2);
$d2 = $ok ? min($d2, date('Y-m-d')) : $d2;
if (!$ok || $d1 > $d2 || (strtotime($d2) - strtotime($d1)) / 86400 > 400) {
    http_response_code(400);
    echo json_encode(['error' => 'วันที่ไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
    exit;
}

// เงื่อนไขของแต่ละ type บนคอลัมน์ที่คำนวณแล้ว (x.*) — ข้อความคงที่ทั้งหมด ไม่มีค่าจากผู้ใช้
$ems = ER_EMS_CODES;
$FILTERS = [
    'all'           => 'TRUE',
    'ems'           => "x.ovstist IN $ems",
    'refer_in'      => 'x.refer_in',
    'l12'           => 'x.lvl IN (1, 2)',
    'shift_night'   => 'x.h < 8',
    'shift_morning' => 'x.h BETWEEN 8 AND 15',
    'shift_evening' => 'x.h >= 16',
    'home'          => 'x.dch = 1',
    'gone'          => 'x.dch IN (6, 7, 8)',
    'no_dch'        => 'x.dch IS NULL',
    // = total − admit − refer − home − gone − no_dch ใน er_today_summary.php (สังเกตอาการ / เสียชีวิต / รหัสอื่น)
    'other_dch'     => 'x.dch IS NOT NULL AND x.dch NOT IN (1, 2, 3, 6, 7, 8)',
    'admit'         => 'x.dch = 3',
    'refer'         => 'x.dch = 2',
    'adm_ref'       => 'x.dch IN (2, 3)',   // ช่อง Admit / Refer หน้าแรก
    // Door-to-Doctor หน้าแรก: ระดับ 1-5 ที่คัดกรองแล้วและมีเวลาพบแพทย์ = ตัวหารใน api/er_d2d.php
    'd2d'           => 'x.lvl BETWEEN 1 AND 5 AND x.pt IS NOT NULL AND x.sort_at IS NOT NULL AND x.d2d IS NOT NULL',
    'refer_all'     => '(x.dch = 2 OR x.refer_in)',   // = refer_all ใน er_today_summary.php
    // กราฟสถิติตามช่วงเวลา (ER_detail.js) — ชุดเดียวกับ api/er_chart.php, er_triage.php, er_refer.php, er_top10_diagnosis.php
    'non_accident'  => 'x.pt IS DISTINCT FROM 2',
    'ipd_refer'     => 'x.ipd_refer',
    'lvl'           => 'COALESCE(x.lvl, 0) = :v',                                  // 0 = ไม่ระบุระดับ · 6 = Black
    'pt'            => 'x.pt = :v',
    'leave'         => 'COALESCE(x.leave_id, 0) = :v',                             // สถานะผู้ป่วยออกจากห้อง ER · 0 = ยังไม่ลง (= leave ใน er_today_summary.php)
    'pdx'           => 'x.pdx = :v AND COALESCE(x.pt, 0) NOT IN (4, 5)',          // = นิยาม 10 อันดับโรค
    // ช่อง "ตอนนี้" ของการ์ดภาพรวม (ไม่ใช้วันที่ — ผู้ที่อยู่ใน ER ขณะนี้ เงื่อนไขเดียวกับ now ใน api/er_los.php)
    'now_in'        => 'TRUE',
    'now_l12'       => 'x.lvl IN (1, 2)',
    'now_wait'      => 'TRUE',               // กรองต่อใน PHP: ยังไม่มีเวลาพบแพทย์ (d2d = null) แบบเดียวกับ er_los.php
    'now_step'      => 'x.now_step = :v',   // แถบสถานะผู้ป่วยใน ER ตอนนี้ (ER_NOW_STEP)
    'check'         => 'TRUE',               // กระดิ่งแจ้งเตือน: เลือก visit ที่ $scope แล้ว
    'now_over'      => 'x.stay > 120',   // เกณฑ์ สป. อยู่ ER ไม่เกิน 2 ชม. (ผู้ใช้กำหนด 19 ธ.ค. 2569)
];
// ค่าประกอบของ type ที่มี :v (ตรวจรูปแบบก่อน bind)
$V_RULES = ['check' => '/^(all|done|' . implode('|', array_keys(ER_CHECK_RULES)) . ')$/', 'lvl' => '/^[0-6]$/', 'pt' => '/^[1-5]$/', 'leave' => '/^\d{1,2}$/', 'now_step' => '/^(' . implode('|', array_keys(ER_NOW_STEP)) . ')$/', 'pdx' => '/^[A-Z][0-9A-Z.]{1,7}$/'];

$type = (string)($_GET['type'] ?? '');
$v = (string)($_GET['v'] ?? '');
if (!isset($FILTERS[$type]) || (isset($V_RULES[$type]) && !preg_match($V_RULES[$type], $v))) {
    http_response_code(400);
    echo json_encode(['error' => 'ไม่รู้จักรายการที่เลือก'], JSON_UNESCAPED_UNICODE);
    exit;
}

const ER_PT_NAMES = [1 => 'ฉุกเฉิน', 2 => 'อุบัติเหตุ', 3 => 'ตรวจโรคทั่วไป', 4 => 'รับบริการอื่น', 5 => 'ทำแผล (ลงทะเบียน ER)'];

$level = ER_LEVEL_SQL;
$refIn = ER_REFER_IN_SQL;
$dch   = ER_DCH_SQL;
$d2d   = ER_D2D_SQL;
$ipdRef = ER_IPD_REFER_SQL;
$doc   = opd_physician_sql('s') . ' AND ' . opd_ignore_sql('s.depcode');
// ขอบเขตแถว: รายการ "ตอนนี้" = ยังไม่ออกจาก ER (ไม่มี leave_datetime) อยู่แผนก ER และเข้า ER ภายใน 24 ชม. — ชุดเดียวกับ api/er_los.php
$isNow = strncmp($type, 'now_', 4) === 0;
$deps  = ER_DEPCODES;
$step  = $isNow ? ER_NOW_STEP_SQL : 'NULL::text';
$scope = $isNow
    ? "e.vstdate >= CURRENT_DATE - 1
              AND e.enter_er_time BETWEEN LOCALTIMESTAMP - interval '24 hours' AND LOCALTIMESTAMP
              AND e.leave_datetime IS NULL AND o.cur_dep IN $deps"
    : 'e.vstdate BETWEEN :d1 AND :d2';
$picks  = ER_REFER_OUT_PICK . "\n" . ER_REFER_IN_PICK . "\n" . ER_IPD_REFER_PICK;
// refer_dest / refer_src / ipd_dest: ใบเดียวกับที่ api/er_refer.php ใช้นับ (ER_*_PICK) ชื่อย่อด้วย er_hosp_short — ให้คลิกชื่อ รพ. แล้วรายชื่อตรงกับตัวเลข
// หมายเหตุ SQL (คอมเมนต์ไว้นอก SQL — การเชื่อมต่อเป็น WIN874 ส่งอักขระอย่าง → · ไม่ได้):
// ประเภทผู้ป่วย: ชื่อในตาราง er_pt_type ยาวและถูกตัดกลางคำ จึงใช้ชื่อสั้นชุดเดียวกับการ์ด (ER_PT_NAMES)
// refer_from: รพ.ต้นทางจากใบรับส่งต่อ (referin) · ลงวิธีมา 04 แต่ไม่มีใบ referin จะว่าง
// admit_ward / refer_to: ward ที่ Admit (ipt ของ visit) / รพ.ปลายทาง (referout ทุกจุดของ visit รวมในช่องเดียว) — ชุดเดียวกับ opd_visit_list.php
// d2d: door-to-doctor (นาที) = ER_D2D_SQL ใน config/er.php (ชุดเดียวกับ api/er_d2d.php)
//      ไม่ใช้ door_to_doctor_second (ลงแค่ราว 17% ของ visit)

try {
    if ($type === 'check') {
        $flags = er_check_flags($conn, $d1, $d2)['flags'];
        // done = ที่กด "ตรวจแล้ว" ทุกเรื่อง · นอกนั้นเฉพาะที่ยังไม่กด: all = ทุกเรื่องที่รวมในตัวเลขบนกระดิ่ง (ไม่รวมกลุ่มรอยืนยันกับหน้างาน)
        $pick = fn($x) => $v === 'done' ? $x['done'] !== null
            : $x['done'] === null && ($v === 'all' ? ER_CHECK_RULES[$x['key']][0] !== 'ask' : $x['key'] === $v);
        $flags = array_filter(array_map(fn($f) => array_values(array_filter($f, $pick)), $flags));
        $scope = "e.vn = ANY(string_to_array(:vns, ','))";
    }
    $sql = "
        SELECT x.hn, x.name, x.age, x.enter_at, x.lvl, x.pt AS pt_code, x.arrival, x.dch, x.dch_name,
               x.pdx, x.diag_th, x.diag_en, x.d2d, x.admit_ward, x.refer_to, x.refer_from, x.refer_in,
               x.vstdate, x.stay, x.refer_dest, x.refer_reason, x.refer_src, x.ipd_refer, x.ipd_dest, x.ipd_reason, x.ipd_transfer, x.leave_name, x.now_step, x.vn, x.doc_dep
        FROM (
            SELECT
                $level                                          AS lvl,
                $dch                                            AS dch,
                e.er_pt_type                                    AS pt,
                EXTRACT(HOUR FROM e.enter_er_time)              AS h,
                o.hn,
                o.ovstist,
                $refIn                                          AS refer_in,
                TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) AS name,
                v.age_y                                         AS age,
                TO_CHAR(e.enter_er_time, 'HH24:MI')             AS enter_at,
                e.enter_er_time                                 AS sort_at,
                ist.name                                        AS arrival,
                dt.name                                         AS dch_name,
                v.pdx,
                NULLIF(TRIM(i.tname), '')                       AS diag_th,
                i.name                                          AS diag_en,
                $d2d                                            AS d2d,
                (SELECT COALESCE(w.name, i.ward) FROM ipt i LEFT JOIN ward w ON w.ward = i.ward
                  WHERE i.vn = e.vn LIMIT 1)                    AS admit_ward,
                (SELECT STRING_AGG(DISTINCT COALESCE(h.name, r.refer_hospcode), ', ')
                   FROM referout r LEFT JOIN hospcode h ON h.hospcode = r.refer_hospcode
                  WHERE r.vn = e.vn)                            AS refer_to,
                (SELECT STRING_AGG(DISTINCT COALESCE(h.name, ri.refer_hospcode), ', ')
                   FROM referin ri LEFT JOIN hospcode h ON h.hospcode = ri.refer_hospcode
                  WHERE ri.vn = e.vn)                           AS refer_from,
                e.vstdate,
                (EXTRACT(EPOCH FROM (LOCALTIMESTAMP - e.enter_er_time)) / 60)::integer AS stay,
                COALESCE(hro.name, ro.code)                     AS refer_dest,
                rfo.name                                        AS refer_reason,
                COALESCE(hin.name, rin.code)                    AS refer_src,
                $ipdRef                                         AS ipd_refer,
                COALESCE(hq.name, rq.code)                      AS ipd_dest,
                rfq.name                                        AS ipd_reason,
                rq.transfer                                     AS ipd_transfer,
                e.er_leave_status_id                            AS leave_id,
                ls.er_leave_status_name                         AS leave_name,
                $step                                           AS now_step,
                e.vn,
                (SELECT k.department FROM ovst_service_time s JOIN kskdepartment k ON k.depcode = s.depcode
                  WHERE s.vn = e.vn AND s.ovst_service_time_type_code = 'OPD-DOCTOR' AND $doc
                  ORDER BY s.service_begin_datetime LIMIT 1)    AS doc_dep
            FROM er_regist e
            LEFT JOIN ovst o               ON o.vn = e.vn
            LEFT JOIN vn_stat v            ON v.vn = e.vn
            LEFT JOIN patient p            ON p.hn = o.hn
            LEFT JOIN er_emergency_type et ON et.er_emergency_type = e.er_emergency_type
            LEFT JOIN ovstist ist          ON ist.ovstist = o.ovstist
            LEFT JOIN er_dch_type dt       ON dt.er_dch_type = e.er_dch_type
            LEFT JOIN er_leave_status ls   ON ls.er_leave_status_id = e.er_leave_status_id
            LEFT JOIN icd101 i             ON i.code = v.pdx
            $picks
            LEFT JOIN hospcode hro ON hro.hospcode = ro.code
            LEFT JOIN rfrcs rfo    ON rfo.rfrcs = ro.rfrcs
            LEFT JOIN hospcode hin ON hin.hospcode = rin.code
            LEFT JOIN hospcode hq  ON hq.hospcode = rq.code
            LEFT JOIN rfrcs rfq    ON rfq.rfrcs = rq.rfrcs
            WHERE $scope
        ) x
        WHERE {$FILTERS[$type]}
        ORDER BY x.sort_at NULLS LAST, x.hn
    ";
    $st = $conn->prepare($sql);
    $params = $isNow ? [] : ($type === 'check' ? [':vns' => implode(',', array_keys($flags))] : [':d1' => $d1, ':d2' => $d2]);
    if ($type !== 'check' && isset($V_RULES[$type])) {
        $params[':v'] = in_array($type, ['pdx', 'now_step'], true) ? $v : (int)$v;
    }
    $st->execute($params);

    // ผลจำหน่ายที่แสดง = ค่าที่ใช้นับ (Admit / Refer มาจาก ipt / referout ได้แม้ er_dch_type ว่าง)
    $rows = array_map(function ($r) use ($isNow) {
        $dchCode = $r['dch'] === null ? null : (int)$r['dch'];
        $r['dch'] = $dchCode === 3 ? 'Admit'
            : ($dchCode === 2 ? 'Refer ส่งต่อ'
            : ($dchCode === null ? 'ยังไม่ลงผล' : ($r['dch_name'] ?: 'รหัส ' . $dchCode)));
        unset($r['dch_name']);
        $r['leave_name'] = $r['leave_name'] ?? 'ยังไม่ลงสถานะ';
        $r['now_step'] = ER_NOW_STEP[$r['now_step'] ?? ''] ?? null;
        $tgt = ER_D2D_TARGET[(int)$r['lvl']] ?? null;   // เป้าตามระดับ (ไม่มีระดับ/Black = ไม่ตัดสิน)
        $r['d2d_ok'] = $tgt === null || $r['d2d'] === null ? null : (int)$r['d2d'] <= $tgt;
        $r['lvl'] = $r['lvl'] === null ? 'ไม่ระบุ' : ((int)$r['lvl'] === 6 ? 'Black' : 'ระดับ ' . (int)$r['lvl']);
        $r['pt'] = ER_PT_NAMES[(int)$r['pt_code']] ?? 'ไม่ระบุ';
        unset($r['pt_code']);
        $r['age'] = $r['age'] === null ? null : (int)$r['age'];
        // ทิศทางการส่งต่อ (หน้าต่าง Refer รวม): in = รับเข้า · out = ผลจำหน่ายส่งต่อ
        $in = (bool)$r['refer_in'];
        $out = $dchCode === 2;
        $r['ref_dir'] = $in && $out ? 'in+out' : ($in ? 'in' : ($out ? 'out' : null));
        unset($r['refer_in']);
        // Door-to-Doctor นิยามเดียวกับ api/er_d2d.php (ER_D2D_SQL)
        $r['d2d'] = $r['d2d'] === null ? null : (int)$r['d2d'];
        // การส่งต่อ: ชื่อ รพ. แบบสั้นชุดเดียวกับ api/er_refer.php · null = ไม่มีใบ
        foreach (['refer_dest', 'refer_src', 'ipd_dest'] as $k) {
            $r[$k] = er_hosp_short($r[$k]);
        }
        $r['ipd_refer'] = (bool)$r['ipd_refer'];
        $r['ipd_transfer'] = $r['ipd_refer'] ? ($r['ipd_transfer'] ? 'By Transfer' : 'จำหน่ายแบบอื่น') : null;
        $r['stay'] = $isNow && $r['stay'] !== null ? (int)$r['stay'] : null;   // นาทีที่อยู่ใน ER แล้ว (เฉพาะรายการ "ตอนนี้")
        return $r;
    }, $st->fetchAll(PDO::FETCH_ASSOC));
    if ($type === 'now_wait') {
        $rows = array_values(array_filter($rows, fn($r) => $r['d2d'] === null));
    }
    if ($type === 'check') {
        $rows = array_merge(...array_map(fn($r) => array_map(
            fn($f) => $r + ['check' => ER_CHECK_RULES[$f['key']][1], 'check_detail' => $f['detail'], 'check_id' => $f['id'],
                'done_by' => $f['done']['by'] ?? null, 'done_at' => $f['done']['at'] ?? null],
            $flags[$r['vn']]
        ), $rows));
    }
    $rows = array_map(function ($r) { unset($r['vn']); return $r; }, $rows);

    echo json_encode(['d1' => $d1, 'd2' => $d2, 'type' => $type, 'rows' => $rows], JSON_UNESCAPED_UNICODE);

} catch (Exception $e) {
    error_log('er_visit_list: ' . $e->getMessage());   // ไม่ส่งรายละเอียดฐานข้อมูลออกไปหน้าเว็บ
    http_response_code(500);
    echo json_encode(['error' => 'โหลดรายชื่อไม่สำเร็จ'], JSON_UNESCAPED_UNICODE);
}
