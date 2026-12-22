<?php

header('Content-Type: application/json; charset=utf-8');

require_once '../config/period.php';
require_once '../config/cache.php';
require_once '../config/opd.php';

try {

    // ช่วงเวลา: ?d1&d2 (เดือนนี้ / กำหนดเอง) หรือ ?year (ปีงบ) — config/period.php
    $p = bbh_period();

    api_cache('opd_trend_v3_' . $p['key'], $p['end'] >= date('Y-m-d') ? 5 * 60 : 30 * 60);
    require_once '../config/database.php';   // ต่อฐานข้อมูลเฉพาะตอนไม่ได้คำตอบจาก cache

    // ผู้ป่วยนอกรายวัน/รายเดือน (นับ visit ทุกแผนก OPD — ตรวจโรคทั่วไป + คลินิคพิเศษ)
    // COUNT(*) = จำนวน visit (ovst.vn ไม่ซ้ำ มี unique index) — COUNT(DISTINCT vn) ได้เลขเดียวกันแต่ต้องเรียงข้อมูลลงดิสก์
    // ไม่นับ visit วันในอนาคต: บางคลินิก (173, 118, 143) เปิด visit ล่วงหน้าตามนัด ธ.ค. 2569 เกินมา 233 visit
    $sql = "SELECT
            TO_CHAR(DATE_TRUNC(:unit, vstdate), 'YYYY-MM-DD') AS bucket,
            COUNT(*) AS opd
        FROM ovst
        WHERE vstdate BETWEEN :startDate AND :endDate
          AND vstdate <= CURRENT_DATE
          AND main_dep IN (" . opd_main_dep_sql() . ")
        GROUP BY 1";

    $stmt = $conn->prepare($sql);
    $stmt->execute([
        ':unit'      => $p['unit'],
        ':startDate' => $p['start'],
        ':endDate'   => $p['end'],
    ]);
    $byBucket = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

    $trend = [];
    foreach (bbh_period_buckets($p) as $bucket => $label) {
        $trend[] = [
            'label' => $label,
            'start' => $bucket,   // วันแรกของช่อง (คลิกแท่ง → รายชื่อช่วงนั้น)
            'opd'   => (int)($byBucket[$bucket] ?? 0),
        ];
    }

    $json = json_encode(['unit' => $p['unit'], 'trend' => $trend], JSON_UNESCAPED_UNICODE);

    echo $json;

} catch (Throwable $e) {
    api_fail($e, 'service_trend');
}
