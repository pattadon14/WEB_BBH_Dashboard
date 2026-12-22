<?php
/*
 * ชุดคำนวณเวลารอ OPD — ใช้ร่วมกันใน api/opd_service_kpi.php (ตัวเลข) และ api/opd_wait_list.php (รายชื่อ)
 * นิยามทุกขั้นอยู่ที่หัวไฟล์ api/opd_service_kpi.php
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
const SK_LIST = ['d2d', 'wait_scr', 'wait_dr', 'rx', 'total'];   // ขั้นที่เปิดรายชื่อได้ (ช่องเวลารอ OPD หน้าแรก)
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
 * $list = key ใน SK_LIST → คืนรายชื่อ visit ของขั้นนั้นแทนยอดสรุป (api/opd_wait_list.php ต้อง login)
 *   ใช้ CTE ชุดเดียวกับตัวเลข จำนวนแถวจึงเท่ากับจำนวนรายบนการ์ดเสมอ
 */
function sk_query(PDO $conn, array $deps, string $d1, string $d2, array $remote, ?array $scope, string $shift = '', string $dep = '', string $list = ''): array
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
        )";
    $s2 = date('Y-m-d', strtotime("$d2 +1 day"));
    $params = [':d1' => $d1, ':d2' => $d2, ':s1' => $d1, ':s2' => $s2, ':s3' => $d1, ':s4' => $s2,
        ':exits' => $codes(FLOW_EXIT_RX), ':cash' => $lit(SK_CASH_DEPS), ':rx' => $codes(SK_RX_RX),
        ':noscr' => $lit(OPD_NOT_SCREEN_DEPS), ':xscr' => $lit(OPD_EXIT_SCREEN_DEPS), ':proc' => $lit(SK_PROC_DEPS), ':anyt' => $lit(SK_PROC_ANYTIME), ':opd' => $lit(OPD_MAIN_DEPS), ':rm' => $lit($remote), ':sc' => $lit($scope ?? []), ':spx' => $lit($spx), ':spc' => $spc ? 'true' : 'false', ':dep' => $dep];

    if ($list !== '') {
        // [เวลาเริ่ม, เวลาสิ้นสุด, นาที, จุดบริการ, เฉพาะกลุ่มผู้ป่วยทั่วไป] — ค่าคงที่ในโค้ด ไม่มีค่าจากผู้ใช้
        [$from, $to, $m, $at, $genOnly] = $list === 'total'
            ? ['w.reg', 'w.fin', $ttv, 'NULL::text', false]
            : ["w.{$steps[$list][0]}", "w.{$steps[$list][1]}", "w.m_$list", $list === 'd2d' ? 'w.dr_dep' : 'w.' . SK_STATION[$list], $list !== 'd2d'];
        $stmt = $conn->prepare("$sql
        SELECT o.hn, TRIM(COALESCE(pa.pname, '') || COALESCE(pa.fname, '') || ' ' || COALESCE(pa.lname, '')) AS name,
          TO_CHAR(w.reg, 'HH24:MI') reg_at, TO_CHAR($from, 'HH24:MI') from_at, TO_CHAR($to, 'HH24:MI') to_at,
          ($m)::float mins, $at station, w.md, CASE WHEN w.ap THEN 'มาตามนัด' ELSE 'Walk-in' END visit_type
        FROM w JOIN ovst o ON o.vn = w.vn LEFT JOIN patient pa ON pa.hn = o.hn
        WHERE NOT w.rm AND NOT w.wound AND ($m) IS NOT NULL" . ($genOnly ? ' AND NOT w.is_proc AND NOT w.has_lab' : '') . "
        ORDER BY 6 DESC, w.reg");
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    $sql .= "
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
    $stmt = $conn->prepare($sql);
    $stmt->execute($params);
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
