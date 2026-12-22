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

require_once __DIR__ . '/opd_service_lib.php';   // เป้า SLA, SQL รายขั้น (ใช้ร่วมกับรายชื่อ api/opd_wait_list.php)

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
