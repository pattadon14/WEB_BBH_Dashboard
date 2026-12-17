<?php

require_once '../config/cache.php';
api_cache('home_ipd'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';
require_once '../config/prev_day.php';

header('Content-Type: application/json');

try {

    // today = AN รับใหม่วันนี้ · prev_week = วันทำการเดียวกันของสัปดาห์ก่อน (ข้ามวันหยุด config/prev_day.php) ถึงเวลาเดียวกับตอนนี้
    // month_patient / month_visit = วันที่ 1 ของเดือนถึงวันนี้ (คน = HN ไม่ซ้ำ, ราย = AN)
    $sql = "SELECT d.prev_date::text AS prev_date, m.month_patient, m.month_visit,
        (SELECT COUNT(DISTINCT an) FROM ipt WHERE regdate = CURRENT_DATE) AS today,
        (SELECT COUNT(DISTINCT an) FROM ipt WHERE regdate = d.prev_date AND regtime <= LOCALTIME) AS prev_week
    FROM (SELECT " . prev_workday_sql() . " AS prev_date) d,
        (SELECT COUNT(DISTINCT hn) AS month_patient, COUNT(DISTINCT an) AS month_visit FROM ipt
          WHERE regdate BETWEEN DATE_TRUNC('month', CURRENT_DATE) AND CURRENT_DATE) m";

    echo json_encode($conn->query($sql)->fetch(PDO::FETCH_ASSOC));

} catch (Throwable $e) {
    api_fail($e, 'ipd');
}
