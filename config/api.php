<?php

// ตอบ error ของ API แบบเดียวกันทุกไฟล์: ใช้ใน catch (Throwable $e) { api_fail($e, 'ชื่อไฟล์'); }
// InvalidArgumentException = ค่าที่ส่งมาผิด (ข้อความของเราเอง) → 400 แสดงข้อความได้
// อย่างอื่น = 500 ข้อความกลาง · รายละเอียด (เช่น error ฐานข้อมูล) ลง error_log เท่านั้น ไม่ส่งออกหน้าเว็บ
function api_fail(Throwable $e, string $who): void
{
    if ($e instanceof InvalidArgumentException) {
        http_response_code(400);
        echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
        return;
    }
    error_log($who . ': ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'โหลดข้อมูลไม่สำเร็จ'], JSON_UNESCAPED_UNICODE);
}
