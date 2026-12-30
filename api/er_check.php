<?php

/*
 * กระดิ่งแจ้งเตือนหน้า ER: จำนวนรายที่ควรตรวจสอบการบันทึกข้อมูล แยกตามเรื่อง — ?days=2 (เมื่อวานและวันนี้) | 7 | 30
 * นิยามทุกเรื่องอยู่ใน config/er_check.php · รายชื่อ: api/er_visit_list.php?type=check&v=<key|all>
 * n = ครั้งที่มา ER ที่มีอย่างน้อย 1 เรื่องในช่วงที่เลือก · bell = ตัวเลขบนกระดิ่ง ของเมื่อวานและวันนี้เสมอ
 * ต้อง login (บอกคุณภาพการบันทึกของหน่วยงาน) · ไม่ cache: แก้ใน HOSxP แล้วเปิดกระดิ่งใหม่ต้องหายทันที
 */

require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();

require_once __DIR__ . '/../config/sql_view.php';
require_once __DIR__ . '/../config/api.php';
date_default_timezone_set('Asia/Bangkok');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/er_check.php';
require_once __DIR__ . '/../config/check_bell.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');

try {
    echo json_encode(check_bell_response(fn($d1, $d2) => er_check_flags($conn, $d1, $d2),
        ER_CHECK_GROUPS, ER_CHECK_RULES, ER_CHECK_GUIDE, ER_CHECK_TIPS), JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    api_fail($e, 'er_check');
}
