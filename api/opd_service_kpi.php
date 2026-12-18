<?php
/*
 * คุณภาพบริการ OPD (เวลารอ / SLA / Patient Flow / รอเกิน 2 ชม. / Alert) — GET api/opd_service_kpi.php?d1=YYYY-MM-DD&d2=YYYY-MM-DD
 *
 * นิยาม (ตามการบันทึกของบ้านบึง · เป้า SLA จากหัวหน้าทีมนำคุณภาพ 9 ธ.ค. 2569):
 *  - นับเป็น visit (ovst.vn) เฉพาะแผนก OPD (config/opd.php OPD_MAIN_DEPS ตาม main_dep — ไม่รวม ER ทันตกรรม แผนไทย กายภาพ ฯลฯ ผู้ใช้สั่ง 10 ธ.ค. 2569)
 *    ไม่รวม visit ที่ admit (ovst.an), pt_subtype ≠ 0 และแผนก Telemed/PCU/ส่งยาไปรษณีย์
 *    (flow_remote_deps) — ชุดเดียวกับ 3D Monitor
 *  - ขั้น SLA (SK_SLA) — ช่วงที่ติดลบหรือเกิน 360 นาที = กดผิด/ลืมกด ไม่นับ · นับเฉพาะ visit ที่บันทึกครบทั้งสองจุดของขั้นนั้น
 *    รอซักประวัติ = ลงทะเบียน → OPD-SCREEN ครั้งแรก (ไม่นับ OPD_NOT_SCREEN_DEPS ใน config/opd.php · จุด Exit นับเฉพาะ OPD_EXIT_SCREEN_DEPS ที่กดก่อนพบแพทย์
 *                   ช่วงคนแน่นจุด Exit 076/131 เรียกผู้ป่วยมาช่วยซักประวัติ — ผู้ใช้แจ้ง 17 ธ.ค. 2569)
 *    รอตรวจ      = ซักประวัติครั้งแรก (รายการเดียวกับขั้นรอซักประวัติ) เสร็จ → OPD-DOCTOR ครั้งแรกของแพทย์ (doctor.position_id = 1) เริ่ม
 *                  ไม่ใช้ซักประวัติครั้งหลังสุด: พยาบาลจุดรอตรวจ (129/002) เปิดดูผู้ป่วยซ้ำเพื่อดูผลแล็บ ~13 วินาที เกิด OPD-SCREEN ใหม่
 *                  (628 จาก 2,767 visit 9–16 ธ.ค. 2569) · ไม่นับนักกายภาพ/แพทย์แผนไทยที่บันทึก OPD-DOCTOR ก่อนแพทย์ (ผู้ใช้แจ้ง 17 ธ.ค. 2569)
 *                  เจาะ Lab ก่อนพบแพทย์: เริ่มนับเมื่อซักประวัติเสร็จและผลออกแล้ว (ช้ากว่า) — เวลารอผลนับในขั้นรอผล Lab ไม่นับซ้ำ
 *    พบแพทย์     = OPD-DOCTOR ครั้งแรกของแพทย์ (position_id = 1 ไม่รวมห้อง ER OPD_ER_DEPS) เริ่ม → เสร็จ (แพทย์กดบันทึก ส่งออกจากห้องตรวจ)
 *    รอผล Lab    = lab_head สั่งใบแรก → รายงานผลใบสุดท้าย (ต้องยืนยันผลครบทุกใบ confirm_report = 'Y')
 *    Exit        = opd_dep_queue ส่งคิวถึงจุด Exit → จุด Exit กดเสร็จ (ออกใบนัด)
 *    การเงิน     = opd_dep_queue ส่งคิวถึงการเงิน OPD (SK_CASH_DEPS 014/225/200) → การเงินกดเสร็จ · เกิน 60 นาที (SK_CASH_MAX) = ผู้ป่วยออกไปแล้ว การเงินปิดคิวภายหลัง ไม่นับ
 *    รับยา       = ส่งชื่อถึงห้องจ่ายยา (opd_dep_queue คิวห้องยาแรก · ไม่มีคิว = OPD-RX-ENTRY ครั้งแรก) → คิวแรกหลังจากนั้นที่ไม่ใช่ห้องยา
 *                  (999 กลับบ้าน หรือจุดอื่น) — กระบวนการใหม่ (ทีมคุณภาพ 15 ธ.ค. 2569): การเงินส่งชื่อไปห้องจ่ายยา ห้องจ่ายยาจ่ายยาแล้วส่งกลับบ้าน
 *                  ไม่มียา การเงินส่งกลับบ้านเอง (ไม่นับขั้นนี้) · 1–14 ธ.ค. 2569 ก่อนเปลี่ยน: มีคิวห้องยาแค่ ~9% แต่ OPD-RX-ENTRY ตรงกับเวลาคิว (ต่าง < 1 นาที)
 *    รอทำหัตถการ = คิวห้องหัตถการ (SK_PROC_DEPS: 078 ทำแผล/ฉีดยา, 061 พ่นยา Treatment) แถวแรกหลังแพทย์เข้าชื่อ (061 นับแถวแรกแม้ก่อน/ไม่พบแพทย์): ส่งคิวถึง (queue_datetime) → ห้องรับผู้ป่วย (accept_datetime) แถวเดียวกัน
 *                  (ไม่ใช้ finish: ห้องทำแผลปิดคิวรวมตอนปิดห้อง · 1–9 ธ.ค. 2569: 078 accept ครบ 99.6% Median 3 นาที, 061 มี 34 ราย accept ก่อนส่งคิว 15 ราย → ไม่นับในขั้นนี้) · เป้า 15 นาที
 *                  Observe หลังฉีดยา 5–10 นาที ไม่มีบันทึกใน HOSxP
 *  - แต่ละขั้นคืน Median / Mean / Max · ตัวเลขหลัก = Median · ผ่านเป้าเมื่อผู้ป่วยทันเป้า ≥ SK_PASS % (ผู้ใช้กำหนด 11 ธ.ค. 2569 แทนการเทียบ Mean:
 *    Mean ถูกรายรอนานผิดปกติ/ปิดคิวย้อนหลังดึงขึ้น เช่น รับยา Median 11 แต่ Mean 30 นาที) (Min ไม่ส่ง: เป็น 0 แทบทุกขั้น เพราะมีรายที่กดสองจุดพร้อมกัน)
 *  - แถบสีแต่ละขั้น: ทันเป้า (≤ เป้า) / เกินเป้าไม่ถึง 2 เท่า / เกิน 2 เท่าของเป้า — นับราย
 *  - walk-in ห้องทำแผล (มีคิว 078 แต่ไม่พบแพทย์ OPD-DOCTOR และไม่มีคิว 061) = งานของห้องนั้น ไม่ใช่ OPD (ผู้ใช้ยืนยัน 10 ธ.ค. 2569 · 061 นับทุกกรณี 11 ธ.ค.) → ไม่นับทุกส่วนของ API นี้
 *  - กลุ่ม (ทีมคุณภาพให้ประเมินผู้ป่วยหัตถการแยก): gen = ผู้ป่วยทั่วไป · proc = ผู้ป่วยแผนก OPD (OPD_MAIN_DEPS) ที่พบแพทย์แล้ว
 *          ส่งคิวไปห้องหัตถการ 078 ทำแผล/ฉีดยา หรือ 061 พ่นยา Treatment (ผู้ใช้เพิ่ม 061 วันที่ 11 ธ.ค. 2569) · 078 ต้องส่งหลังพบแพทย์ · 061 นับทุกกรณี (ก่อน/หลัง/ไม่พบแพทย์)
 *          มีใบ Lab (lab_head) แยกตามเวลาสั่งใบแรกเทียบแพทย์เข้าชื่อครั้งแรก: lab = สั่งหลังพบแพทย์ (รอผลแล้วกลับพบแพทย์),
 *          pre = สั่งก่อนพบแพทย์หรือไม่พบแพทย์ (เจาะเลือดก่อน) · gen = ไม่มีหัตถการและไม่มีใบ Lab (X-ray/Ultrasound อย่างเดียวอยู่ gen)
 *          หัตถการที่มี Lab นับทั้ง proc และ lab/pre (ผู้ใช้กำหนด 12 ธ.ค. 2569)
 *  - จุดบริการของขั้น (SK_STATION) = จุดที่ผู้ป่วยรออยู่ในขั้นนั้น: รอซักประวัติ = จุดซักประวัติแรก, รอตรวจ = จุดรอตรวจที่ส่งคิวล่าสุดก่อนพบแพทย์ (OPD_WAIT_DEPS 002/250/129/252, ไม่ผ่านจุดรอ = ห้องตรวจแรก), พบแพทย์ = ห้องตรวจแรก
 *    (OPD-DOCTOR), Exit/การเงิน = แผนกที่ส่งคิวถึง, รับยา = ห้องจ่ายยาที่ส่งชื่อถึง (ไม่มีคิว = จุด OPD-RX-ENTRY), Lab = ห้อง Lab จุดเดียว
 *  - รอเกิน 2 ชม. = visit ที่ขั้นใดขั้นหนึ่งเกิน 120 นาที (ไม่เกิน 360) แยกตามขั้น × จุดบริการของขั้น (คอขวด) ทุก visit ไม่แยกกลุ่ม
 *  - เวลารวม = ลงทะเบียน → ขั้นสุดท้ายที่บันทึกเสร็จ นับเฉพาะ 1–600 นาที และ visit ที่จบแล้ว (มี OPD-RX-DISPENSE / OPD-FINANCE
 *    หรือการเงินกดเสร็จ) · ช่วงที่รวมวันนี้ไม่เทียบเวลารวม/จบใน 2 ชม. กับช่วงก่อน (รายที่รอนานยังไม่จบ ค่าจะต่ำกว่าจริง)
 *  - ส่งชำระเงิน = มี OPD-FINANCE หรือมีคิวส่งไปการเงิน OPD (SK_CASH_DEPS)
 *  - ผู้ป่วยนัด = opd_appt_came_sql() ชุดเดียวกับ opd_visit_today.php (ไม่นับนัดกายภาพ clinic 002)
 *  - อัตราผิดนัด = นัดของวันที่ผ่านไปแล้ว ชุดเดียวกับการ์ดนัด (แผนกปลายทางในแท็บ, ไม่ยกเลิก, ไม่ใช่กายภาพ, ผู้ป่วยไม่เสียชีวิต)
 *    มา = ผู้ป่วยมี visit วันนั้น
 * ไม่มีข้อมูลรายบุคคลในผลลัพธ์ จึงไม่ต้อง login (หน้าแรกใช้การ์ดเวลารอ)
 */

require_once __DIR__ . '/opd_flow_lib.php';
require_once __DIR__ . '/../config/opd.php';
require_once __DIR__ . '/../config/prev_day.php';
require_once __DIR__ . '/../config/cache.php';

const SK_MAX_GAP = 360;
// การเงินบ้านบึงปิดคิวที่ค้างตอนเย็น (ห้องทำแผลส่งบัตรตอนปิดห้อง) — 1–5 ธ.ค. 2569: เวลาคิวลดลงเรื่อย ๆ ถึง ~45 นาที แล้วกลับเพิ่ม
// (60–120 นาที 279 ราย, 120–360 นาที 522 ราย ครึ่งหนึ่งปิดหลัง 16:00 และรับคิว→เสร็จในไม่กี่วินาที) = ไม่ใช่เวลารอจริง
const SK_CASH_MAX = 60;
// การเงินของ OPD (ผู้ใช้กำหนด 11 ธ.ค. 2569): 014 ห้องเก็บเงินตรวจโรคทั่วไป, 225 การเงินคลินิกพิเศษ, 200 การเงิน ARI
// การเงินทันตกรรม 053 / กายภาพ 083 / แผนไทย / PCU 234 = งานของจุดนั้น ไม่นับเป็นขั้นการเงินหรือการส่งชำระเงินของ OPD
const SK_CASH_DEPS = ['014', '225', '200'];
// ห้องจ่ายยาทุกจุด (203 OPD, 204 คลินิกพิเศษ, 195 ARI, 202 ผู้ป่วยใน, 025 วัณโรค, 092 เภสัชกรรม …) — จากชื่อแผนก
const SK_RX_RX = '/จ่ายยา|ห้องยา|เภสัช/u';
const SK_MAX_TOTAL = 600;
const SK_OVER = 120;            // รอเกิน 2 ชม.
// [key, ชื่อขั้น, จาก → ถึง, เป้าหมายนาที, แนวทางเมื่อเกินเป้า] — key = คอลัมน์นาทีใน CTE w ของ sk_query()
const SK_SLA = [
    ['wait_scr', 'รอซักประวัติ', 'ลงทะเบียน → เริ่มซักประวัติ', 30, 'เพิ่มจุด/เจ้าหน้าที่ซักประวัติช่วงพีค'],
    ['wait_dr', 'รอตรวจ', 'ซักประวัติเสร็จ → แพทย์เข้าชื่อคนไข้', 30, 'เกลี่ยแพทย์ออกตรวจให้ตรงช่วงผู้ป่วยมาก เริ่มตรวจตรงเวลา'],
    ['dr', 'พบแพทย์', 'แพทย์เข้าชื่อคนไข้ → กดบันทึกส่งออกจากห้องตรวจ', 5, 'ดูแผนกที่ใช้เวลาตรวจนาน / กดบันทึกเสร็จทันทีหลังตรวจ'],
    ['lab', 'รอผล Lab', 'ห้อง Lab รับ Order → ผล Lab ออก ยืนยันผลครบ', 40, 'เร่งรับสิ่งส่งตรวจและยืนยันผลช่วงพีค'],
    ['exit', 'Exit (รอใบนัด)', 'ส่งคิวถึงจุด Exit → จุด Exit กดเสร็จ', 25, 'เพิ่มเจ้าหน้าที่จุดออกใบนัดช่วงพีค'],   // เป้า 25 นาที ผู้ใช้กำหนด 15 ธ.ค. 2569 (เดิม 10)
    ['cash', 'การเงิน', 'ส่งคิวถึงการเงิน OPD (014/225/200) → การเงินกดเสร็จ', 10, 'เปิดช่องรับเงินเพิ่มช่วงพีค'],
    ['rx', 'รับยา', 'ส่งชื่อถึงห้องจ่ายยา → ส่งกลับบ้าน/จุดถัดไป', 20, 'เพิ่มเภสัชกร/ช่องจ่ายยาช่วงพีค'],
    ['proc', 'รอทำหัตถการ', 'ส่งคิวถึงห้องหัตถการ (078 ทำแผล/ฉีดยา, 061 พ่นยา) → ห้องรับผู้ป่วย', 15, 'เพิ่มพยาบาลห้องทำแผล/ฉีดยา/พ่นยาช่วงพีค'],
    // กลุ่มสั่ง Lab หลังพบแพทย์: OPD-DOCTOR เปิดค้างจนแพทย์ประเมินผลเสร็จ จึงแยก "พบแพทย์" เป็นช่วงก่อนสั่ง Lab และช่วงรอกลับพบแพทย์
    // กลับพบแพทย์ = opd_dep_queue ของห้องตรวจแรกที่ queue_datetime หลังผลออก (ส่งคิวกลับห้องตรวจ) — 1–11 ธ.ค. 2569 พบ 125/161 ราย Median 12 นาที
    ['dr_lab', 'พบแพทย์ครั้งแรก', 'แพทย์เข้าชื่อคนไข้ → สั่ง Lab', 5, 'ดูแผนกที่ใช้เวลาตรวจนานก่อนสั่ง Lab'],
    ['redr', 'รอพบแพทย์ครั้งที่ 2', 'ผล Lab ออก → ส่งคิวกลับห้องตรวจ', 30, 'แจ้งห้องตรวจเมื่อผลออก เรียกผู้ป่วยกลับพบแพทย์ทันที'],   // เป้า ผู้ใช้กำหนด 12 ธ.ค. 2569
];
// ขั้นที่แสดงของแต่ละกลุ่ม ตามลำดับเส้นทางของกลุ่มนั้น (ผู้ใช้กำหนด 12 ธ.ค. 2569)
//  gen  ทั่วไป: พบแพทย์ → ใบนัด/การเงิน → รับยา → กลับบ้าน (ไม่มีใบ Lab ไม่มีหัตถการ · X-ray/Ultrasound อย่างเดียวอยู่กลุ่มนี้)
//  proc หัตถการ (มี Lab ด้วยนับทั้งกลุ่มนี้และกลุ่ม Lab)
//  lab  สั่ง Lab หลังพบแพทย์: ตรวจ → รอผล → กลับพบแพทย์ประเมินผล → ใบนัด/การเงิน → รับยา
//  pre  เจาะ Lab ก่อนพบแพทย์ (หรือไม่พบแพทย์) เช่น คลินิกเรื้อรัง — 1–11 ธ.ค. 2569 = 75% ของผู้มีใบ Lab
const SK_GROUP_STEPS = ['gen' => ['wait_scr', 'wait_dr', 'dr', 'exit', 'cash', 'rx'], 'proc' => ['wait_scr', 'wait_dr', 'dr', 'exit', 'cash', 'rx', 'proc'],
    'lab' => ['wait_scr', 'wait_dr', 'dr_lab', 'lab', 'redr', 'exit', 'cash', 'rx'], 'pre' => ['lab', 'wait_scr', 'wait_dr', 'dr', 'exit', 'cash', 'rx']];
const SK_GROUPS = ['gen' => 'ผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ)', 'proc' => 'กลุ่มที่มีทำหัตถการ', 'lab' => 'สั่ง Lab หลังพบแพทย์', 'pre' => 'เจาะ Lab ก่อนพบแพทย์'];
// เป้าเฉพาะกลุ่ม (แทน SK_SLA): เจาะ Lab ก่อนพบแพทย์ รอผล Lab ≤ 60 นาที (ผู้ใช้กำหนด 12 ธ.ค. 2569)
const SK_GROUP_TARGET = ['pre' => ['lab' => 60]];
// เจาะ Lab ก่อนพบแพทย์: รอผล Lab นับจากลงทะเบียน (ผู้ป่วยมาเช้าเพื่อเจาะเลือด รอผล แล้วจึงซักประวัติ/พบแพทย์ — ผู้ใช้กำหนด 17 ธ.ค. 2569)
// กลุ่มอื่น (สั่ง Lab หลังพบแพทย์) นับจากห้อง Lab รับสิ่งส่งตรวจ
const SK_GROUP_DESC = ['pre' => ['lab' => 'ลงทะเบียน → ผล Lab ออก ยืนยันผลครบ']];
// ขั้น → คอลัมน์รหัสจุดบริการใน CTE v (null = Lab จุดเดียว)
const SK_STATION = ['wait_scr' => 'scr_dep', 'wait_dr' => 'w_dep', 'dr' => 'dr_dep', 'lab' => null, 'exit' => 'e_dep', 'cash' => 'c_dep', 'rx' => 'rx_dep', 'proc' => 'p_dep',
    'dr_lab' => 'dr_dep', 'redr' => 'dr_dep'];
const SK_LAB_NAME = 'ห้องปฏิบัติการ (Lab)';
const SK_PROC_DEPS = ['078', '061'];   // 078 คัดกรองห้องทำแผล/ฉีดยา · 061 ห้องพ่นยา Treatment
const SK_PROC_ANYTIME = ['061'];        // นับเข้ากลุ่มหัตถการทุกกรณี: ก่อน/หลัง/ไม่พบแพทย์ (เช่น คลินิก ARI พ่นยาก่อนพบแพทย์) — ผู้ใช้ยืนยัน 11 ธ.ค. 2569
const SK_TARGET_D2D = 60;       // Door-to-Doctor (ลงทะเบียน → แพทย์เข้าชื่อครั้งแรก) ผู้ใช้กำหนด 9 ธ.ค. 2569
// ในเวลาราชการ = จ.–ศ. ที่ไม่ใช่วันหยุด และลงทะเบียน 05:00–15:59 (คลินิกเรื้อรังเริ่มลงทะเบียนตั้งแต่ 05:00 เพื่อเจาะเลือด)
// วันหยุดราชการ = bbh_not_holiday_sql() ใน config/prev_day.php (ชุดเดียวกับการเทียบสัปดาห์ก่อน)
const SK_SHIFTS = ['in' => 'ในเวลาราชการ', 'out' => 'นอกเวลาราชการ'];
// หาวันทำการของช่วงก่อน แล้วส่งเป็นรายการวันที่ — ถ้าใส่ NOT EXISTS วันหยุดต่อแถวใน CTE o ฐานข้อมูลประเมินจำนวนแถวผิด
// เลือกแผนช้า (1-17 ธ.ค. 2569: 75 วินาที เทียบทั้งวัน 3.5 วินาที) จนหน้าเว็บ timeout
function sk_office_sql(PDO $conn, string $d1, string $d2): string
{
    $st = $conn->prepare("SELECT d::date::text FROM generate_series(CAST(:a AS date), CAST(:b AS date), interval '1 day') d
        WHERE EXTRACT(ISODOW FROM d) <= 5 AND " . bbh_not_holiday_sql('d::date'));
    $st->execute([':a' => $d1, ':b' => $d2]);
    $days = array_filter($st->fetchAll(PDO::FETCH_COLUMN), 'bbh_is_date');   // วันที่จากฐานข้อมูล ตรวจรูปแบบก่อนต่อสตริง
    return $days ? "(o.vstdate IN ('" . implode("','", $days) . "') AND o.vsttime >= '05:00' AND o.vsttime < '16:00')" : '(FALSE)';
}
const SK_TARGET_TOTAL = 120;    // เวลารวมเฉลี่ยต่อราย (นาที)
const SK_TARGET_DONE = 80;      // % จบบริการภายใน 2 ชม.
const SK_TARGET_NOSHOW = 10;    // % ผิดนัด
const SK_PASS = 80;             // ผ่านเป้าเมื่อ ≥ 80% ของผู้ป่วยทันเป้าเวลา (ทุกขั้น, Door-to-Doctor, เวลารวม)
const SK_MIN_N = 5;             // ตารางรายแผนก: น้อยกว่านี้ไม่แสดงค่าเฉลี่ย/%
const SK_HOUR_FROM = 6;
const SK_HOUR_TO = 20;

function sk_date(string $key, string $default): string
{
    $d = $_GET[$key] ?? $default;
    return bbh_is_date($d) ? $d : $default;
}

/**
 * คำสั่งเดียว: คำนวณนาทีแต่ละขั้นต่อ visit (CTE w) แล้วสรุป 3 แบบเป็น JSON
 *  rows  = แผนก × ชั่วโมง × นัด/walk-in (รวมต่อใน PHP)  · stats = Median/Mean/Max ต่อกลุ่ม · st = กลุ่ม × ขั้น × จุดบริการ
 *  over  = รอเกิน 2 ชม. ขั้น × จุดบริการ
 */
function sk_query(PDO $conn, array $deps, string $d1, string $d2, array $remote, ?array $scope, string $shift = '', string $dep = ''): array
{
    // แท็บตรวจโรคทั่วไป/คลินิกพิเศษ: visit ที่ส่งคิวไป 213/218 นับเป็นคลินิกพิเศษ (config/opd.php OPD_SPECIAL_EXIT_DEPS) · ภาพรวม = ไม่ย้าย
    $spc = $scope === OPD_SPECIAL_DEPS;
    $spx = ($spc || $scope === OPD_GENERAL_DEPS) ? OPD_SPECIAL_EXIT_DEPS : [];
    // รหัสแผนกเป็นตัวเลข/ตัวอักษรล้วน — ส่งเป็น array literal ของ PostgreSQL
    $lit = fn(array $cs) => '{' . implode(',', array_filter(array_map('strval', $cs), fn($c) => preg_match('/^\w+$/', $c))) . '}';
    $codes = fn($rx) => $lit(array_keys(array_filter($deps, fn($x) => preg_match($rx, $x['name']))));
    $ty = fn($code) => "t.ovst_service_time_type_code = '$code'";
    $ig = 'opd_ignore_sql';
    $ner = "t.depcode NOT IN ('" . implode("','", OPD_ER_DEPS) . "')";   // แพทย์ ER ไม่ใช่ขั้นพบแพทย์ของ OPD   // ไม่นับแถวของแผนก admin (config/opd.php OPD_IGNORE_DEPS)
    $min = fn($a, $b, $max = SK_MAX_GAP) => "CASE WHEN EXTRACT(EPOCH FROM ($b - $a))/60.0 BETWEEN 0 AND $max THEN EXTRACT(EPOCH FROM ($b - $a))/60.0 END";
    $steps = ['wait_scr' => ['reg', 'scr'], 'wait_dr' => ['scre', 'dr'], 'dr' => ['dr', 'dre'], 'lab' => ['lst', 'lr'],
        'exit' => ['eq', 'ef'], 'cash' => ['cq', 'cf'], 'rx' => ['rxin', 'rxout'], 'proc' => ['pq0', 'pa'], 'd2d' => ['reg', 'dr'],
        'dr_lab' => ['dr', 'lo'], 'redr' => ['lr', 'rq']];
    // คอลัมน์นาทีของแต่ละขั้น = m_<key> (ไม่ชนชื่อเวลาเช่น dr)
    $max = ['cash' => SK_CASH_MAX];
    $mcols = implode(', ', array_map(fn($k, $ab) => $min("v.{$ab[0]}", "v.{$ab[1]}", $max[$k] ?? SK_MAX_GAP) . " m_$k", array_keys($steps), $steps));
    // เป้าเป็น SQL ตามกลุ่ม g.g (SK_GROUP_TARGET) · ยังไม่มีเป้า → NULL นับทันเป้า = 0 (sk_bands คืน null)
    $tsql = function ($k, $t) {
        $sql = $t === null ? 'NULL::int' : (string) $t;
        foreach (SK_GROUP_TARGET as $g => $o) {
            if (isset($o[$k])) $sql = "CASE WHEN g.g = '$g' THEN {$o[$k]} ELSE $sql END";
        }
        return "($sql)";
    };
    $stat = [];
    foreach (SK_SLA as [$k, , , $target]) {
        $target = $tsql($k, $target);
        $stat[] = "percentile_cont(0.5) WITHIN GROUP (ORDER BY m_$k) {$k}_p50, AVG(m_$k) {$k}_avg, MAX(m_$k) {$k}_max,
          COUNT(m_$k) {$k}_n, COUNT(*) FILTER (WHERE m_$k <= $target) {$k}_k, COUNT(*) FILTER (WHERE m_$k <= 2 * $target) {$k}_k2";
    }
    // (ขั้น, นาที, รหัสจุดบริการ, เป้า) ต่อ visit
    // $withT: เป้าตามกลุ่ม (ต้องมี g.g) · over_json ไม่แยกกลุ่ม ไม่ใช้เป้า
    $valsOf = fn($withT) => implode(', ', array_map(fn($s) => "('{$s[0]}', w.m_{$s[0]}, " . (SK_STATION[$s[0]] ? 'w.' . SK_STATION[$s[0]] : 'NULL::text') . ", " . ($withT ? $tsql($s[0], $s[3]) : 'NULL::int') . ")", SK_SLA));
    // เฉพาะ visit ที่ถึงจุดจบแล้ว (จ่ายยา/การเงิน) — visit ที่ยังอยู่ระหว่างบริการวันนี้ไม่นับ (fin ยังไม่ใช่เวลาจบจริง)
    $tt = "CASE WHEN w.ended THEN EXTRACT(EPOCH FROM (w.fin - w.reg))/60.0 END";
    $ttv = "CASE WHEN $tt BETWEEN 1 AND " . SK_MAX_TOTAL . " THEN $tt END";
    // shift มาจาก whitelist SK_SHIFTS เท่านั้น
    // ไม่กรองช่วงเวลาใน CTE o: ถ้ากรองที่นั่น ฐานข้อมูลประเมิน o ได้ 1 แถว (จริงหลายพันแถว) แล้วใช้ nested loop
    // สแกน CTE ซ้ำทุกแถว (1-17 ธ.ค. 2569 ในเวลาราชการ 75 วินาที เทียบทั้งวัน 3.5 วินาที) — ติดป้าย off ไว้แล้วกรองที่ CTE w
    $office = $shift === '' ? 'TRUE' : sk_office_sql($conn, $d1, $d2);
    $shiftSql = $shift === 'in' ? 'WHERE v.off' : ($shift === 'out' ? 'WHERE NOT v.off' : '');
    // กลุ่ม: หัตถการ / ทั่วไป (ไม่มีใบ Lab) + มีใบ Lab แยกตามเวลาสั่งเทียบแพทย์เข้าชื่อครั้งแรก · หัตถการที่มี Lab อยู่ 2 กลุ่ม
    $grp = "unnest(array_remove(ARRAY[CASE WHEN w.is_proc THEN 'proc' WHEN NOT w.has_lab THEN 'gen' END,
        CASE WHEN w.has_lab THEN CASE WHEN w.lo >= w.dr THEN 'lab' ELSE 'pre' END END], NULL)) g(g)";
    $sql = "
        WITH p AS (
          SELECT CAST(:exits AS text[]) exits, CAST(:noscr AS text[]) noscr, CAST(:xscr AS text[]) xscr, CAST(:cash AS text[]) cash, CAST(:rx AS text[]) rx,
            CAST(:proc AS text[]) proc, CAST(:anyt AS text[]) anyt, CAST(:opd AS text[]) opd, CAST(:rm AS text[]) rm, CAST(:sc AS text[]) sc, CAST(:spx AS text[]) spx, CAST(:spc AS boolean) spc, CAST(:dep AS text) dep
        ), o AS (
          SELECT o.vn, o.main_dep md, o.vstdate + o.vsttime reg, EXTRACT(HOUR FROM o.vsttime)::int h,
            " . opd_appt_came_sql('o.vn') . " ap, COALESCE(o.main_dep, '') = ANY(p.rm) rm, COALESCE(o.main_dep, '') = ANY(p.opd) opd,
            $office off
          FROM ovst o CROSS JOIN p
          WHERE o.vstdate BETWEEN :d1 AND :d2 AND (o.an IS NULL OR o.an = '')
            AND COALESCE(o.pt_subtype::text, '0') = '0'
            -- แยกแท็บตาม main_dep ยกเว้น visit OPD ที่ส่งคิวไปจุดหลังพบแพทย์คลินิกพิเศษ (213/218) = คลินิกพิเศษ
            AND (cardinality(p.sc) = 0 OR CASE WHEN o.main_dep = ANY(p.opd) AND EXISTS (SELECT 1 FROM opd_dep_queue qx
                WHERE qx.vn = o.vn AND qx.depcode = ANY(p.spx)) THEN p.spc ELSE o.main_dep = ANY(p.sc) END)
            AND (p.dep = '' OR o.main_dep = p.dep)
        ), t AS (
          SELECT t.vn,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND NOT t.depcode = ANY(p.exits) AND NOT t.depcode = ANY(p.noscr)) scr0,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND t.depcode = ANY(p.xscr)) scx,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-DOCTOR')} AND dc.position_id = 1 AND {$ner}) dr,
            (ARRAY_AGG(t.service_end_datetime ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-DOCTOR')} AND dc.position_id = 1 AND {$ner}))[1] dre,
            (ARRAY_AGG(t.service_end_datetime ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND NOT t.depcode = ANY(p.exits) AND NOT t.depcode = ANY(p.noscr)))[1] scr0_end,
            (ARRAY_AGG(t.service_end_datetime ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND t.depcode = ANY(p.xscr)))[1] scx_end,
            (ARRAY_AGG(t.depcode ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND NOT t.depcode = ANY(p.exits) AND NOT t.depcode = ANY(p.noscr)))[1] scr0_dep,
            (ARRAY_AGG(t.depcode ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-SCREEN')} AND t.depcode = ANY(p.xscr)))[1] scx_dep,
            (ARRAY_AGG(t.depcode ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-DOCTOR')} AND dc.position_id = 1 AND {$ner}))[1] dr_dep,
            (ARRAY_AGG(t.depcode ORDER BY t.service_begin_datetime) FILTER (WHERE {$ty('OPD-RX-ENTRY')}))[1] rx_dep,
            MIN(t.service_begin_datetime) FILTER (WHERE {$ty('OPD-RX-ENTRY')}) rxin,
            MAX(t.service_end_datetime) FILTER (WHERE {$ty('OPD-RX-DISPENSE')}) rxout,
            MAX(t.service_end_datetime) FILTER (WHERE t.ovst_service_time_type_code IN
              ('OPD-SCREEN', 'OPD-DOCTOR', 'OPD-RX-ENTRY', 'OPD-RX-DISPENSE', 'OPD-FINANCE', 'OPD-DENTAL', 'OPD-ER')) fin,
            BOOL_OR({$ty('OPD-FINANCE')}) fi, BOOL_OR({$ty('OPD-RX-DISPENSE')}) rxd
          FROM ovst_service_time t LEFT JOIN doctor dc ON dc.code = t.doctor CROSS JOIN p
          WHERE t.service_date BETWEEN :s1 AND :s2 AND t.vn IN (SELECT vn FROM o) AND {$ig('t.depcode')}
          GROUP BY t.vn
        ), se AS (
          -- สำรอง: ซักประวัติครั้งแรกยังไม่ปิดก่อนแพทย์เรียก = ใช้ OPD-SCREEN ที่เสร็จหลังสุดก่อนแพทย์เรียก
          SELECT x.vn, MAX(x.service_end_datetime) scre
          FROM ovst_service_time x JOIN t ON t.vn = x.vn CROSS JOIN p
          WHERE x.service_date BETWEEN :s3 AND :s4 AND x.ovst_service_time_type_code = 'OPD-SCREEN'
            AND NOT x.depcode = ANY(p.noscr) AND (NOT x.depcode = ANY(p.exits) OR x.depcode = ANY(p.xscr)) AND {$ig('x.depcode')} AND x.service_end_datetime <= t.dr
          GROUP BY x.vn
        ), lb AS (
          SELECT vn, MIN(order_date + order_time) lo, MIN(receive_date + receive_time) lrc,
            CASE WHEN BOOL_AND(confirm_report = 'Y' AND report_date IS NOT NULL AND report_time IS NOT NULL)
              THEN MAX(report_date + report_time) END lr
          FROM lab_head WHERE vn IN (SELECT vn FROM o) GROUP BY vn
        ), q AS (
          SELECT q.vn,
            MIN(q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.exits)) eq, MIN(q.finish_datetime) FILTER (WHERE q.depcode = ANY(p.exits)) ef,
            MIN(q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.cash)) cq, MIN(q.finish_datetime) FILTER (WHERE q.depcode = ANY(p.cash)) cf,
            (ARRAY_AGG(q.depcode ORDER BY q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.exits)))[1] e_dep,
            (ARRAY_AGG(q.depcode ORDER BY q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.cash)))[1] c_dep,
            MIN(q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.rx)) rq0,
            (ARRAY_AGG(q.depcode ORDER BY q.queue_datetime) FILTER (WHERE q.depcode = ANY(p.rx)))[1] rq_dep,
            BOOL_OR(q.depcode = ANY(p.proc)) pq, BOOL_OR(q.depcode = ANY(p.anyt)) aq
          FROM opd_dep_queue q CROSS JOIN p WHERE q.vn IN (SELECT vn FROM o) AND {$ig('q.depcode')} GROUP BY q.vn
        ), pr AS (
          -- คิวห้องหัตถการแถวแรกหลังแพทย์เข้าชื่อ (SK_PROC_ANYTIME นับทุกแถว ไม่ต้องพบแพทย์): เวลาส่งคิวและเวลารับจากแถวเดียวกัน
          SELECT DISTINCT ON (z.vn) z.vn, z.depcode p_dep, z.queue_datetime pq0, z.accept_datetime pa
          FROM opd_dep_queue z CROSS JOIN p LEFT JOIN t ON t.vn = z.vn
          WHERE z.vn IN (SELECT vn FROM o) AND z.depcode = ANY(p.proc) AND (z.depcode = ANY(p.anyt) OR z.queue_datetime >= t.dr)
          ORDER BY z.vn, z.queue_datetime
        ), v0 AS (
          -- รับยา: ส่งชื่อถึงห้องจ่ายยา (คิวห้องยาแรก ถ้าไม่มีคิวใช้ OPD-RX-ENTRY ซึ่งเวลาตรงกับคิวห้องยา)
          SELECT o.vn, COALESCE(q.rq0, t.rxin) rxin, COALESCE(q.rq_dep, t.rx_dep) rx_dep
          FROM o LEFT JOIN t ON t.vn = o.vn LEFT JOIN q ON q.vn = o.vn
        ), v AS (
          SELECT o.*, CASE WHEN t.scx < t.dr AND t.scx < COALESCE(t.scr0, t.dr) THEN t.scx ELSE t.scr0 END scr, t.dr, t.dre, v0.rxin, t.fin, GREATEST(COALESCE(CASE WHEN t.scx < t.dr AND t.scx < COALESCE(t.scr0, t.dr) THEN CASE WHEN t.scx_end <= t.dr THEN t.scx_end END
              WHEN t.scr0_end <= t.dr THEN t.scr0_end END, se.scre)
              -- เจาะ Lab ก่อนพบแพทย์: พร้อมพบแพทย์เมื่อผลออกแล้วด้วย (เวลารอผลอยู่ในขั้นรอผล Lab)
              , CASE WHEN lb.lo < t.dr AND lb.lr <= t.dr THEN lb.lr END) scre, lb.lo, lb.lr,
            -- เริ่มรอผล Lab: เจาะ Lab ก่อนพบแพทย์ (กลุ่ม pre) = ลงทะเบียน, อื่น ๆ = ห้อง Lab รับสิ่งส่งตรวจ
            CASE WHEN lb.lo IS NOT NULL AND NOT COALESCE(lb.lo >= t.dr, false) THEN o.reg ELSE lb.lrc END lst, q.eq, q.ef, q.cq, q.cf,
            -- จบ: ห้องจ่ายยาส่งกลับบ้าน (999) หรือส่งไปจุดอื่น = คิวแรกหลังเริ่มที่ไม่ใช่ห้องยา
            (SELECT MIN(z.queue_datetime) FROM opd_dep_queue z CROSS JOIN p
              WHERE z.vn = o.vn AND z.queue_datetime >= v0.rxin AND NOT z.depcode = ANY(p.rx) AND {$ig('z.depcode')}) rxout,
            -- ซักประวัติครั้งแรก: จุด Exit นับเมื่อกดก่อนพบแพทย์และก่อนจุดซักประวัติอื่น
            CASE WHEN t.scx < t.dr AND t.scx < COALESCE(t.scr0, t.dr) THEN t.scx_dep ELSE t.scr0_dep END scr_dep, t.dr_dep, v0.rx_dep, q.e_dep, q.c_dep, pr.p_dep, pr.pq0, pr.pa,
            -- ส่งคิวกลับห้องตรวจแรกหลังผล Lab ออก เฉพาะสั่ง Lab หลังพบแพทย์ (เจาะก่อนพบแพทย์ = คิวพบแพทย์ครั้งแรก ไม่ใช่ครั้งที่ 2, รอเกิน 2 ชม. ไม่แยกกลุ่ม)
            CASE WHEN lb.lo >= t.dr THEN (SELECT MIN(z.queue_datetime) FROM opd_dep_queue z WHERE z.vn = o.vn AND z.depcode = t.dr_dep AND z.queue_datetime > lb.lr) END rq,
            -- จุดรอตรวจที่ส่งคิวล่าสุดก่อนแพทย์เข้าชื่อ ถ้าไม่ผ่านจุดรอใช้ห้องตรวจแรก
            COALESCE((SELECT z.depcode FROM opd_dep_queue z WHERE z.vn = o.vn AND z.depcode IN ('" . implode("','", OPD_WAIT_DEPS) . "')
              AND (t.dr IS NULL OR z.queue_datetime <= t.dr) ORDER BY z.queue_datetime DESC LIMIT 1), t.dr_dep) w_dep,
            (COALESCE(t.fi, false) OR q.cq IS NOT NULL) paid,
            (COALESCE(t.fi, false) OR COALESCE(t.rxd, false) OR q.cf IS NOT NULL) ended,
            (o.opd AND pr.vn IS NOT NULL) is_proc,
            (COALESCE(q.pq, false) AND NOT COALESCE(q.aq, false) AND t.dr IS NULL) wound,   -- walk-in ห้องทำแผล 078 ไม่พบแพทย์ = ไม่ใช่ OPD (061 นับเสมอ)
            (lb.vn IS NOT NULL) has_lab
          FROM o JOIN v0 ON v0.vn = o.vn LEFT JOIN t ON t.vn = o.vn LEFT JOIN se ON se.vn = o.vn LEFT JOIN lb ON lb.vn = o.vn
            LEFT JOIN q ON q.vn = o.vn LEFT JOIN pr ON pr.vn = o.vn
        ), w AS (
          SELECT v.*, $mcols, EXTRACT(EPOCH FROM (v.cf - v.cq))/60.0 > " . SK_CASH_MAX . " cash_late FROM v $shiftSql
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
            FROM w WHERE NOT w.wound GROUP BY w.md, w.h, w.ap) r) rows_json,
          (SELECT json_agg(r) FROM (
            SELECT g.g, COUNT(*) c, COUNT(*) FILTER (WHERE w.is_proc) c_proc, COUNT(*) FILTER (WHERE w.cash_late) cash_late, " . implode(', ', $stat) . ",
              AVG($ttv) tt_avg, percentile_cont(0.5) WITHIN GROUP (ORDER BY $ttv) tt_p50, COUNT($ttv) tt_n,
              COUNT(*) FILTER (WHERE $ttv <= " . SK_TARGET_TOTAL . ") tt_k, COUNT(*) FILTER (WHERE $ttv <= 2 * " . SK_TARGET_TOTAL . ") tt_k2
            FROM w CROSS JOIN LATERAL $grp
            WHERE NOT w.rm AND NOT w.wound GROUP BY g.g) r) stats_json,
          (SELECT json_agg(r) FROM (
            SELECT g.g, s.k, s.d, COUNT(*) n, AVG(s.m) av, percentile_cont(0.5) WITHIN GROUP (ORDER BY s.m) p50, MAX(s.m) mx,
              COUNT(*) FILTER (WHERE s.m <= s.t) ok, COUNT(*) FILTER (WHERE s.m > " . SK_OVER . ") o2
            FROM w CROSS JOIN LATERAL $grp CROSS JOIN LATERAL (VALUES " . $valsOf(true) . ") s(k, m, d, t)
            WHERE NOT w.rm AND NOT w.wound AND s.m IS NOT NULL GROUP BY g.g, s.k, s.d) r) st_json,
          (SELECT json_agg(r) FROM (
            SELECT s.k, s.d, GROUPING(s.k, s.d) gs, COUNT(DISTINCT w.vn) n, MAX(s.m) mx, percentile_cont(0.5) WITHIN GROUP (ORDER BY s.m) p50
            FROM w CROSS JOIN LATERAL (VALUES " . $valsOf(false) . ") s(k, m, d, t)
            WHERE s.m > " . SK_OVER . " AND NOT w.rm AND NOT w.wound
            GROUP BY GROUPING SETS ((s.k, s.d), (s.k), ())) r) over_json,
          -- daily trend: same definition as the top cards (in-hospital visits, D2D 0-360, total 1-600 min)
          (SELECT json_agg(r ORDER BY r.d) FROM (
            SELECT w.reg::date d, COUNT(*) c, percentile_cont(0.5) WITHIN GROUP (ORDER BY w.m_d2d) d2d, COUNT(w.m_d2d) d2d_n,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY $ttv) tt, COUNT($ttv) tt_n
            FROM w WHERE NOT w.rm AND NOT w.wound GROUP BY 1) r) day_json,
          -- Median ทั้งช่วง (ทุกกลุ่ม) ของการ์ดบน Door-to-Doctor / เวลารวม
          (SELECT json_build_object('d2d', percentile_cont(0.5) WITHIN GROUP (ORDER BY w.m_d2d), 'tt', percentile_cont(0.5) WITHIN GROUP (ORDER BY $ttv))
            FROM w WHERE NOT w.rm AND NOT w.wound) med_json,
          (SELECT COUNT(*) FROM w WHERE w.wound AND NOT w.rm) skip_n";
    $s2 = date('Y-m-d', strtotime("$d2 +1 day"));
    $stmt = $conn->prepare($sql);
    $stmt->execute([':d1' => $d1, ':d2' => $d2, ':s1' => $d1, ':s2' => $s2, ':s3' => $d1, ':s4' => $s2,
        ':exits' => $codes(FLOW_EXIT_RX), ':cash' => $lit(SK_CASH_DEPS), ':rx' => $codes(SK_RX_RX),
        ':noscr' => $lit(OPD_NOT_SCREEN_DEPS), ':xscr' => $lit(OPD_EXIT_SCREEN_DEPS), ':proc' => $lit(SK_PROC_DEPS), ':anyt' => $lit(SK_PROC_ANYTIME), ':opd' => $lit(OPD_MAIN_DEPS), ':rm' => $lit($remote), ':sc' => $lit($scope ?? []), ':spx' => $lit($spx), ':spc' => $spc ? 'true' : 'false', ':dep' => $dep]);
    $r = $stmt->fetch(PDO::FETCH_ASSOC);
    $dec = fn($j) => json_decode($j ?? 'null', true) ?: [];
    return ['rows' => $dec($r['rows_json']), 'stats' => $dec($r['stats_json']), 'st' => $dec($r['st_json']), 'over' => $dec($r['over_json']), 'days' => $dec($r['day_json']), 'med' => $dec($r['med_json']), 'skip' => (int) $r['skip_n']];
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
        'd2d_ok' => $pct($t['d2d_k'], $t['d2d_n']), 'rx_avg' => $avg($t['rx_s'], $t['rx_n']), 'rx_n' => (int) $t['rx_n']];
}

/** แถบสี: % ทันเป้า / เกินไม่ถึง 2 เท่า / เกิน 2 เท่า จากจำนวนราย n, ทัน k, ไม่เกิน 2 เท่า k2 */
function sk_bands(int $n, $k, $k2): array
{
    $p = fn($v) => $n ? round($v * 100 / $n, 1) : null;
    return ['ok_pct' => $p((int) $k), 'mid_pct' => $p((int) $k2 - (int) $k), 'bad_pct' => $p($n - (int) $k2)];
}

/** แถวสถิติของกลุ่มหนึ่ง (ไม่แยกแผนก) → ขั้น SLA พร้อม Median/Mean/Max + แถบสี */
function sk_steps(?array $s, string $g): array
{
    $r = fn($v) => $v === null ? null : (int) round((float) $v);
    $out = [];
    $def = array_column(SK_SLA, null, 0);
    foreach (SK_GROUP_STEPS[$g] as $k) {   // ลำดับตามเส้นทางของกลุ่ม
        [, $label, $desc, $target] = $def[$k];
        $desc = SK_GROUP_DESC[$g][$k] ?? $desc;
        $target = SK_GROUP_TARGET[$g][$k] ?? $target;
        $n = (int) ($s["{$k}_n"] ?? 0);
        $out[] = ['key' => $k, 'label' => $label, 'desc' => $desc, 'target' => $target, 'n' => $n,
            'p50' => $r($s["{$k}_p50"] ?? null), 'avg' => $r($s["{$k}_avg"] ?? null), 'max' => $r($s["{$k}_max"] ?? null)]
            + ($target === null ? ['ok_pct' => null, 'mid_pct' => null, 'bad_pct' => null] : sk_bands($n, $s["{$k}_k"] ?? 0, $s["{$k}_k2"] ?? 0))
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

// scope=general|special = เฉพาะ visit ของแท็บนั้น (config/opd.php) · ไม่ส่ง = แผนก OPD ทั้งหมด (แท็บเวลารอ, หน้าแรก)
$scope = in_array($_GET['scope'] ?? '', ['general', 'special'], true) ? $_GET['scope'] : 'all';
$scopeDeps = opd_dep_list($scope);
$shift = isset(SK_SHIFTS[$_GET['shift'] ?? '']) ? $_GET['shift'] : '';
// dep = คลินิก (main_dep แผนกที่ลงทะเบียน) ในการ์ด SLA — รับเฉพาะรหัสในชุด OPD (ใช้ทำ cache key ด้วย)
$dep = in_array($_GET['dep'] ?? '', OPD_MAIN_DEPS, true) ? $_GET['dep'] : '';
header('Cache-Control: no-store');
api_cache("opd_service_kpi_v40_{$d1}_{$d2}" . ($scope === 'all' ? '' : "_$scope") . ($shift ? "_$shift" : '') . ($dep ? "_d$dep" : ''), $d2 === $today ? 300 : 3600);
require_once __DIR__ . '/../config/database.php';   // ต่อฐานข้อมูลเฉพาะตอนไม่ได้คำตอบจาก cache

try {
    $deps = flow_deps($conn);
    // ผู้ป่วยไม่ได้มา รพ. (Telemed, PCU, ส่งยาไปรษณีย์) — ตัดด้วยกฎเดียวกับ 3D Monitor · บ้านบึงไม่ได้ใช้ pt_subtype
    $remote = flow_remote_deps($deps);
    $md = fn($r) => (string) ($r['md'] ?? '');
    // scope ตัดใน SQL แล้ว · แถวรายแผนกยังมี Telemed/PCU (นับจำนวนที่ตัดออก) — สถิติขั้น SLA/รอเกิน 2 ชม. ตัดใน SQL
    $inHosp = fn($rs) => array_values(array_filter($rs, fn($r) => !in_array($md($r), $remote, true)));
    $q = sk_query($conn, $deps, $d1, $d2, $remote, $scopeDeps, $shift, $dep);
    $rows = $inHosp($q['rows']);
    $remoteN = sk_sum($q['rows'])['count'] - sk_sum($rows)['count'];
    $cur = sk_sum($rows);
    $pq = sk_query($conn, $deps, $p1, $p2, $remote, $scopeDeps, $shift, $dep);
    $prev = sk_sum($inHosp($pq['rows']));
    $delta = fn($a, $b) => ($a === null || !$b) ? null : round(($a - $b) * 100 / $b, 1);
    $apptN = sk_sum($rows, fn($r) => !empty($r['ap']))['count'];

    $partial = $d2 === $today;   // วันนี้ยังไม่จบวัน
    $sla = [];
    $slaN = [];
    $fromProc = [];
    $totals = [];
    $rnd = fn($v) => $v === null ? null : (int) round((float) $v);
    foreach (SK_GROUPS as $g => $_) {
        $s = current(array_filter($q['stats'], fn($x) => $x['g'] === $g)) ?: null;
        // Median ช่วงก่อนหน้า (ยาวเท่ากัน กลุ่มเดียวกัน) → การ์ด SLA แสดงลูกศรเทียบ
        $ps = current(array_filter($pq['stats'], fn($x) => $x['g'] === $g)) ?: null;
        $prevP50 = array_column(sk_steps($ps, $g), 'p50', 'key');
        $sla[$g] = array_map(fn($x) => $x + ['p50_prev' => $prevP50[$x['key']] ?? null], sk_steps($s, $g));
        $slaN[$g] = (int) ($s['c'] ?? 0);
        $fromProc[$g] = (int) ($s['c_proc'] ?? 0);
        $tn = (int) ($s['tt_n'] ?? 0);
        $totals[$g] = ['target' => SK_TARGET_TOTAL, 'n' => $tn, 'avg' => $rnd($s['tt_avg'] ?? null), 'p50' => $rnd($s['tt_p50'] ?? null),
            'p50_prev' => $partial ? null : $rnd($ps['tt_p50'] ?? null)]
            + sk_bands($tn, $s['tt_k'] ?? 0, $s['tt_k2'] ?? 0);
    }

    // จุดบริการของแต่ละขั้น (Popup): กลุ่ม → ขั้น → จุด เรียงจำนวนมากไปน้อย
    $stName = fn($k, $d) => $k === 'lab' ? SK_LAB_NAME : ($deps[(string) $d]['name'] ?? ((string) $d ?: 'ไม่ระบุจุด'));
    $stations = [];
    foreach ($q['st'] as $x) {
        $n = (int) $x['n'];
        $stations[$x['g']][$x['k']][] = ['name' => $stName($x['k'], $x['d']), 'n' => $n, 'p50' => $rnd($x['p50']), 'avg' => $rnd($x['av']),
            'max' => $rnd($x['mx']), 'ok_pct' => $n ? round($x['ok'] * 100 / $n, 1) : null, 'over2' => (int) $x['o2']];
    }
    foreach ($stations as &$byStep) {
        foreach ($byStep as &$list) {
            usort($list, fn($a, $b) => $b['n'] <=> $a['n']);
        }
    }
    unset($byStep, $list);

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
            $overRows[] = ['key' => $o['k'], 'name' => $stName($o['k'], $o['d']),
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
        // ค่าเฉลี่ย/% จากน้อยกว่า 5 ราย แกว่งมาก (เช่น 1 ราย = ทันเป้า 100%) → ไม่แสดง
        $few = fn($n) => $n < SK_MIN_N;
        $depRows[] = ['code' => $code, 'name' => $deps[$code]['name'] ?? ($code ?: 'ไม่ระบุแผนก'), 'count' => $s['count'],
            'seen' => $s['seen'], 'd2d' => $few($s['d2d_n']) ? null : $s['d2d'], 'd2d_ok' => $few($s['d2d_n']) ? null : $s['d2d_ok'],
            'rx' => $few($s['rx_n']) ? null : $s['rx_avg'], 'total' => $few($s['fin']) ? null : $s['total']];
    }
    usort($depRows, fn($a, $b) => $b['count'] <=> $a['count']);

    // นัดหมาย: วันที่ผ่านไปแล้วเท่านั้น (นัดวันนี้ยังมาได้อีก แยกแสดง)
    $stmt = $conn->prepare("
        SELECT COUNT(*) FILTER (WHERE a.nextdate < :t1) booked,
          COUNT(*) FILTER (WHERE a.nextdate < :t2 AND EXISTS (SELECT 1 FROM ovst o WHERE o.hn = a.hn AND o.vstdate = a.nextdate)) came,
          COUNT(*) FILTER (WHERE a.nextdate >= :t3) tb,
          COUNT(*) FILTER (WHERE a.nextdate >= :t4 AND EXISTS (SELECT 1 FROM ovst o WHERE o.hn = a.hn AND o.vstdate = a.nextdate)) tc
        FROM oapp a WHERE a.nextdate BETWEEN :d1 AND :d2
          AND a.oapp_status_id IS DISTINCT FROM 4
          AND " . opd_appt_clinic_sql('a') . "
          AND a.depcode IN (" . opd_dep_sql($scope) . ")
          AND NOT EXISTS (SELECT 1 FROM patient pd WHERE pd.hn = a.hn AND pd.death IS NOT NULL AND pd.death <> 'N')");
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
    // ขั้นเวลา + เวลารวม + จบใน 2 ชม. ใช้กลุ่มผู้ป่วยทั่วไปชุดเดียวกัน (ตรงกับการ์ด SLA ค่าตั้งต้น)
    // ผ่าน = ผู้ป่วยทันเป้า ≥ SK_PASS % · ratio = SK_PASS / % ทันเป้า (ทัน 50% → 1.6 เร่งด่วน)
    $ratio = fn($pct) => $pct ? SK_PASS / $pct : 2;
    foreach ($sla['gen'] as $s) {
        if ($s['ok_pct'] !== null) {
            // พบแพทย์ = เวลาที่แพทย์ตรวจ ไม่ใช่เวลารอ — เกินเป้าแค่เฝ้าระวัง ไม่ขึ้นเร่งด่วน
            $isDr = $s['key'] === 'dr';
            $add($isDr ? 'พบแพทย์ (เวลาตรวจ ไม่ใช่เวลารอ)' : $s['label'], "ทันเป้า {$s['ok_pct']}% (Median {$s['p50']} นาที)",
                '≥ ' . SK_PASS . "% ไม่เกิน {$s['target']} นาที", $s['ok_pct'] < SK_PASS,
                $isDr ? min(1.49, $ratio($s['ok_pct'])) : $ratio($s['ok_pct']), $action[$s['key']]);
        }
    }
    $tg = $totals['gen'];
    if ($tg['ok_pct'] !== null) {   // ok_pct ของเวลารวม = % ไม่เกิน 120 นาที = จบภายใน 2 ชม.
        $add('จบบริการภายใน 2 ชม.', "{$tg['ok_pct']}%", '≥ ' . SK_TARGET_DONE . '%', $tg['ok_pct'] < SK_TARGET_DONE,
            SK_TARGET_DONE / max($tg['ok_pct'], 1), 'ลดเวลารอขั้นที่เกินเป้า');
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
            'label' => $d1 === $d2 ? flow_thai_date($d1) : flow_thai_date($d1) . ' – ' . flow_thai_date($d2),
            'shift' => $shift, 'shift_label' => SK_SHIFTS[$shift] ?? 'ทุกช่วงเวลา'],
        'kpi' => [
            // วันนี้ยังไม่จบวัน — จำนวน visit เทียบช่วงก่อนที่ครบวันไม่ได้
            'visits' => $cur['count'], 'visits_delta' => $partial ? null : $delta($cur['count'], $prev['count']),
            'appt' => $apptN, 'walkin' => $cur['count'] - $apptN, 'remote' => $remoteN,
            // Median ทั้งช่วง · เทียบช่วงก่อนด้วย Median · d2d_ok = % ทันเป้า Door-to-Doctor
            'total' => $rnd($q['med']['tt'] ?? null), 'total_delta' => $partial ? null : $delta($rnd($q['med']['tt'] ?? null), $rnd($pq['med']['tt'] ?? null)),
            'd2d' => $rnd($q['med']['d2d'] ?? null), 'd2d_delta' => $delta($rnd($q['med']['d2d'] ?? null), $rnd($pq['med']['d2d'] ?? null)), 'd2d_ok' => $cur['d2d_ok'],
            'done' => $cur['done'], 'done_prev' => $partial ? null : $prev['done'], 'fin' => $cur['fin'], 'partial' => $partial,
            'noshow' => $noshowRate,
        ],
        // Door-to-Doctor แยกจากขั้น SLA (เป้าเดิม) — หน้าแรกใช้
        'd2d' => ['label' => 'Door-to-Doctor', 'target' => SK_TARGET_D2D, 'avg' => $cur['d2d'], 'p50' => $rnd($q['med']['d2d'] ?? null), 'n' => $cur['d2d_n'], 'ok_pct' => $cur['d2d_ok']],
        'steps' => $sla['gen'],   // หน้าแรก: ผู้ป่วยทั่วไป
        'sla' => $sla,
        'totals' => $totals,
        'stations' => $stations,
        // from_proc = ผู้ป่วยหัตถการที่นับซ้ำในกลุ่ม Lab (lab/pre) · gen + proc + lab + pre - from_proc ของ lab/pre = ผู้ป่วยทุกราย
        'groups' => array_map(fn($g, $name) => ['key' => $g, 'name' => $name, 'count' => $slaN[$g]]
            + (in_array($g, ['lab', 'pre'], true) ? ['from_proc' => $fromProc[$g]] : []), array_keys(SK_GROUPS), SK_GROUPS),
        'wound_walkin' => $q['skip'],   // walk-in ห้องหัตถการ ไม่พบแพทย์ ที่ไม่นับ
        'over2' => ['visits' => $overN, 'steps' => $overSteps, 'rows' => $overRows],
        'funnel' => [$f('ลงทะเบียน', $cur['count']), $f('ซักประวัติ', $cur['scr']), $f('พบแพทย์', $cur['seen']),
            $f('ห้องยา', $cur['rx']), $f('ส่งชำระเงิน', $cur['paid']), $f('จบบริการ', $cur['fin'])],
        'trend' => array_map(fn($x) => ['d' => $x['d'], 'count' => (int) $x['c'], 'd2d' => $rnd($x['d2d']), 'd2d_n' => (int) $x['d2d_n'],
            'total' => $rnd($x['tt']), 'total_n' => (int) $x['tt_n']], $q['days']),
        'hours' => array_values($hours),
        'off_hours' => $off,
        'deps' => array_slice($depRows, 0, 20),
        // รายการคลินิกทั้งหมดของขอบเขตนี้ (ตัวเลือกในการ์ด SLA) · dep = คลินิกที่เลือกอยู่
        'clinics' => array_map(fn($r) => ['code' => $r['code'], 'name' => $r['name'], 'count' => $r['count']], $depRows), 'dep' => $dep,
        'appt' => ['booked' => $a['booked'], 'came' => $a['came'], 'noshow' => $a['booked'] - $a['came'],
            'today_booked' => $a['tb'], 'today_came' => $a['tc']],
        'alerts' => array_slice($alerts, 0, 10),
        'targets' => ['total' => SK_TARGET_TOTAL, 'done' => SK_TARGET_DONE, 'noshow' => SK_TARGET_NOSHOW, 'd2d' => SK_TARGET_D2D, 'pass' => SK_PASS],
        'generated' => date('H:i'),
    ];
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $json;
} catch (Throwable $e) {
    api_fail($e, 'opd_service_kpi');
}
