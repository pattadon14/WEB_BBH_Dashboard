<?php

/*
 * กระดิ่งแจ้งเตือนหน้า ER: การบันทึกข้อมูลที่ควรตรวจสอบ (ทดลองที่หน้า ER ก่อน — ผู้ใช้สั่ง 30 ธ.ค. 2569) — ใช้ร่วมกัน:
 *   api/er_check.php (จำนวนแต่ละเรื่อง) และ api/er_visit_list.php?type=check (รายชื่อ) — ตัวเลขกับรายชื่อจึงตรงกันเสมอ
 * หลัก: เตือนเฉพาะรายที่ทำให้ตัวเลขบนหน้าเว็บขาดหรือเพี้ยน (หลุดจากการคิดเวลา หรือถูกนับผิดช่อง) ไม่ใช่การตัดสินว่าใครทำผิด
 * ผู้ป่วยชุดเดียวกับตัวชี้วัดเวลา: ไม่นับงานบริการ (er_pt_type 4, 5) และ Black
 * ยังไม่เตือนรายที่ยังไม่จบ: ไม่มีเวลาออก + ยังไม่ปิด visit (cur_dep 999) + เข้า ER ไม่ถึง 24 ชม.
 * ข้อมูลจริง 30 พ.ย.–29 ธ.ค. 2569 (4,456 visit): ไม่มีเวลาออก 603 = แพทย์ ER ตรวจ 221 + ตรวจที่ห้อง OPD / ไม่พบแพทย์ 382 (not_er)
 *   เวลาออกก่อนเวลาเข้าทั้ง 8 ราย เป็น 00:00:00 = ลงแต่วันที่
 * ไม่เตือน (ยังไม่มีข้อตกลงกับหน้างาน): ใบสั่งมาก่อนแพทย์กดเริ่มตรวจนาน ๆ, อยู่ใน ER นาน, วินิจฉัยบาดเจ็บแต่ไม่ลงอุบัติเหตุ
 */

require_once __DIR__ . '/er.php';

// ช่วงผ่อนผันก่อนเตือนว่าผิดลำดับ (นาทีหลังเวลาออกจาก ER) — ค่าที่เสนอ รอหน้างาน ER ยืนยัน
const ER_CHECK_DOC_GRACE = 5;     // แพทย์กดเริ่มตรวจ
const ER_CHECK_OUT_GRACE = 10;    // ลงทะเบียน Admit / ออกใบส่งต่อ

// key => [กลุ่ม, ชื่อเรื่อง, กระทบตัวเลขไหน]
const ER_CHECK_GROUPS = ['time' => 'กระทบเวลาที่แสดง', 'count' => 'กระทบจำนวนที่นับ', 'ask' => 'รอยืนยันกับหน้างาน (ไม่รวมในตัวเลขบนกระดิ่ง)'];
const ER_CHECK_RULES = [
    'no_leave'  => ['time', 'ไม่ได้ลงเวลาออกจาก ER', 'ไม่ถูกนำไปคิด Length of Stay'],
    'leave_bad' => ['time', 'เวลาออกไม่ถูกต้อง', 'ออกก่อนเข้า หรือนานเกิน 24 ชม. ไม่ถูกนำไปคิด Length of Stay'],
    'no_doc'    => ['time', 'ไม่มีเวลาพบแพทย์', 'ไม่ถูกนำไปคิด Door-to-Doctor'],
    'doc_after' => ['time', 'แพทย์กดเริ่มตรวจหลังผู้ป่วยออกแล้ว', 'Door-to-Doctor อาจนานเกินจริง หรือไม่ถูกนำไปคิด'],
    'out_after' => ['time', 'Admit / ส่งต่อ หลังเวลาออก', 'เวลา Admit / Refer ไม่ตรงกับเวลาออก'],
    'no_dch'    => ['count', 'ไม่ได้ลงผลการรักษาที่ ER', 'ขึ้นเป็น "ยังไม่ลงผลจำหน่าย"'],
    'no_level'  => ['count', 'ไม่ได้ลงระดับความเร่งด่วน', 'ไม่อยู่ใน Door-to-Doctor รายระดับ'],
    'no_slip'   => ['count', 'ผลเป็นส่งต่อ แต่ไม่มีใบส่งต่อ', 'นับเป็น Refer out แต่ไม่มีเวลาออกใบและปลายทาง'],
    'conflict'  => ['count', 'ผลการจำหน่ายขัดกัน', 'ยอด Admit / Refer / กลับบ้านอาจคลาดเคลื่อน'],
    'not_er'    => ['ask', 'ลงทะเบียน ER แต่ไม่มีแพทย์ ER ตรวจ และไม่ลงเวลาออก', 'ตรวจที่ห้อง OPD หรือไม่พบแพทย์ แต่ยังนับในยอด ER'],
];

// วิธีตรวจและแก้ใน HOSxP (แสดงเหนือรายชื่อของแต่ละเรื่อง) — ชื่อช่องตามหน้าจอ "การจำหน่าย" ของหน้าบันทึก ER ที่หน้างานส่งมา 24 ธ.ค. 2569
// ชื่อเมนูที่เปิดหน้าอื่น (ใบส่งต่อ, ลงทะเบียน Admit) ยังไม่เห็นหน้าจอจริง จึงไม่ระบุ
const ER_CHECK_TIPS = [
    'เปิดหน้าบันทึกห้องฉุกเฉินของผู้ป่วยด้วย HN และวันที่ในรายชื่อ แล้วดูส่วน "การจำหน่าย"',
    'แก้ย้อนหลังให้พิมพ์วันที่และเวลาจริงเอง อย่ากดปุ่ม "ใช้เวลาปัจจุบัน" เพราะจะได้เวลาที่กำลังแก้',
    'ไม่ทราบเวลาจริง ให้ดูบันทึกการพยาบาลหรือถามผู้ดูแลผู้ป่วย อย่าใส่เวลาโดยประมาณ',
];
const ER_CHECK_GUIDE = [
    'no_leave' => [
        'check' => ['ช่อง "วันที่/เวลา ออกจากห้อง ER" ว่างหรือไม่', 'ดูว่าผู้ป่วยออกจาก ER จริงเมื่อไร จากบันทึกการพยาบาล'],
        'fix'   => ['ลงเวลาที่ออกจริงในช่อง "วันที่/เวลา ออกจากห้อง ER"', 'ลง "ผลการรักษาที่ ER" และ "สถานะผู้ป่วยออกจากห้อง ER" ให้ครบพร้อมกัน แล้วบันทึก'],
    ],
    'leave_bad' => [
        'check' => ['ช่อง "วันที่/เวลา ออกจากห้อง ER" เป็นเวลา 0:00:00 หรือวันที่ผิดหรือไม่', 'ผู้ป่วยออกหลังเที่ยงคืน วันที่ต้องเป็นวันถัดไป'],
        'fix'   => ['แก้ทั้งวันที่และเวลาให้ตรงกับที่ออกจริง แล้วบันทึก', 'ครั้งต่อไป ถ้าเลือกวันที่จากปฏิทิน ให้ดูว่าเวลาไม่เป็น 0:00:00 ก่อนบันทึก'],
    ],
    'no_doc' => [
        'check' => ['ผู้ป่วยได้พบแพทย์จริงหรือไม่ หรือกลับก่อนพบแพทย์', 'ถ้าพบแพทย์จริง แพทย์อาจไม่ได้กดเริ่มตรวจใน HOSxP หรือกดช้ากว่า 4 ชม.'],
        'fix'   => ['กลับก่อนพบแพทย์: แก้ "ผลการรักษาที่ ER" เป็น ไม่รอตรวจ / หนีกลับ / ปฏิเสธการรักษา ตามจริง รายการจะหายไป',
                    'พบแพทย์จริง: แก้เวลาย้อนหลังไม่ได้ เพราะกดเริ่มตรวจตอนนี้จะได้เวลาปัจจุบัน ให้แจ้งแพทย์กดเริ่มตรวจตอนพบผู้ป่วยในครั้งต่อไป'],
    ],
    'doc_after' => [
        'check' => ['เทียบ "วันที่/เวลา ออกจากห้อง ER" กับเวลาแพทย์กดเริ่มตรวจในช่อง "สิ่งที่พบ"', 'หาว่าลงเวลาออกเร็วไป หรือแพทย์บันทึกย้อนหลัง'],
        'fix'   => ['ลงเวลาออกเร็วไป: แก้ "วันที่/เวลา ออกจากห้อง ER" เป็นเวลาที่ออกจริง',
                    'แพทย์บันทึกย้อนหลัง: ไม่ต้องแก้เวลาออก ให้แจ้งแพทย์กดเริ่มตรวจตอนพบผู้ป่วยในครั้งต่อไป'],
    ],
    'out_after' => [
        'check' => ['ผู้ป่วยออกจาก ER จริงก่อนหรือหลังเวลาลงทะเบียน Admit / ออกใบส่งต่อ'],
        'fix'   => ['ลงเวลาออกเร็วไป: แก้ "วันที่/เวลา ออกจากห้อง ER" เป็นเวลาที่ออกจริง',
                    'ผู้ป่วยออกไปก่อนจริง: ไม่ต้องแก้ ครั้งต่อไปให้ลงทะเบียน Admit / ออกใบส่งต่อก่อนย้ายผู้ป่วย'],
    ],
    'no_dch' => [
        'check' => ['ช่อง "ผลการรักษาที่ ER" ว่างหรือไม่', 'ดูว่าผู้ป่วยกลับบ้าน Admit ส่งต่อ หรือไม่รอตรวจ'],
        'fix'   => ['เลือก "ผลการรักษาที่ ER" ให้ตรงกับความจริง', 'ลง "สถานะผู้ป่วยออกจากห้อง ER" และเวลาออกให้ครบพร้อมกัน แล้วบันทึก'],
    ],
    'no_level' => [
        'check' => ['ช่องระดับความเร่งด่วนในหน้าบันทึก ER ว่างหรือไม่'],
        'fix'   => ['เลือกระดับตามที่คัดกรองไว้จริง (1–5) แล้วบันทึก ไม่ใช่ตามอาการตอนที่แก้'],
    ],
    'no_slip' => [
        'check' => ['ผู้ป่วยถูกส่งไป รพ. อื่นจริงหรือไม่', 'ถ้าส่งจริง มีใบส่งต่อในระบบหรือไม่ หรือใบถูกยกเลิกไปแล้ว'],
        'fix'   => ['ไม่ได้ส่งต่อ: แก้ "ผลการรักษาที่ ER" ให้ตรงกับความจริง เช่น กลับบ้าน',
                    'ส่งต่อจริง: ออกใบส่งต่อใน HOSxP เลือกจุดที่ส่งเป็น ER และลงวันที่ เวลา รพ. ปลายทางตามจริง'],
    ],
    'conflict' => [
        'check' => ['อ่านช่อง "สิ่งที่พบ" ว่าคู่ไหนขัดกัน', 'ดูว่าผู้ป่วยกลับบ้าน Admit หรือส่งต่อจริง'],
        'fix'   => ['ผลกับสถานะไม่ตรงกัน: แก้ "ผลการรักษาที่ ER" หรือ "สถานะผู้ป่วยออกจากห้อง ER" ช่องที่ผิดให้ตรงกับความจริง',
                    'มี AN แต่ผลเป็นอย่างอื่น: ถ้า Admit จริง แก้ผลเป็น Admitted และสถานะเป็น Admit',
                    'ผลเป็น Admit แต่ไม่มี AN: ถ้าไม่ได้ Admit ให้แก้ผล ถ้า Admit จริง ให้ตรวจกับจุดลงทะเบียน Admit',
                    'มีใบส่งต่อแต่ผลเป็นอย่างอื่น: ถ้าส่งจริง แก้ผลเป็น ส่งต่อสถานพยาบาลอื่น ถ้าไม่ได้ส่ง ให้ยกเลิกใบ'],
    ],
    'not_er' => [
        'check' => ['ดูช่อง "แพทย์ตรวจที่" ว่าผู้ป่วยไปตรวจที่ห้องไหน', 'ผู้ป่วยได้รับการดูแลที่ ER จริงหรือไม่'],
        'fix'   => ['ดูแลที่ ER จริง: ลงเวลาออก ผลการรักษา และสถานะให้ครบ',
                    'ตรวจที่ห้อง OPD: ยังไม่ต้องแก้ รอข้อตกลงว่าจะนับเป็นผู้ป่วย ER หรือไม่'],
    ],
];

// ผลการรักษาที่ ER (er_dch_type) => สถานะออกจากห้อง ER ที่เข้ากันได้ (er_leave_status_id) · รหัสที่ไม่อยู่ในนี้ไม่ตรวจ
// 1 Admit · 2 Refer ทางกาย · 3 Refer ทางจิต · 4 รับยา · 5 Observe · 6 กลับบ้าน · 7 เสียชีวิต
const ER_CHECK_PAIRS = [1 => [4, 5, 6], 2 => [2, 3], 3 => [1], 4 => [7], 6 => [4, 5, 6], 7 => [4, 5, 6], 8 => [4, 5, 6], 9 => [7], 10 => [2, 3, 7]];

/*
 * เครื่องหมาย "ตรวจแล้ว" (api/er_check_mark.php): เก็บในไฟล์ของเว็บ ใช้ร่วมกันทุกเครื่อง ไม่เขียนลง HOSxP
 * ไฟล์เป็น .php ขึ้นต้นด้วย exit: เปิดผ่านเว็บตรง ๆ ไม่เห็นข้อมูล · ในไฟล์มีแค่รหัส sha1, ชื่อผู้ตรวจ, เวลา (ไม่มี HN / ชื่อผู้ป่วย)
 * อ่าน: er_check_done() · เขียน: er_check_done(fn($all) => $all ใหม่) ล็อกไฟล์ตลอดการอ่าน-แก้-เขียน · ลบของเก่ากว่า 60 วันเอง (กระดิ่งดูย้อนหลังได้ 30 วัน)
 */
const ER_CHECK_DONE_FILE = __DIR__ . '/../storage/data/er_check_done.php';
const ER_CHECK_DONE_HEAD = "<?php exit; ?>\n";

function er_check_done(?callable $change = null): array
{
    if ($change === null && !is_file(ER_CHECK_DONE_FILE)) {
        return [];
    }
    $dir = dirname(ER_CHECK_DONE_FILE);
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $h = @fopen(ER_CHECK_DONE_FILE, $change === null ? 'r' : 'c+');
    if (!$h) {
        throw new RuntimeException('เปิดไฟล์ ' . ER_CHECK_DONE_FILE . ' ไม่ได้ (ตรวจสิทธิ์เขียนของ storage/)');
    }
    try {
        flock($h, $change === null ? LOCK_SH : LOCK_EX);
        $raw = (string)stream_get_contents($h);
        $all = $raw === '' ? [] : json_decode(substr($raw, strlen(ER_CHECK_DONE_HEAD)), true);
        if (!is_array($all)) {
            throw new RuntimeException('ไฟล์ ' . ER_CHECK_DONE_FILE . ' เสีย');   // ไม่เขียนทับ ให้กู้ได้
        }
        if ($change !== null) {
            $old = date('Y-m-d', strtotime('-60 days'));
            $all = array_filter($change($all), fn($m) => $m['at'] >= $old);
            $new = ER_CHECK_DONE_HEAD . json_encode($all, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            rewind($h);
            if (fwrite($h, $new) !== strlen($new) || !ftruncate($h, strlen($new)) || !fflush($h)) {
                throw new RuntimeException('เขียนไฟล์ ' . ER_CHECK_DONE_FILE . ' ไม่สำเร็จ');
            }
        }
        return $all;
    } finally {
        fclose($h);
    }
}

/* visit ที่ควรตรวจสอบในช่วงวัน → ['visits' => จำนวน visit ที่ตรวจ, 'dates' => [vn => วันที่มา],
 *   'flags' => [vn => [['key', 'detail' = สิ่งที่พบ, 'id', 'done' = null | [by, at]], ...]]]
 * id ผูกกับสิ่งที่พบ: ข้อมูลใน HOSxP เปลี่ยนแล้วยังไม่ถูก = รหัสใหม่ กลับมาเตือนอีกครั้ง (แก้ถ้อยคำใน er_check_row() ก็ทำให้เครื่องหมายเดิมหลุดด้วย) */
function er_check_flags(PDO $conn, string $d1, string $d2): array
{
    $doc = opd_physician_sql('x') . ' AND ' . opd_ignore_sql('x.depcode');
    $src = ER_D2D_SRC;
    $st = $conn->prepare("
        SELECT e.vn, e.vstdate, e.enter_er_time AS t0, e.leave_datetime AS lv, e.er_dch_type AS d, e.er_leave_status_id AS ls,
               " . ER_LEVEL_SQL . " AS lvl, " . ER_DCH_SQL . " AS dch,
               dt.name AS d_name, s.er_leave_status_name AS ls_name,
               dx.at AS doc, dx.depcode AS doc_dep,
               {$src['doc']} AS s_doc, {$src['lab']} AS s_lab, {$src['xray']} AS s_xray, {$src['rx']} AS s_rx,
               EXISTS (SELECT 1 FROM ipt i WHERE i.vn = e.vn) AS has_an,
               (SELECT MIN(i.regdate::date + i.regtime) FROM ipt i WHERE i.vn = e.vn) AS adm,
               EXISTS (SELECT 1 FROM referout r WHERE r.vn = e.vn AND COALESCE(r.cancel_status, '') <> 'Y') AS has_slip,
               (SELECT MIN(r.refer_date::date + r.refer_time) FROM referout r
                 WHERE r.vn = e.vn AND r.refer_point = 'ER' AND COALESCE(r.cancel_status, '') <> 'Y') AS ref_er
        FROM er_regist e
        LEFT JOIN ovst o               ON o.vn = e.vn
        LEFT JOIN er_emergency_type et ON et.er_emergency_type = e.er_emergency_type
        LEFT JOIN er_dch_type dt       ON dt.er_dch_type = e.er_dch_type
        LEFT JOIN er_leave_status s    ON s.er_leave_status_id = e.er_leave_status_id
        LEFT JOIN LATERAL (
            SELECT x.service_begin_datetime AS at, x.depcode FROM ovst_service_time x
            WHERE x.vn = e.vn AND x.ovst_service_time_type_code = 'OPD-DOCTOR' AND $doc
            ORDER BY x.service_begin_datetime LIMIT 1
        ) dx ON TRUE
        WHERE e.vstdate BETWEEN :d1 AND :d2 AND e.enter_er_time IS NOT NULL
          AND COALESCE(e.er_pt_type, 0) NOT IN (4, 5) AND " . ER_NOT_BLACK_SQL . "
          AND (e.leave_datetime IS NOT NULL OR o.cur_dep = '999' OR e.enter_er_time < LOCALTIMESTAMP - interval '24 hours')
    ");
    $st->execute([':d1' => $d1, ':d2' => $d2]);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    try {
        $done = er_check_done();
    } catch (RuntimeException $e) {
        error_log('er_check_done: ' . $e->getMessage());   // อ่านเครื่องหมายไม่ได้ กระดิ่งยังต้องใช้ได้ (ขึ้นเตือนครบทุกราย)
        $done = [];
    }
    $flags = [];
    foreach ($rows as $r) {
        foreach (er_check_row($r) as [$key, $detail]) {
            $id = sha1($r['vn'] . '|' . $key . '|' . $detail);
            $flags[$r['vn']][] = ['key' => $key, 'detail' => $detail, 'id' => $id, 'done' => $done[$id] ?? null];
        }
    }
    return ['visits' => count($rows), 'dates' => array_column($rows, 'vstdate', 'vn'), 'flags' => $flags];
}

/* แถวจาก er_check_flags() → [[key, สิ่งที่พบ], ...] (ว่าง = ไม่มีอะไรต้องตรวจ) */
function er_check_row(array $r): array
{
    $ts  = fn($v) => $v === null ? null : strtotime($v);
    $t0  = $ts($r['t0']);
    $lv  = $ts($r['lv']);
    $doc = $ts($r['doc']);
    // เวลาที่แสดง: คนละวันกับที่เข้า ER ใส่วันที่ด้วย
    $at  = fn(int $t) => date('H:i', $t) . ' น.' . (date('Y-m-d', $t) === date('Y-m-d', $t0) ? '' : ' (' . date('j/n/', $t) . substr((string)((int)date('Y', $t) + 543), 2) . ')');
    $inEr = $r['doc_dep'] !== null && strpos(ER_DEPCODES, "'" . $r['doc_dep'] . "'") !== false;
    $d   = $r['d'] === null ? null : (int)$r['d'];
    $dch = $r['dch'] === null ? null : (int)$r['dch'];
    $f = [];

    if ($lv === null && !$inEr) {
        return [['not_er', $doc === null ? 'ไม่มีแพทย์กดเริ่มตรวจ' : 'แพทย์แผนกอื่นกดเริ่มตรวจ ' . $at($doc)]];   // ER ไม่ได้บันทึกอะไรต่อ ไม่แยกเตือนซ้ำทีละช่อง
    }

    // เวลา: เงื่อนไขเดียวกับที่ Length of Stay (0-1440 นาที) และ Door-to-Doctor (ER_D2D_SRC 0-240 นาที) ใช้ตัดออก
    $los = $lv === null ? null : (int)round(($lv - $t0) / 60);
    if ($los === null) {
        $f[] = ['no_leave', 'แพทย์กดเริ่มตรวจ ' . $at($doc) . ' ไม่มีเวลาออก'];
    } elseif ($los < 0) {
        $f[] = ['leave_bad', date('H:i:s', $lv) === '00:00:00' ? 'ลงแต่วันที่ ไม่ได้ลงเวลา (เป็น 00:00 น.)' : 'เวลาออก ' . $at($lv) . ' ก่อนเวลาเข้า'];
    } elseif ($los > 1440) {
        $f[] = ['leave_bad', 'เวลาออก ' . $at($lv) . ' นานเกิน 24 ชม.'];
    }
    $late = $los !== null && $los >= 0 && $doc !== null && $doc - $lv > ER_CHECK_DOC_GRACE * 60;
    if ($late) {
        $f[] = ['doc_after', 'ออก ' . $at($lv) . ' แพทย์กดเริ่มตรวจ ' . $at($doc)];
    }
    $noD2d = $r['s_doc'] === null && $r['s_lab'] === null && $r['s_xray'] === null && $r['s_rx'] === null;
    if ($noD2d && !in_array($dch, [6, 7, 8], true)) {   // ไม่รอตรวจ / หนีกลับ / ปฏิเสธการรักษา ไม่มีเวลาแพทย์ได้
        $f[] = ['no_doc', $doc === null ? 'ไม่มีแพทย์กดเริ่มตรวจ และไม่มีใบสั่ง Lab / X-ray / ยา' : 'แพทย์กดเริ่มตรวจ ' . $at($doc) . ' เกิน 4 ชม. หลังเข้า ER'];
    }
    if ($los !== null && $los >= 0) {
        foreach (['ลงทะเบียน Admit' => $dch === 3 ? $ts($r['adm']) : null, 'ออกใบส่งต่อ' => $dch === 2 ? $ts($r['ref_er']) : null] as $what => $t) {
            if ($t !== null && $t - $lv > ER_CHECK_OUT_GRACE * 60) {
                $f[] = ['out_after', 'ออก ' . $at($lv) . ' ' . $what . ' ' . $at($t)];
            }
        }
    }

    // จำนวน
    if ($dch === null) {
        $f[] = ['no_dch', 'สถานะออกจาก ER: ' . ($r['ls_name'] ?? 'ยังไม่ลง')];
    }
    if ($r['lvl'] === null) {
        $f[] = ['no_level', 'ไม่ได้เลือกระดับ'];
    }
    $ls = $r['ls'] === null ? null : (int)$r['ls'];
    if ($d === 2 && !$r['has_an'] && !$r['has_slip']) {
        $f[] = ['no_slip', 'สถานะออกจาก ER: ' . ($r['ls_name'] ?? 'ยังไม่ลง')];
    } elseif ($d === 3 && !$r['has_an']) {
        $f[] = ['conflict', 'ผล = Admit แต่ไม่มีเลขผู้ป่วยใน (AN)'];
    } elseif ($d !== null && $d !== 3 && $r['has_an']) {
        $f[] = ['conflict', 'ผล = ' . $r['d_name'] . ' แต่มีเลขผู้ป่วยใน (AN)'];
    } elseif (in_array($d, [1, 5, 6, 7, 8], true) && $r['ref_er'] !== null) {
        $f[] = ['conflict', 'ผล = ' . $r['d_name'] . ' แต่มีใบส่งต่อจาก ER'];
    } elseif ($d !== null && $ls !== null && isset(ER_CHECK_PAIRS[$d]) && !in_array($ls, ER_CHECK_PAIRS[$d], true)) {
        $f[] = ['conflict', 'ผล = ' . $r['d_name'] . ' แต่สถานะออกจาก ER = ' . $r['ls_name']];
    }
    return $f;
}
