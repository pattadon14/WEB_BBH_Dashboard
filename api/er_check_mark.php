<?php

/*
 * กระดิ่งแจ้งเตือนหน้า ER: ทำเครื่องหมาย "ตรวจแล้ว" หรือยกเลิก — POST JSON { id, done }
 * id = check_id จาก api/er_visit_list.php?type=check · เก็บในไฟล์ของเว็บ (er_check_done) ไม่เขียนลง HOSxP
 * ต้อง login · บันทึกชื่อผู้กดและเวลา ให้ทุกเครื่องเห็นตรงกัน
 */

require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
require_once __DIR__ . '/../config/api.php';
date_default_timezone_set('Asia/Bangkok');

try {
    // รับเฉพาะ JSON: เว็บอื่นส่งฟอร์มข้ามมาแทนผู้ใช้ไม่ได้ (คู่กับ cookie SameSite=Lax)
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || strpos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) {
        http_response_code(405);
        echo json_encode(['error' => 'คำขอไม่ถูกต้อง'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $in = json_decode((string)file_get_contents('php://input'), true);
    $id = $in['id'] ?? null;
    $on = $in['done'] ?? null;
    if (!is_string($id) || !preg_match('/^[0-9a-f]{40}$/', $id) || !is_bool($on)) {
        throw new InvalidArgumentException('คำขอไม่ถูกต้อง');
    }

    require_once __DIR__ . '/../config/database.php';
    require_once __DIR__ . '/../config/er_check.php';

    $mark = null;
    if ($on) {
        // ต้องเป็นรายการที่ยังเตือนอยู่จริงใน 30 วัน (ช่วงยาวสุดของกระดิ่ง) กันไฟล์เต็มด้วยรหัสที่ไม่มีจริง
        $known = false;
        foreach (er_check_flags($conn, date('Y-m-d', strtotime('-29 days')), date('Y-m-d'))['flags'] as $flags) {
            $known = $known || in_array($id, array_column($flags, 'id'), true);
        }
        if (!$known) {
            throw new InvalidArgumentException('รายการนี้เปลี่ยนไปแล้ว กรุณาปิดแล้วเปิดรายชื่อใหม่');
        }
        $a = $_SESSION['provider_auth'];
        $name = trim((string)($a['name_th'] ?? '')) ?: trim(($a['firstname_th'] ?? '') . ' ' . ($a['lastname_th'] ?? ''));
        $mark = ['by' => $name ?: 'ไม่ทราบชื่อ', 'at' => date('Y-m-d H:i')];
    }
    er_check_done(function (array $all) use ($id, $mark) {
        unset($all[$id]);
        return $mark ? $all + [$id => $mark] : $all;
    });
    echo json_encode(['done_by' => $mark['by'] ?? null, 'done_at' => $mark['at'] ?? null], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    api_fail($e, 'er_check_mark');
}
