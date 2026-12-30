<?php
/*
 * กระดิ่งหน้า ER (config/er_check.php): บันทึกผิดต้องเตือน แก้ตามวิธีที่แนะนำแล้วต้องหายเอง · ไม่ต่อฐานข้อมูล
 * รัน: php tests/er_check_test.php
 */
if (PHP_SAPI !== 'cli') {
    exit;
}
date_default_timezone_set('Asia/Bangkok');
require __DIR__ . '/../config/er_check.php';

// visit ที่บันทึกครบ: เข้า 10:00 แพทย์ 10:10 กลับบ้าน 11:00
$ok = ['t0' => '2026-12-28 10:00:00', 'lv' => '2026-12-28 11:00:00', 'd' => 1, 'ls' => 6, 'lvl' => 3, 'dch' => 1, 'd_name' => 'กลับบ้าน', 'ls_name' => 'กลับบ้าน',
    'doc' => '2026-12-28 10:10:00', 'doc_dep' => '065', 's_doc' => 10, 's_lab' => null, 's_xray' => null, 's_rx' => null,
    'has_an' => false, 'adm' => null, 'has_slip' => false, 'ref_er' => null];
$noDoc = ['doc' => null, 'doc_dep' => null, 's_doc' => null];
$admit = ['d' => 3, 'dch' => 3, 'ls' => 1, 'has_an' => true, 'adm' => '2026-12-28 10:50:00'];
$refer = ['d' => 2, 'dch' => 2, 'ls' => 2];

// [ชื่อ, ค่าที่ผิด, เรื่องที่ต้องเตือน, ค่าที่แก้แล้ว]
$cases = [
    ['ไม่ลงเวลาออก', ['lv' => null], ['no_leave'], []],
    ['เวลาออกเป็น 00:00', ['lv' => '2026-12-28 00:00:00'], ['leave_bad'], []],
    ['เวลาออกเกิน 24 ชม.', ['lv' => '2026-12-30 11:00:00'], ['leave_bad'], []],
    ['ไม่พบแพทย์ แต่ลงกลับบ้าน', $noDoc, ['no_doc'], $noDoc + ['d' => 6, 'dch' => 6]],
    ['ลงเวลาออกเร็วไป ก่อนแพทย์ตรวจ', ['lv' => '2026-12-28 10:04:00'], ['doc_after'], []],
    ['ลงเวลาออกก่อน Admit', ['lv' => '2026-12-28 10:30:00'] + $admit, ['out_after'], $admit],
    ['ไม่ลงผลการรักษา', ['d' => null, 'dch' => null], ['no_dch'], []],
    ['ไม่ลงระดับ', ['lvl' => null], ['no_level'], []],
    ['ส่งต่อไม่มีใบ → ออกใบ', $refer, ['no_slip'], $refer + ['has_slip' => true, 'ref_er' => '2026-12-28 10:50:00']],
    ['ส่งต่อไม่มีใบ → แก้ผล', $refer, ['no_slip'], []],
    ['Admit ไม่มี AN', ['d' => 3, 'dch' => 3, 'ls' => 1], ['conflict'], $admit],
    ['มี AN แต่ผลกลับบ้าน', ['has_an' => true, 'dch' => 3, 'adm' => '2026-12-28 10:50:00'], ['conflict'], $admit],
    ['ผลกลับบ้าน สถานะ Refer ทางจิต', ['ls' => 3], ['conflict'], []],
    ['ผลกลับบ้าน แต่มีใบส่งต่อ', ['has_slip' => true, 'ref_er' => '2026-12-28 10:50:00'], ['conflict'], []],
    ['ER ไม่ได้ลงอะไรเลย', ['lv' => null, 'd' => null, 'dch' => null, 'ls' => null], ['no_leave', 'no_dch'], []],
    ['แก้ไม่ครบ ต้องยังเตือนเรื่องที่เหลือ', ['lv' => null, 'd' => null, 'dch' => null], ['no_leave', 'no_dch'], ['lv' => null], ['no_leave']],
    ['ไปตรวจ OPD ไม่ลงเวลาออก', ['lv' => null, 'doc_dep' => '162'], ['not_er'], ['doc_dep' => '162']],
];

$bad = 0;
$keys = fn(array $x) => array_column(er_check_row($x + $ok), 0);
foreach ($cases as $c) {
    [$name, $wrong, $want, $fixed] = $c;
    $left = $c[4] ?? [];
    $a = $keys($wrong);
    $b = $keys($fixed);
    if ($a !== $want || $b !== $left) {
        $bad++;
        echo "ผิด: $name เตือน=" . implode(',', $a) . ' หลังแก้=' . implode(',', $b) . "\n";
    }
}
if (array_keys(ER_CHECK_RULES) !== array_keys(ER_CHECK_GUIDE)) {
    $bad++;
    echo "ผิด: ER_CHECK_GUIDE ไม่ครบทุกเรื่อง\n";
}
echo $bad ? "ไม่ผ่าน $bad\n" : 'ผ่านทั้งหมด ' . count($cases) . " กรณี\n";
exit($bad ? 1 : 0);
