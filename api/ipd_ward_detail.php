<?php

// คืน HN + ชื่อ-สกุลผู้ป่วย (PDPA): ต้อง login Provider ID เป็นเจ้าหน้าที่ รพ. ก่อน — แบบเดียวกับ api/opd_flow_people.php
require_once __DIR__ . '/../auth/provider.php';

header('Content-Type: application/json; charset=utf-8');

if (!provider_is_logged_in()) {
    http_response_code(401);
    echo json_encode(['error' => 'กรุณาเข้าสู่ระบบ'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ไม่แสดง error PHP ในผลลัพธ์ (เดิมเปิด display_errors อาจเผยรายละเอียดเซิร์ฟเวอร์)
ini_set('display_errors', 0);

require_once '../config/database.php';

try {

    $ward = trim((string)($_GET['ward'] ?? ''));

    if ($ward === '' || !ctype_digit($ward)) {
        http_response_code(400);
        echo json_encode([
            'error' => 'ไม่พบรหัส Ward ที่ถูกต้อง'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    /*
     * HOSxP XE: เตียงของผู้ป่วยในไม่ได้อยู่ใน ipt.bedno
     * ใช้ iptadm.bedno โดยเชื่อมด้วย AN แทน
     * - patient.sex       : ใช้แยกเพศเพื่อเลือก Icon
     * - patient.birthday  : ใช้คำนวณอายุ และแยกเด็ก/ผู้ใหญ่
     * - ipt.admdoctor     : แพทย์ผู้รับผิดชอบ/แพทย์เจ้าของไข้
     */
    $sql = "SELECT
                i.an,
                i.hn,
                concat_ws(' ', p.pname, p.fname, p.lname) AS patient_name,
                p.sex,
                p.birthday,
                i.regdate,
                ia.bedno,
                COALESCE(
                    NULLIF(TRIM(d.name), ''),
                    NULLIF(TRIM(concat_ws(' ', d.fname, d.lname)), ''),
                    '-'
                ) AS doctor_name,
                w.name AS ward_name
            FROM ipt i
            LEFT JOIN iptadm ia ON ia.an = i.an
            LEFT JOIN patient p ON p.hn = i.hn
            LEFT JOIN doctor d ON d.code = i.admdoctor
            LEFT JOIN ward w ON w.ward = i.ward
            WHERE i.ward = :ward
              AND i.dchdate IS NULL
            ORDER BY ia.bedno NULLS LAST, i.an";

    $stmt = $conn->prepare($sql);
    $stmt->execute(['ward' => $ward]);

    $patients = $stmt->fetchAll(PDO::FETCH_ASSOC);

    /* คำนวณอายุ ณ วันที่เปิดหน้า */
    foreach ($patients as &$patient) {
        $patient['age'] = null;

        if (!empty($patient['birthday'])) {
            try {
                $birthDate = new DateTime($patient['birthday']);
                $today = new DateTime('today');
                $patient['age'] = $birthDate->diff($today)->y;
            } catch (Throwable $e) {
                $patient['age'] = null;
            }
        }
    }
    unset($patient);

    echo json_encode([
        'ward' => $ward,
        'ward_name' => $patients[0]['ward_name'] ?? '',
        'total' => count($patients),
        'patients' => $patients
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

} catch (Throwable $e) {

    error_log(basename(__FILE__) . ': ' . $e->getMessage());   // ไม่ส่งรายละเอียดฐานข้อมูลออกไปหน้าเว็บ
    http_response_code(500);

    echo json_encode([
        'error' => 'โหลดข้อมูลไม่สำเร็จ'
    ], JSON_UNESCAPED_UNICODE);

}
