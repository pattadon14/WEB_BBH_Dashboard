<?php

require_once '../config/cache.php';
api_cache('home_opd'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';
require_once '../config/opd.php';
require_once '../config/prev_day.php';

header('Content-Type: application/json');

try {

    // today = visit วันนี้ · prev_week = วันทำการเดียวกันของสัปดาห์ก่อน (ข้ามวันหยุด config/prev_day.php) ถึงเวลาเดียวกับตอนนี้
    // month_patient / month_visit = วันที่ 1 ของเดือนถึงวันนี้ (คน = HN ไม่ซ้ำ, ครั้ง = แถว ovst เพราะ vn ไม่ซ้ำ)
    $sql = "SELECT d.prev_date::text AS prev_date, m.month_patient, m.month_visit,
        (SELECT COUNT(*) FROM ovst WHERE vstdate = CURRENT_DATE AND main_dep IN (" . opd_main_dep_sql() . ")) AS today,
        (SELECT COUNT(*) FROM ovst WHERE vstdate = d.prev_date AND vsttime <= LOCALTIME
          AND main_dep IN (" . opd_main_dep_sql() . ")) AS prev_week
    FROM (SELECT " . prev_workday_sql() . " AS prev_date) d,
        (SELECT COUNT(DISTINCT hn) AS month_patient, COUNT(*) AS month_visit FROM ovst
          WHERE vstdate BETWEEN DATE_TRUNC('month', CURRENT_DATE) AND CURRENT_DATE AND main_dep IN (" . opd_main_dep_sql() . ")) m";

    echo json_encode($conn->query($sql)->fetch(PDO::FETCH_ASSOC));

} catch (Throwable $e) {
    api_fail($e, 'opd');
}
