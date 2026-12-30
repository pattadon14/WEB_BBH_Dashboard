<?php

/*
 * กระดิ่งแจ้งเตือนหน้า OPD: จำนวนรายที่ควรตรวจสอบการบันทึกข้อมูล แยกตามเรื่อง — ?days=2 | 7 | 30 (config/check_bell.php)
 * นิยามทุกเรื่องอยู่ใน config/opd_check.php · รายชื่อ: api/opd_visit_list.php?type=check&key=<เรื่อง|all>&d1=&d2=
 * ต้อง login (บอกคุณภาพการบันทึกของหน่วยงาน) · ไม่ cache: แก้ใน HOSxP แล้วเปิดกระดิ่งใหม่ต้องหายทันที
 */

require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();

require_once __DIR__ . '/../config/sql_view.php';
require_once __DIR__ . '/../config/api.php';
date_default_timezone_set('Asia/Bangkok');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/opd_check.php';
require_once __DIR__ . '/../config/check_bell.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');

try {
    echo json_encode(check_bell_response(fn($d1, $d2) => opd_check_flags($conn, $d1, $d2),
        OPD_CHECK_GROUPS, OPD_CHECK_RULES, OPD_CHECK_GUIDE, OPD_CHECK_TIPS), JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    api_fail($e, 'opd_check');
}
