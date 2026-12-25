<?php

/*
 * สถานะ ER ตอนนี้ + ระยะเวลาอยู่ใน ER (LOS) — ?date=YYYY-MM-DD (ค่าเริ่มต้นวันนี้) · นิยามใน config/er.php
 * now (เฉพาะวันนี้): อยู่ใน ER = ยังไม่มี leave_datetime + cur_dep เป็นแผนก ER + เข้า ER ภายใน 24 ชม.
 *   steps = แต่ละรายอยู่ขั้นไหน (ER_NOW_STEP รวมกันเท่า in_er) · waiting = ยังไม่มีเวลาพบแพทย์ (ER_D2D_SQL) · over4h = อยู่เกิน 240 นาที · median / longest = นาทีที่อยู่มาแล้ว ค่ากลาง / นานสุดของผู้ที่อยู่ตอนนี้
 * los: ผู้ป่วยชุดเดียวกับแท็บระยะเวลารอคอย (config/er_wait.php): ไม่นับงานบริการ (er_pt_type 4, 5 ทำแผล/ฉีดยา) และ Black (ER_NOT_BLACK_SQL) · รวมรายที่ไม่ระบุระดับ · avg / median เฉพาะรายที่มี leave_datetime
 * admit / refer (หน้าเว็บแสดง Median): ผู้ป่วยชุดเดียวกับการ์ดการจำหน่าย (ER_DCH_SQL 3 / 2) total จึงเท่ากัน · median = เข้า ER ถึงลงทะเบียน Admit (ipt) / ถึงเวลาในใบส่งต่อใบแรก (referout.refer_date + refer_time)
 *   leave_median = ถึงออกจากห้อง ER (leave_datetime) ของผู้ป่วยกลุ่มเดียวกัน · total = ทุกราย n / leave_n = ที่มีเวลานั้น
 *   เวลาในใบส่งต่อ = ตอนออกใบ ไม่ใช่ตอนผู้ป่วยออก (24 พ.ย.–23 ธ.ค. 2569: หลังแพทย์บันทึกเสร็จ ~3 นาที, ก่อนออกจาก ER Median 21 นาที)
 * ยอดรวมเท่านั้น ไม่มีข้อมูลรายคน
 */

require_once '../config/cache.php';
date_default_timezone_set('Asia/Bangkok');
api_cache_by_date('er_los_v4', 60);
require_once '../config/database.php';
require_once '../config/er.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $today = date('Y-m-d');
    $date  = $_GET['date'] ?? $today;
    if (!bbh_is_date($date) || $date > $today) {
        throw new InvalidArgumentException('วันที่ไม่ถูกต้อง');
    }

    $deps   = ER_DEPCODES;
    $dch    = ER_DCH_SQL;
    $board  = ER_BOARDING_MIN;

    // LOS ของวันที่เลือก (Admit / Refer ด้านล่างไม่ต้องตัด Black: 1 ต.ค.–23 ธ.ค. 2569 มี 47 ราย ไม่มีรายใด Admit หรือ Refer)
    $alive = ER_NOT_BLACK_SQL;
    $st = $conn->prepare("
        SELECT COUNT(*) AS n, COUNT(m) AS timed, ROUND(AVG(m)) AS avg,
               percentile_cont(0.5) WITHIN GROUP (ORDER BY m) AS median,
               COUNT(*) FILTER (WHERE m > 120) AS over2h, COUNT(*) FILTER (WHERE m > 240) AS over4h, COUNT(*) FILTER (WHERE m > 360) AS over6h
        FROM (
            SELECT CASE WHEN x.m BETWEEN 0 AND 1440 THEN x.m END AS m
            FROM (SELECT (EXTRACT(EPOCH FROM (e.leave_datetime - e.enter_er_time)) / 60)::integer AS m
                  FROM er_regist e WHERE e.vstdate = :d AND e.enter_er_time IS NOT NULL AND $alive AND COALESCE(e.er_pt_type, 0) NOT IN (4, 5)) x
        ) y
    ");
    $st->execute([':d' => $date]);
    $los = $st->fetch(PDO::FETCH_ASSOC);

    // เข้า ER ถึง Admit / Refer และถึงออกจาก ER ของกลุ่มเดียวกัน (นับ 0–1440 นาที)
    $ttd = function (string $inner) use ($conn, $date, $board) {
        $ok = fn(string $c) => "CASE WHEN $c BETWEEN 0 AND 1440 THEN $c END AS $c";
        $st = $conn->prepare("SELECT COUNT(*) AS total,
                   COUNT(m) AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY m) AS median, COUNT(*) FILTER (WHERE m > $board) AS over,
                   COUNT(lv) AS leave_n, percentile_cont(0.5) WITHIN GROUP (ORDER BY lv) AS leave_median, COUNT(*) FILTER (WHERE lv > $board) AS leave_over
            FROM (SELECT {$ok('m')}, {$ok('lv')} FROM ($inner) i) x");
        $st->execute([':d' => $date]);
        return array_map(fn($v) => $v === null ? null : (int)round($v), $st->fetch(PDO::FETCH_ASSOC));
    };
    $lv = "(EXTRACT(EPOCH FROM (e.leave_datetime - e.enter_er_time)) / 60)::integer AS lv";
    $admit = $ttd("SELECT (EXTRACT(EPOCH FROM ((SELECT MIN(i.regdate::date + i.regtime) FROM ipt i WHERE i.vn = e.vn) - e.enter_er_time)) / 60)::integer AS m, $lv
                   FROM er_regist e WHERE e.vstdate = :d AND ($dch) = 3");
    $refer = $ttd("SELECT (EXTRACT(EPOCH FROM ((SELECT MIN(r.refer_date::date + r.refer_time) FROM referout r WHERE r.vn = e.vn AND COALESCE(r.cancel_status, '') <> 'Y')
                          - e.enter_er_time)) / 60)::integer AS m, $lv
                   FROM er_regist e WHERE e.vstdate = :d AND ($dch) = 2");

    $out = [
        'date'  => $date,
        'los'   => [
            'n' => (int)$los['n'], 'timed' => (int)$los['timed'],
            'avg' => $los['avg'] === null ? null : (int)$los['avg'],
            'median' => $los['median'] === null ? null : (int)round($los['median']),
            'over2h' => (int)$los['over2h'], 'over4h' => (int)$los['over4h'], 'over6h' => (int)$los['over6h'],
        ],
        'admit' => $admit, 'refer' => $refer, 'boarding_min' => $board,
        'now'   => null,
    ];

    if ($date === $today) {
        $level = ER_LEVEL_SQL;
        $step  = ER_NOW_STEP_SQL;
        $st = $conn->prepare("
            SELECT $level AS lvl, $step AS step,
                   (EXTRACT(EPOCH FROM (LOCALTIMESTAMP - e.enter_er_time)) / 60)::integer AS stay
            FROM er_regist e
            JOIN ovst o                    ON o.vn = e.vn
            LEFT JOIN er_emergency_type et ON et.er_emergency_type = e.er_emergency_type
            WHERE e.vstdate >= CAST(:d AS date) - 1
              AND e.enter_er_time BETWEEN LOCALTIMESTAMP - interval '24 hours' AND LOCALTIMESTAMP
              AND e.leave_datetime IS NULL AND o.cur_dep IN $deps
        ");
        $st->execute([':d' => $date]);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);
        $steps = array_fill_keys(array_keys(ER_NOW_STEP), 0);
        $l12 = 0;
        foreach ($rows as $r) {
            $steps[$r['step']]++;
            $l12 += in_array((int)$r['lvl'], [1, 2], true) ? 1 : 0;
        }
        $stays = array_map(fn($r) => (int)$r['stay'], $rows);
        sort($stays);
        $c = count($stays);
        $out['now'] = [
            'in_er'   => count($rows),
            'l12'     => $l12,
            'waiting' => $steps['unseen'],
            'steps'   => array_map(fn($k) => ['key' => $k, 'name' => ER_NOW_STEP[$k], 'n' => $steps[$k]], array_keys($steps)),
            'over4h'  => count(array_filter($stays, fn($m) => $m > 240)),
            'over2h'  => count(array_filter($stays, fn($m) => $m > 120)),   // การ์ดหน้าแรก: เกณฑ์ สป. อยู่ ER ไม่เกิน 2 ชม.
            'median'  => $c ? (int)round(($stays[intdiv($c - 1, 2)] + $stays[intdiv($c, 2)]) / 2) : null,
            'longest' => $c ? $stays[$c - 1] : null,
            'at'      => date('H:i'),
        ];
    }

    echo json_encode($out, JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    api_fail($e, 'er_los');
}
