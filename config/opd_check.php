<?php

/*
 * กระดิ่งแจ้งเตือนหน้า OPD: การบันทึกข้อมูลที่ควรตรวจสอบ (แบบเดียวกับหน้า ER — ผู้ใช้สั่ง 30 ธ.ค. 2569) — ใช้ร่วมกัน:
 *   api/opd_check.php (จำนวนแต่ละเรื่อง) และ api/opd_visit_list.php?type=check (รายชื่อ) — ตัวเลขกับรายชื่อจึงตรงกันเสมอ
 * หลัก: เตือนเฉพาะรายที่ทำให้ตัวเลขบนหน้าเว็บขาดหรือเพี้ยน ไม่ใช่การตัดสินว่าใครทำผิด
 * ผู้ป่วย: visit ชุด OPD ทั้งสองแท็บ ไม่รวมรายที่ไม่ได้มา รพ. (Telemed 178/245, ส่งยาไปรษณีย์ 143)
 * ยังไม่เตือนรายที่ยังไม่จบ: visit ของวันนี้ที่ยังไม่ส่งกลับบ้าน (999) และไม่ Admit
 * ไม่เตือน (ตรวจข้อมูลจริง 30 พ.ย.–29 ธ.ค. 2569):
 *   - ไม่มีบันทึกพบแพทย์เฉย ๆ (~75 ราย/วัน) ส่วนใหญ่มารับยาเดิม/ฟังผล ไม่ได้เข้าห้องตรวจ → เตือนเฉพาะที่มีหลักฐานว่าพบแพทย์
 *   - ส่ง 999 แล้วการเงินดึงกลับมา (ปิดสิทธิ์ช่วงเย็น) มีเวลากลับบ้านแล้ว
 *   - ยังไม่ลงวินิจฉัย: ลงย้อนหลังครบเองใน 2 วัน · มา 2 ครั้งในวันเดียว: ส่วนใหญ่กลับมาจริง
 */

require_once __DIR__ . '/opd.php';

const OPD_CHECK_SCR_GRACE = 10;   // ซักประวัติช้ากว่าแพทย์เกินกี่นาทีจึงเตือน — ค่าที่เสนอ รอหน้างานยืนยัน

const OPD_CHECK_GROUPS = ['time' => 'กระทบเวลารอที่แสดง', 'count' => 'กระทบจำนวนและห้องตรวจที่แสดง', 'ask' => 'รอยืนยันกับหน้างาน (ไม่รวมในตัวเลขบนกระดิ่ง)'];
// key => [กลุ่ม, ชื่อเรื่อง, กระทบตัวเลขไหน]
const OPD_CHECK_RULES = [
    'no_doc'    => ['time', 'น่าจะพบแพทย์แล้ว แต่แพทย์ไม่ได้กดเริ่มตรวจ', 'ไม่ถูกนำไปคิด Door-to-Doctor และขึ้นเป็น "ไม่มีบันทึกพบแพทย์"'],
    'no_scr'    => ['time', 'พบแพทย์แล้ว แต่ไม่มีบันทึกซักประวัติ', 'ไม่ถูกนำไปคิดเวลารอซักประวัติและรอตรวจ'],
    'scr_after' => ['time', 'ซักประวัติหลังแพทย์เริ่มตรวจ', 'เวลารอซักประวัตินานเกินจริง และไม่ถูกนำไปคิดรอตรวจ'],
    'lab_open'  => ['time', 'มีใบสั่ง Lab ที่ห้อง Lab ไม่ได้รับ', 'ไม่ถูกนำไปคิดเวลารอผล Lab'],
    'no_close'  => ['count', 'ไม่ได้ส่งกลับบ้าน (999)', 'ไม่นับใน "กลับบ้านแล้ว" และไม่มีเวลาอยู่ใน รพ.'],
    'doc_place' => ['count', 'แพทย์ไม่ได้เลือกห้องตรวจ OPD', 'ตารางห้องตรวจขึ้นเป็นหอผู้ป่วยหรือจุดรอตรวจ'],
    'scr_end'   => ['ask', 'กดซักประวัติเสร็จหลังแพทย์เริ่มตรวจ', 'ไม่ถูกนำไปคิดเวลารอตรวจ'],
];

// วิธีตรวจและแก้ใน HOSxP (แสดงเหนือรายชื่อ) — ยังไม่เห็นหน้าจอ HOSxP ของหน้างาน OPD จึงไม่ระบุชื่อเมนู
const OPD_CHECK_TIPS = [
    'ค้นด้วย HN และวันที่ในรายชื่อ ให้ตรงครั้งที่มา เพราะบางคนมาหลายครั้งในวันเดียว',
    'เวลาเริ่มและเสร็จของแต่ละขั้น HOSxP ลงให้ตอนกด แก้ย้อนหลังไม่ได้ อย่ากดซ้ำเพื่อให้รายการหาย',
];
const OPD_CHECK_GUIDE = [
    'no_doc' => [
        'check' => ['ผู้ป่วยได้พบแพทย์จริงหรือไม่ ดูจากช่อง "สิ่งที่พบ"'],
        'fix'   => ['พบแพทย์จริง: แก้เวลาย้อนหลังไม่ได้ ให้แจ้งแพทย์กดเริ่มตรวจตอนพบผู้ป่วยในครั้งต่อไป',
                    'ไม่ได้พบแพทย์: ถ้ากลับก่อนตรวจ ให้ลงวินิจฉัยเป็นไม่รอตรวจ (Z53) รายการจะหายไป'],
    ],
    'no_scr' => [
        'check' => ['ผู้ป่วยได้ซักประวัติหรือไม่ และซักที่จุดไหน', 'เครื่องที่ใช้ซักประวัติ login เป็นจุด Exit หรือห้องอื่นอยู่หรือไม่'],
        'fix'   => ['login ผิดจุด: ครั้งต่อไปให้เลือกแผนกเป็นจุดซักประวัติก่อนเริ่มงาน',
                    'ไม่ได้บันทึก: ครั้งต่อไปให้บันทึกซักประวัติก่อนส่งเข้าห้องตรวจ'],
    ],
    'scr_after' => [
        'check' => ['เทียบเวลาซักประวัติกับเวลาแพทย์เริ่มตรวจในช่อง "สิ่งที่พบ"', 'ผู้ป่วยซักประวัติก่อนพบแพทย์จริง แต่บันทึกย้อนหลังหรือไม่'],
        'fix'   => ['แก้เวลาย้อนหลังไม่ได้ ครั้งต่อไปให้บันทึกซักประวัติก่อนส่งเข้าห้องตรวจ'],
    ],
    'lab_open' => [
        'check' => ['ผู้ป่วยได้เจาะเลือดหรือส่งสิ่งส่งตรวจจริงหรือไม่'],
        'fix'   => ['ไม่ได้ตรวจ: ให้ผู้สั่งยกเลิกใบสั่ง Lab',
                    'ตรวจแล้ว: ให้ห้อง Lab รับใบสั่งและรายงานผลให้ครบ'],
    ],
    'no_close' => [
        'check' => ['ผู้ป่วยกลับบ้านแล้วจริงหรือไม่', 'ช่อง "สิ่งที่พบ" บอกจุดสุดท้ายที่ค้างอยู่'],
        'fix'   => ['ค้างที่ห้องจ่ายยา: ห้องจ่ายยาส่งไป 999 กลับบ้าน',
                    'ค้างที่การเงิน: ไม่มียา ให้การเงินส่ง 999 เอง ถ้ามียา ให้ส่งไปห้องจ่ายยา',
                    'ค้างที่จุดอื่น: ให้จุดนั้นส่งต่อหรือส่ง 999 ตามจริง'],
    ],
    'doc_place' => [
        'check' => ['แพทย์ตรวจที่ห้องไหนจริง'],
        'fix'   => ['แก้ย้อนหลังไม่ได้ ให้แจ้งแพทย์เลือกห้องตรวจ OPD ให้ถูกก่อนเริ่มตรวจในครั้งต่อไป'],
    ],
    'scr_end' => [
        'check' => ['พยาบาลเปิดบันทึกซักประวัติค้างไว้ หรือกลับมาแก้หลังส่งเข้าห้องตรวจหรือไม่'],
        'fix'   => ['ยังไม่ต้องแก้ รอข้อตกลงกับหน้างานก่อน'],
    ],
];

/* visit ที่ควรตรวจสอบในช่วงวัน → ['visits' => จำนวน visit ที่ตรวจ, 'dates' => [vn => วันที่มา], 'flags' => [vn => [[key, สิ่งที่พบ], ...]]]
 * คิดสดจาก HOSxP ทุกครั้ง ไม่มีปุ่มให้กดปิดเอง (แบบเดียวกับ ER)
 * dr = แพทย์เริ่มตรวจครั้งแรก ไม่รวมห้อง ER · scr = เริ่มซักประวัติครั้งแรกที่นับ (จุด Exit 076/131 นับเมื่อกดก่อนพบแพทย์) ชุดเดียวกับแท็บเวลารอ
 * left_ = วินิจฉัย Z53 ไม่ได้รับบริการ · room = ถูกส่งเข้าห้องตรวจ (ไม่รวม 029 หน้าห้องตรวจ 10 และ 128 ห้อง EKG) */
function opd_check_flags(PDO $conn, string $d1, string $d2): array
{
    $in  = fn(array $a) => "('" . implode("','", $a) . "')";
    $scr = "x.ovst_service_time_type_code = 'OPD-SCREEN'";
    $doc = "x.ovst_service_time_type_code = 'OPD-DOCTOR' AND d.position_id = 1";
    $opdDoc = "$doc AND x.depcode NOT IN " . $in(OPD_ER_DEPS);
    $real = "$scr AND x.depcode NOT IN " . $in([...OPD_NOT_SCREEN_DEPS, ...OPD_SLIP_DEPS]);
    $exit = "$scr AND x.depcode IN " . $in(OPD_EXIT_SCREEN_DEPS);
    $order = fn(string $tb, string $col) => "EXISTS (SELECT 1 FROM $tb i JOIN doctor di ON di.code = i.$col WHERE i.vn = o.vn AND di.position_id = 1)";
    $st = $conn->prepare("
        SELECT o.vn, o.vstdate, o.vstdate < CURRENT_DATE AS past, o.cur_dep, kc.department AS cur_name,
               COALESCE(o.an, '') <> '' AS adm,
               t.dr, t.dr_dep, kd.department AS dr_name, t.any_dr,
               CASE WHEN t.scx < t.dr THEN LEAST(t.scx, t.scr0) ELSE t.scr0 END AS scr,
               t.end_ok, t.scr_else,
               CASE WHEN t.any_dr IS NULL THEN EXISTS (SELECT 1 FROM vn_stat vs WHERE vs.vn = o.vn AND vs.pdx LIKE 'Z53%') END AS left_,
               CASE WHEN t.any_dr IS NULL THEN {$order('opitemrece', 'doctor')} OR {$order('lab_head', 'doctor_code')} END AS md_order,
               CASE WHEN t.any_dr IS NULL THEN EXISTS (SELECT 1 FROM opd_dep_queue q WHERE q.vn = o.vn AND q.depcode IN ('078', '061', '047', '128')) END AS proc,
               CASE WHEN t.any_dr IS NULL THEN (SELECT MIN(k.department) FROM opd_dep_queue q JOIN kskdepartment k ON k.depcode = q.depcode
                    WHERE q.vn = o.vn AND k.department LIKE '%ห้องตรวจ%' AND q.depcode NOT IN ('029', '128')) END AS room,
               EXISTS (SELECT 1 FROM opd_dep_queue q WHERE q.vn = o.vn AND q.depcode = '999') AS sent_home,
               (SELECT STRING_AGG(DISTINCT h.form_name, ', ') FROM lab_head h
                 WHERE h.vn = o.vn AND COALESCE(h.form_name, '') NOT LIKE '%*' AND COALESCE(h.lab_receive, 'N') <> 'Y'
                   AND EXISTS (SELECT 1 FROM lab_order l WHERE l.lab_order_number = h.lab_order_number)) AS lab_open
        FROM ovst o
        LEFT JOIN LATERAL (
            SELECT z.*, EXISTS (SELECT 1 FROM ovst_service_time x WHERE x.vn = o.vn AND x.service_end_datetime <= z.dr
                                  AND " . opd_ignore_sql('x.depcode') . " AND (($real) OR ($exit))) AS end_ok
            FROM (
                SELECT MIN(x.service_begin_datetime) FILTER (WHERE $doc) AS any_dr,
                       MIN(x.service_begin_datetime) FILTER (WHERE $opdDoc) AS dr,
                       (ARRAY_AGG(x.depcode ORDER BY x.service_begin_datetime) FILTER (WHERE $opdDoc))[1] AS dr_dep,
                       MIN(x.service_begin_datetime) FILTER (WHERE $real) AS scr0,
                       MIN(x.service_begin_datetime) FILTER (WHERE $exit) AS scx,
                       STRING_AGG(DISTINCT ks.department, ', ') FILTER (WHERE $scr) AS scr_else
                FROM ovst_service_time x
                LEFT JOIN doctor d ON d.code = x.doctor
                LEFT JOIN kskdepartment ks ON ks.depcode = x.depcode
                WHERE x.vn = o.vn AND " . opd_ignore_sql('x.depcode') . "
            ) z
        ) t ON TRUE
        LEFT JOIN kskdepartment kc ON kc.depcode = o.cur_dep
        LEFT JOIN kskdepartment kd ON kd.depcode = t.dr_dep
        WHERE o.vstdate BETWEEN :d1 AND :d2 AND o.main_dep IN (" . opd_main_dep_sql() . ")
          AND o.main_dep NOT IN (" . OPD_REMOTE_DEPS_SQL . ")
          AND (o.vstdate < CURRENT_DATE OR o.cur_dep = '999' OR COALESCE(o.an, '') <> '')
    ");
    $st->execute([':d1' => $d1, ':d2' => $d2]);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    $flags = [];
    foreach ($rows as $r) {
        if ($f = opd_check_row($r)) {
            $flags[$r['vn']] = $f;
        }
    }
    return ['visits' => count($rows), 'dates' => array_column($rows, 'vstdate', 'vn'), 'flags' => $flags];
}

/* แถวจาก opd_check_flags() → [[key, สิ่งที่พบ], ...] (ว่าง = ไม่มีอะไรต้องตรวจ) · เรื่องกลุ่ม ask อยู่ท้ายเสมอ */
function opd_check_row(array $r): array
{
    $at = fn(string $t) => date('H:i', strtotime($t)) . ' น.';
    $f = [];

    if ($r['any_dr'] === null && !$r['left_']) {
        // ใบสั่งในชื่อแพทย์ของผู้มาทำหัตถการต่อเนื่อง (ทำแผล ฉีดยา พ่นยา EKG) ไม่ได้แปลว่าพบแพทย์
        if ($r['room'] !== null) {
            $f[] = ['no_doc', 'ถูกส่งเข้า ' . $r['room'] . ($r['md_order'] ? ' และมีใบสั่งของแพทย์' : '')];
        } elseif ($r['md_order'] && !$r['proc']) {
            $f[] = ['no_doc', 'มีรายการที่แพทย์สั่ง (ยา / ค่าบริการ / Lab)'];
        }
    }
    if ($r['dr'] !== null) {
        if ($r['scr'] === null) {
            $f[] = ['no_scr', 'แพทย์เริ่มตรวจ ' . $at($r['dr']) . ($r['scr_else'] === null ? '' : ' มีการกดซักประวัติที่ ' . $r['scr_else'] . ' ซึ่งไม่นับเป็นจุดซักประวัติ')];
        } elseif (strtotime($r['scr']) - strtotime($r['dr']) > OPD_CHECK_SCR_GRACE * 60) {
            $f[] = ['scr_after', 'แพทย์เริ่มตรวจ ' . $at($r['dr']) . ' ซักประวัติ ' . $at($r['scr'])];
        }
    }
    if ($r['lab_open'] !== null) {
        $f[] = ['lab_open', $r['lab_open']];
    }
    if ($r['past'] && !$r['adm'] && $r['cur_dep'] !== '999' && !$r['sent_home']) {
        $f[] = ['no_close', 'ค้างที่ ' . ($r['cur_name'] ?? 'ไม่ระบุจุด')];
    }
    // ห้องตรวจ/คลินิกนอกชุด OPD (เช่น 185 ห้องตรวจ Nephro) ถือว่าเลือกห้องถูกแล้ว
    if ($r['dr'] !== null && (in_array($r['dr_dep'], OPD_WAIT_DEPS, true)
        || (!in_array($r['dr_dep'], OPD_MAIN_DEPS, true) && !preg_match('/ห้องตรวจ|คลินิก|คลีนิก/u', (string)$r['dr_name'])))) {
        $f[] = ['doc_place', 'แพทย์เริ่มตรวจ ' . $at($r['dr']) . ' ที่ ' . ($r['dr_name'] ?? 'ไม่ระบุแผนก')];
    }
    if ($r['dr'] !== null && $r['scr'] !== null && $r['scr'] <= $r['dr'] && !$r['end_ok']) {
        $f[] = ['scr_end', 'เริ่มซักประวัติ ' . $at($r['scr']) . ' แพทย์เริ่มตรวจ ' . $at($r['dr']) . ' ก่อนกดซักประวัติเสร็จ'];
    }
    return $f;
}
