<?php
// ป้าย LIVE ใน navbar แบบหน้าแรก — er_summary.js แสดงเฉพาะตอนดูวันนี้ (bbhSetLive ใน header.php)
$showLiveStatus = true;

require_once __DIR__ . '/../auth/provider.php';
require_once __DIR__ . '/../config/er.php';   // ER_LEVEL_NAME
provider_require_login_page();   // ยังไม่ login → กลับหน้าแรก

include '../templates/header.php';
include '../templates/navbar.php';
include '../templates/sidebar.php';

?>
<!-- ตัวเลือกวันที่ (opd_quality.css) และหน้าต่างรายชื่อ (opd_tabs.css) ใช้ชุดเดียวกับหน้า OPD -->
<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/opd_tabs.css?v=<?= filemtime(__DIR__ . '/../assets/css/opd_tabs.css') ?>">
<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/opd_quality.css?v=<?= filemtime(__DIR__ . '/../assets/css/opd_quality.css') ?>">
<!-- หน้า ER: ระบบสีแดง–ขาว ทำงานใต้ .er-theme -->
<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/er_theme.css?v=<?= filemtime(__DIR__ . '/../assets/css/er_theme.css') ?>">

<div class="content-wrapper er-theme">

    <section class="content">

        <div class="er-page">

            <div class="opd-toolbar">
                <a class="opd-tool-btn is-3d" href="<?= BASE_URL ?>index.php">
                    <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> หน้าแรก
                </a>
                <!-- แท็บแบบหน้า OPD (opd_tabs.css) ลำดับตามที่ผู้ใช้กำหนด 24 ธ.ค. 2569 · ลิงก์ตรงแท็บ: ER_detail.php#patients / #refer / #stats / #wait
                     (สลับแท็บใน er_wait.js) · 4 แท็บแรกใช้ #er-tab-main ร่วมกัน ส่วนไหนอยู่แท็บไหนดูที่ data-v -->
                <div class="opd-page-tabs er-tabs" role="tablist" aria-label="มุมมองข้อมูล ER">
                    <button class="opd-page-tab active" type="button" role="tab" id="er-tabbtn-overview" aria-selected="true" aria-controls="er-tab-main" data-er-tab="overview">
                        <i class="fa-solid fa-truck-medical" aria-hidden="true"></i>
                        ภาพรวม ER
                    </button>
                    <button class="opd-page-tab" type="button" role="tab" id="er-tabbtn-patients" aria-selected="false" aria-controls="er-tab-main" data-er-tab="patients">
                        <i class="fa-solid fa-hospital-user" aria-hidden="true"></i>
                        ผู้ป่วยรายวัน
                    </button>
                    <button class="opd-page-tab" type="button" role="tab" id="er-tabbtn-refer" aria-selected="false" aria-controls="er-tab-main" data-er-tab="refer">
                        <i class="fa-solid fa-right-left" aria-hidden="true"></i>
                        การส่งต่อ (Refer)
                    </button>
                    <button class="opd-page-tab" type="button" role="tab" id="er-tabbtn-stats" aria-selected="false" aria-controls="er-tab-main" data-er-tab="stats">
                        <i class="fa-solid fa-chart-column" aria-hidden="true"></i>
                        สถิติตามช่วงเวลา
                    </button>
                    <button class="opd-page-tab" type="button" role="tab" id="er-tabbtn-wait" aria-selected="false" aria-controls="er-tab-wait" data-er-tab="wait">
                        <i class="fa-solid fa-stopwatch" aria-hidden="true"></i>
                        ระยะเวลารอคอย &amp; คุณภาพบริการ
                    </button>
                </div>
            </div>

            <div class="opd-tab-panel active" id="er-tab-main" data-view="overview" role="tabpanel" aria-labelledby="er-tabbtn-overview">
            <!-- สรุปรายวัน (api/er_today_summary.php · er_d2d.php · er_los.php · assets/js/er_summary.js)
                 ทุกตัวเลขที่มี data-drill ต้องอยู่ใน #er-summary (bbhDrill.bind) · หัวข้อมีเลขลำดับ (.er-sec-no) แยกส่วนให้ชัด -->
            <div id="er-summary" data-v="overview patients">

                <!-- แถบหัวแดง: ชื่อหน้า + เทียบสัปดาห์ก่อน + ตัวเลือกวันที่ -->
                <header class="er-mast" id="er-summary-card">
                    <div class="er-mast-top">
                        <div class="er-mast-heading">
                            <div class="er-mast-title-row"><h1 class="er-mast-title" id="er-day-title">ผู้มารับบริการ ER</h1><span class="opd-live" id="er-live-badge" title="ข้อมูลวันนี้ รีเฟรชทุก 60 วินาที" hidden><span class="opd-live-dot" aria-hidden="true"></span>Live</span><button type="button" class="er-info-btn is-on-mast" data-info="mast" aria-label="ที่มาและนิยามของข้อมูล: ผู้มารับบริการ ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></div>
                            <p class="er-mast-sub" id="er-compare">—</p>
                        </div>

                        <!-- แท็บรายวันไม่มีช่องภาพรวม จึงแสดงยอดของวันบนแถบหัว -->
                        <div class="erw-total er-day-total" data-v="patients" data-drill="all">
                            <span>ผู้มารับบริการ</span>
                            <b id="er-total-mast">—</b>
                            <small>ครั้ง</small>
                        </div>

                        <div class="oq-controls opd-day-filter er-mast-controls">
                            <div class="oq-seg" role="group" aria-label="เลือกวันด่วน">
                                <button type="button" data-er-day="0" aria-pressed="true">วันนี้</button>
                                <button type="button" data-er-day="1" aria-pressed="false">เมื่อวาน</button>
                            </div>
                            <div class="oq-range">
                                <i class="fa-solid fa-calendar-day" aria-hidden="true"></i>
                                <label class="oq-date">
                                    <span id="er-date-text">—</span>
                                    <input type="date" id="er-date" aria-label="เลือกวันที่">
                                </label>
                            </div>
                        </div>
                    </div>
                </header>

                <!-- 1 ภาพรวม: ช่องสีทึบ (โทนแดง–ส้ม) · สถานะตอนนี้แสดงเฉพาะเมื่อดูวันนี้ -->
                <section class="er-panel" data-v="overview" aria-labelledby="er-sec1">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true">1</span>
                        <div>
                            <h2 class="er-h2" id="er-sec1">ภาพรวม ER <button type="button" class="er-info-btn" data-info="sec1" aria-label="ที่มาและนิยามของข้อมูล: ภาพรวม ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <p class="er-sec-sub">ยอดของวันที่เลือก <span id="er-now-at"></span></p>
                        </div>
                    </header>
                    <div class="er-kpis">
                        <div class="er-kpi er-k1" data-drill="all">
                            <span class="er-kpi-label"><i class="fa-solid fa-hospital-user" aria-hidden="true"></i>ผู้มารับบริการ</span>
                            <b class="er-kpi-num" id="er-total">—</b>
                            <span class="er-kpi-sub">ครั้ง จาก <b id="er-people">—</b> คน</span>
                        </div>
                        <div class="er-kpi er-k2" data-drill="ems" title="ทุกหน่วยที่นำส่ง ทั้ง FR (อาสา / กู้ภัย), BLS และ ALS">
                            <span class="er-kpi-label"><i class="fa-solid fa-truck-medical" aria-hidden="true"></i>หน่วยกู้ชีพนำส่ง</span>
                            <b class="er-kpi-num" id="er-ems">—</b>
                            <span class="er-kpi-sub">FR <b id="er-ems-fr">—</b>, BLS <b id="er-ems-bls">—</b>, ALS <b id="er-ems-als">—</b></span>
                        </div>
                        <div class="er-now" id="er-now" hidden>
                            <div class="er-kpi er-k3" data-drill="now_in">
                                <span class="er-kpi-label"><i class="fa-solid fa-bed-pulse" aria-hidden="true"></i>อยู่ใน ER ตอนนี้</span>
                                <b class="er-kpi-num" id="er-now-in">—</b>
                                <span class="er-kpi-sub">ราย</span>
                            </div>
                            <div class="er-kpi er-k4" data-drill="now_l12">
                                <span class="er-kpi-label"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i>ระดับ 1–2 ตอนนี้</span>
                                <b class="er-kpi-num" id="er-now-l12">—</b>
                                <span class="er-kpi-sub">ราย</span>
                            </div>
                            <div class="er-kpi er-k5" data-drill="now_wait" title="แพทย์ยังไม่กดเริ่มตรวจ และยังไม่สั่ง Lab / X-ray / ยา">
                                <span class="er-kpi-label"><i class="fa-solid fa-user-doctor" aria-hidden="true"></i>ยังไม่พบแพทย์</span>
                                <b class="er-kpi-num" id="er-now-wait">—</b>
                                <span class="er-kpi-sub">ราย</span>
                            </div>
                            <div class="er-kpi er-k6" data-drill="now_over" title="เข้า ER มาแล้วเกิน 120 นาที (เกณฑ์ สป.)">
                                <span class="er-kpi-label"><i class="fa-solid fa-hourglass-end" aria-hidden="true"></i>อยู่เกิน 2 ชม.</span>
                                <b class="er-kpi-num" id="er-now-over">—</b>
                                <span class="er-kpi-sub">ราย</span>
                            </div>
                            <div class="er-kpi er-k7" data-drill="now_in" title="เวลาตั้งแต่เข้า ER ถึงตอนนี้ ของคนที่อยู่นานที่สุด และค่ากลาง (Median) ของทุกคนที่อยู่ตอนนี้">
                                <span class="er-kpi-label"><i class="fa-solid fa-clock" aria-hidden="true"></i>อยู่นานสุด</span>
                                <b class="er-kpi-num" id="er-now-long">—</b>
                                <span class="er-kpi-sub">ชม.:นาที, Median <b id="er-now-med">—</b></span>
                            </div>
                        </div>
                    </div>
                    <!-- ผู้ที่อยู่ใน ER ตอนนี้อยู่ขั้นไหน: รวมกันเท่าช่อง "อยู่ใน ER ตอนนี้" (ER_NOW_STEP ใน config/er.php · er_summary.js สร้าง) -->
                    <div class="er-steps" id="er-steps" hidden>
                        <h3 class="er-h3">ผู้ป่วยใน ER ตอนนี้ อยู่ขั้นไหน</h3>
                        <div class="er-mix-bar" id="er-steps-bar" aria-hidden="true"></div>
                        <div class="er-steps-list" id="er-steps-list"></div>
                    </div>
                </section>

                <!-- 2–3 เวลาให้บริการ: Door-to-Doctor (config/er.php) + ระยะเวลาอยู่ใน ER · แสดง Median แถวละบรรทัด (er_summary.js fitRow) -->
                <div class="er-split er-fit" data-v="overview">
                    <section class="er-panel" aria-labelledby="er-d2d-title">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">2</span>
                            <div>
                                <h2 class="er-h2" id="er-d2d-title">Door-to-Doctor <button type="button" class="er-info-btn" data-info="d2d" aria-label="ที่มาและนิยามของข้อมูล: Door-to-Doctor" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                                <p class="er-sec-sub">เข้า ER ถึงเหตุการณ์แรก: แพทย์กดเริ่มตรวจ / สั่ง Lab / X-ray / ยา</p>
                            </div>
                        </header>
                        <div class="er-rows-head" aria-hidden="true"><span>ระดับ</span><span>เป้า</span><span>Median</span><span><i class="er-seg-key is-pass"></i>ทันเป้า <i class="er-seg-key is-fail"></i>ไม่ทัน</span></div>
                        <div class="er-rows" id="er-d2d-grid" aria-live="polite"></div>
                        <p class="er-note" id="er-d2d-note">กำลังโหลดข้อมูล…</p>
                    </section>

                    <section class="er-panel" aria-labelledby="er-los-title">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">3</span>
                            <div>
                                <h2 class="er-h2" id="er-los-title">Length of Stay <button type="button" class="er-info-btn" data-info="los" aria-label="ที่มาและนิยามของข้อมูล: Length of Stay" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                                <p class="er-sec-sub">ทุกแถวเริ่มนับจากเวลาเข้า ER</p>
                            </div>
                        </header>
                        <div class="er-rows-head" aria-hidden="true"><span>นับถึง</span><span>เกณฑ์</span><span>Median</span><span><i class="er-seg-key is-pass"></i>ผ่าน <i class="er-seg-key is-fail"></i>ไม่ผ่าน</span></div>
                        <div class="er-rows" id="er-los-grid"></div>
                        <p class="er-note" id="er-los-note">กำลังโหลดข้อมูล…</p>
                    </section>
                </div>

                <!-- แท็บรายวัน: ผู้ป่วยของวันที่เลือก แต่ละหมวดเป็นการ์ดของตัวเอง แต่ละแถวคลิกดูรายชื่อ -->
                <div class="er-cols" data-v="patients">

                    <section class="er-panel er-col" aria-labelledby="er-sec4">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">1</span>
                            <div><h2 class="er-h2" id="er-sec4">ระดับความเร่งด่วน <button type="button" class="er-info-btn" data-info="sec4" aria-label="ที่มาและนิยามของข้อมูล: ระดับความเร่งด่วน" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2><p class="er-sec-sub">Triage และการส่งต่อ</p></div>
                        </header>
                        <div class="er-stat er-stat-lead" data-drill="l12">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></span>ระดับ 1–2 <small>วิกฤต / รุนแรง ต้องพบแพทย์ภายใน 5 นาที</small></span>
                            <span class="er-stat-value"><b id="er-l12">—</b> ครั้ง</span>
                        </div>
                        <div class="er-mix-bar" role="img" id="er-level-bar" aria-label="สัดส่วนระดับความเร่งด่วน">
                            <span id="er-bar-1" class="er-tri er-tri-1"></span>
                            <span id="er-bar-2" class="er-tri er-tri-2"></span>
                            <span id="er-bar-3" class="er-tri er-tri-3"></span>
                            <span id="er-bar-4" class="er-tri er-tri-4"></span>
                            <span id="er-bar-5" class="er-tri er-tri-5"></span>
                            <span id="er-bar-6" class="er-tri er-tri-6"></span>
                            <span id="er-bar-0" class="er-tri er-tri-0"></span>
                        </div>
                        <div class="er-mix-legend">
                            <span><i class="er-dot er-tri er-tri-1" aria-hidden="true"></i>ระดับ 1 <b id="er-l1">–</b></span>
                            <span><i class="er-dot er-tri er-tri-2" aria-hidden="true"></i>ระดับ 2 <b id="er-l2">–</b></span>
                            <span><i class="er-dot er-tri er-tri-3" aria-hidden="true"></i>ระดับ 3 <b id="er-l3">–</b></span>
                            <span><i class="er-dot er-tri er-tri-4" aria-hidden="true"></i>ระดับ 4 <b id="er-l4">–</b></span>
                            <span><i class="er-dot er-tri er-tri-5" aria-hidden="true"></i>ระดับ 5 <b id="er-l5">–</b></span>
                            <span id="er-lg-6"><i class="er-dot er-tri er-tri-6" aria-hidden="true"></i>Black <b id="er-l6">–</b></span>
                            <span id="er-lg-0"><i class="er-dot er-tri er-tri-0" aria-hidden="true"></i>ไม่ระบุ <b id="er-l0">–</b></span>
                        </div>

                        <!-- Refer in = วิธีมา 04 หรือมีใบ referin · Refer รวม = in หรือ out (config/er.php) -->
                        <h3 class="er-h3 er-h3-gap">การส่งต่อ (Refer)</h3>
                        <div class="er-stat" data-drill="refer_in" title="รับส่งต่อจากสถานพยาบาลอื่น">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-arrow-right-to-bracket"></i></span>Refer in</span>
                            <span class="er-stat-value"><b id="er-refer-in">—</b> ราย</span>
                        </div>
                        <div class="er-stat" data-drill="refer_all" title="รับเข้า + ส่งออก · มีทั้งสองอย่างนับครั้งเดียว">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-right-left"></i></span>Refer รวม</span>
                            <span class="er-stat-value"><b id="er-refer">—</b> ราย</span>
                        </div>
                    </section>

                    <section class="er-panel er-col" aria-labelledby="er-sec5">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">2</span>
                            <div><h2 class="er-h2" id="er-sec5">ประเภทผู้ป่วย <button type="button" class="er-info-btn" data-info="sec5" aria-label="ที่มาและนิยามของข้อมูล: ประเภทผู้ป่วย" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2><p class="er-sec-sub">ตามประเภทที่ ER ลงทะเบียน</p></div>
                        </header>
                        <div class="er-stat" data-drill="pt_emergency">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-heart-pulse"></i></span>ฉุกเฉิน</span>
                            <span class="er-stat-value"><b id="er-pt-emergency">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="pt_accident">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-car-burst"></i></span>อุบัติเหตุ</span>
                            <span class="er-stat-value"><b id="er-pt-accident">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="pt_general">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-stethoscope"></i></span>ตรวจโรคทั่วไป</span>
                            <span class="er-stat-value"><b id="er-pt-general">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="pt_service" title="ทำแผล ฉีดยา ใบรับรองแพทย์ (เฉพาะที่ลงทะเบียน ER)">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-syringe"></i></span>รับบริการอื่น</span>
                            <span class="er-stat-value"><b id="er-pt-service">—</b> ครั้ง</span>
                        </div>

                        <!-- ยอดเดียวกับการ์ดหน้าแรก (config/services.php) ไม่รวมในยอด ER -->
                        <h3 class="er-h3 er-h3-gap">ห้องทำแผล (078, 047)</h3>
                        <div class="er-stat" data-drill="wound" title="ทุกคนที่ผ่านห้องทำแผล ส่วนใหญ่ไม่ได้ลงทะเบียน ER">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-bandage"></i></span>ทั้งหมด <small>ไม่รวมในยอด ER</small></span>
                            <span class="er-stat-value"><b id="er-wound">—</b> ครั้ง</span>
                        </div>
                    </section>

                    <section class="er-panel er-col" aria-labelledby="er-sec6">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">3</span>
                            <div><h2 class="er-h2" id="er-sec6">แยกตามเวร <button type="button" class="er-info-btn" data-info="sec6" aria-label="ที่มาและนิยามของข้อมูล: แยกตามเวร" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2><p class="er-sec-sub">ตามเวลาเข้า ER</p></div>
                        </header>
                        <div class="er-stat" data-drill="shift_night">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-moon"></i></span>เวรดึก <small>00:00 – 07:59 น.</small></span>
                            <span class="er-stat-value"><b id="er-shift-night">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="shift_morning">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-sun"></i></span>เวรเช้า <small>08:00 – 15:59 น.</small></span>
                            <span class="er-stat-value"><b id="er-shift-morning">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="shift_evening">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-cloud-sun"></i></span>เวรบ่าย <small>16:00 – 23:59 น.</small></span>
                            <span class="er-stat-value"><b id="er-shift-evening">—</b> ครั้ง</span>
                        </div>
                    </section>

                    <!-- 2 ช่องตามหน้าจอ "การจำหน่าย" ของ HOSxP (หน้างาน ER ขอ 24 ธ.ค. 2569) แต่ละช่องรวมได้ยอดทั้งหมด
                         ซ้าย: ผลการรักษาที่ ER + เติม Admit/Refer จาก ipt / referout (config/er.php) · ขวา: er_leave_status ตามที่ลงจริง (er_summary.js สร้างแถว) -->
                    <section class="er-panel er-col er-col-dch" aria-labelledby="er-sec7">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">4</span>
                            <div><h2 class="er-h2" id="er-sec7">การจำหน่าย <button type="button" class="er-info-btn" data-info="sec7" aria-label="ที่มาและนิยามของข้อมูล: การจำหน่าย" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2><p class="er-sec-sub">ตามที่ลงใน HOSxP แต่ละช่องรวมได้ยอดทั้งหมด</p></div>
                        </header>
                        <div class="er-dch">
                        <div>
                        <h3 class="er-h3">ผลการรักษาที่ ER</h3>
                        <div class="er-stat" data-drill="home">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-house"></i></span>กลับบ้าน</span>
                            <span class="er-stat-value"><b id="er-home">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="admit">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-bed-pulse"></i></span>Admit</span>
                            <span class="er-stat-value"><b id="er-admit">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="refer" title="ส่งต่อไปสถานพยาบาลอื่น">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-truck-medical"></i></span>Refer out</span>
                            <span class="er-stat-value"><b id="er-refer-out">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="gone" title="รวมปฏิเสธการรักษา">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-person-walking-arrow-right"></i></span>ไม่รอตรวจ / หนีกลับ</span>
                            <span class="er-stat-value"><b id="er-gone">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="no_dch" title="ยังอยู่ใน ER หรือยังไม่บันทึกผล">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-user-clock"></i></span>ยังไม่ลงผล</span>
                            <span class="er-stat-value"><b id="er-no-dch">—</b> ครั้ง</span>
                        </div>
                        <div class="er-stat" data-drill="other_dch" title="สังเกตอาการ / เสียชีวิต">
                            <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-ellipsis"></i></span>อื่น ๆ</span>
                            <span class="er-stat-value"><b id="er-other-dch">—</b> ครั้ง</span>
                        </div>
                        </div>
                        <div>
                        <h3 class="er-h3">สถานะผู้ป่วยออกจากห้อง ER</h3>
                        <div id="er-leave-list"></div>
                        </div>
                        </div>
                    </section>

                </div>
            </div>

            <!-- แท็บการส่งต่อ และ สถิติ: ใช้ตัวกรองช่วงเวลาชุดเดียวกัน (assets/js/period_filter.js เติมปุ่มและช่องวันที่) -->
            <section class="er-panel er-stats" data-v="refer stats" aria-label="ข้อมูลตามช่วงเวลา">
                <div class="er-stats-head">
                    <header class="er-sec-head">
                        <div>
                            <h2 class="er-h2" id="er-refer-title" data-v="refer">การส่งต่อผู้ป่วย (Refer) <button type="button" class="er-info-btn" data-info="refer" aria-label="ที่มาและนิยามของข้อมูล: การส่งต่อผู้ป่วย" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <h2 class="er-h2" id="er-stats-title" data-v="stats">สถิติงานอุบัติเหตุและฉุกเฉิน <button type="button" class="er-info-btn" data-info="stats" aria-label="ที่มาและนิยามของข้อมูล: สถิติงานอุบัติเหตุและฉุกเฉิน" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <div id="budget-date-text" class="er-sec-sub"></div>
                        </div>
                    </header>

                    <div id="period-filter" class="bbh-period">
                        <div class="budget-select-wrapper">
                            <select id="budget-year" class="form-control budget-select" aria-label="ปีงบประมาณ">
                                <?php
                                $currentYear = date('Y') + 543 + (date('n') >= 10 ? 1 : 0);
                                for ($y = $currentYear; $y >= 2565; $y--) {
                                    echo "<option value='$y'>ปีงบประมาณ $y</option>";
                                }
                                ?>
                            </select>
                            <i class="fas fa-chevron-down budget-select-icon" aria-hidden="true"></i>
                        </div>
                    </div>
                </div>

                <!-- แท็บสถิติ: แนวโน้มเต็มความกว้าง → 3 กราฟสัดส่วน → 10 อันดับโรค · แท็บการส่งต่อ: 3 กล่อง · คลิกแท่ง/แถว = รายชื่อ (ER_detail.js erPeriodList) -->
                <p class="er-sec-sub er-refer-hint"><i class="fa-solid fa-hand-pointer" aria-hidden="true"></i> <span data-v="stats">คลิกแท่งกราฟหรือแถวในตาราง</span><span data-v="refer">คลิกหัวกล่องหรือแถว</span> เพื่อดูรายชื่อผู้ป่วย</p>
                <div class="er-charts" data-v="stats">
                    <figure class="er-chart er-chart-wide">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-chart-column"></i></span>จำนวนผู้รับบริการ ER (แยกผู้ป่วยอุบัติเหตุ) <button type="button" class="er-info-btn" data-info="trend" aria-label="ที่มาและนิยามของข้อมูล: จำนวนผู้รับบริการ ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div id="er-chart" style="height: 360px;"></div>
                    </figure>
                    <figure class="er-chart er-chart-third">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></span>ระดับความเร่งด่วน (Triage) <button type="button" class="er-info-btn" data-info="triage" aria-label="ที่มาและนิยามของข้อมูล: ระดับความเร่งด่วน" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div id="er-triage-chart" style="height: 360px;"></div>
                    </figure>
                    <figure class="er-chart er-chart-third">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-chart-bar"></i></span>ประเภทผู้ป่วย <button type="button" class="er-info-btn" data-info="type" aria-label="ที่มาและนิยามของข้อมูล: ประเภทผู้ป่วย" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div id="er-pie-chart" style="height: 360px;"></div>
                        <p class="er-note" id="er-wound-note"></p>
                    </figure>
                    <figure class="er-chart er-chart-third">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-clock"></i></span>แยกตามเวร (เวลาเข้า ER) <button type="button" class="er-info-btn" data-info="shift" aria-label="ที่มาและนิยามของข้อมูล: แยกตามเวร" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div id="er-timeslot-chart" style="height: 360px;"></div>
                    </figure>
                </div>

                <!-- การส่งต่อตามช่วงเวลา (api/er_refer.php → loadRefer ใน ER_detail.js) -->
                <!-- 3 กล่อง: ส่งต่อออกจาก ER · Admit แล้วส่งต่อจากหอผู้ป่วย · รับส่งต่อเข้า ER (loadRefer สร้าง) -->
                <div class="er-refer" id="er-refer-panel" data-v="refer" role="group" aria-labelledby="er-refer-title">
                    <p class="er-note"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> กำลังโหลดข้อมูล…</p>
                </div>

                <h3 class="er-h3 er-h3-gap" id="er-top10-title" data-v="stats"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-notes-medical"></i></span>10 อันดับโรค/การวินิจฉัยผู้ป่วย ER <button type="button" class="er-info-btn" data-info="top10" aria-label="ที่มาและนิยามของข้อมูล: 10 อันดับโรค" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h3>
                <div class="table-responsive" data-v="stats">
                    <table class="table er-table table-ipd-top10" aria-labelledby="er-top10-title">
                        <thead>
                            <tr>
                                <th class="text-center" style="width:64px">อันดับ</th>
                                <th class="text-center" style="width:100px">ICD-10</th>
                                <th>ชื่อโรค / การวินิจฉัย</th>
                                <th class="text-center" style="width:90px">รวม</th>
                                <th class="text-center" style="width:80px"><i class="fa-solid fa-mars" aria-hidden="true"></i> ชาย</th>
                                <th class="text-center" style="width:80px"><i class="fa-solid fa-venus" aria-hidden="true"></i> หญิง</th>
                            </tr>
                        </thead>
                        <tbody id="er-top10-tbody">
                            <tr>
                                <td colspan="6" class="text-center er-note py-4">
                                    <i class="fa-solid fa-spinner fa-spin me-2" aria-hidden="true"></i>
                                    กำลังโหลดข้อมูล…
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>
            </div><!-- /#er-tab-main -->

            <!-- =====================================================
                 แท็บ 5 : ระยะเวลารอคอย & คุณภาพบริการ (api/er_wait.php → assets/js/er_wait.js)
                 แกนหลักตามเกณฑ์ สป. 20 + 70 + 30 = 120 นาที · นิยามจุดเวลาของบ้านบึงอยู่ใน comment ของ api/er_wait.php
            ====================================================== -->
            <div class="opd-tab-panel" id="er-tab-wait" role="tabpanel" aria-labelledby="er-tabbtn-wait" hidden>
                <header class="er-mast">
                    <div class="er-mast-top">
                        <div class="er-mast-heading">
                            <div class="er-mast-title-row"><h1 class="er-mast-title" id="erw-title">ระยะเวลารอคอยและคุณภาพบริการ ER</h1><button type="button" class="er-info-btn is-on-mast" data-info="w_mast" aria-label="ที่มาและนิยามของข้อมูล: ระยะเวลารอคอย ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></div>
                            <p class="er-mast-sub">เกณฑ์แกนหลัก สป. · นับทั้งวัน 24 ชั่วโมง · ไม่รวมงานบริการทำแผล/ฉีดยา และ Black</p>
                            <p class="er-mast-sub" id="erw-period">—</p>
                        </div>
                        <div class="erw-total" aria-live="polite" data-drill="all">
                            <span>ผู้ป่วย ER</span>
                            <b id="erw-n">—</b>
                            <small>ราย</small>
                        </div>
                    </div>
                    <div class="oq-controls er-mast-controls erw-controls">
                        <div class="oq-seg" role="group" aria-label="ช่วงวันที่ด่วน">
                            <button type="button" data-erw-days="1" aria-pressed="false">วันนี้</button>
                            <button type="button" data-erw-days="1" data-erw-back="1" aria-pressed="false">เมื่อวาน</button>
                            <button type="button" data-erw-days="7" aria-pressed="false">7 วัน</button>
                            <button type="button" data-erw-days="30" aria-pressed="true">30 วัน</button>
                            <button type="button" data-erw-fy="1" aria-pressed="false">ปีงบนี้</button>
                        </div>
                        <div class="oq-range">
                            <i class="fa-regular fa-calendar" aria-hidden="true"></i>
                            <label class="oq-date"><span id="erw-d1-text">—</span><input type="date" id="erw-d1" aria-label="วันที่เริ่มต้น"></label>
                            <span class="oq-range-sep" aria-hidden="true">ถึง</span>
                            <label class="oq-date"><span id="erw-d2-text">—</span><input type="date" id="erw-d2" aria-label="วันที่สิ้นสุด"></label>
                        </div>
                    </div>
                </header>

                <!-- ตัวกรอง: ระดับ Triage (เลือกได้หลายระดับ ไม่เลือก = ทุกระดับรวมไม่ระบุ) + มี/ไม่มี Lab หรือ X-ray -->
                <section class="er-panel erw-filters" aria-label="ตัวกรอง">
                    <span class="erw-filter-label" id="erw-lvl-label">ระดับความเร่งด่วน (Triage)</span>
                    <div class="erw-chips" role="group" aria-labelledby="erw-lvl-label">
                        <?php foreach (ER_LEVEL_NAME as $lv => $name): ?>
                        <button type="button" class="erw-chip" data-erw-lvl="<?= $lv ?>" aria-pressed="false"><span class="er-lvl-chip er-tri-<?= $lv ?>" aria-hidden="true"><?= $lv ?></span><?= $name ?></button>
                        <?php endforeach; ?>
                    </div>
                    <span class="erw-filter-label" id="erw-lab-label">Lab / X-ray</span>
                    <div class="oq-seg erw-seg" role="group" aria-labelledby="erw-lab-label">
                        <button type="button" data-erw-lab="all" aria-pressed="true">ทั้งหมด</button>
                        <button type="button" data-erw-lab="yes" aria-pressed="false">มี Lab / X-ray</button>
                        <button type="button" data-erw-lab="no" aria-pressed="false">ไม่มี Lab / X-ray</button>
                    </div>
                    <small class="erw-filter-note">ไม่เลือกระดับ = ทุกระดับ (รวมไม่ระบุ triage)</small>
                </section>

                <section class="er-panel" aria-labelledby="erw-axis-title">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true">1</span>
                        <div>
                            <h2 class="er-h2" id="erw-axis-title">แกนหลัก <span class="erw-eq">20 + 70 + 30 = <em>120</em> นาที</span> <button type="button" class="er-info-btn" data-info="w_axis" aria-label="ที่มาและนิยามของข้อมูล: แกนหลัก" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <p class="er-sec-sub">Median ของแต่ละช่วงเทียบเกณฑ์ สป. · ได้ตามเป้า = ร้อยละของรายที่ใช้เวลาไม่เกินเกณฑ์</p>
                        </div>
                    </header>
                    <div class="erw-axis" id="erw-axis" aria-live="polite"></div>
                    <p class="er-note" id="erw-axis-note"></p>
                </section>

                <section class="er-panel" aria-labelledby="erw-sub-title">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true">2</span>
                        <div>
                            <h2 class="er-h2" id="erw-sub-title">จุดที่ผู้ป่วยรอ <button type="button" class="er-info-btn" data-info="w_sub" aria-label="ที่มาและนิยามของข้อมูล: จุดที่ผู้ป่วยรอ" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <p class="er-sec-sub">แยกช่วงย่อยเพื่อหาคอขวด · ฐาน = รายที่มีเวลาครบทั้งสองจุด · คลิกการ์ดดูรายชื่อ (นานสุดก่อน)</p>
                        </div>
                    </header>
                    <div class="erw-subs" id="erw-subs"></div>
                </section>

                <section class="er-panel" aria-labelledby="erw-kpi-title">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true">3</span>
                        <div>
                            <h2 class="er-h2" id="erw-kpi-title">ผู้ป่วย Admit และช่วงเวลาที่คนมาก <button type="button" class="er-info-btn" data-info="w_kpi" aria-label="ที่มาและนิยามของข้อมูล: ผู้ป่วย Admit" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                        </div>
                    </header>
                    <div class="erw-kpis" id="erw-kpis"></div>
                </section>

                <div class="er-split">
                    <section class="er-panel" aria-labelledby="erw-lvl-title">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">4</span>
                            <div>
                                <h2 class="er-h2" id="erw-lvl-title">รอตรวจ ตามระดับความเร่งด่วน <button type="button" class="er-info-btn" data-info="w_lvl" aria-label="ที่มาและนิยามของข้อมูล: รอตรวจตามระดับ" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                                <p class="er-sec-sub">ชี้เมาส์ดู Lab / X-ray และร้อยละ Admit · คลิกแท่งดูรายชื่อ</p>
                            </div>
                        </header>
                        <div id="erw-lvl-chart" class="erw-chart"></div>
                    </section>
                    <section class="er-panel" aria-labelledby="erw-hour-title">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">5</span>
                            <div>
                                <h2 class="er-h2" id="erw-hour-title">ผู้ป่วย ER ตามชั่วโมงที่มาถึง <button type="button" class="er-info-btn" data-info="w_hour" aria-label="ที่มาและนิยามของข้อมูล: ผู้ป่วยตามชั่วโมง" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                                <p class="er-sec-sub">จำนวนราย (แท่ง) และ Median เวลารอตรวจ (เส้น) ตลอด 24 ชั่วโมง · คลิกแท่งดูรายชื่อ</p>
                            </div>
                        </header>
                        <div id="erw-hour-chart" class="erw-chart"></div>
                    </section>
                </div>

                <section class="er-panel" aria-labelledby="erw-trend-title">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true">6</span>
                        <div>
                            <h2 class="er-h2" id="erw-trend-title">แนวโน้มเวลารอก่อนพบแพทย์ <button type="button" class="er-info-btn" data-info="w_trend" aria-label="ที่มาและนิยามของข้อมูล: แนวโน้มเวลารอ" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <p class="er-sec-sub" id="erw-trend-sub">Median เวลาตั้งแต่เข้า ER ถึงแพทย์ตรวจ</p>
                        </div>
                    </header>
                    <div id="erw-trend-chart" class="erw-chart"></div>
                </section>
            </div><!-- /#er-tab-wait -->

        </div>

    </section>

</div>

<!-- HIGHCHART -->
<script src="<?= BASE_URL ?>assets/lib/highcharts/13.1.1/highcharts.js"></script>
<script>window.BBH_CURRENT_FISCAL_YEAR = <?= $currentYear ?>; window.ER_LEVEL_NAME = <?= json_encode(ER_LEVEL_NAME, JSON_UNESCAPED_UNICODE) ?>;</script>
<script src="<?= BASE_URL ?>assets/js/period_filter.js?v=<?= filemtime(__DIR__ . '/../assets/js/period_filter.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/ER_detail.js?v=<?= filemtime(__DIR__ . '/../assets/js/ER_detail.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/er_info.js?v=<?= filemtime(__DIR__ . '/../assets/js/er_info.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/bbh_drill.js?v=<?= filemtime(__DIR__ . '/../assets/js/bbh_drill.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/er_list.js?v=<?= filemtime(__DIR__ . '/../assets/js/er_list.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/er_summary.js?v=<?= filemtime(__DIR__ . '/../assets/js/er_summary.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/er_wait.js?v=<?= filemtime(__DIR__ . '/../assets/js/er_wait.js') ?>"></script>

<?php include '../templates/footer.php'; ?>
