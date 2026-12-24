<?php
require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();   // ข้อมูลของหน้าที่ต้อง login (ยอดรวมเท่านั้น ไม่มีข้อมูลรายคน — รายชื่ออยู่ที่ api/er_wait_list.php)

/*
 * ระยะเวลารอคอยและคุณภาพบริการ ER (แท็บระยะเวลารอคอยของ ER_detail) — รูปแบบแกนหลัก สป. 20 + 70 + 30 = 120 นาที
 * GET ?d1=YYYY-MM-DD&d2=YYYY-MM-DD หรือ ?year=2570 (config/period.php) · &lvl=1,2 (ระดับที่เลือก ว่าง = ทุกระดับรวมไม่ระบุ)
 *     · &lab=all|yes|no (มีสั่ง Lab หรือ X-ray ระหว่างอยู่ ER)
 * SQL ต่อ visit และการคำนวณแต่ละขั้นอยู่ที่ config/er_wait.php (ใช้ร่วมกับรายชื่อ api/er_wait_list.php)
 *
 * ผู้ป่วยที่นับ: er_regist ของช่วงวันที่ (ไม่เกินวันนี้) มีเวลาเข้า ER ไม่นับงานบริการ (er_pt_type 4, 5 ทำแผล/ฉีดยา/ใบรับรองแพทย์)
 *   และไม่นับ Black (ER_NOT_BLACK_SQL) เหมือน LOS ของแท็บภาพรวม (api/er_los.php) · ต่างกันที่แท็บนี้นับรายที่ไม่ระบุระดับด้วย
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
 * หน้าเว็บแสดง Median ทุกจุด (หน้างาน ER ขอ 24 ธ.ค. 2569) · ค่าเฉลี่ยยังส่งใน steps / admit ให้เทียบรายงาน สป.
 * แต่ละขั้นนับเฉพาะรายที่มีเวลาครบทั้งสองจุดและอยู่ในช่วงที่สมเหตุผล (ER_WAIT_MAX · ติดลบ = บันทึกย้อน/ผิดลำดับ ไม่นับ)
 * เป้าหมาย = เกณฑ์ สป. (ER_WAIT_TARGET) · ได้ตามเป้า = เวลา ≤ เป้า ต่อรายที่มีเวลาขั้นนั้น
 */

header('Content-Type: application/json; charset=utf-8');

require_once '../config/period.php';
require_once '../config/cache.php';
require_once '../config/er_wait.php';

try {
    $p = bbh_period();
    $end = min($p['end'], date('Y-m-d'));
    [$lvls, $lab] = er_wait_params();

    api_cache('er_wait_v5_' . $p['key'] . '_' . implode('', $lvls) . '_' . $lab, 5 * 60);
    require_once '../config/database.php';

    $st = $conn->prepare(er_wait_sql());
    $st->execute([':d1' => $p['start'], ':d2' => $end, ':unit' => $p['unit']]);

    $S = array_fill_keys(['triage', 'wait', 'door', 'exam', 'exit', 'total', 'lab', 'admit'], []);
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
        $w = er_wait_steps($r, $lvls, $lab);
        if ($w === null) {
            continue;
        }
        $n++;
        $lv = $w['lv'];
        $T = $w['steps'];
        $labSeen += $w['has_lab'] ? 1 : 0;
        $xraySeen += $w['has_xray'] ? 1 : 0;
        foreach ($T as $k => $v) {
            $v !== null && $S[$k][] = $v;
        }
        // เป้าพบแพทย์ตามระดับของ รพ. (ER_D2D_TARGET ชุดเดียวกับแท็บภาพรวม) — แสดงคู่กับเกณฑ์ สป. 20 นาที
        if ($T['door'] !== null && isset(ER_D2D_TARGET[$lv])) {
            $lvlTimed++;
            $lvlWithin += $T['door'] <= ER_D2D_TARGET[$lv] ? 1 : 0;
        }
        if ($w['admit']) {
            $admitN++;
            $T['total'] !== null && $admitLos[] = $T['total'];
        }

        // กราฟ: รอตรวจตามระดับ · ผู้ป่วยตามชั่วโมงที่มาถึง · แนวโน้มตามช่วงเวลา
        $L = &$byLvl[$lv];
        $L['n'] = ($L['n'] ?? 0) + 1;
        $L['labx'] = ($L['labx'] ?? 0) + ($w['has_lab'] || $w['has_xray'] ? 1 : 0);
        $L['admit'] = ($L['admit'] ?? 0) + ($w['admit'] ? 1 : 0);
        $T['wait'] !== null && $L['wait'][] = $T['wait'];
        $T['door'] !== null && $L['door'][] = $T['door'];
        unset($L);

        $h = (int)$r['h'];
        $byHour[$h]['n']++;
        $T['wait'] !== null && $byHour[$h]['wait'][] = $T['wait'];

        $B = &$byBucket[$r['bucket']];
        $B['n'] = ($B['n'] ?? 0) + 1;
        $T['triage'] !== null && $B['triage'][] = $T['triage'];
        $T['door'] !== null && $B['door'][] = $T['door'];
        $T['wait'] !== null && $B['wait'][] = $T['wait'];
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
            'level' => $lv, 'n' => $x['n'], 'wait' => $med($x['wait'] ?? []), 'wait_n' => count($x['wait'] ?? []),
            'door' => $med($x['door'] ?? []), 'labx_pct' => round($x['labx'] * 100 / $x['n'], 1),
            'admit_pct' => round($x['admit'] * 100 / $x['n'], 1),
        ];
    }

    $trend = [];
    foreach (bbh_period_buckets(['start' => $p['start'], 'end' => $end, 'unit' => $p['unit']]) as $bucket => $label) {
        $x = $byBucket[$bucket] ?? [];
        $trend[] = ['label' => $label, 'start' => $bucket, 'n' => $x['n'] ?? 0, 'triage' => $med($x['triage'] ?? []), 'wait' => $med($x['wait'] ?? []), 'door' => $med($x['door'] ?? [])];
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
            'los_median' => $med($admitLos), 'los_avg' => $avg($admitLos), 'los_n' => count($admitLos),
            'within' => $admitWithin, 'within_pct' => $admitLos ? round($admitWithin * 100 / count($admitLos), 1) : null,
        ],
        'peak' => $peak === null ? null : ['hour' => $peak, 'n' => $byHour[$peak]['n']],
        'levels' => $levels,
        'hours' => array_map(fn($x, $h) => ['hour' => $h, 'n' => $x['n'], 'wait' => $med($x['wait'])], $byHour, array_keys($byHour)),
        'trend' => $trend,
    ], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    api_fail($e, 'er_wait');
}
