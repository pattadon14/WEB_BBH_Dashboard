<?php
/*
 * รายชื่อเบื้องหลังช่องเวลารอ OPD หน้าแรก — GET api/opd_wait_list.php?step=d2d|wait_scr|wait_dr|rx|total (วันนี้)
 * ใช้ SQL ชุดเดียวกับตัวเลข (sk_query ใน opd_service_lib.php) จำนวนแถว = จำนวนรายที่ใช้คิด Median/% ทันเป้า
 * ข้อมูลส่วนบุคคล (PDPA): ต้อง login Provider ID · ไม่ cache ลงดิสก์
 */

require_once __DIR__ . '/../auth/provider.php';
provider_require_login_api();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
require_once __DIR__ . '/opd_service_lib.php';

$step = (string) ($_GET['step'] ?? '');
if (!in_array($step, SK_LIST, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'ไม่รู้จักรายการที่เลือก'], JSON_UNESCAPED_UNICODE);
    exit;
}
require_once __DIR__ . '/../config/database.php';

try {
    $deps = flow_deps($conn);
    $today = date('Y-m-d');
    $target = $step === 'd2d' ? SK_TARGET_D2D : ($step === 'total' ? SK_TARGET_TOTAL : array_column(SK_SLA, 3, 0)[$step]);
    $dep = fn($c) => $c === null ? null : ($deps[$c]['name'] ?? $c);
    $raw = sk_query($conn, $deps, $today, $today, flow_remote_deps($deps), opd_dep_list('all'), '', '', $step);
    $rows = array_map(fn($r) => [
        'hn' => $r['hn'], 'name' => $r['name'], 'reg_at' => $r['reg_at'], 'from_at' => $r['from_at'], 'to_at' => $r['to_at'],
        'mins' => (int) round((float) $r['mins']), 'ok' => (float) $r['mins'] <= $target,   // ตัดสินจากค่าเต็ม เหมือนการ์ด
        'station' => $dep($r['station']), 'main_dep' => $dep($r['md']), 'visit_type' => $r['visit_type'],
    ], $raw);
    // Median / % ทันเป้า จากค่าเต็ม (ไม่ปัด) ให้ตรงกับการ์ด
    $n = count($rows);
    $m = array_map(fn($r) => (float) $r['mins'], $raw);   // เรียงมากไปน้อยแล้วจาก SQL
    $p50 = $n ? (int) round(($m[intdiv($n - 1, 2)] + $m[intdiv($n, 2)]) / 2) : null;
    $okPct = $n ? round(count(array_filter($rows, fn($r) => $r['ok'])) * 100 / $n, 1) : null;
    echo json_encode(['step' => $step, 'target' => $target, 'pass' => SK_PASS, 'p50' => $p50, 'ok_pct' => $okPct, 'rows' => $rows], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    api_fail($e, 'opd_wait_list');
}
