<?php

/*
 * กระดิ่งแจ้งเตือนหน้า ER: จำนวนรายที่ควรตรวจสอบการบันทึกข้อมูล แยกตามเรื่อง — ?days=2 (เมื่อวานและวันนี้) | 7 | 30
 * นิยามทุกเรื่องอยู่ใน config/er_check.php · รายชื่อ: api/er_visit_list.php?type=check&v=<key|all>
 * n = ที่ยังไม่ได้กด "ตรวจแล้ว" · done = ที่กดแล้ว (api/er_check_mark.php) · bell = ตัวเลขบนกระดิ่ง ของเมื่อวานและวันนี้เสมอ
 * ต้อง login (บอกคุณภาพการบันทึกของหน่วยงาน) · ไม่ cache: แก้ใน HOSxP แล้วเปิดกระดิ่งใหม่ต้องหายทันที
 */

require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();

require_once __DIR__ . '/../config/sql_view.php';
require_once __DIR__ . '/../config/api.php';
date_default_timezone_set('Asia/Bangkok');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/er_check.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');

try {
    $days = (int)($_GET['days'] ?? 2);
    if (!in_array($days, [2, 7, 30], true)) {
        throw new InvalidArgumentException('ช่วงเวลาไม่ถูกต้อง');
    }
    $d2 = date('Y-m-d');
    $d1 = date('Y-m-d', strtotime('-' . ($days - 1) . ' days'));
    $res = er_check_flags($conn, $d1, $d2);

    $n = array_fill_keys(array_keys(ER_CHECK_RULES), 0);
    $done = $people = $bell = 0;   // people = visit ที่เหลืออย่างน้อย 1 เรื่อง ไม่รวมกลุ่มรอยืนยัน
    $yesterday = date('Y-m-d', strtotime('-1 day'));
    foreach ($res['flags'] as $vn => $flags) {
        $open = false;
        foreach ($flags as $f) {
            if ($f['done']) {
                $done++;
                continue;
            }
            $n[$f['key']]++;
            $open = $open || ER_CHECK_RULES[$f['key']][0] !== 'ask';
        }
        $people += $open ? 1 : 0;
        $bell += $open && $res['dates'][$vn] >= $yesterday ? 1 : 0;
    }
    $groups = [];
    foreach (ER_CHECK_GROUPS as $g => $title) {
        $rules = [];
        foreach (ER_CHECK_RULES as $k => [$rg, $name, $effect]) {
            if ($rg === $g) {
                $rules[] = ['key' => $k, 'name' => $name, 'effect' => $effect, 'n' => $n[$k], 'guide' => ER_CHECK_GUIDE[$k]];
            }
        }
        $groups[] = ['key' => $g, 'title' => $title, 'rules' => $rules];
    }
    echo json_encode(['days' => $days, 'd1' => $d1, 'd2' => $d2, 'visits' => $res['visits'], 'n' => $people, 'done' => $done, 'bell' => $bell, 'tips' => ER_CHECK_TIPS, 'groups' => $groups], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    api_fail($e, 'er_check');
}
