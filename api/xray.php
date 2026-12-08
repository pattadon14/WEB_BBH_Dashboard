<?php
require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();   // ข้อมูลของหน้าที่ต้อง login

require_once '../config/database.php';

header('Content-Type: application/json');

try {

    $sql = "
    SELECT
        COUNT(DISTINCT hn) AS month_patient,

        COUNT(
            CASE
                WHEN vn IS NOT NULL
                AND vn <> ''
                THEN vn
            END
        ) AS month_visit,

        COUNT(
            CASE
                WHEN request_date = CURRENT_DATE
                AND vn IS NOT NULL
                AND vn <> ''
                THEN vn
            END
        ) AS today

    FROM xray_report

    WHERE request_date BETWEEN
        DATE_TRUNC('month', CURRENT_DATE)
        AND CURRENT_DATE
    ";

    $stmt = $conn->query($sql);

    $result = $stmt->fetch(PDO::FETCH_ASSOC);

    echo json_encode($result);

} catch (PDOException $e) {
    error_log(basename(__FILE__) . ': ' . $e->getMessage());   // ไม่ส่งรายละเอียดฐานข้อมูลออกไปหน้าเว็บ
    http_response_code(500);

    echo json_encode([
        'error' => 'โหลดข้อมูลไม่สำเร็จ'
    ]);

}