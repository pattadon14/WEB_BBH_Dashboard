<?php
/*
 * ข้อมูล 3D Monitor OPD — GET api/opd_flow.php?d=YYYY-MM-DD
 *
 * แปลงคิวส่งแผนก (opd_dep_queue) + lab_head + xray_report ของแต่ละ visit เป็นเส้นทาง
 * "ช่วงเวลาไหน อยู่จุดบริการไหน" ให้หน้าเว็บขยับหุ่นตามเวลา (เอนจินพอร์ตจาก flow.py ของ opd-dashboard-wnk, MIT)
 *
 * นิยาม (ดูปุ่ม "วิธีคำนวณ" บนหน้าเว็บด้วย):
 *  - ฝั่งผู้ป่วยนัด = มี oapp.visit_vn = vn (มาตามนัด) · ไม่งั้นฝั่ง walk-in
 *  - นับเป็น visit (ovst.vn) ของวันที่เลือก · ไม่รวม visit ที่ admit (ovst.an), pt_subtype ≠ 0 แผนก Telemed/PCU/ไปรษณีย์ และแผนกที่ไม่ใช่ OPD (FLOW_EXCLUDE_DEPS)
 *  - ส่งไปแผนก = ไปรอที่จุดนั้น · รับเข้าห้องตรวจ = อยู่ในห้อง · ส่ง 999 = กลับบ้าน (ยังไม่ส่ง = ยังอยู่ ยกเว้นค้างที่การเงิน/ห้องยา) · เวลาเกินลงทะเบียน + 10 ชม. ไม่นับ
 *
 * ส่งออกเฉพาะเวลา (นาทีนับจากเที่ยงคืน) จุดบริการ เพศ ระดับเร่งด่วน รหัสแผนก จำนวนแพทย์ — ไม่มี vn / HN / ชื่อ
 */

require_once __DIR__ . '/opd_flow_lib.php';
require_once __DIR__ . '/../config/opd.php';   // OPD_NOT_SCREEN_DEPS
require_once __DIR__ . '/../config/cache.php';

$d = flow_date();
$today = date('Y-m-d');
$isToday = $d === $today;

header('Cache-Control: no-store');
api_cache('opd_flow_v40_' . $d, $isToday ? 45 : 3600);
require_once __DIR__ . '/../config/database.php';   // ต่อฐานข้อมูลเฉพาะตอนไม่ได้คำตอบจาก cache

$AREA_IDX = [];
foreach (FLOW_AREAS as $i => $a) {
    $AREA_IDX[$a[0]] = $i;
}

try {
    $deps = flow_deps($conn);
    $m = fn($col) => "EXTRACT(EPOCH FROM $col)/60.0";
    $mt = fn($col) => "EXTRACT(EPOCH FROM ($col - o.vstdate))/60.0";     // timestamp → นาทีนับจากเที่ยงคืนวันที่มา
    // X-Ray กับ Ultrasound อยู่ใน xray_report เดียวกัน — แยกด้วยชื่อรายการ (xray_items) ถ้าตารางมีคอลัมน์ให้
    $xr = 'NULL';
    $us = 'NULL';
    if (flow_has_column($conn, 'xray_report', 'request_time')) {
        $base = "FROM xray_report x WHERE x.vn = o.vn AND x.request_date = o.vstdate";
        if (flow_has_column($conn, 'xray_report', 'xray_items_code') && flow_has_column($conn, 'xray_items', 'xray_items_name')) {
            $isUs = "EXISTS (SELECT 1 FROM xray_items i WHERE i.xray_items_code = x.xray_items_code
                AND i.xray_items_name ~* '(ultra|u/s|อัลตร)')";
            $xr = "(SELECT {$m('MIN(x.request_time)')} $base AND NOT $isUs)";
            $us = "(SELECT {$m('MIN(x.request_time)')} $base AND $isUs)";
        } else {
            $xr = "(SELECT {$m('MIN(x.request_time)')} $base)";
        }
    }

    $sql = "
        SELECT o.vn, {$m('o.vsttime')} reg, o.main_dep md, o.pt_priority pr, p.sex sex, o.doctor dr,
          o.an, o.pt_subtype pst,
          (SELECT MAX(e.er_emergency_level_id) FROM er_regist e WHERE e.vn = o.vn) erl,
          (SELECT {$m('MIN(l.order_time)')} FROM lab_head l WHERE l.vn = o.vn AND l.order_date = o.vstdate) lo,
          (SELECT {$m('MIN(l.receive_time)')} FROM lab_head l WHERE l.vn = o.vn AND l.receive_date = o.vstdate) lr,
          $xr xr, $us us,
          EXISTS (SELECT 1 FROM oapp a WHERE a.visit_vn = o.vn) ap,
          EXISTS (SELECT 1 FROM ovst_service_time t WHERE t.vn = o.vn AND t.ovst_service_time_type_code = 'OPD-SCREEN' AND t.depcode NOT IN ('" . implode("','", OPD_NOT_SCREEN_DEPS) . "') AND " . opd_ignore_sql('t.depcode') . ") has_scr,
          (SELECT json_agg(json_build_array({$mt('t.service_end_datetime')}, t.depcode)) FROM ovst_service_time t
            WHERE t.vn = o.vn AND t.ovst_service_time_type_code = 'OPD-SCREEN' AND t.service_end_datetime IS NOT NULL AND " . opd_ignore_sql('t.depcode') . ") se,
          (SELECT json_build_array({$mt('t.service_begin_datetime')}, t.depcode) FROM ovst_service_time t
            WHERE t.vn = o.vn AND t.ovst_service_time_type_code = 'OPD-RX-ENTRY' AND " . opd_ignore_sql('t.depcode') . " ORDER BY t.service_begin_datetime LIMIT 1) re,
          EXISTS (SELECT 1 FROM ovst_service_time t WHERE t.vn = o.vn AND t.ovst_service_time_type_code = 'OPD-DOCTOR' AND " . opd_ignore_sql('t.depcode') . " AND " . opd_physician_sql('t') . ") has_dr
        FROM ovst o LEFT JOIN patient p ON p.hn = o.hn
        WHERE o.vstdate = :d";
    $stmt = $conn->prepare($sql);
    $stmt->execute([':d' => $d]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // คิวส่งแผนกของทั้งวัน → [vn => [[ส่ง, รับ, เสร็จ, depcode], ...]]
    $qs = $conn->prepare("
        SELECT q.vn, {$mt('q.queue_datetime')} tq, {$mt('q.accept_datetime')} ta, {$mt('q.finish_datetime')} tf, q.depcode
        FROM opd_dep_queue q JOIN ovst o ON o.vn = q.vn
        WHERE o.vstdate = :d AND " . opd_ignore_sql('q.depcode') . " ORDER BY q.vn, q.queue_datetime, q.opd_dep_queue_id");
    $qs->execute([':d' => $d]);
    $queue = [];
    $num = fn($x) => $x === null ? null : round((float) $x, 1);
    while ($q = $qs->fetch(PDO::FETCH_ASSOC)) {
        $queue[$q['vn']][] = [$num($q['tq']), $num($q['ta']), $num($q['tf']), (string) $q['depcode']];
    }

    // Telemed (ผู้ป่วยอยู่นอก รพ.) · FLOW_REMOTE_DEPS=none = วาดทุกคน
    $remoteDeps = flow_remote_deps($deps);

    $unclosed = $isToday ? flow_unclosed($conn, $d) : [];
    $now = $isToday ? (int) date('G') * 60 + (int) date('i') : null;
    $visits = [];
    $remote = [];
    $admitted = 0;
    $depUsed = [];
    foreach ($rows as $r) {
        if (!empty($r['an'])) {
            $admitted++;        // admit จาก OPD/ER — ไม่นับในผัง OPD
            continue;
        }
        if ($r['reg'] === null || in_array((string) $r['md'], FLOW_EXCLUDE_DEPS, true)) {
            continue;
        }
        if (in_array((string) $r['md'], $remoteDeps, true) || (string) ($r['pst'] ?? '0') !== '0') {
            $remote[] = round((float) $r['reg'], 1);    // Telemed / PCU ไม่ได้อยู่ใน รพ.
            continue;
        }
        foreach (['reg', 'lo', 'lr', 'xr', 'us'] as $k) {
            $r[$k] = $num($r[$k]);
        }
        if ($r['lo'] !== null && $r['lr'] !== null && $r['lr'] < $r['lo']) {
            $r['lr'] = null;
        }
        $r['uc'] = isset($unclosed[$r['vn']]);
        $re = json_decode($r['re'] ?? 'null', true);
        $r['re'] = $re ? [$num($re[0]), (string) $re[1]] : null;
        // ซักประวัติเสร็จ ไม่นับจุดหลังพบแพทย์ (Exit, 213/218) ที่บันทึกเป็น OPD-SCREEN และแผนก OPD_NOT_SCREEN_DEPS (config/opd.php)
        $r['se'] = array_values(array_map(fn($x) => $num($x[0]), array_filter(json_decode($r['se'] ?? 'null', true) ?: [],
            fn($x) => $x[0] !== null && !in_array((string) $x[1], OPD_NOT_SCREEN_DEPS, true) && flow_group($deps, $x[1]) !== 'EXIT' && (FLOW_SPC_PLACE[(string) $x[1]][0] ?? '') !== 'SEX')));
        [$segs, $end, $closing] = flow_segments($r, $queue[$r['vn']] ?? [], $deps, $now);
        $stuck = $closing === null ? flow_stuck($segs, $queue[$r['vn']] ?? [], $now !== null && $end > $now ? $now : $end - FLOW_WALK_OUT) : null;
        $md = (string) $r['md'];
        $depUsed[$md] = true;
        $sex = (string) $r['sex'];
        $visits[] = [
            'i' => flow_vid((string) $r['vn']),
            's' => array_map(fn($s) => [$s[0], $AREA_IDX[$s[1]]], $segs),
            'e' => round($end, 1),
            'u' => flow_urgency($r['erl'], $r['pr']),
            'g' => in_array($sex, ['1', '2'], true) ? (int) $sex : 0,
            'd' => $md,
            // บันทึกเวลาครบคู่ = มีทั้งเวลาซักประวัติและแพทย์ตรวจใน ovst_service_time
            'q' => ($r['has_scr'] && $r['has_dr']) ? 1 : 0,
            'a' => $r['ap'] ? 1 : 0,     // ผู้ป่วยนัด
            // แผนกตามคิวใน HOSxP [นาทีที่ส่ง, depcode] — บอกว่าค้างอยู่แผนกไหน ให้ไล่กับหน่วยงานได้ตรงจุด
            'h' => array_values(array_map(fn($x) => [$x[0], $x[3]],
                array_filter($queue[$r['vn']] ?? [], fn($x) => $x[0] !== null && $x[3] !== '999'))),
        ] + ($closing === null ? [] : ['c' => $closing])      // รอปิดสิทธิ์ที่การเงินตั้งแต่นาทีที่
          + ($stuck === null ? [] : ['k' => $stuck]);         // ค้างในระบบตั้งแต่นาทีที่
    }
    usort($visits, fn($a, $b) => strcmp($a['i'], $b['i']));     // เรียงตามรหัสสุ่ม โยงกลับลำดับ vn ไม่ได้
    sort($remote);

    // แผนกในคิววันนี้ที่ถูกวางไว้แต่ละจุด (ทั้งฝั่ง walk-in และฝั่งนัด) — ให้ปุ่ม ⓘ ของแผงจุดบริการบอกที่มา
    $areaDeps = [];
    $qDeps = [];
    foreach ($queue as $qq) {
        foreach ($qq as $x) {
            $qDeps[$x[3]] = true;
        }
    }
    foreach (array_keys($qDeps) as $code) {
        $code = (string) $code;
        if ($code === '999' || flow_group($deps, $code) === 'ROOMX') {
            continue;
        }
        if ($code === FLOW_OB_EXAM_DEP) {    // ผู้ป่วยสูติที่ส่ง 057 อยู่ห้องตรวจสูติ
            $areaDeps['OBD'][$code] = $areaDeps['ROB'][$code] = $deps[$code]['name'] ?? $code;
        }
        foreach ([false, true] as $ap) {
            foreach (array_unique(flow_place($deps, $code, $ap, null)) as $place) {
                if ($place !== null) {
                    $areaDeps[$place][$code] = $deps[$code]['name'] ?? $code;
                }
            }
        }
    }

    $depList = [];
    foreach (array_keys($depUsed) as $code) {
        $depList[] = ['code' => (string) $code, 'name' => $deps[$code]['name'] ?? (string) $code];
    }
    usort($depList, fn($a, $b) => strcmp($a['name'], $b['name']));

    $data = [
        'date' => $d,
        'date_label' => flow_thai_date($d),
        'is_today' => $isToday,
        'areas' => array_map(fn($a) => ['id' => $a[0], 'name' => $a[1], 'target' => $a[2], 'nowait' => $a[0] === 'ER',
            'deps' => array_values($areaDeps[$a[0]] ?? [])], FLOW_AREAS),
        'deps' => $depList,
        'dep_names' => (object) array_map(fn($x) => $x['name'], array_intersect_key($deps, $qDeps + $depUsed)),
        'doctors' => count(array_unique(array_column(flow_exams($conn, $d), 3))),   // ไม่ส่งชื่อออกไป
        'admitted' => $admitted,
        'visits' => $visits,
        'remote' => $remote,
        'generated' => date('H:i:s'),
    ];
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $json;
} catch (Throwable $e) {
    api_fail($e, 'opd_flow');
}
