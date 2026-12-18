<?php
/**
 * วันหยุดราชการ + วันที่ใช้เทียบ "สัปดาห์ก่อน" — ที่เดียว ใช้ทั้งการ์ดหน้าแรก, หน้า OPD และแท็บเวลารอ (sk_office_sql)
 *
 * วันหยุด = ตาราง holiday (ลงถึง 31 ธ.ค. 2568) หรือ emp_holiday (วันหยุดของงานบุคคลใน HOSxP, มีปี 2569)
 *   + BBH_EXTRA_HOLIDAYS: วันที่ไม่อยู่ในทั้งสองตาราง แต่ OPD ลดเหลือ 29-40% ของวันปกติ
 *     (9 พ.ค. 2568 พืชมงคล, 11 ส.ค. 2568 วันหยุดพิเศษ) · วันหยุดพิเศษที่ HOSxP ไม่มีในอนาคตเพิ่มที่นี่
 * ปีใหม่ต้องมีคนลง emp_holiday ใน HOSxP ไม่งั้นวันหยุดปีนั้นนับเป็นวันทำการ
 */
const BBH_EXTRA_HOLIDAYS = ['2025-05-09', '2025-08-11'];

// เงื่อนไข SQL: $d (นิพจน์วันที่ เช่น o.vstdate) ไม่ใช่วันหยุด — ค่าคงที่ในโค้ด ไม่ได้มาจากผู้ใช้
// เขียนเป็น NOT EXISTS แยกกัน (ไม่ใช้ NOT (.. OR EXISTS ..)) ให้ PostgreSQL ทำ anti-join ได้ แบบ OR ช้าจนแท็บเวลารอ timeout
function bbh_not_holiday_sql(string $d): string
{
    return "($d NOT IN ('" . implode("','", BBH_EXTRA_HOLIDAYS) . "')
        AND NOT EXISTS (SELECT 1 FROM holiday hd WHERE hd.holiday_date = $d)
        AND NOT EXISTS (SELECT 1 FROM emp_holiday eh WHERE eh.emp_holiday_date = $d))";
}

/**
 * วันเทียบ "สัปดาห์ก่อน" ของ OPD/IPD/บริการอื่น = วันเดียวกันของสัปดาห์ก่อน ถ้าวันนั้นเป็นวันหยุด
 * ถอยไปทีละสัปดาห์ (สูงสุด 4) เช่น 17 ธ.ค. 2569 เทียบ 3 ธ.ค. แทน 10 ธ.ค. (วันรัฐธรรมนูญ ผู้ป่วยน้อยผิดปกติ)
 * ไม่เจอวันทำการใน 4 สัปดาห์ → ใช้ $base - 7 · ER เปิดทุกวันจึงเทียบ 7 วันก่อนตรง ๆ ไม่ใช้ฟังก์ชันนี้
 * $base = นิพจน์วันที่ (CURRENT_DATE หรือ CAST(:param AS date))
 */
function prev_workday_sql(string $base = 'CURRENT_DATE'): string
{
    return "COALESCE((SELECT $base - 7 * k FROM generate_series(1, 4) k
        WHERE " . bbh_not_holiday_sql("($base - 7 * k)") . "
        ORDER BY k LIMIT 1), $base - 7)";
}
