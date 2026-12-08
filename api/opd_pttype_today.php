<?php
require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();   // ข้อมูลของหน้าที่ต้อง login

header('Content-Type: application/json; charset=utf-8');

require_once '../config/opd.php';
require_once '../config/cache.php';
$scope = opd_scope(); // ?scope=general (ตรวจโรคทั่วไป) | special (คลินิกพิเศษ)
api_cache_by_date("opd_pttype_today_$scope"); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';

try {

    $targetDate = $_GET['date'] ?? date('Y-m-d');
    $dateObj = DateTime::createFromFormat('Y-m-d', $targetDate);
    if (!$dateObj || $dateObj->format('Y-m-d') !== $targetDate) {
        throw new Exception('วันที่ไม่ถูกต้อง');
    }

    $sql = "

    SELECT
        ov.pttype,
        pt.name AS pttype_name,
        pt.hipdata_code,
        COUNT(*) AS total_patient

    FROM ovst ov

    LEFT JOIN pttype pt
        ON pt.pttype = ov.pttype

    WHERE ov.vstdate = :targetDate
      AND ov.main_dep IN (" . opd_dep_sql($scope) . ")

    GROUP BY
        ov.pttype,
        pt.name,
        pt.hipdata_code

    ORDER BY total_patient DESC

    ";

    $stmt = $conn->prepare($sql);
    $stmt->execute([':targetDate' => $targetDate]);

    $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE
    );

} catch(Exception $e){
    error_log(basename(__FILE__) . ': ' . $e->getMessage());   // ไม่ส่งรายละเอียดฐานข้อมูลออกไปหน้าเว็บ
    http_response_code(500);

    echo json_encode([
        'error' => 'โหลดข้อมูลไม่สำเร็จ'
    ]);
}