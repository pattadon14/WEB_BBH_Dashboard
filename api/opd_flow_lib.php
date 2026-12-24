<?php
/*
 * ฟังก์ชันร่วมของ 3D Monitor OPD (api/opd_flow*.php) และแท็บเวลารอ (api/opd_service_kpi.php)
 *
 * เอนจินเดิมพอร์ตจาก flow.py / deps.py ของ opd-dashboard-wnk
 * Copyright (c) 2569 นายเผด็จชัย สิงหล โรงพยาบาลวังน้ำเขียว — MIT License (ดู opd-dashboard/NOTICE.md)
 *
 * แหล่งข้อมูลของบ้านบึง (ตรวจกับข้อมูลจริง 29 ต.ค.–4 พ.ย. 2569):
 *  - opd_dep_queue  = ทุกครั้งที่ส่งผู้ป่วยไปแผนก (ส่ง/รับ/เสร็จ) → ตำแหน่งบนผัง · 999 = กลับบ้าน
 *  - ovst_service_time = เวลาแต่ละขั้นพร้อมประเภท (OPD-SCREEN, OPD-DOCTOR, OPD-RX-ENTRY ...) → เวลารอ
 *  - service_time ใช้ไม่ได้ดี: service1 เก็บเวลาซักประวัติได้ครั้งเดียว ทั้งที่ visit ซักประวัติหลายครั้ง
 *
 * อ่านอย่างเดียว: ทุกคำสั่งเป็น SELECT + prepared statement
 * ไฟล์นี้ไม่ต่อฐานข้อมูลเอง (endpoint require config/database.php) จึงทดสอบ flow_segments() แยกได้
 */

// เซิร์ฟเวอร์ตั้งเป็น UTC — วันที่/นาทีปัจจุบันต้องเป็นเวลาไทยให้ตรงกับเวลาใน HOSxP
date_default_timezone_set('Asia/Bangkok');
require_once __DIR__ . '/../config/period.php';   // bbh_is_date()
require_once __DIR__ . '/../config/opd.php';      // opd_ignore_sql() ไม่นับบันทึกของแผนก admin (085)

const FLOW_MAX_TOTAL = 600;     // นาที — เวลาที่บันทึกเกินลงทะเบียน + 10 ชม. = กดผิดวัน ไม่นับ
const FLOW_EST_SEND = 3;        // ไม่มีคิวแรกตอนลงทะเบียน → เดินไปแผนกหลักหลังลงทะเบียน 3 นาที
// HOSxP มีแค่เวลาส่ง X-Ray/Ultrasound ไม่มีเวลาเสร็จ — ถ่าย/ตรวจกี่นาทีแล้วกลับจุดเดิม
const FLOW_EST_XRAY = 10;
const FLOW_EST_US = 20;
const FLOW_WALK_OUT = 2;
const FLOW_BUSY_MAX = 120;      // รับคิว → เสร็จ นานกว่านี้ = ลืมกดเสร็จ ไม่ถือว่ายังรับบริการอยู่

// (รหัส, ชื่อที่แสดง, เป้าหมายนาที) — เป้าหมายใช้ระบายสี: ≤ เป้า เขียว · เกิน ส้ม · ≥ 1.5 เท่า แดง
const FLOW_AREAS = [
    // อาคารผู้ป่วยนอก
    ['REG', 'เวชระเบียน', 10],
    ['PR', 'ประชาสัมพันธ์', 15],      // 088 เคาน์เตอร์ข้างห้องตรวจ 11 หันหน้าออกทางเข้าอาคาร
    ['SCRW', 'ซักประวัติ Walk-in', 30],
    ['SCRA', 'ซักประวัติ ผู้ป่วยนัด', 30],
    ['PED', 'คลินิกเด็ก (ซักประวัติ/หลังตรวจ)', 40],
    // รอส่งตรวจ / รอรับใบนัด แยกจุด (ผู้ใช้กำหนด 15 ธ.ค. 2569) · รอรับใบนัด (Exit) เป้า 25 นาที
    ['DRWW', 'รอส่งตรวจ (ทั่วไป)', 40],
    ['EXW', 'รอรับใบนัด (ทั่วไป)', 25],
    ['W1', 'รอตรวจห้อง 1', 40],
    ['W2', 'รอตรวจห้อง 2', 40],
    ['W3', 'รอตรวจห้อง 3', 40],
    ['W4', 'รอตรวจห้อง 4', 40],
    ['W5', 'รอตรวจห้อง 5', 40],
    ['W6', 'รอตรวจห้อง 6 (เด็ก)', 40],
    // ห้อง 6 บ่ายตรวจผู้ใหญ่ด้วย: ไม่ผ่านคลินิกเด็ก → รอหน้าห้อง 6 ฝั่งนัดแบบห้อง 7–9 (ผู้ใช้กำหนด 15 ธ.ค. 2569)
    // ข้อมูล 23 พ.ย.–15 ธ.ค. 2569: ผ่านคลินิกเด็ก 745 ราย เป็นเด็ก 742 · ไม่ผ่าน 300 ราย เป็นผู้ใหญ่ 297 (มาจากฝั่งนัด 240)
    ['W6A', 'รอตรวจห้อง 6 (ฝั่งนัด)', 40],
    ['DRWA', 'รอส่งตรวจ (นัด)', 40],
    ['EXA', 'รอรับใบนัด (นัด)', 25],
    ['W7', 'รอตรวจห้อง 7', 40],
    ['W8', 'รอตรวจห้อง 8', 40],
    ['W9', 'รอตรวจห้อง 9', 40],
    ['S10', 'หน้าห้องตรวจ 10 ซักประวัติ', 30],   // 029 โต๊ะซักประวัติหน้าห้อง 10 (รถนั่ง/นอน) · ซักเสร็จรอตรวจห้อง 10 (ผู้ใช้กำหนด 15 ธ.ค. 2569)
    ['W10', 'รอตรวจห้อง 10', 40],
    ['W11', 'รอตรวจห้อง 11', 40],
    // คลินิกกระดูก (อาคารคลินิกพิเศษ): โต๊ะซักประวัติด้านหน้า → ห้องตรวจ 14 ด้านใน · แยกรอซักประวัติ / รอตรวจ / รอรับใบนัด (ผู้ใช้กำหนด 15 ธ.ค. 2569)
    ['OSC', 'คลินิกกระดูก ซักประวัติ', 30],
    ['W14', 'คลินิกกระดูก รอตรวจห้อง 14', 40],
    ['OEX', 'คลินิกกระดูก รอรับใบนัด', 25],
    ['TRT', 'ห้อง Treatment (พ่นยา)', 15],     // 061 ฝั่งนัดติดห้อง 10 (OPD แจ้ง 15 ธ.ค. 2569) · เป้าเดียวกับขั้นรอทำหัตถการ
    ['EKG', 'ห้องตรวจ 12 (EKG)', 15],         // 128 ถัดจากห้อง Treatment
    // อาคารคลินิกพิเศษ (ผู้ใช้กำหนด 11 ธ.ค. 2569): ห้องตรวจพิเศษ 1–4 · สุขภาพจิต · สูติ-นรีเวช
    ['WS1', 'รอตรวจห้องพิเศษ 1', 40],
    ['WS2', 'รอตรวจห้องพิเศษ 2', 40],
    ['WS3', 'รอตรวจห้องพิเศษ 3', 40],
    ['WS4', 'รอตรวจห้องพิเศษ 4', 40],
    ['WMH', 'รอตรวจห้องสุขภาพจิต', 40],
    ['CASH', 'การเงิน', 15],         // 014 ห้องเก็บเงิน (225 คลินิกพิเศษ → SPC, 200 ARI → ARI, 053 ทันตกรรม → DENT, 083 กายภาพ → PT)
    ['RX', 'ห้องจ่ายยา', 30],
    ['R1', 'ห้องตรวจ 1', 15],
    ['R2', 'ห้องตรวจ 2', 15],
    ['R3', 'ห้องตรวจ 3', 15],
    ['R4', 'ห้องตรวจ 4', 15],
    ['R5', 'ห้องตรวจ 5', 15],
    ['R6', 'ห้องตรวจ 6 (เด็ก)', 15],
    ['R7', 'ห้องตรวจ 7', 15],
    ['R8', 'ห้องตรวจ 8', 15],
    ['R9', 'ห้องตรวจ 9', 15],
    ['R10', 'ห้องตรวจ 10', 15],
    ['R11', 'ห้องตรวจ 11', 15],
    ['R14', 'ห้องตรวจ 14 (กระดูก)', 15],     // อาคารคลินิกพิเศษ ห้องในสุดฝั่งซ้าย (ผู้ใช้กำหนด 8, 11 ธ.ค. 2569)
    ['RS1', 'ห้องตรวจพิเศษ 1', 15],
    ['RS2', 'ห้องตรวจพิเศษ 2', 15],
    ['RS3', 'ห้องตรวจพิเศษ 3', 15],
    ['RS4', 'ห้องตรวจพิเศษ 4', 15],
    ['RMH', 'ห้องสุขภาพจิต', 15],
    ['ROB', 'ห้องตรวจสูติ-นรีเวช', 15],
    // คลินิกสูติ-นรีเวชมีจุดซักประวัติหน้าห้อง รอส่งตรวจ และรอรับใบนัดของตัวเอง (ผู้ใช้แจ้ง 24 ธ.ค. 2569)
    ['OBS', 'คลินิกสูติ-นรีเวช ซักประวัติ', 30],
    ['OBD', 'คลินิกสูติ-นรีเวช รอส่งตรวจ', 40],
    ['OBE', 'คลินิกสูติ-นรีเวช รอรับใบนัด', 25],
    // อาคารอุบัติเหตุ
    ['ER', 'ห้องฉุกเฉิน', 60],
    ['LAB', 'ห้องแล็บ', 30],
    ['XRAY', 'ห้อง X-Ray', 30],
    ['US', 'ห้อง Ultrasound', 30],
    ['DENT', 'ห้องทันตกรรม', 60],
    ['WOUND', 'ห้องทำแผล', 30],
    // อาคารแยก
    ['ARI', 'คลินิก ARI', 60],
    ['TTM', 'แพทย์แผนไทย', 60],
    ['PT', 'กายภาพบำบัด', 60],
    ['SPC', 'คลินิกพิเศษ ซักประวัติ', 30],
    ['SDR', 'คลินิกพิเศษ รอส่งตรวจ', 40],
    ['SEX', 'คลินิกพิเศษ รอรับใบนัด', 25],
    ['SRX', 'ห้องจ่ายยาคลินิกพิเศษ', 30],
    ['SCASH', 'การเงินคลินิกพิเศษ', 15],
    ['RIGHT', 'ศูนย์พิทักษ์สิทธิ์', 30],
];
// บ้านบึง: ห้อง 1–5 walk-in · 6 ห้องตรวจเด็ก · 7–10 ผู้ป่วยนัด · 11 แพทย์มาช่วยตรวจตอนคนไข้เยอะ (ไม่ใช่ของฝั่งไหน)
// 14 อยู่อาคารคลินิกพิเศษ
const FLOW_ROOMS = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R14', 'RS1', 'RS2', 'RS3', 'RS4', 'RMH', 'ROB'];
// จุดในอาคารคลินิกพิเศษตามรหัสแผนก → [จุดรอ, จุดรับบริการ] (ผู้ใช้กำหนด 11 ธ.ค. 2569) · กลุ่มยังเป็น SPC · คลินิกอื่นรอที่โถง SPC
const FLOW_SPC_PLACE = [
    '035' => ['WS1', 'RS1'], '056' => ['WS2', 'RS2'], '057' => ['WS3', 'RS3'], '237' => ['WS4', 'RS4'],
    '007' => ['WMH', 'RMH'], '059' => ['OBS', 'OBS'], '248' => ['OBS', 'OBS'], '249' => ['OBS', 'OBS'],
    '204' => ['SRX', 'SRX'], '025' => ['SRX', 'SRX'], '225' => ['SCASH', 'SCASH'],
    // คลินิกกระดูก: 191 ซักประวัติ → ซักเสร็จรอตรวจห้อง 14 · 176 Exit กระดูก = รอรับใบนัด (ผู้ใช้กำหนด 15 ธ.ค. 2569)
    '191' => ['OSC', 'OSC'], '176' => ['OEX', 'OEX'],
    // 213 หลังพบแพทย์ med · 218 หลังพบแพทย์ NCD = รอรับใบนัดของอาคารคลินิกพิเศษ (ผู้ใช้กำหนด 15 ธ.ค. 2569)
    '213' => ['SEX', 'SEX'], '218' => ['SEX', 'SEX'],
];
// คลินิกสูติ-นรีเวช: ลงทะเบียน 059/248/249 → ซักประวัติที่ 059 → แพทย์ตรวจ (คิว 057) → กลับ 059 รอรับใบนัด → การเงิน
// 057 ชื่อ "ห้องตรวจพิเศษ 3" แต่ข้อมูล 8–23 ธ.ค. 2569 แพทย์ตรวจจากเครื่องของห้องสูติ (CLINICOG, DESKTOP-OBGY) 399 จาก 408 ราย
// → ผู้ป่วยสูติที่ส่ง 057 = ห้องตรวจสูติ · ผู้ป่วยอื่นที่ส่ง 057 ยังเป็นห้องตรวจพิเศษ 3
const FLOW_OB_DEPS = ['059', '248', '249'];
const FLOW_OB_EXAM_DEP = '057';
const FLOW_OB_PCS = ['CLINICOG', 'DESKTOP-OBGY'];
// ห้องตรวจพิเศษ 1–4: ยังไม่ซักประวัติ → รอที่โถงซักประวัติคลินิกพิเศษก่อน แล้วไปรอหน้าห้อง (ผู้ใช้แจ้ง 15 ธ.ค. 2569 ห้อง 1–3; ห้อง 4 ใช้แบบเดียวกัน)
const FLOW_SPC_SCREEN_FIRST = ['WS1' => 'SPC', 'WS2' => 'SPC', 'WS3' => 'SPC', 'WS4' => 'SPC', 'OBD' => 'OBS'];   // จุดรอ → จุดซักประวัติ
// โถงซักประวัติ → จุดรอถัดไปเมื่อซักประวัติเสร็จ (OPD-SCREEN)
const FLOW_SCREEN_NEXT = ['SPC' => 'SDR', 'OSC' => 'W14', 'S10' => 'W10', 'OBS' => 'OBD'];
// ห้องตรวจในอาคารคลินิกพิเศษ ตรวจเสร็จแล้วไปที่ไหน: สุขภาพจิตกลับหน้าห้องเดิม (14 ธ.ค. 2569) · ห้อง 14 รอรับใบนัดกระดูก · สูติรอรับใบนัดที่คลินิกเอง · ห้องอื่นรอรับใบนัดคลินิกพิเศษ
const FLOW_SPC_DONE = ['RMH' => null, 'R14' => 'OEX', 'ROB' => 'OBE'];
// วันนี้: ผู้ป่วยอยู่บนผังจนกว่า HOSxP ส่งกลับบ้าน (999) ไม่จำกัดเวลา — มีคนนัดช่วงบ่ายแต่มาเปิดบัตรตั้งแต่เช้า (หัวหน้า OPD แจ้ง 4 ธ.ค. 2569)
// ยกเว้นคิวสุดท้ายเป็นการเงินที่ไม่ได้รอปิดสิทธิ์/ห้องยา หรือแผนกที่ไม่แสดงบนผัง: อยู่ต่อได้กี่นาที (1 ใน 4 ของผู้ที่จ่ายเงินแล้วถูกส่งกลับบ้านช้าเกิน 2 ชม.)
const FLOW_LINGER_CASH = 30;   // ผู้ใช้ให้กลับเป็น 30 นาที 15 ธ.ค. 2569 (14 ธ.ค. ลองใช้ 60)
const FLOW_LINGER_RX = 60;
const FLOW_LINGER_HIDDEN = 15;
const FLOW_LINGER_PAST = 120;   // วันก่อนที่ไม่เคยส่งกลับบ้าน (ลืมกด) — ประมาณเวลาออก
const FLOW_OPEN_AHEAD = 5;
// ค้างในระบบ: หลัง 16:30 HOSxP ไม่มีความเคลื่อนไหวเกิน 3 ชม. — มักกลับไปแล้วแต่ไม่มีใครกดรับคิว/ส่งกลับบ้าน
const FLOW_STUCK_FROM = 990;
const FLOW_STUCK_IDLE = 180;
const FLOW_DOCTOR_HOLD = 30;    // แพทย์ยังอยู่ห้องเดิมหลังตรวจรายล่าสุดเสร็จกี่นาที

// จุด Exit / หลังพบแพทย์: พบแพทย์แล้ว รอทำนัดครั้งต่อไป/ส่งทำหัตถการต่อ — HOSxP บันทึกเป็น OPD-SCREEN แต่ไม่ใช่การซักประวัติ
const FLOW_EXIT_RX = '/\bexit\b|หลังพบแพทย์/iu';
// station ที่รู้ตำแหน่งจริง → อยู่ฝั่งของ station เสมอ ไม่ขึ้นกับว่าเป็นผู้ป่วยนัดหรือไม่ (ให้ตรงกับที่ผู้ป่วยไปรับบริการจริง)
//  รอรับใบนัด: 076 Exit ทั่วไป · 131 Exit นัด (OPD แจ้ง 4 ธ.ค. 2569) · 206 Exit คลินิกพิเศษ
//  รอตรวจ (ผู้ใช้แจ้ง 17 ธ.ค. 2569 · HOSxP เปลี่ยนชื่อ 002/129): ฝั่งทั่วไป (walk-in) 002 รอผลแล็บ / 250 ไม่มีแล็บ (แทนการพักที่ 058)
//    ฝั่งนัด 129 รอผลแล็บ / 252 ไม่มีแล็บ (แทนการพักที่ 109) · 251/253 ไม่ใช้ (ปิดไว้ หน้างานใช้ 002/129 เดิมแต่เปลี่ยนชื่อ)
//  ฝั่งนัด: เช้าตรวจเฉพาะผู้ป่วยนัด · บ่ายให้บริการทั้งนัดและ walk-in (OPD แจ้ง 14 ธ.ค. 2569) — walk-in ที่ถูกส่ง 129 จึงอยู่ฝั่งนัดจริง
//  029 หน้าห้องตรวจ 10 มีจุดซักประวัติหน้าห้องเอง: เช้ารถนั่ง/นอน walk-in → ห้อง 10 · บ่ายซักประวัติรถนั่ง/นอน → ห้อง 6–9 (OPD แจ้ง 15 ธ.ค. 2569)
//  จุดที่ยังไม่รู้ตำแหน่ง (061 ห้อง Treatment พ่นยา, 201, 121) ใช้ฝั่งของผู้ป่วย
//  201 ทำนัดผู้ป่วยฝั่งนัด: ซักประวัติที่ 131 Exit นัด → ตรวจห้อง 1 ทุกวันจันทร์ · รอผล Lab ที่ 002 (พยาบาลแจ้ง 15 ธ.ค. 2569)
const FLOW_EXIT_AREA = ['076' => 'EXW', '131' => 'EXA', '206' => 'SEX', '002' => 'DRWW', '129' => 'DRWA', '029' => 'S10', '201' => 'EXA',
    '250' => 'DRWW', '252' => 'DRWA'];
// station ของคลินิกพิเศษที่ชื่อไม่บอก (ผู้ใช้กำหนด 8 ธ.ค. 2569) → อาคารคลินิกพิเศษ ไม่ใช่ฝั่ง walk-in/นัด ของอาคารผู้ป่วยนอก
// 213 หลังพบแพทย์ med · 218 หลังพบแพทย์ NCD · 239 NCD (เจ้าหน้าที่) · คลินิกอื่นในรายการเข้ากลุ่ม SPC จากชื่ออยู่แล้ว
const FLOW_SPC_DEPS = ['213', '218', '239'];
// กลุ่มที่ชื่อแผนกบอกไม่ได้ (เดิมตกไปซักประวัติ Walk-in · ผู้ใช้กำหนด 14 ธ.ค. 2569) — ชนะกฎจากชื่อ
//  REMOTE = นอก รพ. ไม่นับ (227 CMU, 226 เยี่ยมบ้าน, 049 ศูนย์ HHC, 236 ส่งเวชภัณฑ์ทาง health rider)
//  SKIP = ไม่ใช่ OPD ไม่แสดง (ward ผู้ป่วยใน 120 246 106, 145 ควบคุมโรค, 123 CT, 016 ประกันสังคม, 116 เฉพาะนช.,
//         085 งานสารสนเทศ ใช้ทดสอบ/ตรวจข้อมูล, 223 ห้องทำหัตถการ 13 ไม่ได้ใช้ — ผู้ใช้กำหนด 15 ธ.ค. 2569)
//  149 เจาะเลือด ARV = ห้องแล็บ · 201 ทำนัด (ดู FLOW_EXIT_AREA)
//  TRT = 061 ห้อง Treatment พ่นยา walk-in และนัด ฝั่งนัดติดห้อง 10 (OPD แจ้ง 15 ธ.ค. 2569)
//  EKG = 128 ห้องตรวจโรค 12 ตรวจคลื่นหัวใจ ไม่ใช่ห้องแพทย์ · ตรวจเสร็จกลับจุดเดิม (002 / 129 / ARI) แบบเดียวกับแล็บ
const FLOW_DEP_GROUP = [
    '227' => 'REMOTE', '226' => 'REMOTE', '049' => 'REMOTE', '236' => 'REMOTE',
    '120' => 'SKIP', '246' => 'SKIP', '106' => 'SKIP', '145' => 'SKIP', '123' => 'SKIP',
    '016' => 'SKIP', '116' => 'SKIP', '085' => 'SKIP', '223' => 'SKIP',
    '015' => 'SKIP', '081' => 'SKIP', '167' => 'SKIP',   // ไม่แสดงบนผัง (ผู้ใช้กำหนด 23 ธ.ค. 2569 · ดู FLOW_EXCLUDE_DEPS)
    '149' => 'LAB', '128' => 'EKG',
    '061' => 'TRT', '121' => 'SKIP',   // 121 ห้องส่องกล้อง: ไม่ใช่จุดที่ต้อง Monitor เอาออกจากผัง (ผู้ใช้กำหนด 15 ธ.ค. 2569)
    // 230 Fast Track, 224 ตรวจสุขภาพ: ลงทะเบียนแล้วรอซักประวัติเหมือน walk-in ทั่วไป (OPD แจ้ง 14 ธ.ค. 2569)
    '230' => 'SCRW', '224' => 'SCRW', '201' => 'DRW',
    // จุดรอตรวจ: ชื่อใหม่ไม่มีคำว่า "หน้าห้องตรวจ" → กำหนดด้วยรหัส (ฝั่งดู FLOW_EXIT_AREA)
    '002' => 'DRW', '129' => 'DRW', '250' => 'DRW', '252' => 'DRW',
];
// รอปิดสิทธิ์มีเฉพาะห้องเก็บเงิน OPD — 225 การเงินคลินิกพิเศษปิดสิทธิ์ตามขั้นตอนปกติ ไม่ค้างรอปิดช่วงเย็น (ผู้ใช้แจ้ง 14 ธ.ค. 2569)
const FLOW_CLOSING_DEP = '014';
const FLOW_CASH_RX = '/เก็บเงิน|การเงิน|ชำระเงิน/u';
const FLOW_PHARM_RX = '/จ่ายยา|ห้องยา/u';
// แผนกที่ไม่ใช่ OPD — ไม่นับ visit ที่ลงทะเบียนแผนกนี้ในผัง: 133 PP (หลังคลอด)
// ผู้ใช้กำหนด 23 ธ.ค. 2569 (เดิมค้างแสดงที่เวชระเบียน): 004 ห้องคลอด, 005 ห้องผ่าตัด, 015 คลินิกส่งเสริม, 069 ไตเทียม, 081 ARV,
// 107 แพทย์แผนจีน, 124 กิจกรรมบำบัด, 145 ควบคุมโรค, 167 Nephro, 216 เวชปฏิบัติทั่วไป
const FLOW_EXCLUDE_DEPS = ['133', '004', '005', '015', '069', '081', '107', '124', '145', '167', '216'];

// กลุ่มแผนกจากชื่อใน kskdepartment (ตัวแรกที่ตรงชนะ) — ชื่อแผนกบ้านบึงขึ้นต้นด้วยรหัส
const FLOW_DEP_RULES = [
    ['REMOTE', '/ไปรษณีย์|\bpcu\b/iu'],    // ผู้ป่วยไม่ได้มา รพ.
    ['ARI', '/\bari\b/iu'],                // บัตร ซักประวัติ ตรวจ การเงิน ยา Exit ของ ARI อยู่ในอาคาร ARI ทั้งหมด
    ['DENT', '/ทันต/u'],                   // รวมห้องบัตร/การเงินทันตกรรม
    ['TTM', '/แผนไทย/u'],
    ['PT', '/กายภาพ/u'],
    ['RIGHT', '/ศูนย์พิทักษ์/u'],          // 096
    ['PR', '/ประชาสัมพันธ์/u'],            // 088
    ['EXIT', FLOW_EXIT_RX],
    ['WOUND', '/ท(?:ำ|ํา)แผล/u'],          // 078 คัดกรองห้องทำแผล → 047 ห้องทำแผล (อาคารอุบัติเหตุ)
    ['SCRW', '/opd\s*นอกเวลา/iu'],         // 023 OPD นอกเวลา 16:00–20:30 ต่อจาก walk-in
    ['ADMIN', '/เวชระเบียน|ห้องบัตร/u'],
    // 225 การเงินคลินิกพิเศษ, 204 ห้องจ่ายยาคลินิกพิเศษ, 025 จ่ายยาวัณโรค อยู่อาคารคลินิกพิเศษ ไม่ใช่อาคารผู้ป่วยนอก (ผู้ใช้กำหนด 11 ธ.ค. 2569 · จุดบนผังดู FLOW_SPC_PLACE)
    // ยังเป็นการเงิน/ห้องยา: อยู่ต่อบนผังและรอปิดสิทธิ์ตามชื่อแผนก (flow_linger)
    ['SPC', '/(?:การเงิน|จ่ายยา)คล[ิี]นิ[กค]พิเศษ|จ่ายยาวัณโรค/u'],
    ['RX', '/จ่ายยา|เภสัช|^\d*\s*ห้องยา/iu'],
    ['CASH', FLOW_CASH_RX],
    ['TELE', '/telemed|โทรเวช/iu'],
    // ไม่แสดงบนผัง (หน่วยงานกำหนด 24 พ.ย. 2569): 107 124 005 004 216 · Ward / ผู้ป่วยพิเศษ / Admit (021 150 158) · 069 ไตเทียม
    ['SKIP', '/หลังคลอด|แพทย์แผนจีน|กิจกรรมบำบัด|ห้องผ่าตัด|ห้องคลอด|เวชปฏิบัติทั่วไป|ward|ผู้ป่วยพิเศษ\s*ชั้น|admit|ไตเทียม/iu'],
    ['PED', '/เด็ก|กุมาร/u'],             // 134 จุดซักประวัติคลินิกเด็ก → ห้องตรวจ 6
    ['ER', '/\ber\b|ฉุกเฉิน|อุบัติเหตุ/iu'],
    ['US', '/ultra|อัลตร/iu'],
    ['XRAY', '/x[-_ ]?ray|เอกซเรย์|รังสี/iu'],
    ['LAB', '/\blab\b|ชันสูตร|เทคนิคการแพทย์/iu'],
    // คลินิกเฉพาะโรค (เบาหวาน, ความดัน, CKD ...) และห้องตรวจพิเศษ 1–4 (035 056 057 237) = อาคารคลินิกพิเศษ
    ['SPC', '/คล[ิี]นิ[กค]|\bclinic\b|ห้องตรวจ\s*พิเศษ/iu'],
    ['DRW','/หน้าห้องตรวจ/u'],           // จุดรอหน้าห้องตรวจ (002/129/250/252 กำหนดด้วยรหัสใน FLOW_DEP_GROUP)
    ['ROOM', '/ห้องตรวจ(?:โรค)?\s*(\d+)/u'],
    ['ROOMX', '/ห้องตรวจ/u'],             // ห้องตรวจไม่มีเลข (ห้องตรวจตา, Nephro ...) → เดาห้องจากแพทย์
];
// กลุ่มอื่น (จุดซักประวัติ, ไม่รู้จัก) → ซักประวัติ Walk-in
// ฝั่งผู้ป่วยนัด (ซักประวัติ/หน้าห้องตรวจ ผู้ป่วยนัด) = มีนัด (oapp) และผ่านจุดซักประวัติฝั่งนัดเหล่านี้ (หน่วยงานกำหนด 24 พ.ย. 2569)
// 115 จุดซักประวัติ OPD เฉพาะทาง · 209 จุดซักประวัติ ศัลยกรรม · 191 ศัลยกรรมกระดูก คลินิกพิเศษ · 201 ทำนัด (ซักประวัติที่ 131 · 15 ธ.ค. 2569)
const FLOW_APPT_SCREEN = ['115', '209', '191', '201'];

function flow_env(string $key, string $default = ''): string
{
    $v = $_ENV[$key] ?? getenv($key);
    return ($v === false || $v === null) ? $default : (string) $v;
}

function flow_classify(?string $name): ?string
{
    $name = trim((string) $name);
    foreach (FLOW_DEP_RULES as [$group, $rx]) {
        if (!preg_match($rx, $name, $m)) {
            continue;
        }
        if ($group === 'ROOM') {
            $n = max((int) $m[1], 1);
            return in_array($n, [11, 14], true) ? 'R' . $n : 'R' . min($n, 10);  // ห้อง 12 รวมไว้ห้อง 10
        }
        return $group;
    }
    return null;
}

/** depcode → ['name' => ชื่อแผนก, 'group' => กลุ่ม] · แก้ทับรายรหัสได้ด้วย FLOW_DEP_MAP=011=ER,040=TELE */
function flow_deps(PDO $conn): array
{
    static $deps = null;
    if ($deps !== null) {
        return $deps;
    }
    $deps = [];
    foreach ($conn->query('SELECT depcode, department FROM kskdepartment') as $r) {
        $code = (string) $r['depcode'];
        $deps[$code] = ['name' => (string) $r['department'], 'group' => FLOW_DEP_GROUP[$code]
            ?? (in_array($code, FLOW_SPC_DEPS, true) ? 'SPC' : flow_classify($r['department']))];
    }
    foreach (explode(',', flow_env('FLOW_DEP_MAP')) as $pair) {
        if (strpos($pair, '=') !== false) {
            [$code, $group] = array_map('trim', explode('=', $pair, 2));
            $deps[$code] = ['name' => $deps[$code]['name'] ?? $code, 'group' => strtoupper($group)];
        }
    }
    return $deps;
}

/** แผนกที่ผู้ป่วยไม่ได้อยู่ใน รพ. (Telemed, PCU, ส่งยาไปรษณีย์) · FLOW_REMOTE_DEPS=none = ไม่ตัด, หรือระบุรหัสคั่นด้วย , */
function flow_remote_deps(array $deps): array
{
    $env = flow_env('FLOW_REMOTE_DEPS', '-');
    if ($env !== '-') {
        return strtolower(trim($env)) === 'none' ? [] : array_map('trim', explode(',', $env));
    }
    return flow_group_deps($deps, ['TELE', 'REMOTE']);
}

/** รหัสแผนกของกลุ่มที่ระบุ (string เสมอ — array_keys คืนรหัสที่เป็นตัวเลขเป็น int) */
function flow_group_deps(array $deps, array $groups): array
{
    return array_map('strval', array_keys(array_filter($deps, fn($x) => in_array($x['group'], $groups, true))));
}

function flow_group(array $deps, ?string $dep): ?string
{
    return $deps[(string) $dep]['group'] ?? null;
}

/** รหัส visit สุ่ม (ไม่ย้อนกลับเป็น vn ได้) — เกลือต้องคงที่ ไม่งั้นหุ่นสลับตัวตอนรีเฟรช */
function flow_vid(string $vn): string
{
    static $salt = null;
    if ($salt === null) {
        $salt = flow_env('FLOW_SALT') ?: hash('sha256', 'opd-flow' . flow_env('DB_USER') . flow_env('DB_PASS'));
    }
    return substr(hash('sha256', $salt . $vn), 0, 10);
}

function flow_has_column(PDO $conn, string $table, string $column): bool
{
    $st = $conn->prepare('SELECT 1 FROM information_schema.columns WHERE table_name = :t AND column_name = :c LIMIT 1');
    $st->execute([':t' => $table, ':c' => $column]);
    return (bool) $st->fetchColumn();
}

/** วันที่จาก ?d=YYYY-MM-DD (ไม่เกินวันนี้) */
function flow_date(): string
{
    $today = date('Y-m-d');
    $d = $_GET['d'] ?? $today;
    if (!bbh_is_date($d) || $d > $today) {
        return $today;
    }
    return $d;
}

function flow_json($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function flow_thai_date(string $d): string
{
    $m = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม',
        'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    $w = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    $t = strtotime($d);
    return 'วัน' . $w[(int) date('w', $t)] . 'ที่ ' . (int) date('j', $t) . ' ' . $m[(int) date('n', $t)] . ' ' . ((int) date('Y', $t) + 543);
}

/**
 * ห้องตรวจเมื่อ HOSxP ไม่บอกเลขห้อง — ให้แพทย์คนเดียวกันอยู่ห้องเดิมทั้งวัน (ฝั่ง walk-in ห้อง 1–5, ผู้ป่วยนัด 7–10)
 * shortcut: เดาห้องจากรหัสแพทย์ ถ้ามีตารางแพทย์ ↔ ห้องตรวจของบ้านบึง ให้เปลี่ยนมาใช้ตารางนั้น
 */
function flow_room_for(?string $dr, bool $appt): string
{
    $rooms = $appt ? ['R7', 'R8', 'R9', 'R10'] : ['R1', 'R2', 'R3', 'R4', 'R5'];
    return $rooms[$dr ? crc32($dr) % count($rooms) : 0];
}

/**
 * แผนกในคิว → [จุดที่รอเมื่อถูกส่งมา, จุดเมื่อรับเข้าบริการ]
 * 'OUT' = กลับบ้าน (999) · null = ไม่ย้าย (แผนกนอก รพ. เช่น ส่งยาไปรษณีย์)
 */
function flow_place(array $deps, ?string $dep, bool $appt, ?string $dr): array
{
    if ((string) $dep === '999') {
        return ['OUT', 'OUT'];
    }
    if (isset(FLOW_SPC_PLACE[(string) $dep])) {
        return FLOW_SPC_PLACE[(string) $dep];
    }
    if ($appt && in_array((string) $dep, FLOW_APPT_SCREEN, true) && !isset(FLOW_EXIT_AREA[(string) $dep])) {
        return ['SCRA', 'SCRA'];
    }
    $g = flow_group($deps, $dep);
    $side = $appt ? 'A' : 'W';
    if ($g === 'ROOMX') {
        return ["DRW$side", flow_room_for($dr, $appt)];     // ไม่รู้เลขห้อง → รอที่โถง ไม่นับเป็นคิวของห้องไหน
    }
    if ($g === 'R11' || in_array($g, FLOW_ROOMS, true)) {
        return ['W' . substr($g, 1), $g];     // รอหน้าห้องที่ถูกส่งไป (OPD ขอให้เห็นจำนวนรอรายห้อง 4 ธ.ค. 2569)
    }
    switch ($g) {
        case 'REMOTE':
        case 'TELE':
        case 'SKIP':
            return [null, null];
        case 'ADMIN':
            return ['REG', 'REG'];
        case 'DRW':
        case 'EXIT':
            $a = FLOW_EXIT_AREA[(string) $dep] ?? ($g === 'EXIT' ? "EX$side" : "DRW$side");
            return [$a, $a];
        case 'EKG':
            return ['EKG', 'EKG'];    // ห้อง 12 รอและตรวจในห้อง
        case 'TRT':
        case 'SCRW':
        case 'PED':
        case 'ER':
        case 'LAB':
        case 'XRAY':
        case 'US':
        case 'DENT':
        case 'WOUND':
        case 'ARI':
        case 'TTM':
        case 'PT':
        case 'SPC':
        case 'RIGHT':
        case 'PR':
        case 'CASH':
        case 'RX':
            return [$g, $g];
    }
    return ['SCRW', 'SCRW'];
}

/** คิวสุดท้ายที่แผนกนี้ อยู่บนผังต่อได้กี่นาทีถ้ายังไม่ถูกส่งกลับบ้าน · null = ไม่จำกัด */
function flow_linger(array $deps, ?string $dep): ?int
{
    $name = $deps[(string) $dep]['name'] ?? '';
    if (preg_match(FLOW_CASH_RX, $name)) {
        return FLOW_LINGER_CASH;
    }
    return preg_match(FLOW_PHARM_RX, $name) ? FLOW_LINGER_RX : null;
}

/** นาทีที่เริ่มถือว่า "ค้างในระบบ" หรือ null · $now = นาทีปัจจุบัน หรือนาทีที่ออก (ดูย้อนหลัง/กลับไปแล้ว) · 999 ไม่นับเป็นความเคลื่อนไหว (กดปิดย้อนหลังช่วงเย็น) · $segs, $q แบบเดียวกับ flow_segments() · ห้องฉุกเฉินไม่นับ (สังเกตอาการได้หลายชั่วโมง) */
function flow_stuck(array $segs, array $q, float $now): ?float
{
    [$last, $area] = end($segs);
    foreach ($q as $r) {
        if ((string) $r[3] === '999') {
            continue;
        }
        foreach ([$r[0], $r[1], $r[2]] as $t) {
            $last = ($t !== null && $t <= $now) ? max($last, $t) : $last;
        }
    }
    $from = max(FLOW_STUCK_FROM, $last + FLOW_STUCK_IDLE);
    return $area !== 'ER' && $from <= $now ? $from : null;
}

/**
 * visit ของวันนี้ที่ยังไม่ปิดสิทธิ์ → [vn => true]
 * visit_pttype.auth_code: PP… = ขอ Authen (เปิดสิทธิ์) แล้ว · EP… = ปิดสิทธิ์แล้ว · ข้าราชการ (OFC) ปิดแล้วยังเป็น PP → ดู nhso_confirm_privilege
 * นับเฉพาะสิทธิที่ต้องปิดกับ สปสช. (pttype.hipdata_code) — สิทธิอื่นมี PP ได้แต่ไม่เคยถูกปิด
 */
function flow_unclosed(PDO $conn, string $d): array
{
    // nhso_confirm_privilege ไม่มี index ที่ vn — อ่านเฉพาะ 5,000 แถวล่าสุด (ราว 2 สัปดาห์) ผ่าน primary key
    $st = $conn->prepare("
        SELECT DISTINCT o.vn FROM ovst o
        JOIN visit_pttype v ON v.vn = o.vn AND v.auth_code LIKE 'PP%'
        JOIN pttype p ON p.pttype = v.pttype AND p.hipdata_code IN ('UCS', 'SSS', 'SSI', 'OFC', 'LGO', 'BKK')
        WHERE o.vstdate = :d AND (o.an IS NULL OR o.an = '')
          AND o.vn NOT IN (SELECT n.vn FROM nhso_confirm_privilege n
            WHERE n.nhso_confirm_privilege_id > (SELECT MAX(nhso_confirm_privilege_id) - 5000 FROM nhso_confirm_privilege)
              AND n.nhso_status = 'Y' AND n.nhso_cancel_datetime IS NULL AND n.vn IS NOT NULL)");
    $st->execute([':d' => $d]);
    return array_fill_keys($st->fetchAll(PDO::FETCH_COLUMN), true);
}

/**
 * 1 visit → [[นาทีที่เข้า, จุด], ...], นาทีที่ออก, นาทีที่เริ่มรอปิดสิทธิ์หรือ null (นาทีนับจากเที่ยงคืนของวันที่มา)
 * $v: reg, md (แผนกหลัก), ap (ผู้ป่วยนัด), dr (แพทย์), lo/lr (แล็บสั่ง/รับสิ่งส่งตรวจ), xr, us, uc (ยังไม่ปิดสิทธิ์), se (นาทีซักประวัติเสร็จ), re ([นาที, แผนก] ห้องยารับใบสั่งยาครั้งแรก)
 * $q: แถว opd_dep_queue [ส่ง, รับ, เสร็จ, depcode] · $now = นาทีปัจจุบัน (เฉพาะวันนี้)
 */
function flow_segments(array $v, array $q, array $deps, ?float $now): array
{
    $reg = $v['reg'];
    $viaAppt = fn($d) => in_array((string) $d, FLOW_APPT_SCREEN, true);
    $appt = !empty($v['ap']) && ($viaAppt($v['md'] ?? null) || array_filter($q, fn($r) => $viaAppt($r[3])));
    $dr = $v['dr'] ?? null;
    $ok = fn($t) => $t !== null && $t >= $reg - 1 && $t <= $reg + FLOW_MAX_TOTAL;

    // คิวห้องบัตรตอนลงทะเบียน = จุดเริ่มที่เวชระเบียนอยู่แล้ว ไม่ใช่การย้ายจุด — ถ้านับ ผู้ที่คัดกรอง ER เสร็จแล้วจะย้อนกลับมาเวชระเบียน (23 ธ.ค. 2569)
    $first = $q[0][3] ?? null;
    $q = array_values(array_filter($q, fn($r) => flow_group($deps, $r[3]) !== 'ADMIN' || ($r[0] !== null && $r[0] > $reg + FLOW_EST_SEND)));
    // ไม่มีแผนกหลัก (เช่น ทารกลงทะเบียนส่ง SNB ตรง) → ใช้แผนกของคิวแรก ไม่ใช่ซักประวัติ Walk-in
    $md = (string) ($v['md'] ?? '') !== '' ? $v['md'] : ($q[0][3] ?? $first);
    $main = flow_place($deps, $md, $appt, $dr)[0];
    $side = $appt ? 'A' : 'W';
    $isPed = fn($d) => flow_group($deps, $d) === 'PED';
    $viaPed = $isPed($md) || array_filter($q, fn($r) => $isPed($r[3]));
    // ผู้ป่วยสูติ: เวลาที่แพทย์เริ่มตรวจ (รับคิว 057) — หลังจากนั้นที่ 059 คือรอรับใบนัด ไม่ใช่รอซักประวัติ/รอตรวจ
    $isOb = fn($d) => in_array((string) $d, FLOW_OB_DEPS, true);
    $ob = $isOb($md) || array_filter($q, fn($r) => $isOb($r[3]));
    $obExam = $ob ? array_filter(array_map(fn($r) => (string) $r[3] === FLOW_OB_EXAM_DEP && $ok($r[1]) ? $r[1] : null, $q), fn($t) => $t !== null) : [];
    $obExam = $obExam ? min($obExam) : null;
    // เวลาซักประวัติเสร็จ (OPD-SCREEN ไม่รวมจุดหลังพบแพทย์) — ใช้ย้ายจากโถงซักประวัติคลินิกพิเศษไปจุดรอถัดไป
    $se = array_values(array_filter($v['se'] ?? [], $ok));
    $screened = fn($t) => (bool) array_filter($se, fn($x) => $x <= $t);
    // [เวลา, ลำดับ, จุด, อยู่ต่อได้กี่นาทีถ้าเป็นเหตุการณ์สุดท้าย (null = ไม่จำกัด)] · ห้องบัตร ER/ARI อยู่ในอาคารนั้น
    $ev = [[$reg, 0, in_array($main, ['ER', 'ARI'], true) ? $main : 'REG', $main === null ? FLOW_LINGER_HIDDEN : null]];
    // ห้องบัตรเสร็จใน ~0.5 นาที → ไปรอที่แผนกหลัก แม้ไม่มีเวลาส่งคิวให้เห็น: HOSxP เก็บ 1 แถวต่อแผนก พอส่งกลับแผนกเดิมหลังตรวจ
    // เวลาส่งครั้งแรกถูกเขียนทับ (เช่น 059, 134, 023, 039) · ไม่นับคิวแผนกที่ไม่อยู่บนผัง (ผู้ใช้ยืนยัน 23 ธ.ค. 2569)
    if ($main !== null && !array_filter($q, fn($r) => $ok($r[0]) && $r[0] <= $reg + FLOW_EST_SEND && flow_place($deps, $r[3], $appt, $dr)[0] !== null)) {
        array_unshift($q, [$reg + FLOW_EST_SEND, null, null, $md]);
    }
    // กำลังรับบริการ (รับคิวแล้วยังไม่เสร็จ) — คิวที่ส่งไปที่อื่นระหว่างนั้น (เช่น ส่งการเงินล่วงหน้า) มีผลเมื่อบริการเสร็จ
    $busy = [];
    foreach ($q as $i => [$tq, $ta, $tf, $dep]) {
        if ($isOb($dep) && $ok($tq) && $ok($ta) && $tq > $ta) {
            continue;    // 059 มีแถวเดียวต่อ visit: รับ = ซักประวัติ แต่ส่ง/เสร็จ = รอบกลับมารับใบนัด ช่วงกลางผู้ป่วยไปตรวจแล้ว
        }
        if ($ok($ta) && $ok($tf) && $tf > $ta && $tf - $ta <= FLOW_BUSY_MAX) {
            $busy[$i] = [$ta, $tf];
        }
    }
    foreach ($q as $i => [$tq, $ta, $tf, $dep]) {
        [$wait, $in] = flow_place($deps, $dep, $appt, $dr);
        if ($ob && (string) $dep === FLOW_OB_EXAM_DEP) {
            [$wait, $in] = ['OBD', 'ROB'];
        }
        if ($wait === 'W6' && !$viaPed) {
            $wait = 'W6A';    // ผู้ใหญ่ที่ตรวจห้อง 6 รอฝั่งนัด (ดู FLOW_AREAS)
        }
        if ($wait === null) {
            if ($ok($tq)) {
                $ev[] = [$tq, 1, 'STAY', FLOW_LINGER_HIDDEN];    // ไปแผนกที่ไม่อยู่บนผัง — ไม่ย้ายจุด
            }
            continue;
        }
        $linger = flow_linger($deps, $dep);
        $ekg = flow_group($deps, $dep) === 'EKG';    // ไปตรวจแล้วกลับจุดเดิม ไม่ใช่ห้องแพทย์
        $room = !$ekg && ($in === 'R11' || in_array($in, FLOW_ROOMS, true));   // รวมห้องในอาคารคลินิกพิเศษ (สุขภาพจิต, พิเศษ 1–4, สูติ)
        $spcRoom = $room && (isset(FLOW_SPC_PLACE[(string) $dep]) || $in === 'R14');
        // ห้องตรวจรับคิวไปแล้ว แต่ HOSxP เขียนเวลาส่งคิวทับตอนตรวจเสร็จ — ไม่ใช่การกลับมารอใหม่
        if ($room && $ok($ta) && $tq !== null && $ta < $tq && ($tf === null || $tq <= $tf + 2)) {
            $tq = null;
        }
        // อาคารคลินิกพิเศษ: ยังไม่ซักประวัติ → โถงซักประวัติ · ซักประวัติเสร็จ → หน้าห้องตรวจพิเศษ / รอส่งตรวจคลินิกพิเศษ
        $front = $wait;
        $after = null;
        if (isset(FLOW_SPC_SCREEN_FIRST[$wait])) {
            [$after, $wait] = [$wait, FLOW_SPC_SCREEN_FIRST[$wait]];
        } elseif (isset(FLOW_SCREEN_NEXT[$wait]) && $in === $wait) {
            $after = FLOW_SCREEN_NEXT[$wait];
        }
        $hall = $wait;
        $atScr = fn($t, $a) => $a === 'OBS' && $obExam !== null && $t >= $obExam ? ['OBE', null] : ($after === null || $a !== $hall ? [$a, null] : ($screened($t) ? [$after, null] : [$hall, $after]));
        // ส่งกลับบ้านหลังลงทะเบียนเกิน 10 ชม. ก็นับ ถ้ายังเป็นวันเดียวกัน (มาเช้า ตรวจบ่าย/เย็น)
        // คิวสุดท้ายเป็นส่งกลับบ้านก่อนเวลาลงทะเบียน = ลงทะเบียนย้อนหลัง (ห้องคลอด) ผู้ป่วยกลับไปแล้ว
        if ($ok($tq) || ($wait === 'OUT' && $tq !== null && $tq < 1440 && ($tq > $reg || $i === array_key_last($q)))) {
            $t = max($tq, $reg + FLOW_EST_SEND);    // แสดงที่เวชระเบียนสักครู่ก่อนไปจุดแรก
            if ($wait !== 'OUT') {
                foreach ($busy as $j => [$a, $b]) {
                    $t = ($j !== $i && $t > $a && $t < $b) ? $b : $t;
                }
            }
            [$a, $aft] = $atScr($t, $wait);
            $ev[] = [$t, 1, $a, $linger, (string) $dep === FLOW_CLOSING_DEP, $ekg, $aft];
        }
        if ($wait !== 'OUT' && $ok($ta)) {
            $ta = max($ta, $reg);
            [$a, $aft] = $atScr($ta, $in);
            $ev[] = [$ta, 2, $a, $linger, (string) $dep === FLOW_CLOSING_DEP, $ekg, $aft];
            if (($in !== $front || $ekg) && $ok($tf) && $tf > $ta) {
                // ออกจากห้องตรวจ → รอรับใบนัดของฝั่ง (ไม่ได้รอตรวจแล้ว) — ถ้ามีคิวถัดไปเวลาเดียวกัน คิวนั้นชนะ
                // อาคารคลินิกพิเศษ: ดู FLOW_SPC_DONE
                // ห้อง 6: ผู้ป่วยคลินิกเด็กกลับคลินิกเด็ก · ช่วงบ่ายห้อง 6 ตรวจผู้ใหญ่ด้วย (OPD แจ้ง 15 ธ.ค. 2569) → รอรับใบนัดตามฝั่ง
                // ห้อง 12 EKG → กลับจุดเดิม (รอและตรวจในห้องเดียวกัน จึงต้องสร้างเหตุการณ์เองแม้จุดรอ = จุดบริการ)
                $ev[] = [$tf, 0, $ekg ? 'BACK' : ($spcRoom ? (array_key_exists($in, FLOW_SPC_DONE) ? (FLOW_SPC_DONE[$in] ?? $front) : 'SEX')
                    : ($in === 'R6' && $viaPed ? 'PED' : "EX$side"))];
            }
        }
    }
    foreach ([['lo', 'LAB', null], ['xr', 'XRAY', FLOW_EST_XRAY], ['us', 'US', FLOW_EST_US]] as [$k, $a, $dur]) {
        if ($ok($v[$k] ?? null)) {
            $ev[] = [$v[$k], 1, $a];
            $back = $dur === null ? ($v['lr'] ?? null) : $v[$k] + $dur;
            if ($ok($back) && $back > $v[$k]) {
                $ev[] = [$back, 1, 'BACK'];   // กลับจุดเดิมหลังเจาะเลือด/ถ่ายภาพ
            }
        }
    }
    foreach ($se as $x) {
        $ev[] = [$x, 1, 'SCR'];     // ซักประวัติเสร็จ — มีผลเฉพาะตอนรออยู่โถงซักประวัติคลินิกพิเศษ
    }
    // ไม่มีคิวห้องยา แต่ห้องยารับใบสั่งยาแล้ว (OPD-RX-ENTRY · ก่อนกระบวนการใหม่ 15 ธ.ค. 2569) → ไปหน้าห้องยาตามจริง
    [$rt, $rd] = $v['re'] ?? [null, null];
    $isRx = fn($d) => (bool) preg_match(FLOW_PHARM_RX, $deps[(string) $d]['name'] ?? '');
    if ($ok($rt) && !array_filter($q, fn($r) => $isRx($r[3])) && ($rx = flow_place($deps, $rd, $appt, $dr)[0]) !== null) {
        $ev[] = [$rt, 1, $rx, FLOW_LINGER_RX];
    }
    usort($ev, fn($a, $b) => $a[0] <=> $b[0] ?: $a[1] <=> $b[1]);

    $segs = [];
    $home = null;    // จุดล่าสุดที่ไม่ใช่แล็บ/X-Ray/Ultrasound
    $homeLinger = null;
    $homeClose = false;
    $out = null;
    $cap = null;     // นาทีที่ถือว่าออกแล้วถ้าไม่มีขั้นถัดไป
    $cash = null;    // นาทีที่ถึงการเงิน ถ้าการเงินเป็นคิวสุดท้าย
    $pend = null;    // จุดถัดไปเมื่อซักประวัติเสร็จ (รออยู่โถงซักประวัติคลินิกพิเศษ)
    foreach ($ev as $e) {
        [$t, , $a] = $e;
        if ($a === 'SCR') {
            if ($pend === null) {
                continue;
            }
            [$a, $pend] = [$pend, null];
            $e = [$t, 1, $a, $homeLinger, $homeClose];
        }
        if ($a === 'OUT') {
            $out = $t;
            break;                            // หลังส่งกลับบ้านไม่นับ (กดย้อนหลัง)
        }
        if ($a === 'BACK') {
            $e[3] = $homeLinger;              // กลับมาการเงิน/ห้องยา ใช้เกณฑ์ของจุดนั้นต่อ
            $e[4] = $homeClose;
        }
        $cap = isset($e[3]) ? $t + $e[3] : null;
        $cash = !empty($e[4]) ? ($cash ?? $t) : null;   // อยู่ที่ห้องเก็บเงิน 014 (จุดเดียวที่มีรอปิดสิทธิ์)
        if ($a === 'STAY') {
            continue;
        }
        if ($a === 'BACK') {
            $a = $home;
            if ($a === null || ($a === 'REG' && in_array($main, ['LAB', 'XRAY', 'US'], true))) {
                continue;                     // มาแล็บ/X-Ray/Ultrasound โดยตรง ไม่มีจุดให้กลับ
            }
        } elseif (!in_array($a, ['LAB', 'XRAY', 'US'], true) && empty($e[5])) {
            $home = $a;
            $homeLinger = $e[3] ?? null;
            $homeClose = !empty($e[4]);
            $pend = $e[6] ?? null;
        }
        if ($segs && end($segs)[0] == $t) {
            array_pop($segs);                 // เหตุการณ์เวลาเดียวกัน — ตัวหลังชนะ
        }
        if (!$segs || end($segs)[1] !== $a) {
            $segs[] = [$t, $a];
        }
    }
    [$lastT, $lastA] = end($segs);
    if ($lastA === 'REG') {
        $cap = $lastT + FLOW_LINGER_HIDDEN;   // ยังอยู่เวชระเบียน = แผนกที่ไปไม่แสดงบนผัง
    }
    // การเงินปิดสิทธิ์หลัง 18:00 — ระหว่างนั้นยังค้างอยู่หน้าการเงินใน HOSxP ไม่ตัดที่ 30 นาที
    $closing = ($out === null && $now !== null && !empty($v['uc'])) ? $cash : null;
    if ($closing !== null) {
        $cap = null;
    }
    // ส่งกลับบ้านแล้ว แต่ค้างที่ห้องเก็บเงินเกิน 30 นาทีก่อนกด 999 (การเงินเคลียร์ช่วงเย็น) = รอปิดสิทธิ์ ไม่ใช่รอคิว — ดูย้อนหลังให้ตรงกับตอนดูสด
    if ($out !== null && $cash !== null && $out - $cash > FLOW_LINGER_CASH) {
        $closing = $cash;
    }
    if ($out !== null) {
        $end = max($out, $lastT) + FLOW_WALK_OUT;
    } elseif ($now !== null) {
        $end = max($now + FLOW_OPEN_AHEAD, $lastT + FLOW_WALK_OUT);   // ยังอยู่ใน รพ.
    } else {
        $end = $lastT + FLOW_LINGER_PAST;
    }
    return [$segs, $cap === null ? $end : min($end, max($cap, $lastT + FLOW_WALK_OUT)), $closing];
}

/**
 * การตรวจของแพทย์ทั้งวัน → [[vn, depcode, เครื่องคอมพิวเตอร์, ชื่อแพทย์, นาทีเริ่มตรวจ, นาทีตรวจเสร็จ], ...] เรียงตามเวลาเริ่ม
 * OPD-DOCTOR มีแพทย์แผนไทยและกายภาพบำบัดด้วย — นับเฉพาะตำแหน่งแพทย์ (doctor.position_id = 1) · ทันตแพทย์บันทึกเป็น OPD-DENTAL ไม่นับ
 */
function flow_exams(PDO $conn, string $d): array
{
    $st = $conn->prepare("
        SELECT t.vn, t.depcode, t.computer_name, TRIM(d.name),
          EXTRACT(EPOCH FROM (t.service_begin_datetime - o.vstdate))/60.0,
          EXTRACT(EPOCH FROM (t.service_end_datetime - o.vstdate))/60.0
        FROM ovst_service_time t JOIN ovst o ON o.vn = t.vn JOIN doctor d ON d.code = t.doctor
        WHERE o.vstdate = :d AND t.ovst_service_time_type_code = 'OPD-DOCTOR' AND d.position_id = 1 AND " . opd_ignore_sql('t.depcode') . "
          AND t.service_end_datetime >= t.service_begin_datetime
        ORDER BY t.service_begin_datetime");
    $st->execute([':d' => $d]);
    return array_map(fn($r) => [(string) $r[0], $r[1], $r[2], (string) $r[3], round((float) $r[4], 1), round((float) $r[5], 1)],
        $st->fetchAll(PDO::FETCH_NUM));
}

/**
 * แพทย์ประจำห้องตรวจตามเวลา → [ห้อง => [[นาทีเริ่ม, นาทีสิ้นสุด, ชื่อแพทย์], ...]]
 * $rows: [depcode, เครื่องคอมพิวเตอร์, ชื่อแพทย์, นาทีเริ่มตรวจ, นาทีตรวจเสร็จ] เรียงตามเวลาเริ่ม
 * HOSxP บันทึกแพทย์เมื่อตรวจเสร็จแต่ละราย — ถือว่ายังอยู่ห้องเดิมต่ออีก FLOW_DOCTOR_HOLD นาที หรือจนมีแพทย์คนอื่นใช้เครื่องเดียวกัน
 */
function flow_room_doctors(array $rows, array $deps): array
{
    $out = [];
    $last = [];    // เครื่องในห้อง → ช่วงล่าสุด
    foreach ($rows as [$dep, $pc, $name, $from, $to]) {
        $room = (string) $dep === FLOW_OB_EXAM_DEP && in_array($pc, FLOW_OB_PCS, true) ? 'ROB'
            : (FLOW_SPC_PLACE[(string) $dep][1] ?? flow_group($deps, $dep));
        if ($room !== 'R11' && !in_array($room, FLOW_ROOMS, true)) {
            continue;
        }
        $i = $last["$room|$pc"] ?? null;
        $until = $to + FLOW_DOCTOR_HOLD;
        if ($i !== null && $out[$room][$i][1] >= $from) {
            if ($out[$room][$i][2] === $name) {
                $out[$room][$i][1] = max($out[$room][$i][1], $until);
                continue;
            }
            $out[$room][$i][1] = $from;
        }
        $out[$room][] = [$from, $until, $name];
        $last["$room|$pc"] = count($out[$room]) - 1;
    }
    return $out;
}

/** สีเสื้อ: ER ใช้ระดับคัดแยก · OPD ใช้ pt_priority (4 ฉุกเฉิน, 2/3 พระ-ผู้พิการ/ผู้สูงอายุ) */
function flow_urgency($erLevel, $priority): int
{
    $lv = (string) $erLevel;
    if (in_array($lv, ['1', '2', '3', '4'], true)) {
        return (int) $lv;
    }
    $pr = (string) $priority;
    return $pr === '4' ? 2 : (in_array($pr, ['2', '3'], true) ? 6 : 5);
}
