<?php
/*
 * รายชื่อผู้ป่วยเบื้องหลังตัวเลขแท็บ "ระยะเวลารอคอย & คุณภาพบริการ" ของ ER_detail (er_wait.js)
 * GET ?d1=&d2= หรือ ?year= · &lvl= · &lab= (ตัวกรองเดียวกับ api/er_wait.php) · &type=<ชนิด>[&v=<ค่า>]
 *   type = ขั้นเวลา triage|wait|door|exam|exit|total|lab|admit → รายที่มีเวลาขั้นนั้น (ฐานเดียวกับการ์ด) เรียงนานสุดก่อน
 *        · all = ผู้ป่วยทั้งหมด · admitted = Admit ทั้งหมด · admit_los = Admit ที่มีเวลาอยู่ใน ER (ฐานของ Admit ภายใน 120 นาที)
 *        · lvl (v = 0-5) · hour (v = 0-23) · bucket (v = วันแรกของช่องในกราฟแนวโน้ม YYYY-MM-DD)
 * การคำนวณแต่ละขั้นมาจาก config/er_wait.php ชุดเดียวกับตัวเลข — จำนวนแถวจึงเท่ากับฐานบนการ์ด
 *
 * ข้อมูลส่วนบุคคล (PDPA): ต้อง login Provider ID · ไม่ cache
 */

require_once __DIR__ . '/../auth/provider.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');   // รายชื่อผู้ป่วย: ไม่ให้ browser/proxy เก็บสำเนา

if (!provider_is_logged_in()) {
    http_response_code(401);
    echo json_encode(['error' => 'กรุณาเข้าสู่ระบบ Provider ID เพื่อดูรายชื่อผู้ป่วย'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/period.php';
require_once __DIR__ . '/../config/er_wait.php';

const ER_WAIT_STEP_TYPES = ['triage', 'wait', 'door', 'exam', 'exit', 'total', 'lab', 'admit'];
const ER_WAIT_LIST_RULES = ['lvl' => '/^[0-5]$/', 'hour' => '/^([01]?\d|2[0-3])$/', 'bucket' => '/^\d{4}-\d{2}-\d{2}$/'];

try {
    $p = bbh_period();
    $end = min($p['end'], date('Y-m-d'));
    [$lvls, $lab] = er_wait_params();
    $type = (string)($_GET['type'] ?? '');
    $v = (string)($_GET['v'] ?? '');
    $known = in_array($type, ER_WAIT_STEP_TYPES, true) || in_array($type, ['all', 'admitted', 'admit_los'], true)
        || (isset(ER_WAIT_LIST_RULES[$type]) && preg_match(ER_WAIT_LIST_RULES[$type], $v));
    if (!$known) {
        throw new InvalidArgumentException('ไม่รู้จักรายการที่เลือก');
    }

    require_once __DIR__ . '/../config/database.php';
    $st = $conn->prepare(er_wait_sql());
    $st->execute([':d1' => $p['start'], ':d2' => $end, ':unit' => $p['unit']]);

    $keep = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w = er_wait_steps($r, $lvls, $lab);
        if ($w === null) {
            continue;
        }
        $T = $w['steps'];
        $in = match ($type) {
            'all'       => true,
            'admitted'  => $w['admit'],
            'admit_los' => $w['admit'] && $T['total'] !== null,
            'lvl'       => $w['lv'] === (int)$v,
            'hour'      => (int)$r['h'] === (int)$v,
            'bucket'    => $r['bucket'] === $v,
            default     => $T[$type] !== null,   // ขั้นเวลา
        };
        if ($in) {
            $keep[$r['vn']] = ['vstdate' => $r['vstdate'], 'lv' => $w['lv'], 'dch' => $r['dch'] === null ? null : (int)$r['dch']]
                + array_map(fn($m) => $m === null ? null : (int)round($m), $T);
        }
    }

    // ชื่อ/HN ของ visit ที่ผ่านเงื่อนไข (vn เป็นตัวเลขจากฐานข้อมูล)
    $info = [];
    $vns = array_values(array_filter(array_map('strval', array_keys($keep)), fn($x) => ctype_digit($x)));
    foreach (array_chunk($vns, 2000) as $chunk) {
        $q = $conn->prepare("
            SELECT e.vn, o.hn, TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) AS name,
                   vs.age_y AS age, TO_CHAR(e.enter_er_time, 'HH24:MI') AS enter_at, e.er_pt_type AS pt, dt.name AS dch_name
            FROM er_regist e
            JOIN ovst o              ON o.vn = e.vn
            LEFT JOIN patient p      ON p.hn = o.hn
            LEFT JOIN vn_stat vs     ON vs.vn = e.vn
            LEFT JOIN er_dch_type dt ON dt.er_dch_type = e.er_dch_type
            WHERE e.vn = ANY(CAST(:vns AS text[]))
        ");
        $q->execute([':vns' => '{' . implode(',', $chunk) . '}']);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $x) {
            $info[$x['vn']] = $x;
        }
    }

    $PT = [1 => 'ฉุกเฉิน', 2 => 'อุบัติเหตุ', 3 => 'ตรวจโรคทั่วไป'];
    $rows = [];
    foreach ($keep as $vn => $k) {
        $x = $info[$vn] ?? [];
        $rows[] = [
            'vstdate' => $k['vstdate'], 'enter_at' => $x['enter_at'] ?? null, 'hn' => $x['hn'] ?? null,
            'name' => $x['name'] ?? null, 'age' => isset($x['age']) ? (int)$x['age'] : null,
            'lvl' => $k['lv'] === 0 ? 'ไม่ระบุ' : 'ระดับ ' . $k['lv'],
            'pt' => $PT[(int)($x['pt'] ?? 0)] ?? 'ไม่ระบุ',
            // ผลจำหน่ายที่ใช้นับ (ER_DCH_SQL) ชุดเดียวกับแท็บภาพรวม
            'dch' => $k['dch'] === 3 ? 'Admit' : ($k['dch'] === 2 ? 'Refer ส่งต่อ' : ($k['dch'] === null ? 'ยังไม่ลงผล' : ($x['dch_name'] ?? 'รหัส ' . $k['dch']))),
        ] + array_intersect_key($k, array_flip(ER_WAIT_STEP_TYPES));
    }
    // ขั้นเวลา: นานสุดก่อน (ดูคอขวด) · อื่น ๆ ตามเวลาเข้า ER
    if (in_array($type, ER_WAIT_STEP_TYPES, true)) {
        usort($rows, fn($a, $b) => $b[$type] <=> $a[$type]);
    } else {
        usort($rows, fn($a, $b) => [$a['vstdate'], $a['enter_at']] <=> [$b['vstdate'], $b['enter_at']]);
    }

    echo json_encode(['type' => $type, 'targets' => ER_WAIT_TARGET, 'rows' => $rows], JSON_UNESCAPED_UNICODE);

} catch (InvalidArgumentException $e) {
    http_response_code(400);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('er_wait_list: ' . $e->getMessage());   // ไม่ส่งรายละเอียดฐานข้อมูลออกไปหน้าเว็บ
    http_response_code(500);
    echo json_encode(['error' => 'โหลดรายชื่อไม่สำเร็จ'], JSON_UNESCAPED_UNICODE);
}
