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
                <!-- แท็บแบบหน้า OPD (opd_tabs.css) ลำดับตามที่ผู้ใช้กำหนด 24 ธ.ค. 2569 · ลิงก์ตรงแท็บ: ER_detail.php#refer / #wait
                     (สลับแท็บใน er_wait.js) · การจำหน่ายรายวันและสถิติตามช่วงเวลาอยู่ในแท็บภาพรวม (ผู้ใช้กำหนด 25 ธ.ค. 2569 · ลิงก์ #patients / #stats) · 2 แท็บแรกใช้ #er-tab-main ร่วมกัน ส่วนไหนอยู่แท็บไหนดูที่ data-v -->
                <div class="opd-page-tabs er-tabs" role="tablist" aria-label="มุมมองข้อมูล ER">
                    <button class="opd-page-tab active" type="button" role="tab" id="er-tabbtn-overview" aria-selected="true" aria-controls="er-tab-main" data-er-tab="overview">
                        <i class="fa-solid fa-truck-medical" aria-hidden="true"></i>
                        ภาพรวม ER
                    </button>
                    <button class="opd-page-tab" type="button" role="tab" id="er-tabbtn-refer" aria-selected="false" aria-controls="er-tab-main" data-er-tab="refer">
                        <i class="fa-solid fa-right-left" aria-hidden="true"></i>
                        การส่งต่อ (Refer)
                    </button>
                    <button class="opd-page-tab" type="button" role="tab" id="er-tabbtn-wait" aria-selected="false" aria-controls="er-tab-wait" data-er-tab="wait">
                        <i class="fa-solid fa-stopwatch" aria-hidden="true"></i>
                        ระยะเวลารอคอย &amp; คุณภาพบริการ
                    </button>
                </div>
                <!-- กระดิ่ง: การบันทึกข้อมูลที่ควรตรวจสอบ (ทดลองที่หน้า ER ก่อน ผู้ใช้สั่ง 30 ธ.ค. 2569) · api/er_check.php · er_check.js -->
                <div class="er-check">
                    <button type="button" class="er-check-btn" id="er-check-btn" aria-expanded="false" aria-controls="er-check-panel" aria-label="ข้อมูลที่ควรตรวจสอบ" title="ข้อมูลที่ควรตรวจสอบ (เมื่อวานและวันนี้)">
                        <i class="fa-solid fa-bell" aria-hidden="true"></i><span class="er-check-n" id="er-check-n" aria-hidden="true" hidden></span>
                    </button>
                    <section class="er-check-panel" id="er-check-panel" aria-labelledby="er-check-title" hidden>
                        <header class="er-check-head">
                            <h2 id="er-check-title">ข้อมูลที่ควรตรวจสอบ <button type="button" class="er-info-btn" data-info="check" aria-label="ที่มาและนิยามของข้อมูล: ข้อมูลที่ควรตรวจสอบ" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <button type="button" class="opd-drill-close" id="er-check-close" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
                        </header>
                        <div class="oq-seg" role="group" aria-label="ช่วงเวลาที่ตรวจ">
                            <button type="button" data-check-days="2" aria-pressed="true">เมื่อวาน–วันนี้</button>
                            <button type="button" data-check-days="7" aria-pressed="false">7 วัน</button>
                            <button type="button" data-check-days="30" aria-pressed="false">30 วัน</button>
                        </div>
                        <div class="er-check-body" id="er-check-body" aria-live="polite"></div>
                    </section>
                </div>
            </div>

            <div class="opd-tab-panel active" id="er-tab-main" data-view="overview" role="tabpanel" aria-labelledby="er-tabbtn-overview">
            <!-- สรุปรายวัน (api/er_today_summary.php · er_d2d.php · er_los.php · assets/js/er_summary.js)
                 ทุกตัวเลขที่มี data-drill ต้องอยู่ใน #er-summary (bbhDrill.bind) · หัวข้อมีเลขลำดับ (.er-sec-no) แยกส่วนให้ชัด -->
            <div id="er-summary" data-v="overview">

                <!-- แถบหัวแดง: ชื่อหน้า + เทียบสัปดาห์ก่อน + ตัวเลือกวันที่ -->
                <header class="er-mast" id="er-summary-card">
                    <div class="er-mast-top">
                        <div class="er-mast-heading">
                            <div class="er-mast-title-row"><h1 class="er-mast-title" id="er-day-title">ผู้มารับบริการ ER</h1><button type="button" class="er-info-btn is-on-mast" data-info="mast" aria-label="ที่มาและนิยามของข้อมูล: ผู้มารับบริการ ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></div>
                            <p class="er-mast-sub" id="er-compare">—</p>
                        </div>

                        <!-- ผู้ป่วยที่อยู่ใน ER ตอนนี้ (ผู้ใช้กำหนดให้อยู่บนแถบหัว 28 ธ.ค. 2569) · เวลาของข้อมูลบอกที่ navbar จุดเดียว · แสดงเฉพาะเมื่อดูวันนี้ -->
                        <div class="er-mast-now" id="er-mast-now" data-drill="now_in" hidden>
                            <span class="er-mast-now-label">อยู่ใน ER ตอนนี้</span>
                            <span class="er-mast-now-num"><b id="er-now-in">—</b> ราย <span class="er-mast-now-more">ดูรายชื่อ</span></span>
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
                <section class="er-panel" aria-labelledby="er-sec1">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true">1</span>
                        <div>
                            <h2 class="er-h2" id="er-sec1">ภาพรวม ER <button type="button" class="er-info-btn" data-info="sec1" aria-label="ที่มาและนิยามของข้อมูล: ภาพรวม ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <p class="er-sec-sub">ยอดของวันที่เลือก<span id="er-now-sub" hidden> และสถานะตอนนี้</span></p>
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
                    <!-- ผู้ที่อยู่ใน ER ตอนนี้อยู่ขั้นไหน: รวมกันเท่ายอด "อยู่ใน ER ตอนนี้" บนแถบหัว (ER_NOW_STEP ใน config/er.php · er_summary.js สร้าง) -->
                    <div class="er-steps" id="er-steps" hidden>
                        <h3 class="er-h3">ผู้ป่วยใน ER ตอนนี้ อยู่ขั้นไหน</h3>
                        <div class="er-mix-bar" id="er-steps-bar" aria-hidden="true"></div>
                        <div class="er-steps-list" id="er-steps-list"></div>
                    </div>
                </section>

                <!-- 2–3 เวลาให้บริการ: Door-to-Doctor (config/er.php) + ระยะเวลาอยู่ใน ER · แถวแบบการ์ด "เวลารอ (Median)" หน้า OPD (.opd-wait-row · er_summary.js fitRow) -->
                <div class="er-split er-fit">
                    <section class="er-panel" aria-labelledby="er-d2d-title">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">2</span>
                            <div>
                                <h2 class="er-h2" id="er-d2d-title">Door-to-Doctor <button type="button" class="er-info-btn" data-info="d2d" aria-label="ที่มาและนิยามของข้อมูล: Door-to-Doctor" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                                <p class="er-sec-sub">Median เวลาตั้งแต่เข้า ER จนแพทย์เริ่มตรวจ หรือสั่ง Lab / X-ray / ยา</p>
                            </div>
                        </header>
                        <div class="er-rows" id="er-d2d-grid" aria-live="polite"></div>
                        <p class="er-note" id="er-d2d-note">กำลังโหลดข้อมูล…</p>
                    </section>

                    <section class="er-panel" aria-labelledby="er-los-title">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">3</span>
                            <div>
                                <h2 class="er-h2" id="er-los-title">Length of Stay <button type="button" class="er-info-btn" data-info="los" aria-label="ที่มาและนิยามของข้อมูล: Length of Stay" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                                <p class="er-sec-sub">Median เวลาตั้งแต่เข้า ER จนถึงจุดของแต่ละแถว</p>
                            </div>
                        </header>
                        <div class="er-rows" id="er-los-grid"></div>
                        <p class="er-note" id="er-los-note">กำลังโหลดข้อมูล…</p>
                    </section>
                </div>

                <!-- 4 การจำหน่ายของวันที่เลือก แต่ละแถวคลิกดูรายชื่อ · ระดับ ประเภท เวร ดูที่หัวข้อ 5 ชุดเดียว (ผู้ใช้กำหนด 25 ธ.ค. 2569)
                     ซ้าย/กลาง = 2 ช่องตามหน้าจอ "การจำหน่าย" ของ HOSxP (หน้างาน ER ขอ 24 ธ.ค. 2569) แต่ละช่องรวมได้ยอดทั้งหมด:
                     ผลการรักษาที่ ER + เติม Admit/Refer จาก ipt / referout (config/er.php) · er_leave_status ตามที่ลงจริง (er_summary.js สร้างแถว)
                     ขวา (2 กล่อง) = Refer in (วิธีมา 04 หรือมีใบ referin), Refer รวม = in หรือ out, ห้องทำแผล (ยอดเดียวกับการ์ดหน้าแรก ไม่รวมในยอด ER) -->
                    <section class="er-panel" id="patients" aria-labelledby="er-sec4">
                        <header class="er-sec-head">
                            <span class="er-sec-no" aria-hidden="true">4</span>
                            <div><h2 class="er-h2" id="er-sec4">การจำหน่ายและการส่งต่อ <button type="button" class="er-info-btn" data-info="dch" aria-label="ที่มาและนิยามของข้อมูล: การจำหน่ายและการส่งต่อ" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2><p class="er-sec-sub">ของวันที่เลือก คลิกแถวเพื่อดูรายชื่อผู้ป่วย</p></div>
                        </header>
                        <div class="er-dch">
                        <div class="er-chart er-zone">
                            <h3 class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-clipboard-check"></i></span><span>ผลการรักษาที่ ER<small>ทุกแถวรวมกันได้ยอดทั้งหมด</small></span></h3>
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
                        <div class="er-chart er-zone is-leave">
                            <h3 class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-door-open"></i></span><span>สถานะผู้ป่วยออกจากห้อง ER<small>ทุกแถวรวมกันได้ยอดทั้งหมด</small></span></h3>
                            <div id="er-leave-list"></div>
                        </div>
                        <div class="er-zone-col">
                        <div class="er-chart er-zone is-refer">
                            <h3 class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-right-left"></i></span><span>การส่งต่อ (Refer)<small>นับซ้อนกับผลการรักษาที่ ER</small></span></h3>
                            <div class="er-stat" data-drill="refer_in" title="รับส่งต่อจากสถานพยาบาลอื่น">
                                <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-arrow-right-to-bracket"></i></span>Refer in</span>
                                <span class="er-stat-value"><b id="er-refer-in">—</b> ครั้ง</span>
                            </div>
                            <div class="er-stat" data-drill="refer_all" title="Refer in + Refer out · มีทั้งสองอย่างนับครั้งเดียว">
                                <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-right-left"></i></span>Refer รวม</span>
                                <span class="er-stat-value"><b id="er-refer">—</b> ครั้ง</span>
                            </div>
                        </div>
                        <div class="er-chart er-zone is-wound">
                            <h3 class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-bandage"></i></span><span>ห้องทำแผล (078, 047)<small>ไม่รวมในยอด ER</small></span></h3>
                            <div class="er-stat" data-drill="wound" title="ทุกคนที่ผ่านห้องทำแผล ส่วนใหญ่ไม่ได้ลงทะเบียน ER">
                                <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-bandage"></i></span>ผู้ผ่านห้องทำแผล</span>
                                <span class="er-stat-value"><b id="er-wound">—</b> ครั้ง</span>
                            </div>
                        </div>
                        </div>
                        </div>
                    </section>
            </div>

            <!-- สถิติ (ท้ายแท็บภาพรวม) และแท็บการส่งต่อ: ใช้ตัวกรองช่วงเวลาชุดเดียวกัน ไม่เกี่ยวกับวันที่บนแถบหัวแดง (assets/js/period_filter.js เติมปุ่มและช่องวันที่) -->
            <section class="er-panel er-stats" id="stats" data-v="refer overview" aria-label="ข้อมูลตามช่วงเวลา">
                <div class="er-stats-head">
                    <header class="er-sec-head">
                        <span class="er-sec-no" aria-hidden="true" data-v="overview">5</span>
                        <div>
                            <h2 class="er-h2" id="er-refer-title" data-v="refer">การส่งต่อผู้ป่วย (Refer) <button type="button" class="er-info-btn" data-info="refer" aria-label="ที่มาและนิยามของข้อมูล: การส่งต่อผู้ป่วย" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
                            <h2 class="er-h2" id="er-stats-title" data-v="overview">สถิติตามช่วงเวลา <button type="button" class="er-info-btn" data-info="stats" aria-label="ที่มาและนิยามของข้อมูล: สถิติตามช่วงเวลา" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h2>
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

                <!-- สถิติ: แนวโน้ม + เวร → ระดับ + ประเภท → 10 อันดับโรค · แท็บการส่งต่อ: 3 กล่อง · คลิกแท่ง/แถว = รายชื่อ (ER_detail.js erPeriodList) -->
                <p class="er-sec-sub er-refer-hint" data-v="refer"><i class="fa-solid fa-hand-pointer" aria-hidden="true"></i> คลิกหัวกล่องหรือแถวเพื่อดูรายชื่อผู้ป่วย</p>
                <div class="er-charts er-st" data-v="overview">
                    <figure class="er-chart er-st-trend">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-chart-column"></i></span>จำนวนผู้รับบริการ ER <button type="button" class="er-info-btn" data-info="trend" aria-label="ที่มาและนิยามของข้อมูล: จำนวนผู้รับบริการ ER" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div class="er-trend-sum" id="er-trend-sum"></div>
                        <div id="er-chart" class="er-st-plot"></div>
                    </figure>
                    <figure class="er-chart er-st-shift">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-clock"></i></span>แยกตามเวร <button type="button" class="er-info-btn" data-info="shift" aria-label="ที่มาและนิยามของข้อมูล: แยกตามเวร" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div class="er-donut">
                            <div id="er-timeslot-chart"></div>
                            <p><b id="er-shift-total">—</b><small>ครั้ง</small></p>
                        </div>
                        <div class="er-dist is-plain" id="er-shift-dist"></div>
                    </figure>
                    <figure class="er-chart opd-span-3">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></span>ระดับความเร่งด่วน (Triage) <button type="button" class="er-info-btn" data-info="triage" aria-label="ที่มาและนิยามของข้อมูล: ระดับความเร่งด่วน" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div class="er-dist" id="er-triage-dist"></div>
                        <p class="er-note"><button type="button" class="er-link" id="er-triage-note" title="คลิกเพื่อดูรายชื่อ"></button></p>
                    </figure>
                    <figure class="er-chart opd-span-3">
                        <figcaption class="er-h3"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-hospital-user"></i></span>ประเภทผู้ป่วย <button type="button" class="er-info-btn" data-info="type" aria-label="ที่มาและนิยามของข้อมูล: ประเภทผู้ป่วย" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></figcaption>
                        <div class="er-dist" id="er-type-dist"></div>
                        <p class="er-note" id="er-wound-note"></p>
                    </figure>
                </div>

                <!-- การส่งต่อตามช่วงเวลา (api/er_refer.php → loadRefer ใน ER_detail.js) -->
                <!-- 3 กล่อง: ส่งต่อออกจาก ER · Admit แล้วส่งต่อจากหอผู้ป่วย · รับส่งต่อเข้า ER (loadRefer สร้าง) -->
                <div class="er-refer" id="er-refer-panel" data-v="refer" role="group" aria-labelledby="er-refer-title">
                    <p class="er-note"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> กำลังโหลดข้อมูล…</p>
                </div>

                <h3 class="er-h3 er-h3-gap" id="er-top10-title" data-v="overview"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-trophy"></i></span>10 อันดับโรค/การวินิจฉัยผู้ป่วย ER <button type="button" class="er-info-btn" data-info="top10" aria-label="ที่มาและนิยามของข้อมูล: 10 อันดับโรค" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></h3>
                <div class="table-responsive" data-v="overview">
                    <table class="table er-table table-ipd-top10" id="er-top10" aria-labelledby="er-top10-title">
                        <thead>
                            <tr>
                                <th class="text-center" style="width:64px">อันดับ</th>
                                <th class="text-center d-none d-sm-table-cell" style="width:100px">ICD-10</th>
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
                 แท็บ 3 : ระยะเวลารอคอย & คุณภาพบริการ (api/er_wait.php → assets/js/er_wait.js)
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
<script src="<?= BASE_URL ?>assets/js/er_check.js?v=<?= filemtime(__DIR__ . '/../assets/js/er_check.js') ?>"></script>

<?php include '../templates/footer.php'; ?>
