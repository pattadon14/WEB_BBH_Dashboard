<?php

header('Content-Type: application/json; charset=utf-8');

require_once '../config/cache.php';
api_cache('home_bed_summary'); // คำตอบเดียวกันทุกจอ รีเฟรชทุก 60 วินาที
require_once '../config/database.php';
require_once '../config/ward.php';
require_once '../config/ipd.php';   // IPD_EXCLUDED_WARDS ชุดเดียวกับหน้า IPD

try {

    // เตียงทั้งหมด = ward ที่ใช้งาน ไม่นับ IPD_EXCLUDED_WARDS
    $bedcount = (int)$conn->query("
        SELECT SUM(" . ward_bedcount_sql() . ") FROM ward
        WHERE ward_active = 'Y' AND ward NOT IN (" . IPD_EXCLUDED_WARDS . ")
    ")->fetchColumn();

    // ผู้ป่วยใน: อ่าน ipt ครั้งเดียว (ยังไม่จำหน่าย หรือรับใหม่/จำหน่ายวันนี้) แล้วนับแยกช่อง
    // รับใหม่/จำหน่ายวันนี้ = ทุก ward · Admit อยู่ และสิทธิ = เฉพาะ ward ที่นับเตียง
    // สิทธิ: UC = hipdata_code UCS (pcode UC นับขาดราวครึ่ง) · ชำระเงิน/เบิกได้ = pcode A1, A2 ที่ไม่ใช่ UCS
    //   อื่น ๆ = ที่เหลือ (รวมไม่มีกลุ่มสิทธิ) → 3 ช่องรวมกัน = Admit อยู่เสมอ
    $r = $conn->query("
        SELECT COUNT(*) FILTER (WHERE x.regdate = CURRENT_DATE) AS admittoday,
               COUNT(*) FILTER (WHERE x.dchdate = CURRENT_DATE) AS dchtoday,
               COUNT(*) FILTER (WHERE x.inbed)                  AS wtotal,
               COUNT(*) FILTER (WHERE x.inbed AND x.grp = 'uc') AS uc,
               COUNT(*) FILTER (WHERE x.inbed AND x.grp = 'mo') AS mo,
               COUNT(*) FILTER (WHERE x.inbed AND x.grp = 'ot') AS ot
        FROM (
            SELECT i.regdate, i.dchdate,
                   i.dchdate IS NULL AND i.ward NOT IN (" . IPD_EXCLUDED_WARDS . ") AS inbed,
                   CASE WHEN pt.hipdata_code = 'UCS' THEN 'uc' WHEN pt.pcode IN ('A1', 'A2') THEN 'mo' ELSE 'ot' END AS grp
            FROM ipt i
            LEFT JOIN pttype pt ON pt.pttype = i.pttype
            WHERE i.dchdate IS NULL OR i.dchdate = CURRENT_DATE OR i.regdate = CURRENT_DATE
        ) x
    ")->fetch(PDO::FETCH_ASSOC);

    // =========================
    // อัตราครองเตียงวันนี้ = Admit อยู่ / เตียงทั้งหมด (ward ชุดเดียวกัน ไม่นับ LR, Observe ER, ส่องกล้อง, ผ่าตัด, Home Ward)
    // (ค่าเฉลี่ยรายเดือน/ปีงบ ดูที่หน้า IPD: api/bed_occupancy_trend.php)
    // =========================
    $admsum = $bedcount > 0 ? round($r['wtotal'] * 100 / $bedcount, 2) : 0;


    // =========================
    // ส่งข้อมูลกลับ
    // =========================
    echo json_encode([

        // เตียง
        'bedcount'      => $bedcount,
        'wtotal'        => (int)$r['wtotal'],
        'wblank'        => $bedcount - (int)$r['wtotal'],

        // วันนี้
        'admittoday'    => (int)$r['admittoday'],
        'dchtoday'      => (int)$r['dchtoday'],

        // สิทธิ
        'uc'            => (int)$r['uc'],
        'mo'            => (int)$r['mo'],
        'ot'            => (int)$r['ot'],

        // occupancy
        'occupancy'     => (float)$admsum

    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

} catch (Throwable $e) {
    api_fail($e, 'bed_summary');
}