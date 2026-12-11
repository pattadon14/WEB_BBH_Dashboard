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
    if (!bbh_is_date($targetDate)) {
        throw new InvalidArgumentException('วันที่ไม่ถูกต้อง');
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

} catch (Throwable $e) {
    api_fail($e, 'opd_pttype_today');
}