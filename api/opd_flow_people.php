<?php
/*
 * ชื่อ-สกุล + HN ของผู้ป่วย และชื่อแพทย์ประจำห้องตรวจ บน 3D Monitor — GET api/opd_flow_people.php?d=YYYY-MM-DD
 *
 * ข้อมูลส่วนบุคคล (PDPA): ต้อง login Provider ID · ไม่ cache ลงดิสก์
 * คืน people = { รหัสสุ่มของ visit (ชุดเดียวกับ opd_flow.php): [HN, ชื่อ-สกุล] } · doctors = ดู flow_room_doctors()
 */

require_once __DIR__ . '/../auth/provider.php';

if (!provider_is_logged_in()) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'กรุณาเข้าสู่ระบบ'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/opd_flow_lib.php';

$d = flow_date();

try {
    $stmt = $conn->prepare("
        SELECT o.vn, o.hn,
          TRIM(COALESCE(p.pname, '') || COALESCE(p.fname, '') || ' ' || COALESCE(p.lname, '')) nm
        FROM ovst o LEFT JOIN patient p ON p.hn = o.hn
        WHERE o.vstdate = :d AND (o.an IS NULL OR o.an = '')");
    $stmt->execute([':d' => $d]);
    $out = [];
    while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $out[flow_vid((string) $r['vn'])] = [(string) $r['hn'], (string) $r['nm']];
    }
    $st = $conn->prepare("
        SELECT t.depcode, t.computer_name, d.name,
          EXTRACT(EPOCH FROM (t.service_begin_datetime - o.vstdate))/60.0,
          EXTRACT(EPOCH FROM (t.service_end_datetime - o.vstdate))/60.0
        FROM ovst_service_time t JOIN ovst o ON o.vn = t.vn JOIN doctor d ON d.code = t.doctor
        WHERE o.vstdate = :d AND t.ovst_service_time_type_code = 'OPD-DOCTOR'
          AND t.service_end_datetime >= t.service_begin_datetime
        ORDER BY t.service_begin_datetime");
    $st->execute([':d' => $d]);
    $rows = array_map(fn($r) => [$r[0], $r[1], trim((string) $r[2]), round((float) $r[3], 1), round((float) $r[4], 1)],
        $st->fetchAll(PDO::FETCH_NUM));
    flow_json(['people' => (object) $out, 'doctors' => (object) flow_room_doctors($rows, flow_deps($conn))]);
} catch (PDOException $e) {
    error_log('opd_flow_people: ' . $e->getMessage());
    flow_json(['error' => 'โหลดรายชื่อไม่สำเร็จ'], 500);
}
