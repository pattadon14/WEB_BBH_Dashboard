<?php
/*
 * รายชื่อผู้ป่วยเบื้องหลังตัวเลขในแท็บตรวจโรคทั่วไป/คลินิกพิเศษ (opd_detail.php)
 * GET api/opd_visit_list.php?date=YYYY-MM-DD&type=<ชนิด>[&key=<ค่า>][&scope=general|special]
 *
 * ข้อมูลส่วนบุคคล (PDPA): ต้อง login Provider ID · ไม่ cache ลงดิสก์
 * เงื่อนไขแต่ละ type ต้องตรงกับที่ใช้นับใน opd_visit_today.php (ถ้าแก้ที่หนึ่ง ให้แก้อีกที่ด้วย)
 * kind: visit (1 แถว/visit) | appt (นัดทั้งหมด/มา/ยังไม่มา) | moved (เลื่อนออกจากวันนั้น) | cancel (ยกเลิก)
 * type=check&key=<เรื่อง|all>&d1=&d2= = กระดิ่งแจ้งเตือน (config/opd_check.php ชุดเดียวกับ api/opd_check.php) · 1 แถว = 1 เรื่องของ visit นั้น
 * admit_ward = ward ของ ipt (ผ่าน ovst.an) · refer_to = รพ.ปลายทางจาก referout.refer_hospcode
 *   (บาง visit มี referout มากกว่า 1 แถว ราว 21 visit / 90 วัน → รวมชื่อในช่องเดียว ไม่เพิ่มแถว)
 */

require_once __DIR__ . '/../auth/provider.php';

header('Content-Type: application/json; charset=utf-8');

if (!provider_is_logged_in()) {
    http_response_code(401);
    echo json_encode(['error' => 'กรุณาเข้าสู่ระบบ Provider ID เพื่อดูรายชื่อผู้ป่วย'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/opd.php';
require_once __DIR__ . '/../config/period.php';
require_once __DIR__ . '/../config/opd_check.php';
require_once __DIR__ . '/../config/check_bell.php';
// ?scope=general (ตรวจโรคทั่วไป) | special (คลินิกพิเศษ) | all (OPD ทั้งหมด — ส่วนปีงบประมาณ)
$scope = ($_GET['scope'] ?? '') === 'all' ? 'all' : opd_scope();

$type = $_GET['type'] ?? '';
$key  = trim((string)($_GET['key'] ?? ''));

// ช่วงวันที่ (?d1=&d2=) ใช้กับส่วนช่วงเวลา: แท่งรายวัน/รายเดือน (all), 10 อันดับโรค (pdx) — ไม่เกิน 400 วัน
// กลุ่มอายุไม่มีรายชื่อ (ทั้งปีของวัยทำงาน ~150,000 ครั้ง หนักเกินเซิร์ฟเวอร์)
$isRange = isset($_GET['d1']) || isset($_GET['d2']);
// รายชื่อช่วงยาวจำกัดจำนวนแถว: ทั้งปีของกลุ่มใหญ่ (เช่น วัยทำงาน ~150,000 ครั้ง) เกินหน่วยความจำ PHP และหนักเกินเบราว์เซอร์
const OPD_LIST_MAX = 35000;
if ($isRange) {
    $d1 = (string)($_GET['d1'] ?? '');
    $d2 = (string)($_GET['d2'] ?? '');
    if (!bbh_is_date($d1) || !bbh_is_date($d2) || $d2 < $d1 || (strtotime($d2) - strtotime($d1)) / 86400 > 400
        || !in_array($type, ['all', 'pdx', 'check'], true)) {
        http_response_code(400);
        echo json_encode(['error' => 'ช่วงวันที่ไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $date = $d1;
} else {
    $date = $_GET['date'] ?? date('Y-m-d');
    if (!bbh_is_date($date)) {
        http_response_code(400);
        echo json_encode(['error' => 'วันที่ไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

$EXIT_DEPS = opd_past_exam_sql();   // ชุดเดียวกับการ์ดสถานะ (config/opd.php)
$IN_SERVICE = "(o.an IS NULL AND o.cur_dep IS DISTINCT FROM '999' AND o.main_dep NOT IN (" . OPD_REMOTE_DEPS_SQL . "))";
$WAIT_TRIAGE = "$IN_SERVICE AND st.doctor_at IS NULL AND st.screen_at IS NULL";
$WAIT_EXAM = "$IN_SERVICE AND st.doctor_at IS NULL AND st.screen_at IS NOT NULL AND o.cur_dep NOT IN ($EXIT_DEPS)";
// นัดที่มาแล้วผ่าน visit ชุด OPD ของวันนั้น (นิยามเดียวกับ opd_appt_came_sql ใน config/opd.php)
$APPT_CAME = "oa.visit_vn IN (SELECT o2.vn FROM ovst o2 WHERE o2.vstdate = :d AND o2.main_dep IN (" . opd_dep_sql($scope) . ")) AND " . opd_appt_clinic_sql();
$APPT_MISS = opd_appt_miss_sql(':d', $scope);

// เงื่อนไขเพิ่มของแต่ละ type (ข้อความคงที่ทั้งหมด ค่าจากผู้ใช้ผ่าน :key เท่านั้น)
$VISIT_FILTERS = [
    'all'         => 'TRUE',
    'new'         => 'p.firstday = o.vstdate',
    'old'         => 'p.firstday IS DISTINCT FROM o.vstdate',
    'walkin'      => 'NOT ' . opd_appt_came_sql(),
    'night'       => "(o.vsttime > '20:00:00' OR o.vsttime < '08:00:00')",
    'morning'     => "(o.vsttime >= '08:00:00' AND o.vsttime < '16:00:00')",
    'evening'     => "(o.vsttime >= '16:00:00' AND o.vsttime <= '20:00:00')",
    'wait_triage' => $WAIT_TRIAGE,
    'wait_exam'   => $WAIT_EXAM,
    'finish'      => 'st.doctor_at IS NOT NULL',
    'no_doctor'   => "st.doctor_at IS NULL AND NOT COALESCE(($WAIT_TRIAGE) OR ($WAIT_EXAM), FALSE)",
    'not_seen'    => 'st.doctor_at IS NULL',   // วันที่ผ่านมาแล้ว: การ์ด "ไม่มีบันทึกพบแพทย์" = ยอดรวม − ตรวจเสร็จ
    'admit'       => "COALESCE(o.an, '') <> ''",
    'refer'       => 'EXISTS (SELECT 1 FROM referout r WHERE r.vn = o.vn)',
    'dept'        => 'COALESCE(k.department, o.main_dep) = :key',
    'walkin_dept' => 'NOT ' . opd_appt_came_sql() . ' AND COALESCE(k.department, o.main_dep) = :key',   // การ์ด 2 แยกประเภทคลินิก (เฉพาะ Walk-in)
    'payer'       => "pt.hipdata_code = ANY(string_to_array(:key, ','))",
    'nation'      => "COALESCE(n.name, 'ไม่ระบุ') = :key",
    // แท่งกราฟรายชั่วโมง / จุดตรวจ (api/opd_general_today.php): มาลงทะเบียน = ชั่วโมงของ vsttime,
    // พบแพทย์ = ชั่วโมงของบันทึกพบแพทย์ครั้งแรกที่อยู่ในวันเดียวกัน, จุดตรวจ = แผนกของบันทึกพบแพทย์ครั้งแรก
    'hour_in'     => 'EXTRACT(HOUR FROM o.vsttime)::int = CAST(:key AS int)',
    'hour_seen'   => 'st.opd_doctor_at::date = o.vstdate AND EXTRACT(HOUR FROM st.opd_doctor_at)::int = CAST(:key AS int)',
    'room'        => "(SELECT COALESCE(k2.department, t.depcode) FROM ovst_service_time t
                         LEFT JOIN kskdepartment k2 ON k2.depcode = t.depcode
                        WHERE t.vn = o.vn AND t.ovst_service_time_type_code = 'OPD-DOCTOR' AND " . opd_ignore_sql('t.depcode') . "
                          AND " . opd_physician_sql('t') . " AND t.depcode NOT IN ('" . implode("','", OPD_ER_DEPS) . "')
                        ORDER BY t.service_begin_datetime LIMIT 1) = :key",
    // ส่วนช่วงเวลา: การวินิจฉัยหลัก (นิยามเดียวกับ api/opd_top10_disease.php)
    'check'       => "o.vn = ANY(string_to_array(:key, ','))",
    'pdx'         => 'EXISTS (SELECT 1 FROM vn_stat vs WHERE vs.vn = o.vn AND vs.pdx = :key)',
] + opd_visit_conditions();
$APPT_FILTERS = [
    'appt'      => "(($APPT_CAME) OR ($APPT_MISS))",
    'appt_came' => $APPT_CAME,
    'appt_miss' => $APPT_MISS,
];
// นัดที่ถูกเลื่อน/ยกเลิกออกจากวันนั้น (ไม่อยู่ในยอดนัดทั้งหมด) — รายการละ 1 นัด
$CHANGE_TYPES = ['appt_moved', 'appt_cancel'];

$needsKey = in_array($type, ['dept', 'walkin_dept', 'payer', 'nation', 'hour_in', 'hour_seen', 'room', 'pdx', 'check'], true);
if ((!isset($VISIT_FILTERS[$type]) && !isset($APPT_FILTERS[$type]) && !in_array($type, $CHANGE_TYPES, true))
    || ($needsKey && $key === '')) {
    http_response_code(400);
    echo json_encode(['error' => 'ไม่รู้จักรายการที่เลือก'], JSON_UNESCAPED_UNICODE);
    exit;
}
if (($type === 'payer' && !preg_match('/^[A-Z]{2,4}(,[A-Z]{2,4})*$/', $key))
    || (str_starts_with($type, 'hour_') && !preg_match('/^\d{1,2}$/', $key))
    || ($type === 'check' && (!$isRange || ($key !== 'all' && !isset(OPD_CHECK_RULES[$key]))))
    || ($type === 'pdx' && !preg_match('/^[A-Z][0-9A-Z.]{1,7}$/', $key))) {
    http_response_code(400);
    echo json_encode(['error' => 'ค่าที่เลือกไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
    exit;
}

$params = $isRange ? [':d1' => $d1, ':d2' => $d2] : [':d' => $date];
$visitDate = $isRange ? 'o.vstdate BETWEEN CAST(:d1 AS date) AND CAST(:d2 AS date) AND o.vstdate <= CURRENT_DATE' : 'o.vstdate = :d';
if ($needsKey) $params[':key'] = $key;

// นัดหมาย: กรองคลินิก (key = ชื่อคลินิกในกราฟนัดหมายรายคลินิก) และช่วงเวลานัด 30 นาที (slot = "HH:MM" | "ไม่ระบุ")
$apptClinic = '';
$apptSlot = '';
if (isset($APPT_FILTERS[$type])) {
    if ($key !== '') {
        $apptClinic = " AND COALESCE(cl.name, oa.clinic, 'ไม่ระบุคลินิก') = :key";
        $params[':key'] = $key;
    }
    $slot = (string)($_GET['slot'] ?? '');
    if ($slot !== '') {
        if (!preg_match('/^(\d{2}:\d{2}|ไม่ระบุ)$/u', $slot)) {
            http_response_code(400);
            echo json_encode(['error' => 'ช่วงเวลานัดไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        // ปัดเวลานัดแรกลงเป็นช่วง 30 นาที เหมือน appt_times ใน api/opd_visit_today.php
        $apptSlot = "WHERE COALESCE(TO_CHAR(sort_time - (EXTRACT(MINUTE FROM sort_time)::int % 30) * INTERVAL '1 minute', 'HH24:MI'), 'ไม่ระบุ') = :slot";
        $params[':slot'] = $slot;
    }
}

// มีนัดครั้งต่อไป: นัดที่ออกจาก visit นี้ (เงื่อนไขเดียวกับ next_appt ใน config/opd.php) — นัดแรก + จำนวนนัดทั้งหมด
$nextCols = $nextJoin = '';
if ($type === 'next_appt') {
    $nextCols = ",
                TO_CHAR(nx.nextdate, 'YYYY-MM-DD') AS next_date,
                TO_CHAR(nx.nexttime, 'HH24:MI')    AS next_time,
                nx.clinic                          AS next_clinic,
                nx.app_cause                       AS next_cause,
                nx.note                            AS next_note,
                nx.n                               AS next_n";
    $nextJoin = "
            LEFT JOIN LATERAL (
                SELECT oa_n.nextdate, oa_n.nexttime, COALESCE(cl.name, oa_n.clinic) AS clinic,
                       NULLIF(TRIM(oa_n.app_cause), '') AS app_cause, NULLIF(TRIM(oa_n.note), '') AS note,
                       COUNT(*) OVER () AS n
                FROM oapp oa_n LEFT JOIN clinic cl ON cl.clinic = oa_n.clinic
                WHERE oa_n.vn = o.vn AND oa_n.nextdate > o.vstdate AND oa_n.oapp_status_id IS DISTINCT FROM 4
                ORDER BY oa_n.nextdate, oa_n.nexttime
                LIMIT 1
            ) nx ON TRUE";
}
// Refer: การวินิจฉัยของใบส่งต่อ (referout.pdx มีครบทุกใบ ต่างจาก pdx ของ visit ราว 28%) — หลายใบรวมในช่องเดียว
if ($type === 'refer') {
    $nextCols = ",
                (SELECT STRING_AGG(DISTINCT TRIM(r.pdx || ' ' || COALESCE(NULLIF(TRIM(i.name), ''), r.pre_diagnosis, '')), ', ')
                   FROM referout r LEFT JOIN icd101 i ON i.code = r.pdx
                  WHERE r.vn = o.vn AND COALESCE(r.pdx, '') <> '')   AS refer_dx";
}
// รอผล Lab (เงื่อนไขเดียวกับ lab_result ใน config/opd.php) — แพทย์ผู้สั่ง/เวลาสั่ง/ชื่อฟอร์ม ของใบสั่งที่ยังไม่รายงานผล,
// รอมาแล้ว (วันนี้ นับจากเวลาสั่งใบแรกที่ยังรอ), ใบสั่งที่รายงานแล้ว / ใบสั่งทั้งหมดของวันนั้น
// HOSxP ลงผลทั้งใบพร้อมกันตอนรายงาน (ใบที่ยังไม่รายงานไม่มีผลรายการใดเลย ตรวจ 10-12 ธ.ค. 2569) จึงนับเป็นใบสั่ง ไม่ใช่รายการ
if ($type === 'lab_result') {
    $nextCols = ",
                lb.lab_doctor, TO_CHAR(lb.first_order, 'HH24:MI') AS lab_order_at,
                CASE WHEN o.vstdate = CURRENT_DATE
                     THEN (EXTRACT(EPOCH FROM LOCALTIMESTAMP - (o.vstdate + lb.first_order)) / 60)::int END AS lab_wait,
                lb.lab_forms, lb.heads_done, lb.heads";
    $nextJoin = "
            LEFT JOIN LATERAL (
                SELECT STRING_AGG(DISTINCT COALESCE(dl.name, h.doctor_code), ', ') FILTER (WHERE h.confirm_report IS DISTINCT FROM 'Y') AS lab_doctor,
                       STRING_AGG(DISTINCT h.form_name, ', ') FILTER (WHERE h.confirm_report IS DISTINCT FROM 'Y') AS lab_forms,
                       MIN(h.order_time) FILTER (WHERE h.confirm_report IS DISTINCT FROM 'Y') AS first_order,
                       COUNT(*) FILTER (WHERE h.confirm_report = 'Y')::int AS heads_done, COUNT(*)::int AS heads
                FROM lab_head h
                LEFT JOIN doctor dl ON dl.code = h.doctor_code
                WHERE h.vn = o.vn AND h.order_date = o.vstdate AND COALESCE(h.form_name, '') NOT LIKE '%*'
                  AND EXISTS (SELECT 1 FROM lab_order l WHERE l.lab_order_number = h.lab_order_number)
            ) lb ON TRUE";
}

try {
    if ($type === 'check') {
        $flags = check_bell_pick(opd_check_flags($conn, $d1, $d2)['flags'], OPD_CHECK_RULES, $key);
        $params[':key'] = implode(',', array_keys($flags));
        $nextCols = ', o.vn';
    }
    if (isset($VISIT_FILTERS[$type])) {
        /*
         * เวลาแต่ละขั้น = บันทึกแรกของ visit ใน ovst_service_time
         * รอซักประวัติ = ลงทะเบียน → ซักประวัติครั้งแรก, รอแพทย์ = ซักประวัติครั้งแรก → พบแพทย์ครั้งแรก
         * ค่าติดลบ (เช่น ซักประวัติหลังพบแพทย์ที่จุด Exit) แสดงเป็นค่าว่าง
         * los = อยู่ใน รพ. (นาที) จากเวลามา ถึง Admit (ipt) หรือส่งกลับบ้าน (คิวไป 999 ครั้งล่าสุดใน opd_dep_queue)
         *   ยังไม่ปิด visit: วันนี้นับถึงตอนนี้ (los_open) วันก่อนหน้าเป็นค่าว่าง
         * ข้อความใน SQL ต้องเป็นอักษรที่ WIN874 มี (ห้าม → ·) ไม่งั้นฐานข้อมูลตอบ 22P05
         */
        $sql = "SELECT
                o.hn,
                TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) AS name,
                TO_CHAR(o.vstdate, 'YYYY-MM-DD')             AS vstdate,
                TO_CHAR(o.vsttime, 'HH24:MI')                AS vsttime,
                COALESCE(k.department, o.main_dep)           AS main_dep,
                CASE WHEN o.cur_dep = '999' THEN 'กลับบ้าน' ELSE COALESCE(kc.department, o.cur_dep) END AS cur_dep,
                COALESCE(pt.name, o.pttype)                  AS pttype,
                pt.hipdata_code                              AS hipdata,
                COALESCE(n.name, 'ไม่ระบุ')                  AS nation,
                TO_CHAR(st.screen_at, 'HH24:MI')             AS screen_at,
                TO_CHAR(st.doctor_at, 'HH24:MI')             AS doctor_at,
                d.name                                       AS doctor,
                COALESCE(kr.department, st.room_dep)         AS room,
                (EXTRACT(EPOCH FROM st.screen_at - (o.vstdate + o.vsttime)) / 60)::int AS wait_screen,
                (EXTRACT(EPOCH FROM st.doctor_at - st.screen_at) / 60)::int           AS wait_doctor,
                -- รอมาแล้ว (เฉพาะวันนี้ที่ยังไม่พบแพทย์): จากเวลาซักประวัติ หรือเวลามาถ้ายังไม่ซักประวัติ
                CASE WHEN o.vstdate = CURRENT_DATE AND st.doctor_at IS NULL
                     THEN (EXTRACT(EPOCH FROM LOCALTIMESTAMP - COALESCE(st.screen_at, o.vstdate + o.vsttime)) / 60)::int
                END                                          AS wait_now,
                (p.firstday = o.vstdate)                     AS is_new,
                COALESCE(o.an, '') <> ''                     AS is_admit,
                CASE WHEN " . opd_appt_came_sql() . " THEN 'มาตามนัด' ELSE 'Walk-in' END AS visit_type,
                ia.an                                        AS an,
                COALESCE(w.name, ia.ward)                    AS admit_ward,
                ia.ward                                      AS admit_ward_code,
                TO_CHAR(ia.regdate + ia.regtime, 'HH24:MI')  AS admit_at,
                TO_CHAR(ex.out_at, 'HH24:MI')                AS out_at,
                (EXTRACT(EPOCH FROM COALESCE(ia.regdate + ia.regtime, ex.out_at,
                    CASE WHEN o.vstdate = CURRENT_DATE THEN LOCALTIMESTAMP END) - (o.vstdate + o.vsttime)) / 60)::int AS los,
                (ia.an IS NULL AND ex.out_at IS NULL)         AS los_open,
                (SELECT STRING_AGG(DISTINCT COALESCE(h.name, r.refer_hospcode), ', ')
                   FROM referout r LEFT JOIN hospcode h ON h.hospcode = r.refer_hospcode
                  WHERE r.vn = o.vn)                         AS refer_to{$nextCols}
            FROM ovst o
            LEFT JOIN patient p        ON p.hn = o.hn
            LEFT JOIN kskdepartment k  ON k.depcode = o.main_dep
            LEFT JOIN kskdepartment kc ON kc.depcode = o.cur_dep
            LEFT JOIN pttype pt        ON pt.pttype = o.pttype
            LEFT JOIN nationality n    ON n.nationality = p.nationality
            LEFT JOIN LATERAL (
                SELECT
                    MIN(s.service_begin_datetime) FILTER (WHERE s.ovst_service_time_type_code = 'OPD-SCREEN') AS screen_at,
                    MIN(s.service_begin_datetime) FILTER (WHERE s.ovst_service_time_type_code = 'OPD-DOCTOR' AND dph.position_id = 1) AS doctor_at,
                    -- พบแพทย์ OPD (ไม่รวมห้อง ER) ใช้กับรายการพบแพทย์รายชั่วโมงและห้องตรวจ ให้ตรงกับ opd_general_today.php
                    MIN(s.service_begin_datetime) FILTER (WHERE s.ovst_service_time_type_code = 'OPD-DOCTOR' AND dph.position_id = 1 AND s.depcode NOT IN ('" . implode("','", OPD_ER_DEPS) . "')) AS opd_doctor_at,
                    -- แพทย์ของบันทึกพบแพทย์ครั้งแรก (บันทึกเดียวกับที่ใช้ระบุจุดตรวจ)
                    (ARRAY_AGG(s.doctor ORDER BY s.service_begin_datetime) FILTER (WHERE s.ovst_service_time_type_code = 'OPD-DOCTOR' AND dph.position_id = 1 AND s.depcode NOT IN ('" . implode("','", OPD_ER_DEPS) . "')))[1] AS doctor_code,
                    (ARRAY_AGG(s.depcode ORDER BY s.service_begin_datetime) FILTER (WHERE s.ovst_service_time_type_code = 'OPD-DOCTOR' AND dph.position_id = 1 AND s.depcode NOT IN ('" . implode("','", OPD_ER_DEPS) . "')))[1] AS room_dep
                FROM ovst_service_time s LEFT JOIN doctor dph ON dph.code = s.doctor
                WHERE s.vn = o.vn AND " . opd_ignore_sql('s.depcode') . "
            ) st ON TRUE
            LEFT JOIN doctor d         ON d.code = st.doctor_code
            LEFT JOIN kskdepartment kr ON kr.depcode = st.room_dep
            LEFT JOIN ipt ia           ON ia.an = NULLIF(o.an, '')
            LEFT JOIN ward w           ON w.ward = ia.ward
            LEFT JOIN LATERAL (
                SELECT MAX(q.queue_datetime) AS out_at FROM opd_dep_queue q
                WHERE q.vn = o.vn AND q.depcode = '999' AND o.cur_dep = '999'
            ) ex ON TRUE{$nextJoin}
            WHERE {$visitDate}
              AND o.main_dep IN (" . opd_dep_sql($scope) . ")
              AND {$VISIT_FILTERS[$type]}
            ORDER BY o.vstdate, o.vsttime, o.hn" . ($isRange ? ' LIMIT ' . (OPD_LIST_MAX + 1) : '');
        $kind = 'visit';
    } elseif ($type === 'appt_moved') {
        // บันทึกเลื่อนครั้งล่าสุดของแต่ละนัดที่เคยอยู่วันนั้น
        $sql = "SELECT * FROM (
            SELECT DISTINCT ON (l.oapp_id)
                oa.hn,
                TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) AS name,
                TO_CHAR(l.old_nexttime, 'HH24:MI')            AS appt_time,
                COALESCE(cl.name, oa.clinic)                  AS clinic,
                TO_CHAR(l.new_nextdate, 'YYYY-MM-DD')         AS new_date,
                TO_CHAR(l.new_nexttime, 'HH24:MI')            AS new_time,
                NULLIF(TRIM(l.pending_reason), '')            AS reason,
                TO_CHAR(l.pending_datetime, 'YYYY-MM-DD')     AS logged_on,
                NULLIF(TRIM(oa.app_cause), '')                AS appt_cause,
                NULLIF(TRIM(oa.note), '')                     AS appt_note,
                COALESCE(n.name, 'ไม่ระบุ')                   AS nation,
                l.old_nexttime                                AS sort_time
            FROM oapp_pending_log l
            JOIN oapp oa            ON oa.oapp_id = l.oapp_id
            LEFT JOIN clinic cl     ON cl.clinic = oa.clinic
            LEFT JOIN patient p     ON p.hn = oa.hn
            LEFT JOIN nationality n ON n.nationality = p.nationality
            WHERE " . opd_appt_moved_sql(':d', $scope) . "
            ORDER BY l.oapp_id, l.pending_datetime DESC
        ) a ORDER BY sort_time NULLS LAST, hn";
        $kind = 'moved';
    } elseif ($type === 'appt_cancel') {
        $sql = "SELECT
                oa.hn,
                TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) AS name,
                TO_CHAR(oa.nexttime, 'HH24:MI')               AS appt_time,
                COALESCE(cl.name, oa.clinic)                  AS clinic,
                COALESCE(ct.oapp_cancel_type_name, 'ไม่ระบุ') AS cancel_type,
                NULLIF(TRIM(c.cancel_note), '')               AS reason,
                TO_CHAR(c.cancel_datetime, 'YYYY-MM-DD')      AS logged_on,
                NULLIF(TRIM(oa.app_cause), '')                AS appt_cause,
                NULLIF(TRIM(oa.note), '')                     AS appt_note,
                COALESCE(n.name, 'ไม่ระบุ')                   AS nation
            FROM oapp oa
            LEFT JOIN LATERAL (
                SELECT c.* FROM oapp_cancel c WHERE c.oapp_id = oa.oapp_id ORDER BY c.cancel_datetime DESC LIMIT 1
            ) c ON TRUE
            LEFT JOIN oapp_cancel_type ct ON ct.oapp_cancel_type_id = c.oapp_cancel_type_id
            LEFT JOIN clinic cl     ON cl.clinic = oa.clinic
            LEFT JOIN patient p     ON p.hn = oa.hn
            LEFT JOIN nationality n ON n.nationality = p.nationality
            WHERE " . opd_appt_cancel_sql(':d', $scope) . "
            ORDER BY oa.nexttime NULLS LAST, oa.hn";
        $kind = 'cancel';
    } else {
        // 1 แถวต่อ 1 visit ที่มาตามนัด / 1 คนที่ยังไม่มา (นัดแรก) — จำนวนแถวตรงกับตัวเลขบนการ์ด
        $sql = "SELECT * FROM (
            SELECT DISTINCT ON (COALESCE(NULLIF(oa.visit_vn, ''), 'hn:' || oa.hn))
                oa.hn,
                TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) AS name,
                TO_CHAR(oa.nexttime, 'HH24:MI')              AS appt_time,
                COALESCE(cl.name, oa.clinic)                 AS clinic,
                CASE
                    WHEN COALESCE(oa.visit_vn, '') <> '' THEN 'มาตามนัด'
                    WHEN oa.oapp_status_id = 4          THEN 'ยกเลิกนัด'
                    ELSE 'ยังไม่มา'
                END                                          AS status,
                TO_CHAR(v.vsttime, 'HH24:MI')                AS vsttime,
                COALESCE(pt.name, v.pttype)                  AS pttype,
                COALESCE(n.name, 'ไม่ระบุ')                  AS nation,
                NULLIF(TRIM(oa.app_cause), '')               AS appt_cause,
                NULLIF(TRIM(oa.note), '')                    AS appt_note,
                -- ยังไม่มา: นัดครั้งใหม่หลังวันนั้น (นัดแรกที่ไม่ยกเลิก) — เห็นว่าแจ้งเลื่อน/นัดใหม่แล้วหรือยัง
                CASE WHEN COALESCE(oa.visit_vn, '') = '' THEN (
                    SELECT TO_CHAR(oa_f.nextdate, 'YYYY-MM-DD') FROM oapp oa_f
                    WHERE oa_f.hn = oa.hn AND oa_f.nextdate > oa.nextdate AND oa_f.oapp_status_id IS DISTINCT FROM 4
                    ORDER BY oa_f.nextdate LIMIT 1) END      AS rebook_date,
                oa.nexttime                                  AS sort_time
            FROM oapp oa
            LEFT JOIN clinic cl     ON cl.clinic = oa.clinic
            LEFT JOIN patient p     ON p.hn = oa.hn
            LEFT JOIN ovst v        ON v.vn = oa.visit_vn
            LEFT JOIN pttype pt     ON pt.pttype = v.pttype
            LEFT JOIN nationality n ON n.nationality = p.nationality
            WHERE ({$APPT_FILTERS[$type]}){$apptClinic}
            ORDER BY COALESCE(NULLIF(oa.visit_vn, ''), 'hn:' || oa.hn), oa.nexttime NULLS LAST
        ) a
        {$apptSlot}
        ORDER BY sort_time NULLS LAST, hn";
        $kind = 'appt';
    }

    $stmt = $conn->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    if ($isRange && count($rows) > OPD_LIST_MAX) {
        http_response_code(413);
        echo json_encode(['error' => 'รายชื่อเกิน ' . number_format(OPD_LIST_MAX) . ' ครั้ง แสดงไม่ได้ในครั้งเดียว'
            . ' กรุณาเลือกช่วงเวลาให้สั้นลง หรือคลิกแท่งในกราฟด้านบนเพื่อดูทีละเดือน'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    foreach ($rows as &$r) {
        unset($r['sort_time']);
        foreach (['wait_screen', 'wait_doctor'] as $f) {
            if (array_key_exists($f, $r)) {
                $r[$f] = ($r[$f] === null || (int)$r[$f] < 0) ? null : (int)$r[$f];
            }
        }
        foreach (['los', 'wait_now', 'next_n', 'lab_wait', 'heads_done', 'heads'] as $f) {
            if (array_key_exists($f, $r) && $r[$f] !== null) $r[$f] = max(0, (int)$r[$f]);
        }
        foreach (['is_new', 'is_admit', 'los_open'] as $f) {
            if (array_key_exists($f, $r)) $r[$f] = (bool)$r[$f];
        }
    }
    unset($r);
    if ($type === 'check') {
        $rows = array_merge(...array_map(function ($r) use ($flags) {
            $f = $flags[$r['vn']];
            unset($r['vn']);
            return array_map(fn($x) => $r + ['check' => OPD_CHECK_RULES[$x[0]][1], 'check_detail' => $x[1]], $f);
        }, $rows));
    }

    echo json_encode(['kind' => $kind, 'rows' => $rows], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('opd_visit_list: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'โหลดรายชื่อไม่สำเร็จ'], JSON_UNESCAPED_UNICODE);
}
