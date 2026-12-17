<?php

require_once '../config/cache.php';
api_cache('home_er'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';
require_once '../config/prev_day.php';

header('Content-Type: application/json');

try {

    // today = ครั้งที่มา ER วันนี้ · prev_week = วันทำการเดียวกันของสัปดาห์ก่อน (ข้ามวันหยุด config/prev_day.php) ถึงเวลาเดียวกับตอนนี้
    $sql = "SELECT d.prev_date::text AS prev_date,
        (SELECT COUNT(DISTINCT o.vn) FROM er_regist er JOIN ovst o ON o.vn = er.vn WHERE er.vstdate = CURRENT_DATE) AS today,
        (SELECT COUNT(*) FROM er_regist WHERE vstdate = d.prev_date AND enter_er_time::time <= LOCALTIME) AS prev_week
    FROM (SELECT " . prev_workday_sql() . " AS prev_date) d";

    echo json_encode($conn->query($sql)->fetch(PDO::FETCH_ASSOC));

} catch (Throwable $e) {
    api_fail($e, 'er');
}
