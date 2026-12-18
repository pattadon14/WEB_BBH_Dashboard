<?php

header('Content-Type: application/json; charset=utf-8');

require_once '../config/cache.php';
api_cache('home_bed_summary'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';
require_once '../config/ward.php';
require_once '../config/ipd.php';   // IPD_EXCLUDED_WARDS ชุดเดียวกับหน้า IPD

try {

    // =========================
    // รับใหม่วันนี้
    // =========================
    $sql = "
        SELECT COUNT(*) AS admittoday
        FROM ipt
        WHERE regdate = CURRENT_DATE
    ";

    $query = $conn->query($sql);
    $admittoday = $query->fetch(PDO::FETCH_ASSOC)['admittoday'];


    // =========================
    // จำนวนเตียงทั้งหมด
    // =========================
    $sql = "SELECT SUM
	( " . ward_bedcount_sql() . " ) AS bedcount
        FROM
            ward 
        WHERE
            ward_active = 'Y' 
            AND ward NOT IN (" . IPD_EXCLUDED_WARDS . ")
    ";

    $query = $conn->query($sql);
    $bedcount = $query->fetch(PDO::FETCH_ASSOC)['bedcount'];


    // =========================
    // Admit อยู่ + เตียงว่าง
    // =========================
    $sql = "SELECT COUNT
	( * ) AS wtotal,
	( SELECT SUM ( " . ward_bedcount_sql() . " ) FROM ward WHERE ward_active = 'Y' AND ward NOT IN (" . IPD_EXCLUDED_WARDS . ") ) - COUNT ( * ) AS wblank 
    FROM
        ipt 
    WHERE
        dchdate IS NULL
        AND ward NOT IN (" . IPD_EXCLUDED_WARDS . ");
    ";

    $query = $conn->query($sql);
    $ward = $query->fetch(PDO::FETCH_ASSOC);


    // =========================
    // จำหน่ายวันนี้
    // =========================
    $sql = "
        SELECT COUNT(*) AS dchtoday
        FROM ipt
        WHERE dchdate = CURRENT_DATE
    ";

    $query = $conn->query($sql);
    $dchtoday = $query->fetch(PDO::FETCH_ASSOC)['dchtoday'];


    // =========================
    // สิทธิการรักษา: UC = รหัสกองทุน hipdata_code UCS (รวมบัตรเด็ก ผู้สูงอายุ ผู้พิการ ฯลฯ ชุดเดียวกับหน้าอื่น)
    //   เดิมใช้ pcode = UC นับขาดราวครึ่งหนึ่ง (17 ธ.ค. 2569: 59 จาก 115 ราย) · ชำระเงินและเบิกได้ = pcode A1, A2
    // =========================
    $sql = "
        SELECT

            COUNT(
                CASE
                    WHEN pt.hipdata_code = 'UCS'
                    THEN i.an
                END
            ) AS uc,

            COUNT(
                CASE
                    WHEN pt.pcode IN ('A1','A2') AND pt.hipdata_code IS DISTINCT FROM 'UCS'   -- 5 pttype เป็นทั้ง UCS และ A1/A2: นับเป็น UC ไม่ซ้ำ
                    THEN i.an
                END
            ) AS mo,

            COUNT(
                CASE
                    WHEN pt.hipdata_code IS DISTINCT FROM 'UCS'
                    AND COALESCE(pt.pcode, '') NOT IN ('A1','A2')   -- ไม่มีกลุ่มสิทธิ์ = อื่น ๆ (ผลรวม 3 ช่อง = Admit อยู่)
                    THEN i.an
                END
            ) AS ot

        FROM ipt i

        LEFT JOIN pttype pt
            ON pt.pttype = i.pttype


        WHERE i.dchdate IS NULL
          AND i.ward NOT IN (" . IPD_EXCLUDED_WARDS . ")
    ";

    $query = $conn->query($sql);
    $right = $query->fetch(PDO::FETCH_ASSOC);


    // =========================
    // อัตราครองเตียงวันนี้ = Admit อยู่ / เตียงทั้งหมด (ward ชุดเดียวกัน ไม่นับ LR, Observe ER, ส่องกล้อง, ผ่าตัด, Home Ward)
    // (ค่าเฉลี่ยรายเดือน/ปีงบ ดูที่หน้า IPD: api/bed_occupancy_trend.php)
    // =========================
    $admsum = $bedcount > 0 ? round($ward['wtotal'] * 100 / $bedcount, 2) : 0;


    // =========================
    // ส่งข้อมูลกลับ
    // =========================
    echo json_encode([

        // เตียง
        'bedcount'      => (int)$bedcount,
        'wtotal'        => (int)$ward['wtotal'],
        'wblank'        => (int)$ward['wblank'],

        // วันนี้
        'admittoday'    => (int)$admittoday,
        'dchtoday'      => (int)$dchtoday,

        // สิทธิ
        'uc'            => (int)$right['uc'],
        'mo'            => (int)$right['mo'],
        'ot'            => (int)$right['ot'],

        // occupancy
        'occupancy'     => (float)$admsum

    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

} catch (Throwable $e) {
    api_fail($e, 'bed_summary');
}