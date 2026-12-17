<?php
/**
 * วันที่ใช้เทียบ "สัปดาห์ก่อน" ของการ์ดหน้าแรก (api/opd.php, er.php, ipd.php)
 * = วันเดียวกันของสัปดาห์ก่อน ถ้าวันนั้นเป็นวันหยุดราชการ (ตาราง holiday / emp_holiday ของ HOSxP)
 *   ถอยไปทีละสัปดาห์ (สูงสุด 4) เช่น 17 ธ.ค. 2569 เทียบ 3 ธ.ค. แทน 10 ธ.ค. (วันรัฐธรรมนูญ ผู้ป่วยน้อยผิดปกติ)
 * ไม่เจอวันทำการใน 4 สัปดาห์ → ใช้ CURRENT_DATE - 7 ตามเดิม
 * ปีใหม่ต้องมีคนลง emp_holiday ใน HOSxP (เหมือน SK_OFFICE_SQL ใน api/opd_service_kpi.php)
 */
function prev_workday_sql(): string
{
    return "COALESCE((SELECT CURRENT_DATE - 7 * k FROM generate_series(1, 4) k
        WHERE NOT EXISTS (SELECT 1 FROM holiday hd WHERE hd.holiday_date = CURRENT_DATE - 7 * k)
          AND NOT EXISTS (SELECT 1 FROM emp_holiday eh WHERE eh.emp_holiday_date = CURRENT_DATE - 7 * k)
        ORDER BY k LIMIT 1), CURRENT_DATE - 7)";
}
