<?php

header('Content-Type: application/json; charset=utf-8');

require_once '../config/cache.php';
api_cache('home_service_summary'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';
require_once '../config/services.php'; // นิยามแต่ละบริการ — ชุดเดียวกับ popup รายละเอียด (api/service_detail.php)
require_once '../config/prev_day.php';

// <key>_total = วันนี้ · <key>_prev = วันทำการเดียวกันของสัปดาห์ก่อน (ข้ามวันหยุด) นับถึงเวลาเดียวกับตอนนี้ · prev_date = วันที่เทียบ
try {
    $prev = $conn->query('SELECT (' . prev_workday_sql() . ')::text')->fetchColumn();
    $now = date('H:i:s');
    $out = ['prev_date' => $prev];
    foreach (service_defs() as $key => $def) {
        $sql = '-- ' . $def['label'] . "\n" . $def['sql'];
        $out[$key . '_total'] = service_count($conn, $sql, date('Y-m-d'));
        $out[$key . '_prev'] = service_count($conn, $sql, $prev, $now, $def['at'] ?? 'x.t');
    }
    echo json_encode($out, JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    api_fail($e, 'service_summary_today');
}
