<?php

// รหัสแผนก (ovst.main_dep) ของผู้ป่วยนอก OPD แยก 2 แท็บในหน้า opd_detail — แก้รายการที่นี่ที่เดียว
// ตามรายการที่แผนก OPD กำหนด (10 พ.ย. 2569) + ตกลงเพิ่ม (16 พ.ย. 2569): 178 Telemedicine และ 248/249 สูติ/นรีเวช
// อยู่คลินิกพิเศษ · ไม่นับ 096 ศูนย์พิทักษ์สิทธิ์ · รหัสที่ใช้ร่วม (021 061 080 115 144 201 209 231 232 238 244)
// 191 คลินิกกระดูก, 176/177 และ 066 คลินิกผู้สูงอายุ (ตรวจในคลินิกกระดูก) เป็นของตรวจโรคทั่วไป แค่ตั้งอยู่อาคารคลินิกพิเศษ (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
// นับเป็นตรวจโรคทั่วไปตามแผนกที่ลงทะเบียน

// ตรวจโรคทั่วไป (walk-in และนัด) — รวม 230 Fast Track
const OPD_GENERAL_DEPS = [
    '002', '009', '010', '021', '023', '029', '036', '058', '061', '066', '076', '080', '086', '088',
    '108', '109', '111', '115', '121', '125', '126', '127', '128', '129', '131', '134', '144',
    '162', '176', '177', '191', '201', '207', '209', '224', '230', '231', '232', '238', '244',
];

// คลินิกพิเศษ — รวม Telemed (178, 245) และส่งเวชภัณฑ์ทางไปรษณีย์ (143) ที่ผู้ป่วยไม่ได้มา รพ.
const OPD_SPECIAL_DEPS = [
    '024', '035', '039', '056', '057', '059', '060', '087', '090', '093', '097', '099', '118',
    '138', '139', '142', '143', '173', '178', '197', '213', '218', '239', '242', '245', '248', '249',
];

// ผู้ป่วยไม่ได้มา รพ. (Telemed 178/245, ส่งยาไปรษณีย์ 143) — ไม่นับเป็น "รอซักประวัติ/รอตรวจ" (ตกลง 11 ธ.ค. 2569)
// 007 คลินิกสุขภาพจิต = บริการแยกของตัวเอง ไม่อยู่ทั้ง 2 แท็บ (ตกลง 11 ธ.ค. 2569)
const OPD_REMOTE_DEPS_SQL = "'143','178','245'";

// OPD ทั้งหมด = ทั่วไป + คลินิกพิเศษ (ไม่ซ้ำกัน) — การ์ด OPD หน้าหลัก, แนวโน้มปีงบ, 10 อันดับโรค, กลุ่มอายุ
const OPD_MAIN_DEPS = [...OPD_GENERAL_DEPS, ...OPD_SPECIAL_DEPS];

// แท็บที่หน้าเว็บขอ (?scope=general|special) — ค่าอื่นถือเป็น general
function opd_scope(): string
{
    return ($_GET['scope'] ?? '') === 'special' ? 'special' : 'general';
}

function opd_dep_list(string $scope = 'all'): array
{
    return match ($scope) {
        'general' => OPD_GENERAL_DEPS,
        'special' => OPD_SPECIAL_DEPS,
        default   => OPD_MAIN_DEPS,
    };
}

// รายการสำหรับ SQL IN (...) — ค่าคงที่ในโค้ด ไม่ได้มาจากผู้ใช้ จึงต่อสตริงได้
function opd_dep_sql(string $scope = 'all'): string
{
    return "'" . implode("','", opd_dep_list($scope)) . "'";
}

function opd_main_dep_sql(): string
{
    return opd_dep_sql('all');
}

// นัดหมายของ OPD ชุดเดียวกับ visit (ไม่ใช้รายการรหัสคลินิก) — Walk-in + มาตามนัด = ยอดรวมเสมอ
//  - มาตามนัด = visit ชุด OPD ที่ผูกกับนัด (oapp.visit_vn) นับเป็น visit
//  - ยังไม่มา = นัดของวันนั้นที่แผนกปลายทาง (oapp.depcode) อยู่ในชุด OPD ยังไม่มี visit ไม่ยกเลิก (status 4)
//    ผู้ป่วยไม่เสียชีวิต — oapp.depcode อยู่แท็บเดียวกับแผนกที่มาจริง 99.7% (ตรวจนัดที่มาแล้ว 2–16 พ.ย. 2569)
//  - ไม่นับนัดคลินิกกายภาพ (clinic 002) เพราะไม่ใช่ของแผนก OPD — visit ที่มีแต่นัดกายภาพจึงเป็น Walk-in
function opd_appt_clinic_sql(string $a = 'oa'): string
{
    return "$a.clinic IS DISTINCT FROM '002'";
}

function opd_appt_came_sql(string $vn = 'o.vn'): string
{
    return "EXISTS (SELECT 1 FROM oapp oa_c WHERE oa_c.visit_vn = $vn AND " . opd_appt_clinic_sql('oa_c') . ")";
}

function opd_appt_miss_sql(string $date, string $scope = 'all', string $a = 'oa'): string
{
    return "$a.nextdate = $date
        AND COALESCE($a.visit_vn, '') = ''
        AND $a.oapp_status_id IS DISTINCT FROM 4
        AND " . opd_appt_clinic_sql($a) . "
        AND $a.depcode IN (" . opd_dep_sql($scope) . ")
        AND NOT EXISTS (SELECT 1 FROM patient pd WHERE pd.hn = $a.hn AND pd.death IS NOT NULL AND pd.death <> 'N')";
}

// นัดของวันนั้นที่ถูกเลื่อนไปวันอื่น (alias l = oapp_pending_log, oa = oapp) — ไม่นับเลื่อนแค่เวลาในวันเดิม
// ราว 0–30 นัด/วัน (ตรวจ 1–11 ธ.ค. 2569) · นับเป็นนัด (oapp_id) ไม่ใช่คน
function opd_appt_moved_sql(string $date, string $scope = 'all'): string
{
    return "l.old_nextdate = $date
        AND l.new_nextdate IS DISTINCT FROM l.old_nextdate
        AND " . opd_appt_clinic_sql('oa') . "
        AND oa.depcode IN (" . opd_dep_sql($scope) . ")";
}

// นัดของวันนั้นที่ยกเลิก (oapp_status_id 4) · เหตุผลอยู่ใน oapp_cancel (ประเภท + หมายเหตุ)
function opd_appt_cancel_sql(string $date, string $scope = 'all'): string
{
    return "oa.nextdate = $date
        AND oa.oapp_status_id = 4
        AND " . opd_appt_clinic_sql('oa') . "
        AND oa.depcode IN (" . opd_dep_sql($scope) . ")";
}

// ผู้ไม่มาตามนัดที่มีนัดครั้งใหม่หลังวันนั้นแล้ว (นัดใดก็ได้ที่ไม่ยกเลิก) — ใช้ทั้งนับและแสดงในรายชื่อ
function opd_appt_rebooked_sql(string $a = 'oa'): string
{
    return "EXISTS (SELECT 1 FROM oapp oa_f WHERE oa_f.hn = $a.hn AND oa_f.nextdate > $a.nextdate
        AND oa_f.oapp_status_id IS DISTINCT FROM 4)";
}

// แผนกที่บันทึกไม่ใช่งานบริการจริง — แถว ovst_service_time / opd_dep_queue ที่ depcode อยู่ในชุดนี้ไม่นับทุกที่
// (เวลาแต่ละขั้น สถานะการตรวจ จุดตรวจ/แพทย์ 3D Monitor)
//  - 085 งานสารสนเทศ: admin เข้าตรวจสอบข้อมูลเท่านั้น ไม่มีการบันทึกจริง (ผู้ใช้แจ้ง 15 ธ.ค. 2569)
const OPD_IGNORE_DEPS = ['085'];

// พบแพทย์ = OPD-DOCTOR ของผู้ที่ตำแหน่งแพทย์เท่านั้น (doctor.position_id = 1) ทุกหน้า — ไม่นับนักกายภาพ/แพทย์แผนไทย/เจ้าหน้าที่
// ที่เปิดบันทึกพบแพทย์ (ผู้ใช้แจ้ง 17 ธ.ค. 2569) · ตรวจแล้วผู้กดบันทึกแพทย์ = login ของแพทย์คนนั้น
function opd_physician_sql(string $a): string
{
    return "EXISTS (SELECT 1 FROM doctor dph WHERE dph.code = $a.doctor AND dph.position_id = 1)";
}

// ห้อง ER (คัดกรอง ER, ห้องฉุกเฉิน, ห้องอุบัติเหตุ) — ผู้ป่วย OPD ที่ถูกส่งไป ER แพทย์ ER ตรวจ ไม่ใช่ขั้นพบแพทย์ของ OPD
// ใช้ในเวลารอ/ห้องตรวจ (opd_service_kpi, opd_general_today, รายชื่อรายห้อง) · การ์ดสถานะยังนับว่าตรวจแล้ว (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
const OPD_ER_DEPS = ['011', '040', '065'];

// เงื่อนไข SQL: แถวไม่ได้มาจากแผนกใน OPD_IGNORE_DEPS (depcode ว่างยังนับ) — ค่าคงที่ในโค้ด ต่อสตริงได้
function opd_ignore_sql(string $col): string
{
    return "COALESCE($col, '') NOT IN ('" . implode("','", OPD_IGNORE_DEPS) . "')";
}

// แผนกที่กดซักประวัติ (OPD-SCREEN) แต่ไม่ใช่การซักประวัติของ OPD — ไม่นับในขั้นซักประวัติ/รอแพทย์ ทุกหน้า
// (opd_service_kpi.php แท็บเวลารอ, opd_general_today.php ตารางรายห้อง, opd_flow.php 3D Monitor)
//  - 078 คัดกรองห้องทำแผล/ฉีดยา — ห้องรับส่งทำหัตถการ ไม่ใช่ของแผนก OPD (ผู้ใช้แจ้ง 15 ธ.ค. 2569)
//  - 047 ห้องทำแผลตึกใหม่, 121 ห้องส่องกล้อง, 178/245 Telemed, 007 สุขภาพจิต (บริการแยก), 081 คลินิก ARV (ผู้ใช้แจ้ง 15 ธ.ค. 2569)
//  - 058 ห้องตรวจ 4 = จุดพักรอเข้าห้องตรวจ ไม่มีซักประวัติ, 193 ห้องบัตร = ลงทะเบียน, 004 ห้องคลอด, 005 ห้องผ่าตัด, 143 ส่งยาไปรษณีย์ (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
//  - นับเป็นซักประวัติจริง: 088 ประชาสัมพันธ์ (ช่วยทุกขั้นตอนช่วงคนแน่น), 096 ศูนย์พิทักษ์สิทธิ์ (ขอใบส่งตัว), 061, 126, 128, 080 (ซักในห้องตรวจเอง)
//    และจุด Exit ใน OPD_EXIT_SCREEN_DEPS เมื่อกดก่อนพบแพทย์ (opd_service_kpi.php)
//  - 109 ห้องตรวจ 7: หน้างานไม่ได้ใช้ซักประวัติ — เป็นการย้ายผู้ป่วย (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
//  - 176 Exit กระดูก, 199 Exit ARI: กดดูรายชื่อ ไม่ใช่การซักประวัติ (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
//  - 250 รอตรวจทั่วไป (walk-in) / 252 รอตรวจฝั่งนัด: จุดพักรอเข้าห้องตรวจของผู้ป่วยที่ไม่มีแล็บ แทน 058/109 (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
// จุดรอตรวจหน้าห้องตรวจ (หน้างานเริ่มใช้ 250/252 วันที่ 18 ธ.ค. 2569): 002 ทั่วไปรอผลแล็บ, 250 ทั่วไปไม่มีแล็บ, 129 ฝั่งนัดรอผลแล็บ, 252 ฝั่งนัดไม่มีแล็บ
// SLA ขั้นรอตรวจแยกตามจุดรอที่ส่งคิวล่าสุดก่อนพบแพทย์
const OPD_WAIT_DEPS = ['002', '250', '129', '252'];

const OPD_NOT_SCREEN_DEPS = ['078', '047', '121', '178', '245', '007', '081', '058', '193', '004', '005', '143', '109', '176', '199', '250', '252'];

// จุด Exit ที่ช่วงคนแน่นเรียกผู้ป่วยมาช่วยซักประวัติ — นับเป็นซักประวัติเมื่อกดก่อนพบแพทย์ (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
// จุด Exit อื่น (199, 176, 206, 213, 218 ฯลฯ) ไม่นับเป็นซักประวัติ · 218 หลังพบแพทย์ NCD เป็นของคลินิกพิเศษ
const OPD_EXIT_SCREEN_DEPS = ['076', '131'];

// จุดหลังพบแพทย์ของคลินิกพิเศษ (213 med, 218 NCD) — visit ที่ลงทะเบียนแผนกตรวจโรคทั่วไปแต่ถูกส่งมาจุดนี้
// ตรวจที่ห้องคลินิกพิเศษจริง → แท็บเวลารอ/SLA นับเป็นคลินิกพิเศษทั้ง visit (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
// shortcut: ใช้เฉพาะ opd_service_kpi.php — การ์ดยอดผู้ป่วยแท็บอื่นยังแยกตาม main_dep (~1 visit/วัน)
const OPD_SPECIAL_EXIT_DEPS = ['213', '218'];

// จุดหลังพบแพทย์ที่พยาบาลออกใบนัด: Exit ทั่วไป/นัด/กระดูก/คลินิกพิเศษ, หลังพบแพทย์ med/NCD
// ไม่รวม 199 Exit ARI — ผู้ป่วยที่ผ่านจุดนี้มีนัดต่อแค่ 15% (ตรวจ 23 พ.ย.–2 ธ.ค. 2569)
const OPD_SLIP_DEPS = ['076', '131', '176', '206', '213', '218'];

// จุดที่ผ่านห้องตรวจไปแล้ว: การเงินทุกจุด (SVC_CASHIER_DEPS) + ห้องจ่ายยา 025/203/204 + จุดออกใบนัด (OPD_SLIP_DEPS) + 199 Exit ARI
// ผู้ป่วยที่อยู่จุดนี้ไม่นับเป็น "รอตรวจ" — ใช้ทั้งการ์ดสถานะ (opd_visit_today.php) และรายชื่อ (opd_visit_list.php)
function opd_past_exam_sql(): string
{
    require_once __DIR__ . '/services.php';
    return SVC_CASHIER_DEPS . ", '025', '203', '204', '199', '" . implode("', '", OPD_SLIP_DEPS) . "'";
}

// เงื่อนไขของ visit (alias o) ที่ใช้ทั้งนับบนการ์ด (opd_visit_today.php) และดึงรายชื่อ (opd_visit_list.php)
//  - wheel / bed  : opdscreen.walk_id 3 = รถเข็น, 4 = รถนอน · wheel/bed = Walk-in, appt_* = มาตามนัด (สองชุดรวมกัน = ทั้งหมด)
//  - next_appt    : พบแพทย์แล้วและมีนัดครั้งต่อไปที่ออกจาก visit นี้ (ไม่นับที่ยกเลิก)
//  - wait_slip    : พบแพทย์แล้ว อยู่ที่จุดออกใบนัด ยังไม่มีนัดครั้งต่อไป
//  - lab_draw     : มีใบสั่งแล็บของวันนั้นที่ห้องแล็บยังไม่รับสิ่งส่งตรวจ
//  - lab_result   : ห้องแล็บรับครบแล้วแต่ยังรายงานผลไม่ครบ
//  - home         : ส่งกลับบ้านแล้ว (cur_dep 999) ไม่รวม Admit
//    ไม่นับใบสั่งแม่ที่ไม่มีรายการตรวจ (สถานะค้าง) และแล็บส่งนอก/พยาธิ (ชื่อฟอร์มลงท้าย *) ที่รอผลเป็นวัน
function opd_visit_conditions(): array
{
    $here = "o.an IS NULL AND o.cur_dep IS DISTINCT FROM '999'";
    $seen = "EXISTS (SELECT 1 FROM ovst_service_time sd WHERE sd.vn = o.vn AND sd.ovst_service_time_type_code = 'OPD-DOCTOR' AND " . opd_ignore_sql('sd.depcode') . " AND " . opd_physician_sql('sd') . ")";
    $next = "EXISTS (SELECT 1 FROM oapp oa_n WHERE oa_n.vn = o.vn AND oa_n.nextdate > o.vstdate AND oa_n.oapp_status_id IS DISTINCT FROM 4)";
    $walk = fn(int $id) => "EXISTS (SELECT 1 FROM opdscreen sw WHERE sw.vn = o.vn AND sw.walk_id = $id)";
    $lab = fn(string $cond) => "EXISTS (SELECT 1 FROM lab_head h
        WHERE h.vn = o.vn AND h.order_date = o.vstdate AND COALESCE(h.form_name, '') NOT LIKE '%*' AND $cond
          AND EXISTS (SELECT 1 FROM lab_order l WHERE l.lab_order_number = h.lab_order_number))";
    $draw = $lab("COALESCE(h.lab_receive, 'N') <> 'Y'");

    return [
        // รถนั่ง/รถนอนในการ์ด 2 = เฉพาะ Walk-in (ที่มาตามนัดนับในการ์ด 3 แล้ว ไม่ซ้ำกัน — ตกลง 12 ธ.ค. 2569)
        'wheel'      => $walk(3) . ' AND NOT ' . opd_appt_came_sql(),
        'bed'        => $walk(4) . ' AND NOT ' . opd_appt_came_sql(),
        'appt_wheel' => $walk(3) . ' AND ' . opd_appt_came_sql(),
        'appt_bed'   => $walk(4) . ' AND ' . opd_appt_came_sql(),
        'next_appt'  => "$seen AND $next",
        'wait_slip'  => "$here AND $seen AND o.cur_dep IN ('" . implode("','", OPD_SLIP_DEPS) . "') AND NOT $next",
        'lab_draw'   => "$here AND $draw",
        'lab_result' => "$here AND NOT $draw AND " . $lab("COALESCE(h.confirm_report, 'N') <> 'Y'"),
        // ส่งกลับบ้านแล้ว: ปิด visit ที่ 999 และไม่ Admit (นับซ้อนกับตรวจเสร็จ/ไม่มีบันทึกพบแพทย์)
        'home'       => "o.cur_dep = '999' AND COALESCE(o.an, '') = ''",
    ];
}
