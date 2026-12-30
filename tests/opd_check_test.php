<?php
/*
 * กระดิ่งหน้า OPD (config/opd_check.php): บันทึกผิดต้องเตือน บันทึกครบต้องไม่เตือน · ไม่ต่อฐานข้อมูล
 * รัน: php tests/opd_check_test.php
 */
if (PHP_SAPI !== 'cli') {
    exit;
}
date_default_timezone_set('Asia/Bangkok');
require __DIR__ . '/../config/opd_check.php';
require __DIR__ . '/../config/check_bell.php';

// visit ที่บันทึกครบ: ซักประวัติ 09:00 แพทย์ห้อง 1 เริ่มตรวจ 09:30 ส่งกลับบ้านแล้ว
$ok = ['past' => true, 'cur_dep' => '999', 'cur_name' => null, 'adm' => false, 'sent_home' => true,
    'dr' => '2026-12-28 09:30:00', 'any_dr' => '2026-12-28 09:30:00', 'dr_dep' => '009', 'dr_name' => '009 ห้องตรวจโรค 1',
    'scr' => '2026-12-28 09:00:00', 'end_ok' => true, 'scr_else' => '207 จุดซักประวัติ GP',
    'left_' => null, 'md_order' => null, 'proc' => null, 'room' => null, 'lab_open' => null];
$noDoc = ['dr' => null, 'any_dr' => null, 'dr_dep' => null, 'dr_name' => null, 'left_' => false, 'md_order' => false, 'proc' => false];
$open = ['cur_dep' => '203', 'cur_name' => '203 ห้องจ่ายยาผู้ป่วยนอก', 'sent_home' => false];

$cases = [
    ['บันทึกครบ', [], []],
    ['รับยาเดิม ไม่ได้พบแพทย์', $noDoc, []],
    ['เข้าห้องตรวจ แพทย์ไม่กด', ['room' => '009 ห้องตรวจโรค 1'] + $noDoc, ['no_doc']],
    ['เข้าห้องตรวจ แต่ไม่รอตรวจ', ['room' => '009 ห้องตรวจโรค 1', 'left_' => true] + $noDoc, []],
    ['แพทย์สั่งยา ไม่กดเริ่มตรวจ', ['md_order' => true] + $noDoc, ['no_doc']],
    ['มาทำแผลตามที่แพทย์สั่ง', ['md_order' => true, 'proc' => true] + $noDoc, []],
    ['ส่งไป ER แพทย์ ER ตรวจ', ['any_dr' => '2026-12-28 09:30:00', 'scr' => null] + $noDoc, []],
    ['ไม่มีซักประวัติ', ['scr' => null, 'end_ok' => false, 'scr_else' => null], ['no_scr']],
    ['ซักหลังแพทย์ 5 นาที', ['scr' => '2026-12-28 09:35:00', 'end_ok' => false], []],
    ['ซักหลังแพทย์ 20 นาที', ['scr' => '2026-12-28 09:50:00', 'end_ok' => false], ['scr_after']],
    ['ซักเสร็จหลังแพทย์เริ่ม', ['end_ok' => false], ['scr_end']],
    ['Lab ไม่ได้รับ', ['lab_open' => 'HEMATOLOGY_2'], ['lab_open']],
    ['ค้างห้องยา', $open, ['no_close']],
    ['ค้างห้องยา แต่ Admit', ['adm' => true] + $open, []],
    ['ส่งกลับบ้านแล้ว การเงินดึงกลับ', ['cur_dep' => '200', 'sent_home' => true], []],
    ['แพทย์ login หอผู้ป่วย', ['dr_dep' => '019', 'dr_name' => '019 เด็กป่วย'], ['doc_place']],
    ['แพทย์ login จุดรอตรวจ', ['dr_dep' => '252', 'dr_name' => '252 รอตรวจฝั่งนัด'], ['doc_place']],
    ['ห้องตรวจนอกชุด OPD', ['dr_dep' => '185', 'dr_name' => '185 ห้องตรวจ Nephro'], []],
];

$bad = 0;
foreach ($cases as [$name, $x, $want]) {
    $got = array_column(opd_check_row($x + $ok), 0);
    if ($got !== $want) {
        $bad++;
        echo "ผิด: $name ได้=" . implode(',', $got) . ' ต้องได้=' . implode(',', $want) . "\n";
    }
}
if (array_diff_key(OPD_CHECK_RULES, OPD_CHECK_GUIDE) || array_diff_key(OPD_CHECK_GUIDE, OPD_CHECK_RULES)) {
    $bad++;
    echo "ผิด: OPD_CHECK_GUIDE ไม่ครบทุกเรื่อง\n";
}

// กลุ่ม ask: เห็นจำนวน แต่ไม่รวมในตัวเลขบนกระดิ่งและรายชื่อรวม แม้ visit เดียวกันมีเรื่องอื่นด้วย
$flags = ['a' => [['scr_end', '']], 'b' => [['no_close', ''], ['scr_end', '']]];
$today = date('Y-m-d');
$r = check_bell_response(fn() => ['visits' => 2, 'dates' => ['a' => $today, 'b' => $today], 'flags' => $flags],
    OPD_CHECK_GROUPS, OPD_CHECK_RULES, OPD_CHECK_GUIDE, OPD_CHECK_TIPS);
$pick = check_bell_pick($flags, OPD_CHECK_RULES, 'all');
if ($r['n'] !== 1 || $r['bell'] !== 1 || $pick !== ['b' => [['no_close', '']]] || count(check_bell_pick($flags, OPD_CHECK_RULES, 'scr_end')) !== 2) {
    $bad++;
    echo "ผิด: การนับกลุ่มรอยืนยัน\n";
}
echo $bad ? "ไม่ผ่าน $bad\n" : 'ผ่านทั้งหมด ' . count($cases) . " กรณี\n";
exit($bad ? 1 : 0);
