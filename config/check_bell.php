<?php

/* คำตอบ API ของกระดิ่ง "ข้อมูลที่ควรตรวจสอบ" ใช้ร่วมกันทุกหน้า (api/er_check.php, api/opd_check.php) — ?days=2 (เมื่อวานและวันนี้) | 7 | 30
 * $find($d1, $d2) = visits/dates/flags ของหน้านั้น · กลุ่ม ask (รอยืนยันกับหน้างาน) ไม่รวมใน n และ bell
 * n = ครั้งที่มาที่มีอย่างน้อย 1 เรื่องในช่วงที่เลือก · bell = ตัวเลขบนกระดิ่ง ของเมื่อวานและวันนี้เสมอ */
function check_bell_response(callable $find, array $groupNames, array $ruleDefs, array $guide, array $tips): array
{
    $days = (int)($_GET['days'] ?? 2);
    if (!in_array($days, [2, 7, 30], true)) {
        throw new InvalidArgumentException('ช่วงเวลาไม่ถูกต้อง');
    }
    $d2 = date('Y-m-d');
    $d1 = date('Y-m-d', strtotime('-' . ($days - 1) . ' days'));
    $res = $find($d1, $d2);

    $n = array_fill_keys(array_keys($ruleDefs), 0);
    $people = $bell = 0;
    $yesterday = date('Y-m-d', strtotime('-1 day'));
    foreach ($res['flags'] as $vn => $flags) {
        $counted = false;
        foreach ($flags as [$k]) {
            $n[$k]++;
            $counted = $counted || $ruleDefs[$k][0] !== 'ask';
        }
        if ($counted) {
            $people++;
            $bell += $res['dates'][$vn] >= $yesterday ? 1 : 0;
        }
    }
    $groups = [];
    foreach ($groupNames as $g => $title) {
        $rules = [];
        foreach ($ruleDefs as $k => [$rg, $name, $effect]) {
            if ($rg === $g) {
                $rules[] = ['key' => $k, 'name' => $name, 'effect' => $effect, 'n' => $n[$k], 'guide' => $guide[$k]];
            }
        }
        $groups[] = ['key' => $g, 'title' => $title, 'rules' => $rules];
    }
    return ['days' => $days, 'd1' => $d1, 'd2' => $d2, 'visits' => $res['visits'], 'n' => $people, 'bell' => $bell, 'tips' => $tips, 'groups' => $groups];
}

/* เรื่องที่อยู่ในรายชื่อ: $v = key ของเรื่อง | all (ทุกเรื่องที่รวมในตัวเลขบนกระดิ่ง) → [vn => [[key, สิ่งที่พบ], ...]] เฉพาะ visit ที่มี */
function check_bell_pick(array $flags, array $ruleDefs, string $v): array
{
    return array_filter(array_map(
        fn($f) => array_values(array_filter($f, fn($x) => $v === 'all' ? $ruleDefs[$x[0]][0] !== 'ask' : $x[0] === $v)),
        $flags
    ));
}
