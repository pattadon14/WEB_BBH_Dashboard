<?php

/*
 * นิยามข้อมูล ER ของ รพ.บ้านบึง — ใช้ร่วมกันทุก API ของหน้า ER (การ์ดสรุปรายวัน, กราฟ Triage)
 * ตรงกับต้นแบบ er-dashboard (queries.py: LEVEL, DCH) — ตรวจกับข้อมูลจริง 1 ต.ค.–16 พ.ย. 2569
 * ทุก SQL ใช้ alias e = er_regist, et = er_emergency_type (LEFT JOIN)
 */

// ระดับความเร่งด่วน 1–5 (1 = รุนแรงสุด) · 6 = Black · NULL = ไม่ระบุระดับ
// ใช้ export_code ของ er_emergency_type ก่อน (ลง 99%) · ไม่มีจึงใช้ er_emergency_level_id (ว่าง 20%)
// รหัส er_emergency_type ไม่เรียงความรุนแรง (1 = Emergency, 2 = Resuscitation) แต่ export_code เป็นระดับจริง
// สองช่องขัดกัน ~13 ราย/เดือน → เชื่อ export_code ตาม CLAUDE.md (แก้ 19 ธ.ค. 2569)
const ER_LEVEL_SQL = "CASE
        WHEN e.er_emergency_type = 6 THEN 6
        ELSE COALESCE(CASE WHEN et.export_code ~ '^[0-9]+$' THEN LEAST(et.export_code::integer, 5) END,
                      e.er_emergency_level_id)
    END";

// ชื่อระดับตามป้ายจำแนกผู้ป่วยหน้าห้อง ER — ใช้ชุดเดียวทุกแท็บของหน้า ER (ผู้ใช้กำหนด 24 ธ.ค. 2569)
// หน้าเว็บส่งต่อให้ JS เป็น window.ER_LEVEL_NAME (pages/ER_detail.php)
const ER_LEVEL_NAME = [1 => 'ฉุกเฉินวิกฤต', 2 => 'เจ็บป่วยรุนแรง', 3 => 'ฉุกเฉินเร่งด่วน', 4 => 'ฉุกเฉินไม่รุนแรง', 5 => 'ผู้ป่วยทั่วไป'];

// Black (เสียชีวิต): นับในยอดผู้ป่วยและแสดงเป็นระดับของตัวเอง แต่ไม่นับในตัวชี้วัดเวลาทุกตัว
// (Door-to-Doctor, อยู่ใน ER ทั้งหมด, แท็บระยะเวลารอคอย) — ผู้ใช้กำหนด 24 ธ.ค. 2569 · ใช้กับ alias e = er_regist
const ER_NOT_BLACK_SQL = "COALESCE(e.er_emergency_type, 0) <> 6";

// ผลการจำหน่าย ("ผลการรักษาที่ ER" ใน HOSxP): er_dch_type ไม่ได้ลงเลยตั้งแต่ปีงบ 2567 ถึง 8 ต.ค. 2569 · เริ่มลงใหม่ 9 ต.ค. 2569 (ว่าง ~14%)
// ช่วงที่ไม่ได้ลงจึงรู้แค่ Admit (ipt) และ Refer ที่มีใบ (referout) · อีกช่องคือ "สถานะผู้ป่วยออกจากห้อง ER" (er_leave_status_id ลง ~92%) แสดงแยก ไม่รวมในนิยามนี้
// 3 = Admit (มี ipt ของ visit นี้) · 2 = Refer (referout ที่ส่งจากจุด ER ไม่นับใบที่ยกเลิก) · นอกนั้นตาม er_dch_type:
// 1 กลับบ้าน · 5 สังเกตอาการ · 6 ไม่รอตรวจ · 7 หนีกลับ · 8 ปฏิเสธการรักษา · 4/9/10 เสียชีวิต · NULL ยังไม่ลงผล
const ER_DCH_SQL = "CASE
        WHEN e.er_dch_type = 3 OR EXISTS (SELECT 1 FROM ipt ai WHERE ai.vn = e.vn) THEN 3
        WHEN e.er_dch_type = 2 OR EXISTS (SELECT 1 FROM referout ro WHERE ro.vn = e.vn AND ro.refer_point = 'ER'
                                             AND COALESCE(ro.cancel_status, '') <> 'Y') THEN 2
        ELSE e.er_dch_type
    END";

// วิธีมาถึง (ovst.ovstist): EMS = 09 FR / 10 BLS / 11 ALS · 04 = รับส่งต่อจากสถานพยาบาลอื่น
const ER_EMS_CODES = "('09', '10', '11')";

// Refer in (รับส่งต่อจากสถานพยาบาลอื่น) = ลงวิธีมา 04 หรือ มีใบรับส่งต่อใน referin ของ visit นี้ (ต้องมี alias o = ovst)
// ข้อมูลจริง 30 วัน (ER 4,999 visit): ovstist 04 = 35, referin = 41, ซ้อนกัน 29 → รวม 47
// มีใบ referin แต่วิธีมาไม่ใช่ 04 ได้ เช่น ALS / ญาตินำมา — ใช้อย่างใดอย่างหนึ่งจะนับขาด
// Refer out = ผลจำหน่าย 2 ใน ER_DCH_SQL (er_dch_type 2 หรือ referout จากจุด ER)
const ER_REFER_IN_SQL = "(o.ovstist = '04' OR EXISTS (SELECT 1 FROM referin ri WHERE ri.vn = e.vn))";

// ---- ใบส่งต่อที่ใช้แสดงปลายทาง/เหตุผล (1 visit = 1 ใบ) — ใช้ร่วมกันใน api/er_refer.php และ api/er_visit_list.php
// Refer out จาก ER: ใบของ visit เอง ใบจากจุด ER ก่อน ไม่นับใบที่ยกเลิก → alias ro (code, rfrcs)
const ER_REFER_OUT_PICK = "LEFT JOIN LATERAL (
        SELECT r.refer_hospcode AS code, r.rfrcs FROM referout r
        WHERE r.vn = e.vn AND COALESCE(r.cancel_status, '') <> 'Y'
        ORDER BY (r.refer_point = 'ER') DESC, r.referout_id LIMIT 1
    ) ro ON TRUE";
// Refer in: ใบรับส่งต่อใบแรกของ visit → alias rin (code)
const ER_REFER_IN_PICK = "LEFT JOIN LATERAL (
        SELECT ri.refer_hospcode AS code FROM referin ri WHERE ri.vn = e.vn ORDER BY ri.referin_id LIMIT 1
    ) rin ON TRUE";
// Admit แล้วส่งต่อจากหอผู้ป่วย = visit ER ที่ Admit (ipt.vn) และ จำหน่ายแบบ By Transfer (ipt.dchtype 04)
//   หรือ มีใบส่งต่อจากจุดอื่นที่ไม่ใช่ ER (ใบอยู่ที่ vn หรือ an) ที่ไม่ยกเลิก และไม่ใช่ Follow up ตามนัด (rfrcs E)
// ข้อมูลจริง 1 ต.ค.-18 พ.ย. 2569: By Transfer 55 ราย + ลงจำหน่ายแบบอื่นแต่มีใบส่งต่อจากหอผู้ป่วยอีกราว 60 ราย
// ไม่ซ้อนกับ Refer out ของ ER (ER_DCH_SQL ให้ Admit มาก่อน Refer)
const ER_IPD_REFER_SQL = "EXISTS (SELECT 1 FROM ipt ai WHERE ai.vn = e.vn AND (ai.dchtype = '04'
        OR EXISTS (SELECT 1 FROM referout r WHERE r.vn IN (ai.vn, ai.an) AND r.refer_point <> 'ER'
                   AND COALESCE(r.cancel_status, '') <> 'Y' AND COALESCE(r.rfrcs, '') <> 'E')))";
// ใบส่งต่อของรายที่ Admit แล้วส่งต่อ: ใบจากหอผู้ป่วยก่อน ไม่ใช่ Follow up ก่อน ใบล่าสุด → alias rq (code, rfrcs, transfer = จำหน่ายแบบ By Transfer)
const ER_IPD_REFER_PICK = "LEFT JOIN LATERAL (
        SELECT r.refer_hospcode AS code, r.rfrcs, (ai.dchtype = '04') AS transfer, ai.ward
        FROM ipt ai LEFT JOIN referout r ON r.vn IN (ai.vn, ai.an) AND COALESCE(r.cancel_status, '') <> 'Y'
        WHERE ai.vn = e.vn
        ORDER BY (r.refer_point <> 'ER') DESC NULLS LAST, (COALESCE(r.rfrcs, '') <> 'E') DESC, r.refer_date DESC NULLS LAST, r.referout_id DESC
        LIMIT 1
    ) rq ON TRUE";

// ชื่อ รพ. แบบสั้นสำหรับแสดงและจัดกลุ่ม: "โรงพยาบาลพญาไทศรีราชาโรงพยาบาลทั่วไปขนาดใหญ่" -> "รพ.พญาไทศรีราชา"
// (รหัสต่างกันแต่ชื่อเดียวกัน เช่น 10662 / EA0010662 รวมเป็นแห่งเดียว)
function er_hosp_short(?string $name): ?string
{
    if ($name === null || trim($name) === '') {
        return null;
    }
    $s = preg_replace('/\s*โรงพยาบาลทั่วไป\s*ขนาด(ใหญ่|กลาง|เล็ก)\s*/u', ' ', trim($name));
    $s = preg_replace('/\s*ขนาด(ใหญ่|กลาง|เล็ก)\s*$/u', '', $s);
    $s = str_replace(['โรงพยาบาลส่งเสริมสุขภาพตำบล', 'โรงพยาบาล'], ['รพ.สต.', 'รพ.'], $s);
    $s = trim(preg_replace('/\s+/u', ' ', $s));
    return preg_match('/^รพ\.|คลินิก/u', $s) ? $s : 'รพ.' . $s;
}

// แผนก ER ของบ้านบึง (011 คัดกรอง ER · 040 · 065) — ชุดเดียวกับ ER_DEPCODE ของต้นแบบ
const ER_DEPCODES = "('011', '040', '065')";

// ---- ระยะเวลาอยู่ใน ER (LOS, นาที) = er_regist.leave_datetime − enter_er_time (นับเฉพาะ 0–1440)
// ข้อมูลจริง 30 วัน: leave_datetime ลง 89% ของ visit · ตรงกับเวลาส่งออกจาก ER ใน opd_dep_queue ±5 นาที 80% (มัธยฐานต่าง −1 นาที)
// "อยู่ใน ER ตอนนี้" = ยังไม่มี leave_datetime และ ovst.cur_dep เป็นแผนก ER (ไม่มี leave แต่ cur_dep เป็นแผนกอื่น = ลืมลงเวลาออก)
// เกณฑ์รอ Admit / Refer นาน = 120 นาที ชุดเดียวกับ BOARDING_MIN ของต้นแบบ
const ER_BOARDING_MIN = 120;

// ---- Door-to-Doctor (นาที) = เข้า ER (enter_er_time) ถึง "การกระทำแรกของแพทย์"
// เร็วที่สุดของ: แพทย์กดเริ่มตรวจ (ovst_service_time OPD-DOCTOR ครั้งแรกของแพทย์ position_id 1 แบบเดียวกับ OPD,
//   ไม่นับแผนก 085) · สั่ง Lab · สั่ง X-ray · สั่งยา
// แต่ละแหล่งนับเฉพาะ 0–240 นาทีหลังเข้า ER (ติดลบ = รายการจาก OPD ก่อนย้ายมา, เกิน 4 ชม. = ลืมกด) ไม่พบ = NULL
// เดิมใช้ service_time.service2 (ช้ากว่า ovst_service_time มัธยฐาน 3.4 นาที) และ HPI (opdscreen.hpi ว่างทั้ง รพ.) — เลิกใช้ 19 ธ.ค. 2569
// ใบสั่ง Lab / X-ray ราว 70% พยาบาลเป็นผู้คีย์ — ยังนับอยู่ รอหน้างาน ER ยืนยันว่าสั่งตามแพทย์ (ไม่ใช่ protocol ก่อนพบแพทย์)
// door_to_doctor_second ใช้ไม่ได้ (ลงแค่ 17% ของ visit)
require_once __DIR__ . '/opd.php';
// ข้อมูลจริง 24 พ.ย.–23 ธ.ค. 2569: ระดับ 1–3 เวลาแรกมาจากใบสั่ง Lab / X-ray / ยา 61–73% ไม่ใช่แพทย์กดเริ่มตรวจ
//   Median ระดับ 1 = 9 นาที (นับเฉพาะแพทย์กดเริ่มตรวจ = 20.7) · ระดับ 2 = 12 (26.5) — รอหน้างานเลือกว่าอะไรคือ "พบแพทย์"
define('ER_D2D_SRC', [
    'doc'  => "(SELECT MIN((EXTRACT(EPOCH FROM (x.service_begin_datetime - e.enter_er_time)) / 60)::integer)
        FROM ovst_service_time x WHERE x.vn = e.vn AND x.ovst_service_time_type_code = 'OPD-DOCTOR'
         AND " . opd_physician_sql('x') . " AND " . opd_ignore_sql('x.depcode') . "
         AND x.service_begin_datetime BETWEEN e.enter_er_time AND e.enter_er_time + interval '240 minutes')",
    'lab'  => "(SELECT MIN((EXTRACT(EPOCH FROM ((x.order_date::date + x.order_time) - e.enter_er_time)) / 60)::integer)
        FROM lab_head x WHERE x.vn = e.vn
         AND (x.order_date::date + x.order_time) BETWEEN e.enter_er_time AND e.enter_er_time + interval '240 minutes')",
    'xray' => "(SELECT MIN((EXTRACT(EPOCH FROM ((x.request_date::date + x.request_time) - e.enter_er_time)) / 60)::integer)
        FROM xray_report x WHERE x.vn = e.vn
         AND (x.request_date::date + x.request_time) BETWEEN e.enter_er_time AND e.enter_er_time + interval '240 minutes')",
    'rx'   => "(SELECT MIN((EXTRACT(EPOCH FROM ((x.rxdate::date + x.rxtime) - e.enter_er_time)) / 60)::integer)
        FROM opitemrece x JOIN drugitems di ON di.icode = x.icode WHERE x.vn = e.vn
         AND (x.rxdate::date + x.rxtime) BETWEEN e.enter_er_time AND e.enter_er_time + interval '240 minutes')",
]);
define('ER_D2D_SQL', 'LEAST(' . implode(', ', ER_D2D_SRC) . ')');   // LEAST ข้าม NULL · ไม่มีเวลาเลย = NULL
// ---- ผู้ป่วยที่อยู่ใน ER ตอนนี้ อยู่ขั้นไหน (1 ราย = 1 สถานะ รวมกันเท่ายอด "อยู่ใน ER ตอนนี้") — ใช้ใน api/er_los.php และ api/er_visit_list.php
// ดูจากขั้นที่ไปไกลสุดก่อน: ลงผล/Admit/Refer แล้วแต่ยังไม่ลงเวลาออก → ยังรอผล Lab → มีใบสั่งแต่แพทย์ยังไม่กดเริ่มตรวจ → ผล Lab ครบ → ที่เหลือ
// รอ X-ray แยกไม่ได้ (HOSxP ไม่บันทึกเวลาถ่าย/อ่านผล) จึงรวมอยู่ใน treat / result
const ER_NOW_STEP = [
    'unseen'  => 'ยังไม่พบแพทย์',
    'ordered' => 'มีใบสั่งตรวจ/ยา แพทย์ยังไม่กดเริ่มตรวจ',
    'lab'     => 'รอผล Lab',
    'result'  => 'ผล Lab ครบแล้ว ยังไม่ลงผลจำหน่าย',
    'treat'   => 'แพทย์ตรวจแล้ว กำลังรักษา / สังเกตอาการ',
    'admit'   => 'Admit แล้ว รอย้ายเข้าหอ',
    'refer'   => 'ส่งต่อแล้ว รอออกเดินทาง',
    'done'    => 'ลงผลแล้ว รอออกจาก ER',
];
define('ER_NOW_STEP_SQL', "CASE
        WHEN (" . ER_D2D_SQL . ") IS NULL THEN 'unseen'
        WHEN (" . ER_DCH_SQL . ") = 3 THEN 'admit'
        WHEN (" . ER_DCH_SQL . ") = 2 THEN 'refer'
        WHEN e.er_dch_type IS NOT NULL THEN 'done'
        WHEN EXISTS (SELECT 1 FROM lab_head x WHERE x.vn = e.vn AND (x.order_date::date + x.order_time) >= e.enter_er_time
                      AND COALESCE(x.confirm_report, '') <> 'Y') THEN 'lab'
        WHEN " . ER_D2D_SRC['doc'] . " IS NULL THEN 'ordered'
        WHEN EXISTS (SELECT 1 FROM lab_head x WHERE x.vn = e.vn AND (x.order_date::date + x.order_time) >= e.enter_er_time) THEN 'result'
        ELSE 'treat'
    END");
// เป้าหมายเวลาพบแพทย์ (นาที) ตามระดับ — ระดับ 1–2 ไม่เกิน 5 นาที (ผู้ใช้กำหนด 19 ธ.ค. 2569)
const ER_D2D_TARGET = [1 => 5, 2 => 5, 3 => 30, 4 => 60, 5 => 120];
const ER_D2D_TARGET_LABEL = [1 => '≤ 5 นาที', 2 => '≤ 5 นาที', 3 => '≤ 30 นาที', 4 => '≤ 60 นาที', 5 => '≤ 120 นาที'];

