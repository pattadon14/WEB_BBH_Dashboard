<?php

require_once '../config/cache.php';
api_cache('home_er'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';

header('Content-Type: application/json');

try {

    // today = ครั้งที่มา ER วันนี้ · prev_week = 7 วันก่อน ถึงเวลาเดียวกับตอนนี้ (นับแบบเดียวกับ today)
    // ER เปิดทุกวันรวมวันหยุด จึงไม่ข้ามวันหยุดแบบ OPD — ตรงกับหน้า ER (api/er_today_summary.php)
    // month_patient / month_visit = วันที่ 1 ของเดือนถึงวันนี้ (คน = HN ไม่ซ้ำ)
    $sql = "SELECT d.prev_date::text AS prev_date, m.month_patient, m.month_visit,
        (SELECT COUNT(DISTINCT o.vn) FROM er_regist er JOIN ovst o ON o.vn = er.vn WHERE er.vstdate = CURRENT_DATE) AS today,
        (SELECT COUNT(DISTINCT o.vn) FROM er_regist er JOIN ovst o ON o.vn = er.vn
          WHERE er.vstdate = d.prev_date AND er.enter_er_time::time <= LOCALTIME) AS prev_week
    FROM (SELECT CURRENT_DATE - 7 AS prev_date) d,
        (SELECT COUNT(DISTINCT o.hn) AS month_patient, COUNT(DISTINCT o.vn) AS month_visit FROM er_regist er JOIN ovst o ON o.vn = er.vn
          WHERE er.vstdate BETWEEN DATE_TRUNC('month', CURRENT_DATE) AND CURRENT_DATE) m";

    echo json_encode($conn->query($sql)->fetch(PDO::FETCH_ASSOC));

} catch (Throwable $e) {
    api_fail($e, 'er');
}
