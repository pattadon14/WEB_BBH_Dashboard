<?php

/*
 * เวลาเข้า ER ถึงพบแพทย์ (Door-to-Doctor) แยกตามระดับความเร่งด่วน — ?date=YYYY-MM-DD (ค่าเริ่มต้นวันนี้)
 * นิยามเวลา: ER_D2D_SQL ใน config/er.php
 * นับเป็นครั้ง เฉพาะ visit ที่ ER คัดกรองแล้ว (มีระดับ และมีประเภทผู้ป่วย) เหมือนต้นแบบ
 * median / avg = นาทีของรายที่มีเวลาพบแพทย์ (หน้าเว็บแสดง Median) · doc_median = นับเฉพาะแพทย์กดเริ่มตรวจ
 * first = เวลาแรกมาจากแหล่งไหนกี่ราย (doc แพทย์กดเริ่มตรวจ / lab / xray / rx) · within = จำนวนที่พบแพทย์ทันเป้า (≤ ER_D2D_TARGET)
 * ยอดรวมเท่านั้น ไม่มีข้อมูลรายคน
 */

require_once '../config/cache.php';
date_default_timezone_set('Asia/Bangkok');
api_cache_by_date('er_d2d_v2', 300);
require_once '../config/database.php';
require_once '../config/er.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $today = date('Y-m-d');
    $date  = $_GET['date'] ?? $today;
    if (!bbh_is_date($date) || $date > $today) {
        throw new InvalidArgumentException('วันที่ไม่ถูกต้อง');
    }

    $level = ER_LEVEL_SQL;
    $src   = implode(', ', array_map(fn($k, $s) => "$s AS $k", array_keys(ER_D2D_SRC), ER_D2D_SRC));
    $st = $conn->prepare("
        SELECT $level AS lvl, $src
        FROM er_regist e
        LEFT JOIN er_emergency_type et ON et.er_emergency_type = e.er_emergency_type
        WHERE e.vstdate = :d AND e.enter_er_time IS NOT NULL
          AND (e.er_emergency_level_id IS NOT NULL OR e.er_emergency_type IS NOT NULL)
          AND e.er_pt_type IS NOT NULL
    ");
    $st->execute([':d' => $date]);

    $g = [];
    $first = [];
    $doc = [];
    $median = function (array $a) {
        sort($a);
        $c = count($a);
        return $c ? ($a[intdiv($c - 1, 2)] + $a[intdiv($c, 2)]) / 2 : null;
    };
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $lv = (int)$r['lvl'];
        if ($lv < 1 || $lv > 5) {
            continue;   // Black / ไม่ระบุระดับ: ไม่มีเป้าหมายเวลาพบแพทย์
        }
        // เวลาพบแพทย์ = แหล่งที่เร็วที่สุด (= ER_D2D_SQL) · เท่ากันถือว่าแพทย์กดเริ่มตรวจก่อน
        $t = array_map('intval', array_filter(array_intersect_key($r, ER_D2D_SRC), fn($x) => $x !== null));
        $g[$lv][] = $t ? min($t) : null;
        if ($t) {
            $k = array_search(min($t), $t, true);
            $first[$lv][$k] = ($first[$lv][$k] ?? 0) + 1;
        }
        if (isset($t['doc'])) {
            $doc[$lv][] = $t['doc'];
        }
    }

    $items = [];
    foreach (ER_D2D_TARGET as $lv => $tgt) {
        $all   = $g[$lv] ?? [];
        $times = array_values(array_filter($all, fn($x) => $x !== null));
        $items[] = [
            'level'  => $lv,
            'n'      => count($all),
            'timed'  => count($times),
            'median' => $median($times),
            'doc_median' => $median($doc[$lv] ?? []),
            'first'  => ($first[$lv] ?? []) + ['doc' => 0, 'lab' => 0, 'xray' => 0, 'rx' => 0],
            'avg'    => $times ? round(array_sum($times) / count($times), 1) : null,
            'within' => count(array_filter($times, fn($x) => $x <= $tgt)),
            'target' => $tgt,
            'target_label' => ER_D2D_TARGET_LABEL[$lv],
        ];
    }

    echo json_encode(['date' => $date, 'items' => $items], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    api_fail($e, 'er_d2d');
}
