<?php
/*
 * ทดสอบตรรกะ คิวส่งแผนก → จุดบริการของ 3D Monitor (ไม่ต่อฐานข้อมูล) · รัน: php tests/opd_flow_test.php
 * กรณีทดสอบจำลองจาก visit จริงของบ้านบึง 4 พ.ย. 2569 (เวลาเป็นนาทีนับจากเที่ยงคืน)
 */
if (PHP_SAPI !== 'cli') {
    exit;
}
require __DIR__ . '/../api/opd_flow_lib.php';

$names = ['193 ห้องบัตร OPD', '207 จุดซักประวัติ GP', '115 จุดซักประวัติ OPD เฉพาะทาง', '109 ห้องตรวจโรค 7', '076 Exit ทั่วไป',
    '129 รอตรวจฝั่งนัด (รอผลแล็บ)', '250 รอตรวจทั่วไป', '252 รอตรวจฝั่งนัด', '131 Exit นัด', '014 ห้องเก็บเงิน', '203 ห้องจ่ายยาผู้ป่วยนอก', '999 กลับบ้าน',
    '011 คัดกรองผู้ป่วย ER', '065 ห้องอุบัติเหตุ ER', "078 คัดกรองห้องท\u{0E4D}\u{0E32}แผล", '047 ห้องทำแผลตึกใหม่',
    '023 OPDนอกเวลา', '035 ห้องตรวจ พิเศษ 1', '134 จุดซักประวัติคลินิกเด็ก', '108 ห้องตรวจโรค 6',
    '143 ส่งเวชภัณฑ์ทางไปรษณีย์', '068 กายภาพบำบัด', '091 ห้องตรวจตา', '127 ห้องตรวจโรค 11', '005 ห้องผ่าตัด',
    '007 คลินิกสุขภาพจิต', '225 การเงินคลินิกพิเศษ', '120 SNB(ทารกแรกเกิดป่วย)', '230 Fast Track', '149 เจาะเลือด ARV',
    '029 หน้าห้องตรวจ 10', '128 ห้องตรวจโรค 12', '236 ส่งเวชภัณฑ์ทาง health rider', '016 งานประกันสังคม', '213 หลังพบแพทย์ med',
    '201 อายุรกรรม GP', '061 ห้อง Treatment', '121 ห้องส่องกล้อง', '009 ห้องตรวจโรค 1'];
$deps = [];
foreach ($names as $n) {
    $c = substr($n, 0, 3);
    $deps[$c] = ['name' => $n, 'group' => FLOW_DEP_GROUP[$c] ?? flow_classify($n)];    // แบบเดียวกับ flow_deps()
}
function visit(array $v): array
{
    return array_merge(['reg' => 480.0, 'md' => '207', 'ap' => false, 'dr' => null, 'lo' => null, 'lr' => null,
        'xr' => null, 'us' => null], $v);
}
function check(string $name, $got, $want): void
{
    if ($got !== $want) {
        fwrite(STDERR, "FAIL $name\n  got:  " . json_encode($got, JSON_UNESCAPED_UNICODE) . "\n  want: "
            . json_encode($want, JSON_UNESCAPED_UNICODE) . "\n");
        exit(1);
    }
    echo "ok   $name\n";
}

// ---- จัดกลุ่มแผนกจากชื่อจริงของบ้านบึง
foreach ([
    ["078 คัดกรองห้องท\u{0E4D}\u{0E32}แผล", 'WOUND'], ['047 ห้องทำแผลตึกใหม่', 'WOUND'], ['131 Exit นัด', 'EXIT'],
    ['076 Exit ทั่วไป', 'EXIT'], ['218 หลังพบแพทย์ NCD', 'EXIT'], ['199 Exit ARI', 'ARI'], ['200 การเงิน ARI', 'ARI'],
    ['195 ห้องยา ARI', 'ARI'], ['162 ห้องตรวจแพทย์ ARI', 'ARI'], ['053 การเงินห้องทันตกรรม', 'DENT'],
    ['189 ห้องบัตรทันตกรรม', 'DENT'], ['083 การเงินห้องกายภาพ', 'PT'], ['129 หน้าห้องตรวจ3(นัด)', 'DRW'],
    ['002 หน้าห้องตรวจ 1(ทั่วไป)', 'DRW'], ['109 ห้องตรวจโรค 7', 'R7'], ['177 ห้องตรวจโรค14', 'R14'],
    ['035 ห้องตรวจ พิเศษ 1', 'SPC'], ['057 ห้องตรวจ พิเศษ 3', 'SPC'], ['091 ห้องตรวจตา', 'ROOMX'],
    ['127 ห้องตรวจโรค 11', 'R11'], ['128 ห้องตรวจโรค 12', 'R10'], ['108 ห้องตรวจโรค 6', 'R6'], ['107 แพทย์แผนจีน', 'SKIP'], ['133 PP(หลังคลอด)', 'SKIP'],
    ['124 กิจกรรมบำบัด', 'SKIP'], ['005 ห้องผ่าตัด', 'SKIP'], ['004 ห้องคลอด', 'SKIP'], ['216 เวชปฏิบัติทั่วไป', 'SKIP'],
    ['021 ลงทะเบียนADMIT', 'SKIP'], ['018 WARD1', 'SKIP'], ['181 Ward Med(ชาย)', 'SKIP'], ['233 แผนกผู้ป่วยพิเศษ ชั้น5', 'SKIP'],
    ['069 ห้องไตเทียม', 'SKIP'], ['150 Admit คลินิกพิเศษ', 'SKIP'], ['202 ห้องจ่ายยาผู้ป่วยใน', 'RX'], ['023 OPDนอกเวลา', 'SCRW'], ['040 ER(นอกเวลาราชการ)', 'ER'],
    ['193 ห้องบัตร OPD', 'ADMIN'], ['203 ห้องจ่ายยาผู้ป่วยนอก', 'RX'], ['014 ห้องเก็บเงิน', 'CASH'],
    ['134 จุดซักประวัติคลินิกเด็ก', 'PED'], ['143 ส่งเวชภัณฑ์ทางไปรษณีย์', 'REMOTE'], ['234 PCU การเงิน', 'REMOTE'],
    ['178 Telemedicine', 'TELE'], ['039 คลินิคเบาหวาน GP', 'SPC'], ['197 คลินิกความดันโลหิตสูง', 'SPC'],
    ['191 ศัลยกรรมกระดูก คลินิกพิเศษ', 'SPC'], ['225 การเงินคลินิกพิเศษ', 'SPC'], ['204 ห้องจ่ายยาคลินิกพิเศษ', 'SPC'], ['025 จ่ายยาวัณโรค', 'SPC'],
    ['096 ศูนย์พิทักษ์สิทธิ์', 'RIGHT'], ['088 ประชาสัมพันธ์', 'PR'], ['207 จุดซักประวัติ GP', null], ['115 จุดซักประวัติ OPD เฉพาะทาง', null],
] as [$n, $g]) {
    check("classify $n", flow_classify($n), $g);
}

// ---- ผู้ป่วยนัด: ซักประวัติ → หน้าห้องตรวจ → ห้อง 7 → Exit นัด → การเงิน (ส่งกลับบ้านช้า 4 ชม. = การเงินไม่กดรับคิว)
[$s, $e] = flow_segments(visit(['reg' => 446.0, 'md' => '115', 'ap' => true]), [
    [446.0, null, null, '115'], [595.0, 598.0, 599.0, '129'], [599.0, 619.0, 623.0, '109'],
    [623.0, 626.0, 628.0, '131'], [628.0, null, null, '014'], [903.0, null, null, '999']], $deps, null);
check('appointment path', $s, [[446.0, 'REG'], [449.0, 'SCRA'], [595.0, 'DRWA'], [599.0, 'W7'], [619.0, 'R7'], [623.0, 'EXA'], [628.0, 'CASH']]);
check('cashier capped at 30 min', $e, 658.0);

// ---- ทำแผล: ส่งการเงินล่วงหน้าระหว่างทำแผล → ไปการเงินเมื่อทำแผลเสร็จ
[$s, $e] = flow_segments(visit(['reg' => 521.0, 'md' => '078']), [
    [521.0, 531.0, 577.0, '078'], [532.0, null, null, '014'], [577.0, null, null, '999']], $deps, null);
check('wound then cashier', $s, [[521.0, 'REG'], [524.0, 'WOUND'], [577.0, 'CASH']]);
check('wound exit', $e, 579.0);

// ---- ER: ลงทะเบียนที่ ER · ส่งห้องยาและการเงินพร้อมกัน → ห้องยารับคิวทีหลัง
[$s, $e] = flow_segments(visit(['reg' => 488.0, 'md' => '011']), [
    [488.0, 489.0, 491.0, '011'], [521.0, 512.0, 524.0, '065'], [524.0, 528.0, 537.0, '203'],
    [524.0, null, null, '014'], [537.0, null, null, '999']], $deps, null);
check('er path', $s, [[488.0, 'ER'], [524.0, 'CASH'], [528.0, 'RX']]);
check('er exit', $e, 539.0);

// ---- เจาะเลือดก่อนพบแพทย์ → กลับไปรอที่ซักประวัติ
[$s, $e] = flow_segments(visit(['reg' => 400.0, 'md' => '115', 'ap' => true, 'lo' => 405.0, 'lr' => 415.0]), [
    [400.0, null, null, '115'], [470.0, 480.0, 485.0, '109'], [485.0, null, null, '999']], $deps, null);
check('lab and back', $s, [[400.0, 'REG'], [403.0, 'SCRA'], [405.0, 'LAB'], [415.0, 'SCRA'], [470.0, 'W7'], [480.0, 'R7'], [485.0, 'EXA']]);
check('lab visit exit', $e, 487.0);

// ---- X-Ray มีแค่เวลาส่ง → อยู่ 10 นาทีแล้วกลับ · ไม่มีส่งกลับบ้าน (วันก่อน) → ค้างได้ 120 นาที
[$s, $e] = flow_segments(visit(['reg' => 500.0, 'xr' => 520.0]), [[500.0, null, null, '207']], $deps, null);
check('xray and back', $s, [[500.0, 'REG'], [503.0, 'SCRW'], [520.0, 'XRAY'], [530.0, 'SCRW']]);
check('no go-home linger', $e, 650.0);

// ---- ห้องตรวจไม่มีเลข → ห้องเดิมตามรหัสแพทย์ (walk-in 1–5)
[$s] = flow_segments(visit(['dr' => 'D9']), [[480.0, null, null, '207'], [500.0, 510.0, 515.0, '091']], $deps, null);
check('unnumbered room by doctor', [$s[2][1], $s[3][1]], ['DRWW', flow_room_for('D9', false)]);
check('same doctor same room', flow_room_for('D9', true), flow_room_for('D9', true));

// ---- คลินิกเด็ก: รอในคลินิกเด็ก ตรวจห้อง 6
[$s] = flow_segments(visit(['md' => '134']), [[480.0, null, null, '134'], [520.0, 525.0, 530.0, '108']], $deps, null);
check('pediatric', $s, [[480.0, 'REG'], [483.0, 'PED'], [520.0, 'W6'], [525.0, 'R6'], [530.0, 'PED']]);
// ผู้ใหญ่ฝั่งนัดตรวจห้อง 6 (บ่าย) → รอหน้าห้อง 6 ฝั่งนัด
[$s] = flow_segments(visit(['reg' => 780.0, 'md' => '115', 'ap' => true]), [[780.0, null, null, '115'], [820.0, 825.0, 830.0, '108']], $deps, null);
check('adult room 6', $s, [[780.0, 'REG'], [783.0, 'SCRA'], [820.0, 'W6A'], [825.0, 'R6'], [830.0, 'EXA']]);
// ห้องตรวจรับคิวแล้ว HOSxP เขียนเวลาส่งทับตอนตรวจเสร็จ → ไม่กลับไปนับเป็นรอ
[$s] = flow_segments(visit([]), [[480.0, null, null, '207'], [530.0, 525.0, 530.0, '109'], [531.0, null, null, '014']], $deps, null);
check('queue time rewritten at finish', $s, [[480.0, 'REG'], [483.0, 'SCRW'], [525.0, 'R7'], [530.0, 'EXW'], [531.0, 'CASH']]);

// ---- แผนกนอก รพ. กลางทาง (ส่งยาไปรษณีย์) ไม่ย้ายผู้ป่วย
[$s] = flow_segments(visit([]), [[480.0, null, null, '207'], [490.0, null, null, '143']], $deps, null);
check('remote dep ignored', $s, [[480.0, 'REG'], [483.0, 'SCRW']]);

// ---- ไม่มีคิวเลย → เดินไปแผนกหลัก (กายภาพ)
[$s, $e] = flow_segments(visit(['md' => '068']), [], $deps, null);
check('no queue goes to main dep', $s, [[480.0, 'REG'], [483.0, 'PT']]);

// ---- วันนี้ ยังไม่ส่งกลับบ้าน → อยู่ถึงตอนนี้
[$s, $e] = flow_segments(visit(['reg' => 580.0]), [[580.0, null, null, '207']], $deps, 600.0);
check('today still here', $e, 605.0);

// ---- นัดบ่าย มาเปิดบัตรเช้า: รอเกิน 2 ชม. ยังอยู่จนกว่าส่งกลับบ้าน · ส่งกลับบ้านเกิน 10 ชม. ก็นับ · การเงินค้างยังตัดที่ 30 นาที
$q = [[420.0, null, null, '115']];
[$s, $e] = flow_segments(visit(['reg' => 420.0, 'md' => '115', 'ap' => true]), $q, $deps, 800.0);
check('waiting over 2 h stays', $e, 805.0);
[$s, $e] = flow_segments(visit(['reg' => 420.0]), [...$q, [1050.0, null, null, '999']], $deps, 1100.0);
check('go-home after 10 h', $e, 1052.0);
[$s, $e] = flow_segments(visit(['reg' => 420.0]), [...$q, [500.0, null, null, '014']], $deps, 800.0);
check('cashier leaves after 30 min', $e, 530.0);
// รอปิดสิทธิ์: ค้างที่การเงินจนกว่าจะปิดหรือส่งกลับบ้าน · ห้องยาใช้เกณฑ์เดิม 60 นาที
$cash = [...$q, [500.0, null, null, '014']];
check('unclosed stays at cashier', array_slice(flow_segments(visit(['reg' => 420.0, 'uc' => true]), $cash, $deps, 800.0), 1), [805.0, 500.0]);
check('unclosed sent home', array_slice(flow_segments(visit(['reg' => 420.0, 'uc' => true]), [...$cash, [510.0, null, null, '999']], $deps, 800.0), 1), [512.0, null]);
check('unclosed at pharmacy', array_slice(flow_segments(visit(['reg' => 420.0, 'uc' => true]), [...$q, [500.0, null, null, '203']], $deps, 800.0), 1), [560.0, null]);
check('x-ray then cashier still closing', array_slice(flow_segments(visit(['reg' => 420.0, 'uc' => true, 'xr' => 499.0]), $cash, $deps, 800.0), 1), [805.0, 500.0]);
check('x-ray then cashier leaves', flow_segments(visit(['reg' => 420.0, 'xr' => 499.0]), $cash, $deps, 800.0)[1], 539.0);
// ลงทะเบียนย้อนหลัง: ส่งกลับบ้านก่อนเวลาลงทะเบียน
check('sent home before registration', flow_segments(visit(['reg' => 600.0]), [[55.0, null, null, '999']], $deps, 800.0)[1], 605.0);
// ค้างในระบบ: หลัง 16:30 และไม่มีความเคลื่อนไหว 3 ชม.
check('stuck from 16:30', flow_stuck([[420.0, 'W4']], [[625.0, null, null, '058']], 1000.0), 990.0);
check('not stuck before 16:30', flow_stuck([[420.0, 'W4']], [], 980.0), null);
check('recent accept is not stuck', flow_stuck([[700.0, 'DENT']], [[700.0, 900.0, null, '001']], 1000.0), null);
// ดูย้อนหลัง (24 ธ.ค. 2569): 999 ที่กดปิดช่วงเย็นไม่นับเป็นความเคลื่อนไหว · ค้างห้องเก็บเงินเกิน 30 นาทีก่อน 999 = รอปิดสิทธิ์
check('late go-home is stuck in replay', flow_stuck([[443.0, 'SCRA']], [[443.0, null, null, '115'], [1200.0, null, null, '999']], 1200.0), 990.0);
check('late go-home at cashier is closing', flow_segments(visit([]), [[480.0, null, null, '207'], [600.0, null, null, '014'], [1080.0, null, null, '999']], $deps, null)[2], 600.0);
check('quick go-home at cashier', flow_segments(visit([]), [[480.0, null, null, '207'], [600.0, null, null, '014'], [620.0, null, null, '999']], $deps, null)[2], null);
check('er never stuck', flow_stuck([[420.0, 'ER']], [], 1000.0), null);
[$s, $e] = flow_segments(visit(['reg' => 420.0, 'md' => '005']), [[420.0, null, null, '005']], $deps, 800.0);
check('hidden department leaves', $e, 435.0);
[$s, $e] = flow_segments(visit(['reg' => 420.0, 'md' => '005', 'lo' => 430.0, 'lr' => 440.0]), [[420.0, null, null, '005']], $deps, 800.0);
check('hidden department after lab leaves', $e, 455.0);
$deps['080'] = ['name' => '080 Ultrasound', 'group' => 'US'];
[$s, $e] = flow_segments(visit(['reg' => 420.0, 'md' => '080', 'us' => 430.0]), [[420.0, null, null, '080']], $deps, 800.0);
check('direct ultrasound stays', [end($s)[1], $e], ['US', 805.0]);

// ---- คิวหลังส่งกลับบ้าน (กดย้อนหลัง) และคิวก่อนลงทะเบียน ไม่นับ
[$s, $e] = flow_segments(visit([]), [[300.0, null, null, '014'], [480.0, null, null, '207'], [500.0, null, null, '999'],
    [520.0, null, null, '014']], $deps, null);
check('ignore before reg and after home', $s, [[480.0, 'REG'], [483.0, 'SCRW']]);
check('exit at go-home', $e, 502.0);

// ---- OPD นอกเวลา อยู่ฝั่ง walk-in แม้เป็นผู้ป่วยนัด
[$s] = flow_segments(visit(['md' => '023', 'ap' => true]), [[480.0, null, null, '023']], $deps, null);
check('after-hours opd walk-in side', $s[1][1], 'SCRW');

// ---- ฝั่งผู้ป่วยนัด = มีนัด + ผ่าน 115/209/191 เท่านั้น
$deps['039'] = ['name' => '039 คลินิคเบาหวาน GP', 'group' => 'SPC'];
$deps['209'] = ['name' => '209 จุดซักประวัติ ศัลยกรรม', 'group' => null];
[$s] = flow_segments(visit(['md' => '039', 'ap' => true]), [[480.0, null, null, '039'], [520.0, null, null, '129']], $deps, null);
check('appointment at chronic clinic', [$s[1][1], $s[2][1]], ['SPC', 'DRWA']);   // 129 ล็อกฝั่งนัดตาม station
[$s] = flow_segments(visit(['md' => '209', 'ap' => true]), [[480.0, null, null, '209'], [520.0, null, null, '129']], $deps, null);
check('appointment via 209', [$s[1][1], $s[2][1]], ['SCRA', 'DRWA']);
[$s] = flow_segments(visit(['md' => '115']), [[480.0, null, null, '115'], [520.0, 525.0, 530.0, '109']], $deps, null);
check('walk-in at 115 and room 7', [$s[1][1], $s[2][1], $s[3][1]], ['SCRW', 'W7', 'R7']);

// ---- ห้อง 11 แพทย์ช่วยตรวจ: รอหน้าห้อง 11 ถึงคิวค่อยเข้าห้อง · แผนกที่ตัดออก (ห้องผ่าตัด) ไม่ย้ายผู้ป่วย
[$s] = flow_segments(visit(['md' => '115', 'ap' => true]), [[480.0, null, null, '115'], [520.0, 525.0, 530.0, '127'], [540.0, null, null, '005']], $deps, null);
check('room 11 waits at its door, skip dep', $s, [[480.0, 'REG'], [483.0, 'SCRA'], [520.0, 'W11'], [525.0, 'R11'], [530.0, 'EXA']]);

// ---- รอรับใบนัด: อยู่ฝั่งของ station เสมอ ไม่ขึ้นกับว่าเป็นผู้ป่วยนัดหรือไม่
// ---- อาคารคลินิกพิเศษ: ห้องตรวจพิเศษ/สุขภาพจิต รอหน้าห้อง · สูติซักประวัติที่คลินิกเอง · ยา/การเงินจุดของอาคาร (ไม่ขึ้นกับฝั่งนัด)
check('special clinic places', array_map(fn($c) => flow_place($deps, $c, true, null), ['035', '007', '059', '204', '225']),
    [['WS1', 'RS1'], ['WMH', 'RMH'], ['OBS', 'OBS'], ['SRX', 'SRX'], ['SCASH', 'SCASH']]);
check('special clinic doctor room', array_keys(flow_room_doctors([['035', 'A', 'ก', 480.0, 490.0]], $deps)), ['RS1']);

// สุขภาพจิต 007: ส่งคิวมา = รอหน้าห้อง · รับคิว = ในห้อง · เสร็จ = กลับมารอหน้าห้อง (ไม่ไปอาคารผู้ป่วยนอก)
[$s] = flow_segments(visit([]), [[480.0, null, null, '207'], [500.0, 505.0, 520.0, '007']], $deps, null);
check('mental health room', $s, [[480.0, 'REG'], [483.0, 'SCRW'], [500.0, 'WMH'], [505.0, 'RMH'], [520.0, 'WMH']]);
// HOSxP เขียนเวลาส่งคิวทับหลังรับคิว (HN จริง 14 ธ.ค. 2569: รับ 08:55 ส่ง 10:08 เสร็จ 12:40) → ไม่นับเป็นกลับมารอ
[$s] = flow_segments(visit(['reg' => 530.0, 'md' => '007']), [[608.0, 535.0, 760.0, '007']], $deps, null);
check('mental health queue time rewritten', $s, [[530.0, 'REG'], [533.0, 'WMH'], [535.0, 'RMH'], [760.0, 'WMH']]);
// รอปิดสิทธิ์เฉพาะ 014 · 225 การเงินคลินิกพิเศษไม่มีรอปิดสิทธิ์ (ตัดที่ 30 นาทีตามปกติ)
check('special clinic cashier never closing', array_slice(flow_segments(visit(['reg' => 420.0, 'uc' => true]),
    [[420.0, null, null, '207'], [500.0, null, null, '225']], $deps, 800.0), 1), [530.0, null]);
// แผนกที่ผู้ใช้กำหนด: ward ผู้ป่วยใน ไม่แสดง · Fast Track รอที่โถงตามฝั่ง · เจาะเลือด ARV = ห้องแล็บ
// ไม่มีแผนกหลัก ส่งคิวไป ward ผู้ป่วยใน (SNB) → ไม่ไปซักประวัติ Walk-in · ออกจากผังหลัง 15 นาที
[$s, $e] = flow_segments(visit(['reg' => 650.0, 'md' => '']), [[680.0, null, null, '120']], $deps, 800.0);
check('no main dep to inpatient ward', [$s, $e], [[[650.0, 'REG']], 665.0]);
check('fixed department groups',[flow_place($deps, '120', false, null), flow_place($deps, '230', true, null), flow_place($deps, '149', false, null)],
    [[null, null], ['SCRW', 'SCRW'], ['LAB', 'LAB']]);   // Fast Track รอซักประวัติ walk-in แม้เป็นผู้ป่วยนัด

// station ที่รู้ฝั่ง: walk-in ถูกส่ง 129 → ฝั่งนัด · ผู้ป่วยนัดถูกส่ง 002 → ฝั่งทั่วไป
$deps['002'] = ['name' => '002 รอตรวจทั่วไป (รอผลแล็บ)', 'group' => FLOW_DEP_GROUP['002']];
check('station side lock', [flow_place($deps, '129', false, null)[0], flow_place($deps, '002', true, null)[0]], ['DRWA', 'DRWW']);
// จุดรอตรวจไม่มีแล็บ (17 ธ.ค. 2569): 250 ฝั่งทั่วไป · 252 ฝั่งนัด — ไม่ขึ้นกับว่าเป็นผู้ป่วยนัดหรือไม่
check('no-lab waiting points', [flow_place($deps, '250', true, null), flow_place($deps, '252', false, null)], [['DRWW', 'DRWW'], ['DRWA', 'DRWA']]);
// คลินิกกระดูก: ซักประวัติ 191 หน้าห้อง 14 → ห้อง 14 → เสร็จกลับหน้าห้อง 14 → Exit กระดูก จุดเดิม
$deps['177'] = ['name' => '177 ห้องตรวจโรค14', 'group' => 'R14'];
[$s] = flow_segments(visit(['md' => '191', 'ap' => true]), [[480.0, 482.0, 490.0, '191'], [490.0, 500.0, 510.0, '177'], [510.0, null, null, '176']], $deps, null);
check('orthopedic clinic', $s, [[480.0, 'REG'], [482.0, 'OSC'], [490.0, 'W14'], [500.0, 'R14'], [510.0, 'OEX']]);
[$s] = flow_segments(visit(['md' => '191', 'ap' => true, 'se' => [486.0]]), [[480.0, 482.0, null, '191']], $deps, null);
check('orthopedic screened waits for room 14', end($s), [486.0, 'W14']);
check('exit stations',[flow_place($deps, '131', false, null)[0], flow_place($deps, '076', true, null)[0]], ['EXA', 'EXW']);

// ---- ผู้ใช้กำหนด 15 ธ.ค. 2569
// 029 ซักประวัติหน้าห้อง 10 · 236 health rider นอก รพ. · 016 ไม่ใช่ OPD · 213 หลังพบแพทย์ = รอรับใบนัดคลินิกพิเศษ
check('029 / 236 / 016 / 213', array_map(fn($c) => flow_place($deps, $c, false, null), ['029', '236', '016', '213']),
    [['S10', 'S10'], [null, null], [null, null], ['SEX', 'SEX']]);
// 029 ซักประวัติหน้าห้อง 10 → ซักเสร็จรอตรวจห้อง 10
[$s] = flow_segments(visit(['md' => '029', 'se' => [490.0]]), [[480.0, 482.0, null, '029']], $deps, null);
check('room 10 screening', $s, [[480.0, 'REG'], [482.0, 'S10'], [490.0, 'W10']]);
// ห้อง 12 EKG: ไปตรวจแล้วกลับจุดเดิม (รอผล Lab หน้าห้องตรวจ 1)
[$s] = flow_segments(visit([]), [[480.0, null, null, '207'], [500.0, null, null, '002'], [510.0, 512.0, 520.0, '128']], $deps, null);
check('ekg and back', $s, [[480.0, 'REG'], [483.0, 'SCRW'], [500.0, 'DRWW'], [510.0, 'EKG'], [520.0, 'DRWW']]);
check('ekg is not a doctor room', flow_room_doctors([['128', 'A', 'ก', 480.0, 490.0]], $deps), []);
// ห้อง 6 ช่วงบ่ายตรวจผู้ใหญ่ (ไม่ผ่านคลินิกเด็ก) → รอรับใบนัดฝั่งทั่วไป
[$s] = flow_segments(visit([]), [[480.0, null, null, '207'], [800.0, 805.0, 810.0, '108']], $deps, null);
check('adult in room 6', end($s), [810.0, 'EXW']);
// ห้องตรวจพิเศษ 1: ยังไม่ซักประวัติ → โถงซักประวัติ → ซักเสร็จรอหน้าห้อง → ตรวจ → รอรับใบนัดคลินิกพิเศษ
[$s] = flow_segments(visit(['md' => '035', 'se' => [495.0]]), [[482.0, 500.0, 510.0, '035']], $deps, null);
check('special room screens at hall first', $s, [[480.0, 'REG'], [483.0, 'SPC'], [495.0, 'WS1'], [500.0, 'RS1'], [510.0, 'SEX']]);
[$s] = flow_segments(visit(['md' => '207', 'se' => [490.0]]), [[480.0, null, null, '207'], [500.0, null, null, '035']], $deps, null);
check('screened before special room', end($s), [500.0, 'WS1']);
// คลินิกเฉพาะโรค: ซักประวัติเสร็จ → รอส่งตรวจคลินิกพิเศษ
[$s] = flow_segments(visit(['md' => '039', 'se' => [490.0]]), [[480.0, null, null, '039']], $deps, null);
check('chronic clinic screened', $s, [[480.0, 'REG'], [483.0, 'SPC'], [490.0, 'SDR']]);
// สูติ-นรีเวช (24 ธ.ค. 2569): ซักประวัติ 059 → รอส่งตรวจ → ห้องสูติ (คิว 057) → รอรับใบนัดที่คลินิกเอง → การเงิน
// แถว 059 ถูกเขียนทับตอนกลับมา: รับ 485 = ซักประวัติ · ส่ง 510 / เสร็จ 520 = รอบรับใบนัด
$obq = [[480.0, null, null, '248'], [495.0, 500.0, 510.0, '057'], [510.0, 485.0, 520.0, '059'], [520.0, null, null, '225']];
[$s] = flow_segments(visit(['md' => '248', 'se' => [490.0]]), $obq, $deps, null);
check('obstetric clinic', $s, [[480.0, 'REG'], [483.0, 'OBS'], [490.0, 'OBD'], [500.0, 'ROB'], [510.0, 'OBE'], [520.0, 'SCASH']]);
[$s] = flow_segments(visit(['md' => '059', 'se' => [498.0]]), [[495.0, 500.0, 510.0, '057']], $deps, null);
check('obstetric sent to doctor before screening ends', $s, [[480.0, 'REG'], [483.0, 'OBS'], [498.0, 'OBD'], [500.0, 'ROB'], [510.0, 'OBE']]);
[$s] = flow_segments(visit(['md' => '039', 'se' => [490.0]]), [[495.0, 500.0, 510.0, '057']], $deps, null);
check('057 without obstetric stays special room 3', array_slice($s, -3), [[495.0, 'WS3'], [500.0, 'RS3'], [510.0, 'SEX']]);
check('057 doctor room by computer', array_keys(flow_room_doctors([['057', 'CLINICOG', 'ก', 480.0, 490.0], ['057', 'HA2', 'ข', 480.0, 490.0]], $deps)), ['ROB', 'RS3']);
// 201 ทำนัด: ผู้ป่วยฝั่งนัด ซักประวัติที่ Exit นัด → ห้อง 1 → รอรับใบนัดฝั่งนัด · 061 / 121 มีห้องของตัวเอง
[$s] = flow_segments(visit(['md' => '201', 'ap' => true]), [[480.0, null, null, '201'], [500.0, 505.0, 510.0, '009']], $deps, null);
check('201 appointment making', $s, [[480.0, 'REG'], [483.0, 'EXA'], [500.0, 'W1'], [505.0, 'R1'], [510.0, 'EXA']]);
check('treatment and endoscopy rooms', [flow_place($deps, '061', false, null), flow_place($deps, '121', true, null)], [['TRT', 'TRT'], [null, null]]);
// ไม่มีคิวห้องยา แต่ห้องยารับใบสั่งยาแล้ว → ไปห้องยา · มีคิวห้องยาแล้วใช้คิว
[$s] = flow_segments(visit(['re' => [530.0, '203']]), [[480.0, null, null, '207'], [520.0, null, null, '014']], $deps, null);
check('pharmacy from rx entry', end($s), [530.0, 'RX']);
[$s] = flow_segments(visit(['re' => [530.0, '203']]), [[480.0, null, null, '207'], [520.0, null, null, '014'], [525.0, null, null, '203']], $deps, null);
check('pharmacy queue wins', end($s), [525.0, 'RX']);
// ---- แพทย์ประจำห้อง: ตรวจต่อเนื่อง = ช่วงเดียว · แพทย์คนใหม่ใช้เครื่องเดียวกัน = คนเดิมออก · คนละเครื่อง = อยู่พร้อมกัน · หายเกิน 30 นาที = ช่วงใหม่
check('room doctors', flow_room_doctors([['109', 'A', 'ก', 480.0, 490.0], ['109', 'A', 'ก', 500.0, 505.0], ['109', 'B', 'ค', 501.0, 510.0],
    ['109', 'A', 'ข', 507.0, 520.0], ['109', 'A', 'ข', 600.0, 605.0], ['207', 'C', 'ง', 480.0, 490.0]], $deps),
    ['R7' => [[480.0, 507.0, 'ก'], [501.0, 540.0, 'ค'], [507.0, 550.0, 'ข'], [600.0, 635.0, 'ข']]]);

// ---- 23 ธ.ค. 2569: จุดเวชระเบียนนับเกินจริง
$deps['192'] = ['name' => '192 ห้องบัตร ER', 'group' => flow_classify('192 ห้องบัตร ER')];
$deps['040'] = ['name' => '040 ER(นอกเวลาราชการ)', 'group' => 'ER'];
$deps['081'] = ['name' => '081 คลินิก ARV', 'group' => FLOW_DEP_GROUP['081']];
// ส่งกลับ 134 หลังตรวจ เวลาส่งครั้งแรกถูกเขียนทับ (รับ 482 < ส่ง 617) → รอที่คลินิกเด็ก ไม่ใช่เวชระเบียน
[$s] = flow_segments(visit(['reg' => 449.0, 'md' => '134']), [[449.0, 449.0, 449.4, '193'], [604.0, 612.0, 617.0, '108'], [617.0, 482.0, 620.0, '134']], $deps, null);
check('first send overwritten', $s, [[449.0, 'REG'], [452.0, 'PED'], [604.0, 'W6'], [612.0, 'R6'], [617.0, 'PED']]);
// ER: คัดกรองเสร็จรอแพทย์ → อยู่ ER ตลอด ไม่ย้อนไปเวชระเบียน
[$s] = flow_segments(visit(['reg' => 1280.4, 'md' => '011']), [[1280.4, 1280.4, 1280.9, '192'], [1280.8, 1281.3, 1286.7, '011'], [1319.4, 1317.0, 1320.1, '040']], $deps, null);
check('er waits for doctor in er', array_slice($s, 0, 1), [[1280.4, 'ER']]);
check('er never back to registration', in_array('REG', array_column($s, 1), true), false);
// กลับมาห้องบัตรภายหลังจริง ยังนับ
[$s] = flow_segments(visit([]), [[480.0, null, null, '207'], [520.0, 522.0, 523.0, '193']], $deps, null);
check('later return to registration', $s, [[480.0, 'REG'], [483.0, 'SCRW'], [520.0, 'REG']]);
check('dropped deps off the map', [flow_place($deps, '081', false, null), array_diff(['015', '069', '081', '145', '167', '216'], FLOW_EXCLUDE_DEPS)], [[null, null], []]);

check('urgency er level', flow_urgency('2', '0'), 2);
check('urgency opd emergency', flow_urgency(null, '4'), 2);
check('urgency elderly', flow_urgency(null, '3'), 6);
check('urgency normal', flow_urgency(null, '0'), 5);
echo "all passed\n";
