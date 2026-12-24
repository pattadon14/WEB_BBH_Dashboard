<?php

// แถบบน (templates/navbar.php) แสดงคำทักทาย "ยินดีต้อนรับ, <ชื่อ>" + วันที่ + เวลาอัปเดต แทนป้าย LIVE — จึงไม่ตั้ง $showLiveStatus
$showWelcome = true;

include 'templates/header.php';
include 'templates/navbar.php';
include 'templates/sidebar.php';

// ปุ่ม (i) ข้างหัวข้อ → หน้าต่างที่มาของข้อมูล (เนื้อหา assets/js/home_info.js, หน้าต่าง assets/js/er_info.js)
// Guest ไม่แสดงปุ่ม (i) และปุ่มลิงก์ไปหน้าอื่น (Real-time Monitor / ดูเวลารอ OPD / ดูหน้า ER / ดูหน้า OPD) — ผู้ใช้กำหนด 24 ธ.ค. 2569
$isGuest = !provider_is_logged_in();
function home_info_btn(string $key, string $label): string
{
    if (!provider_is_logged_in()) return '';
    return '<button type="button" class="er-info-btn" data-info="' . $key . '"'
        . ' aria-label="ที่มาและนิยามของข้อมูล: ' . htmlspecialchars($label) . '" title="ที่มาและนิยามของข้อมูล">'
        . '<i class="fa-solid fa-circle-info" aria-hidden="true"></i></button>';
}

// การ์ดบริการอื่น ๆ: key = key ของ api/service_summary_today.php (<key>_total) = id ตัวเลขที่ service_detail.js ใช้เปิดรายละเอียด
// [key, ชื่อ, ไอคอน, หน่วย (ตามนิยามใน config/services.php)]
$services = [
    ['scope', 'ห้องส่องกล้อง', 'bi-endoscopy', 'คน'],
    ['or', 'ห้องผ่าตัด', 'bi-surgical-scalpel', 'เคส'],
    ['pt', 'กายภาพบำบัด', 'bi-physical-therapist', 'ราย'],
    ['thai', 'แพทย์แผนไทย', 'bi-thai-herbal-compress-ball', 'ราย'],
    ['dent', 'ทันตกรรม', 'bi-tooth', 'ราย'],
    ['hemo', 'ไตเทียม', 'bi-kidneys', 'ราย'],
    ['wound', 'ห้องทำแผล-ฉีดยา', 'bi-bandage', 'ราย'],
    ['us', 'อัลตราซาวน์', 'bi-ultrasound-scan', 'ราย'],
    ['observe', 'Observe ER', 'bi-examination-couch', 'คน'],
    ['xray', 'X-Ray', 'bi-x-ray-film', 'ราย'],
    ['lr', 'LR', 'bi-pregnant-person', 'คน'],
    ['lab', 'Lab', 'bi-test-tube', 'ราย'],
    ['ct', 'CT Scan', 'bi-ct-scanner', 'ราย'],
    ['cashier', 'ห้องเก็บเงิน', 'bi-checkout-counter', 'ราย'],
    ['rights', 'ศูนย์พิทักษ์สิทธิ์', 'bi-balance-scale', 'ราย'],
];

?>

<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/index.css?v=<?= filemtime(__DIR__ . '/assets/css/index.css') ?>">
<!-- หน้าต่างรายละเอียดขั้นเวลารอ (opd_step.js) ใช้หน้าตาเดียวกับหน้า OPD -->
<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/opd_quality.css?v=<?= filemtime(__DIR__ . '/assets/css/opd_quality.css') ?>">
<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/home.css?v=<?= filemtime(__DIR__ . '/assets/css/home.css') ?>">

<div class="content-wrapper home-dash">

    <section class="content">

        <!-- ธีมกระจกเขียว: assets/css/home.css (ครอบด้วย #hx) -->
        <div id="hx" class="v2">
            <div class="hx-orbs" aria-hidden="true"><i></i><i></i><i></i></div>

            <div class="hx-wrap">

                <!-- ============ 3 สถานี: ยอดวันนี้ (dashboard.js loadCard) + คุณภาพบริการ (home_quality.js) ============
                     ใช้ API ชุดเดียวกับหน้ารายละเอียด ตัวเลขจึงตรงกัน: OPD = api/opd_service_kpi.php (แท็บเวลารอ),
                     ER = api/er_los.php (สถานะตอนนี้) + er_d2d.php + er_today_summary.php
                     data-drill = คลิกแล้วเปิดหน้าต่างรายละเอียด (assets/js/home_drill.js) · data-open = ดูได้โดยไม่ต้อง login -->
                <div class="glass v2-band is-opd">
                    <!-- นิยามเดียวกับหน้า OPD หัวข้อ 7 (api/opd.php: ทุกแผนก OPD นับครั้ง) -->
                    <div class="hx-kpi">
                        <div class="hx-lbl"><i class="bi bi-stethoscope" aria-hidden="true"></i>ผู้ป่วยนอก (OPD) วันนี้ <?= home_info_btn('opd', 'ผู้ป่วยนอกวันนี้') ?></div>
                        <div class="hx-big" data-drill="opd"><span id="opd-total">–</span><small>ครั้ง</small></div>
                        <!-- วันทำการเดียวกันของสัปดาห์ก่อน ถึงเวลาเดียวกัน (prev_week ของ API การ์ด) -->
                        <span class="kpi-trend" id="opd-trend"></span>
                        <span class="hx-sub" id="opd-month"></span>
                        <div class="hx-links">
                            <a href="pages/opd_detail.php" class="hx-go">รายละเอียด <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                            <?php if (!$isGuest): ?><a href="pages/opd_monitor.php" class="hx-go is-solid" aria-label="เปิด OPD Real-time Monitor"><i class="bi bi-live-broadcast" aria-hidden="true"></i> Real-time Monitor</a><?php endif; ?>
                        </div>
                    </div>

                    <section class="q-panel q-opd" aria-labelledby="q-opd-title">
                        <header class="q-head">
                            <div class="q-title">
                                <i class="bi bi-stopwatch" aria-hidden="true"></i>
                                <div>
                                    <h6 id="q-opd-title">เวลารอ OPD วันนี้ <?= home_info_btn('q_opd', 'เวลารอ OPD') ?></h6>
                                    <p>Median นาทีต่อราย · ผ่านเกณฑ์เมื่อผู้ป่วยทันเป้า ≥ 80%</p>
                                </div>
                            </div>
                            <?php if (!$isGuest): ?><a class="q-go" href="pages/opd_detail.php#quality">ดูเวลารอ OPD <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a><?php endif; ?>
                        </header>
                        <div class="q-grid" id="q-opd" aria-live="polite"><p class="q-msg">กำลังโหลด…</p></div>
                    </section>
                </div>

                <div class="glass v2-band is-er">
                    <!-- นิยามเดียวกับ "ผู้มารับบริการ ER" หน้า ER (api/er.php: er_regist ทุกประเภท นับครั้ง) -->
                    <div class="hx-kpi">
                        <div class="hx-lbl"><i class="bi bi-ambulance" aria-hidden="true"></i>ผู้มารับบริการ ER วันนี้ <?= home_info_btn('er', 'ผู้มารับบริการ ER วันนี้') ?></div>
                        <div class="hx-big" data-drill="er"><span id="er-total">–</span><small>ครั้ง</small></div>
                        <span class="kpi-trend" id="er-trend"></span>
                        <span class="hx-sub" id="er-month"></span>
                        <div class="hx-links">
                            <a href="pages/ER_detail.php" class="hx-go">รายละเอียด <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                        </div>
                    </div>

                    <section class="q-panel q-er" aria-labelledby="q-er-title">
                        <header class="q-head">
                            <div class="q-title">
                                <i class="bi bi-ambulance" aria-hidden="true"></i>
                                <div>
                                    <h6 id="q-er-title">ER ตอนนี้ <?= home_info_btn('q_er', 'ER ตอนนี้') ?></h6>
                                    <p id="q-er-at">สถานะผู้ป่วยในห้องฉุกเฉิน</p>
                                </div>
                            </div>
                            <?php if (!$isGuest): ?><a class="q-go" href="pages/ER_detail.php">ดูหน้า ER <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a><?php endif; ?>
                        </header>
                        <div class="q-grid" id="q-er" aria-live="polite"><p class="q-msg">กำลังโหลด…</p></div>
                    </section>
                </div>

                <div class="glass v2-band is-ipd">
                    <!-- นิยามเดียวกับช่อง "รับใหม่" หน้า IPD (api/ipd.php: ipt.regdate ทุกหอ นับ AN) -->
                    <div class="hx-kpi">
                        <div class="hx-lbl"><i class="bi bi-hospital-bed" aria-hidden="true"></i>ผู้ป่วยในรับใหม่ (Admit) วันนี้ <?= home_info_btn('ipd', 'ผู้ป่วยในรับใหม่วันนี้') ?></div>
                        <div class="hx-big" data-drill="admit"><span id="ipd-total">–</span><small>ราย</small></div>
                        <span class="kpi-trend" id="ipd-trend"></span>
                        <span class="hx-sub" id="ipd-month"></span>
                        <div class="hx-links">
                            <a href="pages/ipd_detail.php" class="hx-go">รายละเอียด <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                        </div>
                    </div>

                    <!-- เตียงรายหอ (api/index_ward_bed.php) ระดับน้ำในถัง = อัตราครองเตียง -->
                    <section class="hx-sec" aria-labelledby="hx-ward-title">
                        <div class="hx-sec-h">
                            <div>
                                <h2 id="hx-ward-title"><i class="bi bi-hospital" aria-hidden="true"></i>สถานะเตียงรายหอผู้ป่วย <?= home_info_btn('wards', 'สถานะเตียงรายหอผู้ป่วย') ?></h2>
                            </div>
                            <div class="hx-count" id="ward-sum"></div>
                        </div>
                        <div class="hx-wards" id="ward-container" aria-live="polite"></div>
                    </section>

                    <!-- api/bed_summary.php (ไม่นับ Home Ward) -->
                    <section class="hx-sec" aria-labelledby="hx-bed-title">
                        <div class="hx-sec-h">
                            <div>
                                <h2 id="hx-bed-title">เตียงผู้ป่วยใน <?= home_info_btn('beds', 'สถิติผู้ป่วยในวันนี้') ?></h2>
                                <p>อัตราครองเตียงทั้ง รพ. ตอนนี้</p>
                            </div>
                            <span class="chip" id="hx-bed-chip"></span>
                        </div>
                        <div class="hx-ring" id="hx-ring">
                            <div data-drill="current" aria-label="ผู้ป่วยในตอนนี้ ดูรายชื่อ"><svg viewBox="0 0 136 136" id="hx-ring-svg" aria-hidden="true"></svg></div>
                            <div class="hx-kv">
                                <div data-drill="beds" data-open><span id="wblank-label">เตียงว่าง</span><b id="wblank">–</b></div>
                                <div data-drill="admit"><span>รับใหม่วันนี้</span><b id="admittoday">–</b></div>
                                <div data-drill="dch"><span>จำหน่ายวันนี้</span><b id="dchtoday">–</b></div>
                            </div>
                        </div>
                        <div class="hx-rights" aria-label="ผู้ป่วยในตอนนี้แยกตามสิทธิ์">
                            <div class="hx-mini" data-drill="right" data-key="uc"><span>สิทธิ์ UC</span><b id="uc">–</b></div>
                            <div class="hx-mini" data-drill="right" data-key="mo"><span>ชำระ/เบิกได้</span><b id="mo">–</b></div>
                            <div class="hx-mini" data-drill="right" data-key="ot"><span>สิทธิ์อื่น ๆ</span><b id="ot">–</b></div>
                        </div>
                    </section>
                </div>

                <!-- ============ บริการอื่น ๆ วันนี้ (api/service_summary_today.php · คลิก = service_detail.js) ============ -->
                <section class="glass hx-sec" aria-labelledby="hx-svc-title">
                    <div class="hx-sec-h">
                        <div>
                            <h2 id="hx-svc-title"><i class="bi bi-first-aid-kit" aria-hidden="true"></i>บริการอื่น ๆ วันนี้ <?= home_info_btn('services', 'สถิติการใช้บริการอื่นๆ') ?></h2>
                            <p>เรียงจากมากไปน้อย · เทียบวันทำการเดียวกันของสัปดาห์ก่อน ถึงเวลาเดียวกัน</p>
                        </div>
                    </div>
                    <!-- จอ ≥ 768px แสดงครบทุกบริการ · มือถือแสดง 8 อันดับแรก ปุ่มด้านล่างแสดงทั้งหมด (home.css) -->
                    <div class="hx-svc" id="service-container">
                        <?php foreach ($services as [$key, $name, $icon, $unit]): ?>
                            <!-- ชื่อ / ตัวเลข+หน่วย / เทียบวันทำการสัปดาห์ก่อน (svc-cmp เติมใน loadServiceSummary) -->
                            <div class="service-item">
                                <div class="service-name"><i class="bi <?= $icon ?>" aria-hidden="true"></i><span><?= $name ?></span></div>
                                <div class="svc-num"><span class="service-total" id="<?= $key ?>_total">–</span><small><?= $unit ?></small></div>
                                <div class="svc-cmp" id="<?= $key ?>_cmp"></div>
                            </div>
                        <?php endforeach; ?>
                    </div>
                    <button type="button" class="hx-more" id="svc-more" aria-controls="service-container" aria-expanded="false">แสดงทั้งหมด <?= count($services) ?> บริการ</button>
                </section>

                <!-- ============ ความหนาแน่นแต่ละแผนกตามช่วงเวลา (Highcharts ใน dashboard.js) ============ -->
                <section class="glass hx-hm" aria-labelledby="hx-hm-title">
                    <div class="hx-sec-h">
                        <div>
                            <h2 id="hx-hm-title"><i class="bi bi-flame" aria-hidden="true"></i>ภาระงานแต่ละแผนกตามช่วงเวลา วันนี้ <?= home_info_btn('heatmap', 'ภาระงานแต่ละแผนก') ?></h2>
                        </div>
                    </div>
                    <div class="hx-hm-k">
                        <div class="hx-mini" data-drill="heat" data-key="hour" data-open><span>ชั่วโมงที่แออัดสุด</span><b id="hm-peak-hour">–</b></div>
                        <div class="hx-mini" data-drill="heat" data-key="dept" data-open><span>แผนกที่แออัดสุดวันนี้</span><b id="hm-peak-dept">–</b></div>
                        <button type="button" id="hm-toggle" aria-controls="heatmap-chart" hidden></button>
                    </div>
                    <div id="heatmap-chart" style="min-height:400px;"></div>
                </section>

                <!-- ============ กลุ่ม: ภาพรวมและแนวโน้ม ============ -->
                <div class="hx-group"><b>ภาพรวมและแนวโน้ม</b></div>

                <div class="v2-duo">

                <!-- api/service_trend.php?year= (นับ visit ทุกแผนก OPD รายเดือน — นิยามเดียวกับกราฟแนวโน้มหน้า OPD) -->
                <section class="glass hx-sec hx-chart" aria-labelledby="hx-trend-title">
                    <div class="hx-sec-h">
                        <div>
                            <h2 id="hx-trend-title">แนวโน้มผู้ป่วยนอกรายเดือน <?= home_info_btn('trend', 'แนวโน้มผู้ป่วยนอก') ?></h2>
                            <p id="hx-trend-sum">กำลังโหลด…</p>
                        </div>
                        <div class="hx-tools">
                            <!-- ตัวเลือกปีงบ (ตัวเลือกสร้างใน loadTrend) — เทียบกับปีงบก่อนหน้าของปีที่เลือกเสมอ -->
                            <label class="hx-select">
                                <span class="visually-hidden">ปีงบประมาณ</span>
                                <i class="fa-solid fa-calendar" aria-hidden="true"></i>
                                <select id="hx-trend-fy" aria-label="เลือกปีงบประมาณ"></select>
                            </label>
                            <?php if (!$isGuest): ?><a href="pages/opd_detail.php" class="hx-go">ดูหน้า OPD <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a><?php endif; ?>
                        </div>
                    </div>
                    <svg id="hx-trend" data-drill="trend" data-open aria-label="กราฟจำนวนผู้ป่วยนอกรายเดือน ปีงบประมาณที่เลือกเทียบปีก่อน"></svg>
                    <div class="hx-legend" id="hx-trend-legend"></div>
                </section>

                <?php if (!$isGuest): ?>
                <!-- ============ รายรับตามสิทธิ รายเดือน/รายปีงบ เทียบ 2 ช่วง (api/finance_income_pttype.php · ต้อง login) ============ -->
                <section class="glass hx-sec hx-fin" aria-labelledby="hx-fin-title">
                    <div class="hx-sec-h">
                        <div>
                            <h2 id="hx-fin-title"><i class="bi bi-banknote" aria-hidden="true"></i>รายรับตามสิทธิการรักษา <?= home_info_btn('finance', 'รายรับตามสิทธิ') ?></h2>
                            <p id="hx-fin-sub">ยอดเรียกเก็บ ทั้งเดือน</p>
                        </div>
                        <div class="hx-tools fin-tools" id="hx-fin-tools" hidden>
                            <div class="fin-seg" role="group" aria-label="ดูรายเดือนหรือรายปี">
                                <button type="button" data-kind="month" aria-pressed="true">รายเดือน</button>
                                <button type="button" data-kind="year" aria-pressed="false">รายปีงบ</button>
                            </div>
                            <!-- ตัวเลือกช่วง: กดแล้วเลือกปีก่อน (‹ ›) แล้วเลือกเดือนจากตาราง 12 เดือน · รายปีงบ = รายการปีงบ -->
                            <div class="fin-pick" data-slot="a">
                                <button type="button" class="hx-select fin-pick-btn" aria-haspopup="true" aria-expanded="false" aria-label="ช่วงที่ดู">
                                    <i class="fa-solid fa-calendar" aria-hidden="true"></i><b class="fin-pick-lbl"></b><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
                                </button>
                                <div class="fin-pop" hidden></div>
                            </div>
                            <div class="fin-pick" data-slot="b">
                                <button type="button" class="hx-select fin-pick-btn" aria-haspopup="true" aria-expanded="false" aria-label="ช่วงที่ใช้เปรียบเทียบ">
                                    <span>เทียบกับ</span><b class="fin-pick-lbl"></b><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
                                </button>
                                <div class="fin-pop" hidden></div>
                            </div>
                        </div>
                    </div>
                    <div class="fin-body" id="hx-fin" aria-live="polite"><p class="fin-msg">กำลังโหลด…</p></div>
                </section>
                <?php endif; ?>

                </div>

                <?php if (!$isGuest): ?>
                <!-- ============ ผู้มารับบริการตามพื้นที่ตำบล (api/home_area.php · ต้อง login · assets/js/home_area.js) ============ -->
                <section class="glass hx-sec hx-area" id="hx-area" aria-labelledby="hx-area-title"
                    data-geo="assets/geo/banbueng_tambon.geojson?v=<?= filemtime(__DIR__ . '/assets/geo/banbueng_tambon.geojson') ?>">
                    <div class="hx-sec-h">
                        <div>
                            <h2 id="hx-area-title"><i class="fa-solid fa-map-location-dot" aria-hidden="true"></i>ผู้มารับบริการตามพื้นที่ตำบล <?= home_info_btn('area', 'ผู้มารับบริการตามพื้นที่') ?></h2>
                            <p>อ.บ้านบึง และตำบลข้างเคียง</p>
                        </div>
                        <div class="hx-tools" id="hx-area-tools" hidden>
                            <div class="fin-seg" role="group" aria-label="ช่วงเวลา">
                                <button type="button" data-p="30d" aria-pressed="true">30 วัน</button>
                                <button type="button" data-p="month" aria-pressed="false">เดือนนี้</button>
                                <button type="button" data-p="fy" aria-pressed="false">ปีงบนี้</button>
                            </div>
                        </div>
                    </div>
                    <div class="area-body" id="hx-area-body" aria-live="polite">
                        <div class="area-map">
                            <div id="hx-area-map"><p class="fin-msg">กำลังโหลด…</p></div>
                            <div class="area-legend" aria-hidden="true"><span>น้อย</span><i class="a-l1"></i><i class="a-l2"></i><i class="a-l3"></i><i class="a-l4"></i><i class="a-l5"></i><span>มาก</span></div>
                        </div>
                        <div class="area-side">
                            <div class="area-sum" id="hx-area-sum"></div>
                            <h3 class="area-h">10 ตำบลที่มีผู้มารับบริการมากที่สุด <small>(คน)</small></h3>
                            <ol class="area-top" id="hx-area-top"></ol>
                            <!-- กลุ่มอายุ (คน · อายุ ณ วันมาล่าสุด) ทุกพื้นที่ หรือของตำบลที่ชี้บนแผนที่/รายการ -->
                            <div class="area-age">
                                <h3 class="area-h" id="hx-area-age-h">กลุ่มอายุ</h3>
                                <div class="area-age-bars" id="hx-area-age" aria-live="polite"></div>
                            </div>
                        </div>
                    </div>
                    <p class="area-note" id="hx-area-note"></p>
                </section>
                <?php else: ?>
                <!-- Guest: การ์ดรายรับ + แผนที่ตำบล ต้อง login จึงรวมเป็นแถบเดียว (หน้าตา .svc-gate ใน index.css) -->
                <section class="glass svc-gate" aria-labelledby="hx-gate-title">
                    <span class="svc-gate-ico" aria-hidden="true"><i class="fa-solid fa-user-lock"></i></span>
                    <div class="svc-gate-txt">
                        <strong id="hx-gate-title">เข้าสู่ระบบเพื่อดูข้อมูลเพิ่มเติม</strong>
                        <span>รายรับตามสิทธิการรักษา และผู้มารับบริการตามพื้นที่ตำบล</span>
                    </div>
                    <a class="svc-login" href="auth/provider_login.php"><i class="fa-solid fa-id-card" aria-hidden="true"></i> เข้าสู่ระบบด้วย Provider ID <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                </section>
                <?php endif; ?>

            </div>
        </div>

    </section>

    <!-- รายละเอียดเมื่อคลิกบริการในการ์ด "บริการอื่น ๆ วันนี้" (assets/js/service_detail.js · รายชื่อต้อง login) -->
    <dialog class="opd-drill svc-detail" id="svc-detail" aria-labelledby="svc-detail-title">
        <!-- หัวหน้าต่าง: ชื่อบริการ | เลือกวันที่ (service_detail.js โหลดบริการเดิมของวันที่เลือก) | ปิด — จอแคบวันที่ลงบรรทัดใหม่ใต้ชื่อ -->
        <header class="opd-drill-head svc-head">
            <div class="svc-head-title">
                <!-- ปุ่ม (i) อยู่นอก h3 เพราะ service_detail.js เขียนทับ h3 ทุกครั้งที่เปิด · data-info = svc_<key> ตั้งตอนเปิด -->
                <div class="svc-head-row">
                    <h3 id="svc-detail-title">รายละเอียดบริการ</h3>
                    <?= home_info_btn('', 'บริการนี้') ?>
                </div>
                <p id="svc-detail-sub"></p>
            </div>
            <div class="svc-date-bar">
                <div class="svc-seg" role="group" aria-label="เลือกวันด่วน">
                    <button type="button" data-svc-day="0" aria-pressed="true">วันนี้</button>
                    <button type="button" data-svc-day="1" aria-pressed="false">เมื่อวาน</button>
                    <button type="button" data-svc-day="7" aria-pressed="false">สัปดาห์ก่อน</button>
                </div>
                <!-- ช่องวันที่แบบเดียวกับตัวเลือกช่วงเวลา (theme.css .bbh-range/.bbh-date): แสดง พ.ศ. ทับ input date ที่โปร่งใส -->
                <div class="bbh-range">
                    <i class="fa-solid fa-calendar-day" aria-hidden="true"></i>
                    <label class="bbh-date"><span id="svc-detail-date-text"></span><input type="date" id="svc-detail-date" aria-label="เลือกวันที่"></label>
                </div>
            </div>
            <button type="button" class="opd-drill-close" id="svc-detail-close" aria-label="ปิด"><i class="fa-solid fa-xmark"></i></button>
        </header>
        <div class="svc-detail-scroll">
            <div class="svc-detail-summary" id="svc-detail-summary"></div>
            <div class="svc-detail-list" id="svc-detail-list" hidden>
                <h4 class="svc-list-title">รายชื่อผู้รับบริการ</h4>
                <!-- แผงค้นหา + ตัวกรอง + Export รวมกล่องเดียว -->
                <div class="svc-filterbar">
                    <div class="opd-drill-tools">
                        <label class="opd-drill-search">
                            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                            <input type="search" id="svc-detail-q" placeholder="ค้นหา HN / ชื่อ / แผนก / สิทธิ์ / รายการ" aria-label="ค้นหาในรายชื่อ">
                        </label>
                        <span class="opd-drill-count" id="svc-detail-count" aria-live="polite"></span>
                        <button type="button" class="svc-filter-reset" id="svc-detail-reset" hidden><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ล้างตัวกรอง</button>
                        <button type="button" class="opd-drill-export" id="svc-detail-export"><i class="fa-solid fa-file-excel"></i> Export Excel</button>
                    </div>
                    <div class="opd-drill-filters" id="svc-detail-filters"></div>
                </div>
                <div class="opd-drill-body" id="svc-detail-body"></div>
                <nav class="opd-drill-pager" id="svc-detail-pager" aria-label="เปลี่ยนหน้ารายชื่อ"></nav>
            </div>
        </div>
    </dialog>

</div>

<!-- Highcharts เก็บไว้ในเว็บเอง (assets/lib) ไม่โหลดจาก code.highcharts.com: CDN นั้นปฏิเสธคำขอที่ไม่มี Referer และเปลี่ยนเวอร์ชันเองได้ -->
<script src="assets/lib/highcharts/13.1.1/highcharts.js"></script>
<script src="assets/lib/highcharts/13.1.1/modules/heatmap.js"></script>
<script src="assets/js/dashboard.js?v=<?= filemtime(__DIR__ . '/assets/js/dashboard.js') ?>"></script>
<script src="assets/js/service_detail.js?v=<?= filemtime(__DIR__ . '/assets/js/service_detail.js') ?>"></script>
<script src="assets/js/bbh_drill.js?v=<?= filemtime(__DIR__ . '/assets/js/bbh_drill.js') ?>"></script>
<script src="assets/js/er_list.js?v=<?= filemtime(__DIR__ . '/assets/js/er_list.js') ?>"></script>
<script src="assets/js/opd_list.js?v=<?= filemtime(__DIR__ . '/assets/js/opd_list.js') ?>"></script>
<script src="assets/js/opd_step.js?v=<?= filemtime(__DIR__ . '/assets/js/opd_step.js') ?>"></script>
<script src="assets/js/ipd_list.js?v=<?= filemtime(__DIR__ . '/assets/js/ipd_list.js') ?>"></script>
<script src="assets/js/home_drill.js?v=<?= filemtime(__DIR__ . '/assets/js/home_drill.js') ?>"></script>
<script src="assets/js/home_area.js?v=<?= filemtime(__DIR__ . '/assets/js/home_area.js') ?>"></script>
<script src="assets/js/home_quality.js?v=<?= filemtime(__DIR__ . '/assets/js/home_quality.js') ?>"></script>
<script src="assets/js/home_info.js?v=<?= filemtime(__DIR__ . '/assets/js/home_info.js') ?>"></script>
<script src="assets/js/er_info.js?v=<?= filemtime(__DIR__ . '/assets/js/er_info.js') ?>"></script>
<script>
const fmt = n => Number(n).toLocaleString('th-TH');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// แอนิเมชันเข้ามาเฉพาะครั้งแรกที่วาด ไม่เล่นซ้ำทุกครั้งที่ bbhPoll รีเฟรช
const enterOnce = el => { if (!el.dataset.entered) { el.dataset.entered = '1'; el.classList.add('is-enter'); } };

// วันที่ใต้คำทักทายในแถบบน ตามเวลาเครื่องผู้ดู (เรียกซ้ำทุกครั้งที่อัปเดต จึงเปลี่ยนเองเมื่อข้ามวัน)
function setGreeting(now) {
    document.getElementById('hx-today').textContent =
        now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
setGreeting(new Date());

// เรียกหลังโหลดข้อมูลสำเร็จเท่านั้น ถ้า API ล่ม เวลาจะค้างไว้ที่ครั้งล่าสุดที่ได้ข้อมูลจริง
function markUpdated() {
    const now = new Date();
    setGreeting(now);
    document.getElementById('last-updated').textContent =
        'อัปเดต ' + now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
    document.querySelector('.tb-status').classList.add('is-live');
}

/* ---------------- แนวโน้มผู้ป่วยนอกรายเดือน: ปีงบนี้ เทียบปีงบก่อน ---------------- */
// ปีงบประมาณ พ.ศ. (ต.ค.–ก.ย.) แบบเดียวกับ config/period.php
const FY = new Date().getFullYear() + 543 + (new Date().getMonth() >= 9 ? 1 : 0);
let trendData = null;
let trendFy = FY;   // ปีงบที่เลือก
const fySel = document.getElementById('hx-trend-fy');
fySel.innerHTML = [0, 1, 2, 3, 4].map(k => `<option value="${FY - k}">ปีงบ ${FY - k}</option>`).join('');
fySel.addEventListener('change', () => { trendFy = Number(fySel.value); loadTrend(); });

async function loadTrend() {
    const sum = document.getElementById('hx-trend-sum');
    const fy = trendFy;
    try {
        const [cur, prev] = await Promise.all([fy, fy - 1].map(y =>
            fetch('api/service_trend.php?year=' + y).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
        if (fy !== trendFy) return;   // ผู้ใช้เปลี่ยนปีระหว่างโหลด
        const live = fy === FY;       // ปีงบปัจจุบัน: เดือนสุดท้ายยังไม่จบ
        trendData = { fy, live, cur: cur.trend.map(t => t.opd), prev: prev.trend.map(t => t.opd), labels: prev.trend.map(t => t.label.split(' ')[0]) };

        // ปีปัจจุบันเทียบเฉพาะเดือนที่จบแล้ว — เดือนนี้ยังนับไม่ครบ เทียบกับเดือนเต็มของปีก่อนไม่ได้ · ปีที่ผ่านมาเทียบทั้งปี
        const done = live ? trendData.cur.length - 1 : trendData.cur.length;
        const a = trendData.cur.slice(0, done).reduce((s, v) => s + v, 0);
        const b = trendData.prev.slice(0, done).reduce((s, v) => s + v, 0);
        if (done > 0 && b > 0) {
            const pct = Math.round((a - b) * 100 / b);
            const span = !live && done === 12 ? `ทั้งปีงบ ${fy}` : done === 1 ? trendData.labels[0] : trendData.labels[0] + '–' + trendData.labels[done - 1];
            sum.innerHTML = `${span} รวม <b>${fmt(a)}</b> visit, `
                + (pct === 0 ? 'เท่ากับ' : `${pct > 0 ? 'มากกว่า' : 'น้อยกว่า'} <b>${Math.abs(pct)}%</b> จาก`) + `ปีงบ ${fy - 1}`;
        } else {
            sum.textContent = live ? `ปีงบ ${fy} เริ่มเดือนนี้ ยังไม่มีเดือนที่จบแล้วให้เทียบ` : `ไม่มีข้อมูลปีงบ ${fy - 1} ให้เทียบ`;
        }
        document.getElementById('hx-trend-legend').innerHTML =
            `<span><i></i>ปีงบ ${fy}</span><span><i class="is-prev"></i>ปีงบ ${fy - 1}</span>` + (live ? '<span>จุดเส้นประ = ยังไม่จบเดือน</span>' : '');
        drawTrend();
    } catch (e) {
        console.error('loadTrend error:', e);
        if (!trendData) sum.textContent = 'โหลดข้อมูลแนวโน้มไม่สำเร็จ';
    }
}

function drawTrend() {
    if (!trendData) return;
    const svg = document.getElementById('hx-trend');
    const W = Math.max(svg.clientWidth, 300), H = svg.clientHeight || 260;
    const { fy, live, cur, prev, labels } = trendData;
    const L = 52, R = 12, T = 10, B = 30;
    const max = Math.max(...cur, ...prev, 1);
    const step = Math.pow(10, Math.floor(Math.log10(max / 4)));
    const tick = [1, 2, 2.5, 5, 10].map(m => m * step).find(s => max / s <= 5) || step * 10;
    const top = Math.ceil(max / tick) * tick;
    const X = i => L + i * (W - L - R) / 11, Y = v => T + (1 - v / top) * (H - T - B);
    const line = a => a.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('');

    let s = '';
    for (let v = 0; v <= top; v += tick) {
        s += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    }
    // จอแคบ: ชื่อเดือนเว้นเดือน ไม่ให้ทับกัน (ชี้ที่แถบยังเห็นทุกเดือน)
    labels.forEach((m, i) => { if (W >= 520 || i % 2 === 0) s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${m}</text>`; });
    s += `<path class="ln-prev" d="${line(prev)}"/>`;
    if (cur.length) s += `<path class="ln-cur" pathLength="1" style="stroke-dasharray:1" d="${line(cur)}"/>`;
    cur.forEach((v, i) => { s += `<circle class="pt${live && i === cur.length - 1 ? ' is-partial' : ''}" cx="${X(i)}" cy="${Y(v)}" r="4"/>`; });
    // แถบโปร่งรายเดือน: ชี้แล้วเห็นตัวเลขทั้งสองปี
    const bw = (W - L - R) / 11;
    labels.forEach((m, i) => {
        const tip = `${m} ปีงบ ${fy}: ${cur[i] === undefined ? 'ยังไม่ถึง' : fmt(cur[i]) + ' visit' + (live && i === cur.length - 1 ? ' (นับถึงวันนี้)' : '')}\n${m} ปีงบ ${fy - 1}: ${fmt(prev[i] ?? 0)} visit`;
        s += `<rect class="hit" x="${X(i) - bw / 2}" y="${T}" width="${bw}" height="${H - T - B}" rx="8"><title>${tip}</title></rect>`;
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = s;
    enterOnce(svg.parentElement);
}
let trendResize;
window.addEventListener('resize', () => { clearTimeout(trendResize); trendResize = setTimeout(drawTrend, 150); });

loadTrend();
bbhPoll(loadTrend, 5 * 60 * 1000);   // API cache 5 นาที

/* ---------------- เตียงผู้ป่วยใน (api/bed_summary.php) ---------------- */
async function loadBedSummary() {
    try {
        const data = await (await fetch('api/bed_summary.php')).json();
        (window.BBH_HOME ||= {}).bed = data;   // ตัวอย่างการคำนวณในปุ่ม (i) — home_info.js
        const occ = Number(data.occupancy);
        const level = occ >= 100 ? 'hot' : occ >= 80 ? 'warm' : 'ok';   // เกณฑ์เดียวกับการ์ดรายหอ (80% ผู้ใช้กำหนด 18 ธ.ค. 2569)

        const ring = document.getElementById('hx-ring');
        ring.className = 'hx-ring is-' + level;
        document.getElementById('hx-ring-svg').innerHTML =
            `<circle class="rb" cx="68" cy="68" r="56" fill="none" stroke-width="12"/>`
            + `<circle class="rf" cx="68" cy="68" r="56" fill="none" stroke-width="12" pathLength="1" style="stroke-dasharray:${Math.min(occ, 100) / 100} 1"/>`
            + `<text x="68" y="70" text-anchor="middle" font-size="27" font-weight="700">${occ.toLocaleString('th-TH', { maximumFractionDigits: 1 })}%</text>`
            + `<text x="68" y="92" text-anchor="middle" font-size="12" opacity=".7">${fmt(data.wtotal)} / ${fmt(data.bedcount)} เตียง</text>`;
        enterOnce(ring);

        const chip = document.getElementById('hx-bed-chip');
        chip.className = 'chip is-' + level;
        chip.textContent = { hot: 'เกินจำนวนเตียง', warm: 'ใกล้เต็ม', ok: 'ปกติ' }[level];

        // ติดลบ = ผู้ป่วยเกินจำนวนเตียง: แสดงเป็น "เกินเตียง" แทนเลขติดลบ
        const over = data.wblank < 0;
        document.getElementById('wblank-label').textContent = over ? 'เกินเตียง' : 'เตียงว่าง';
        const wb = document.getElementById('wblank');
        wb.textContent = fmt(Math.abs(data.wblank)) + ' เตียง';
        wb.classList.toggle('is-bad', over);

        document.getElementById('admittoday').textContent = fmt(data.admittoday) + ' ราย';
        document.getElementById('dchtoday').textContent = fmt(data.dchtoday) + ' ราย';
        ['uc', 'mo', 'ot'].forEach(k => { document.getElementById(k).textContent = fmt(data[k]) + ' ราย'; });

        markUpdated();
    } catch (e) {
        console.error('loadBedSummary error:', e);
    }
}

loadBedSummary();
bbhPoll(loadBedSummary, 60000);

/* ---------------- การ์ดหอผู้ป่วย (api/index_ward_bed.php) ---------------- */
// ไอคอนตามชื่อ Ward ชุดเดียวกับเมนู IPD ใน templates/sidebar.php (ลำดับสำคัญ: "หลังคลอด" ต้องมาก่อน "คลอด")
const WARD_ICONS = [
    [/พิเศษ/, 'bi-bedroom'],
    [/หลังคลอด|^pp/i, 'bi-public-lactation-room'],
    [/ทารก|snb/i, 'bi-baby'],
    [/เด็ก/, 'bi-child'],
    [/stroke/i, 'bi-brain'],
    [/icu/i, 'bi-ecg-monitor'],
    [/ศัลย/, 'bi-surgical-scalpel'],
    [/หญิง/, 'bi-doctor'],
    [/ชาย/, 'bi-doctor'],
    [/คลอด|^lr/i, 'bi-pregnant-person'],
    [/home/i, 'bi-home']
];

function wardIcon(name) {
    const hit = WARD_ICONS.find(([re]) => re.test(String(name || '').trim()));
    return hit ? hit[1] : 'bi-hospital-bed';
}

async function loadWardBed() {
    try {
        const data = await (await fetch('api/index_ward_bed.php')).json();
        (window.BBH_HOME ||= {}).wards = data;

        // เรียงหอที่แน่นสุดก่อน · Home Ward (23) ผู้ป่วยนอนที่บ้าน ไม่นับรวมยอดเตียงทั้งหมด (api/bed_summary.php) — อยู่ท้ายสุด
        const HOME_WARD = '23';
        data.sort((a, b) => (a.ward === HOME_WARD) - (b.ward === HOME_WARD) || b.occupancy_rate - a.occupancy_rate);

        const box = document.getElementById('ward-container');
        const lv = { hot: 0, warm: 0, ok: 0 };
        box.innerHTML = data.map(w => {
            const rate = parseFloat(w.occupancy_rate) || 0;
            // เกณฑ์เดียวกับวงรวมและหน้า IPD: ≥100 เต็ม/เกิน, ≥80 ใกล้เต็ม, ≥50 ปานกลาง — สีคู่กับข้อความเสมอ
            const level = rate >= 100 ? 'hot' : rate >= 80 ? 'warm' : 'ok';
            const label = rate >= 100 ? 'เต็ม/เกิน' : rate >= 80 ? 'ใกล้เต็ม' : rate >= 50 ? 'ปานกลาง' : 'ว่าง';
            const admit = parseInt(w.admitnow, 10), beds = parseInt(w.bedcount, 10);
            const free = admit >= beds ? (admit > beds ? `เกิน ${fmt(admit - beds)} เตียง` : 'เต็มทุกเตียง') : `ว่าง ${fmt(w.available_bed)} เตียง`;
            if (w.ward !== HOME_WARD) lv[level]++;
            // การ์ดสั้น: ชื่อ / % / แถบ / ผู้ป่วย/เตียง · คำสถานะและเตียงว่าง/เกินอยู่ใน tooltip + aria-label (สีบอกระดับ คู่กับป้ายสรุปด้านบน)
            // ส่วนในวงเล็บของชื่ออยู่ใน span: ถังแคบจึงขึ้นบรรทัดใหม่ก่อนวงเล็บ ไม่ตัดกลางคำ
            return `<a class="ward-card is-${level}" href="pages/ipd_ward_detail.php?ward=${encodeURIComponent(w.ward)}" title="${esc(w.name)} · ${label} · ${free} · คลิกเพื่อดูรายชื่อ" aria-label="${esc(w.name)} ครองเตียง ${rate}% ${label} ${free} ดูรายชื่อผู้ป่วย">
                <div class="wc-hd"><i class="bi ${wardIcon(w.name)}" aria-hidden="true"></i><div class="ward-name">${esc(w.name).replace(/(.)(\(.*)$/, '$1<span>$2</span>')}</div></div>
                <div class="wc-ln"><span class="wc-pc">${rate.toFixed(1)}%</span><span class="wc-ft"><b>${fmt(admit)}</b>/${fmt(beds)}</span></div>
                <div class="hx-tr" aria-hidden="true"><i style="--w:${Math.min(rate, 100) / 100}"></i></div>
            </a>`;
        }).join('');
        // สรุปจำนวนหอตามสถานะ (ไม่นับ Home Ward) — สีคู่ข้อความ
        document.getElementById('ward-sum').innerHTML =
            [['hot', 'เต็ม/เกิน'], ['warm', 'ใกล้เต็ม'], ['ok', 'ยังว่าง']]
                .map(([k, t]) => `<span class="chip is-${k}">${t} ${lv[k]} หอ</span>`).join('');
        enterOnce(box);

        markUpdated();
    } catch (e) {
        console.error('loadWardBed error:', e);
    }
}

loadWardBed();
bbhPoll(loadWardBed, 60000);

/* ---------------- บริการอื่น ๆ วันนี้ (api/service_summary_today.php) ---------------- */
async function loadServiceSummary() {
    try {
        const data = await (await fetch('api/service_summary_today.php')).json();
        (window.BBH_HOME ||= {}).svc = data;
        const box = document.getElementById('service-container');

        // key ของ API (<บริการ>_total) = id ตัวเลขในการ์ด · เรียงมากไปน้อย (stable: เท่ากันคงลำดับเดิม) · 0 = สีเทา
        // บรรทัดเทียบ = วันทำการเดียวกันของสัปดาห์ก่อน ถึงเวลาเดียวกัน (<key>_prev) · มากขึ้น = แดง น้อยลง = เขียว เหมือนการ์ดบน
        const day = data.prev_date ? new Date(data.prev_date + 'T00:00:00').toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
        const rows = [...box.children].map(el => [el, Number(data[el.querySelector('.service-total').id]) || 0]);
        rows.sort((a, b) => b[1] - a[1]).forEach(([el, n]) => {
            const key = el.querySelector('.service-total').id.replace(/_total$/, '');
            const prev = data[key + '_prev'];
            el.querySelector('.service-total').textContent = fmt(n);
            const diff = n - prev;
            el.querySelector('.svc-cmp').innerHTML = prev === undefined ? ''
                : (diff === 0 ? '<span class="kpi-chip">เท่าเดิม</span>'
                    : `<span class="kpi-chip ${diff > 0 ? 'is-up' : 'is-down'}"><i class="fa-solid fa-arrow-${diff > 0 ? 'up' : 'down'}" aria-hidden="true"></i><span class="visually-hidden">${diff > 0 ? 'มากกว่า' : 'น้อยกว่า'}</span>${fmt(Math.abs(diff))}</span>`)
                + `<span class="kpi-prev">${fmt(prev)} เมื่อ ${day}</span>`;
            el.classList.toggle('is-zero', n === 0);
            box.appendChild(el);
        });
        enterOnce(box);

        markUpdated();
    } catch (e) {
        console.error('loadServiceSummary error:', e);
    }
}

loadServiceSummary();
bbhPoll(loadServiceSummary, 60000);
document.getElementById('svc-more').addEventListener('click', e => {
    const all = document.getElementById('service-container').classList.toggle('is-all');
    e.currentTarget.setAttribute('aria-expanded', String(all));
    e.currentTarget.textContent = all ? 'แสดงเฉพาะ 8 อันดับแรก' : `แสดงทั้งหมด ${document.querySelectorAll('#service-container > .service-item').length} บริการ`;
});

/* ---------------- รายรับตามสิทธิ รายเดือน/รายปีงบ เทียบ 2 ช่วง (api/finance_income_pttype.php · guest ได้ 401) ---------------- */
// หน่วยเดียวทั้งการ์ด (ล้านบาท ทศนิยม 2) ให้เทียบแถวกันได้ทันที
const baht = n => (n / 1e6).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ล้าน';
const thDay = (iso, withYear) => new Date(iso + 'T00:00:00').toLocaleDateString('th-TH',
    withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

// เทียบช่วงที่เลือก (b): ลูกศร + ข้อความ (ไม่ใช้สีอย่างเดียว) · ต่างไม่ถึง 1% = ใกล้เคียง
function finDelta(cur, prev) {
    if (!prev) return '<span class="fin-d is-flat">ไม่มีข้อมูลช่วงที่เทียบ</span>';
    const p = (cur - prev) / prev * 100;
    if (Math.abs(p) < 1) return '<span class="fin-d is-flat"><i class="fa-solid fa-equals" aria-hidden="true"></i>ใกล้เคียง</span>';
    const up = p > 0;
    return `<span class="fin-d ${up ? 'is-up' : 'is-down'}"><i class="fa-solid fa-arrow-${up ? 'up' : 'down'}" aria-hidden="true"></i>${up ? 'มากกว่า' : 'น้อยกว่า'} ${Math.abs(p).toFixed(1)}%</span>`;
}

// ตัวกรอง: รายเดือน (ทั้งเดือน) / รายปีงบ · เลือกช่วงที่ดู (a) และช่วงที่เทียบ (b) — เปลี่ยน a แล้ว b กลับเป็นช่วงก่อนหน้า
const finKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const finLabel = (k, short) => k.startsWith('fy') ? `ปีงบ ${k.slice(2)}`
    : new Date(k + '-01T00:00:00').toLocaleDateString('th-TH', { month: short ? 'short' : 'long', year: 'numeric' });
const FIN_MIN_Y = 2015;   // ปี ค.ศ. เก่าสุดที่ให้เลือก
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
// ช่วงก่อนหน้า: เดือนก่อน / ปีงบก่อน
const finPrev = k => k.startsWith('fy') ? 'fy' + (Number(k.slice(2)) - 1)
    : finKey(new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 2, 1));
const finState = { kind: 'month', a: finKey(new Date()), b: null };
finState.b = finPrev(finState.a);
const finPicks = [...document.querySelectorAll('#hx-fin-tools .fin-pick')];

function finSync() {
    finPicks.forEach(p => { p.querySelector('.fin-pick-lbl').textContent = finLabel(finState[p.dataset.slot]); });
}
function finPopRender(p) {
    const cur = finState[p.dataset.slot];
    const pop = p.querySelector('.fin-pop');
    const opt = (k, text, off) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}"${off ? ' disabled' : ''}>${text}</button>`;
    if (finState.kind === 'year') {
        pop.innerHTML = `<div class="fin-pop-grid is-year">${[0, 1, 2, 3, 4, 5].map(i => opt('fy' + (FY - i), 'ปีงบ ' + (FY - i))).join('')}</div>`;
        return;
    }
    const now = new Date(), y = p._y, maxY = now.getFullYear();
    pop.innerHTML = `
        <div class="fin-pop-h">
            <button type="button" data-y="-1" aria-label="ปีก่อนหน้า"${y <= FIN_MIN_Y ? ' disabled' : ''}><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
            <b>พ.ศ. ${y + 543}</b>
            <button type="button" data-y="1" aria-label="ปีถัดไป"${y >= maxY ? ' disabled' : ''}><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
        </div>
        <div class="fin-pop-grid">${TH_MON.map((m, i) =>
            opt(`${y}-${String(i + 1).padStart(2, '0')}`, m, y === maxY && i > now.getMonth())).join('')}</div>`;
}
function finClose(p, focus) {
    p.querySelector('.fin-pop').hidden = true;
    p.querySelector('.fin-pick-btn').setAttribute('aria-expanded', 'false');
    if (focus) p.querySelector('.fin-pick-btn').focus();
}
finPicks.forEach(p => {
    const btn = p.querySelector('.fin-pick-btn'), pop = p.querySelector('.fin-pop');
    btn.addEventListener('click', () => {
        if (!pop.hidden) return finClose(p);
        finPicks.forEach(o => o !== p && finClose(o));
        p._y = Number(finState[p.dataset.slot].slice(0, 4));   // เปิดที่ปีของช่วงที่เลือกอยู่
        finPopRender(p);
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        (pop.querySelector('[aria-pressed="true"]') || pop.querySelector('button:not([disabled])'))?.focus();
    });
    pop.addEventListener('click', e => {
        e.stopPropagation();   // ปุ่มถูกวาดใหม่ (เปลี่ยนปี) — กันตัวปิดเมื่อคลิกนอกแผงเข้าใจผิด
        const b = e.target.closest('button');
        if (!b || b.disabled) return;
        if (b.dataset.y) { p._y += Number(b.dataset.y); finPopRender(p); pop.querySelector(`[data-y="${b.dataset.y}"]`)?.focus(); return; }
        finState[p.dataset.slot] = b.dataset.k;
        if (p.dataset.slot === 'a') finState.b = finPrev(b.dataset.k);
        finClose(p, true); finSync(); loadFinance();
    });
    p.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) finClose(p, true); });
});
document.addEventListener('click', e => finPicks.forEach(p => { if (!p.contains(e.target)) finClose(p); }));
document.querySelectorAll('#hx-fin-tools .fin-seg button').forEach(btn => btn.addEventListener('click', () => {
    if (finState.kind === btn.dataset.kind) return;
    finState.kind = btn.dataset.kind;
    document.querySelectorAll('#hx-fin-tools .fin-seg button').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
    finState.a = finState.kind === 'year' ? 'fy' + FY : finKey(new Date());
    finState.b = finPrev(finState.a);
    finPicks.forEach(p => finClose(p)); finSync(); loadFinance();
}));
finSync();

let finReq = 0;   // กันคำตอบเก่ามาทับเมื่อเปลี่ยนตัวกรองเร็ว ๆ
async function loadFinance() {
    const box = document.getElementById('hx-fin');
    if (!box) return;   // Guest ไม่มีการ์ดนี้
    const req = ++finReq;
    try {
        const res = await fetch(`api/finance_income_pttype.php?a=${encodeURIComponent(finState.a)}&b=${encodeURIComponent(finState.b)}`);
        if (req !== finReq) return;
        if (res.status === 401) {
            box.innerHTML = '<p class="fin-msg"><i class="fa-solid fa-lock" aria-hidden="true"></i> เข้าสู่ระบบ Provider ID เพื่อดูรายรับ</p>';
            return;
        }
        const d = await res.json();
        if (req !== finReq) return;
        if (!res.ok || d.error) throw new Error(d.error || res.status);
        document.getElementById('hx-fin-tools').hidden = false;
        (window.BBH_HOME ||= {}).fin = d;

        const t = d.total;
        const unit = d.kind === 'year' ? 'ปีงบ' : 'เดือน';
        const la = finLabel(d.a.key, true), lb = finLabel(d.b.key, true);
        const span = p => `${thDay(p.start, p.start.slice(0, 4) !== p.end.slice(0, 4))}–${thDay(p.end, true)}`;
        document.getElementById('hx-fin-sub').textContent = d.b.cut
            ? `ยอดเรียกเก็บ · ${span(d.a)} เทียบช่วงวันเดียวกัน ${span(d.b)}`
            : `ยอดเรียกเก็บทั้ง${unit} · ${span(d.a)} เทียบ ${span(d.b)}`;

        // 5 สิทธิแรก (API เรียงมากไปน้อย) ที่เหลือรวมเป็น "อื่น ๆ"
        const all = d.groups.filter(g => g.a.income || g.b.income);
        const rest = all.slice(5);
        const rows = all.slice(0, 5).concat(rest.length ? [{
            label: `อื่น ๆ (${rest.length} สิทธิ)`,
            a: { income: rest.reduce((s, g) => s + g.a.income, 0) }, b: { income: rest.reduce((s, g) => s + g.b.income, 0) }
        }] : []);
        const max = Math.max(1, ...rows.map(g => Math.max(g.a.income, g.b.income)));

        // ช่วงวันที่ + ยอดช่วงที่เทียบอยู่ในบรรทัดใต้หัวข้อ (hx-fin-sub) และ tooltip ไม่ซ้ำในการ์ด
        box.innerHTML = `
            <div class="fin-sum" data-drill="fin" role="button" tabindex="0" aria-label="ดูรายรับทุกสิทธิ">
                <span class="fin-lbl">รวมทุกสิทธิ ${esc(finLabel(d.a.key))}</span>
                <div class="fin-big">${baht(t.a.income)}<small>บาท</small></div>
                <span title="${esc(lb)}${d.b.cut ? ` (${span(d.b)})` : ''} ${baht(t.b.income)} บาท">${finDelta(t.a.income, t.b.income)}</span>
                <div class="fin-split">
                    <div class="hx-mini" title="ผู้ป่วยนอกทุกแผนก ${fmt(t.a.visits)} visit"><span>ผู้ป่วยนอก</span><b>${baht(t.a.opd)}</b></div>
                    <div class="hx-mini" title="ผู้ป่วยในจำหน่าย ${fmt(t.a.discharges)} ราย"><span>ผู้ป่วยใน</span><b>${baht(t.a.ipd)}</b></div>
                    <div class="hx-mini" title="ส่วนที่ผู้ป่วยจ่ายเอง ทุกสิทธิ"><span>ผู้ป่วยจ่ายเอง</span><b>${baht(t.a.paid)}</b></div>
                </div>
            </div>
            <div class="fin-main">
                <p class="fin-legend" aria-hidden="true">
                    <span><i class="fin-key-bar"></i>${esc(la)}</span>
                    <span><i class="fin-key-tick"></i>${esc(lb)}</span>
                </p>
                <ul class="fin-list" aria-label="รายรับแยกตามสิทธิ ${esc(la)} เทียบ ${esc(lb)} เรียงมากไปน้อย">
                    ${rows.map(g => `
                    <li class="fin-row" data-drill="fin">
                        <span class="fin-name">${esc(g.label)}</span>
                        <span class="fin-amt">${baht(g.a.income)}</span>
                        ${finDelta(g.a.income, g.b.income)}
                        <div class="fin-bar" title="${esc(la)} ${baht(g.a.income)} · ${esc(lb)} ${baht(g.b.income)} บาท">
                            <div class="hx-tr"><i style="--w:${(g.a.income / max).toFixed(4)}"></i></div>
                            <b class="fin-prev" style="--x:${(g.b.income / max).toFixed(4)}" aria-hidden="true"></b>
                        </div>
                    </li>`).join('')}
                </ul>
            </div>`;
        enterOnce(box);
        markUpdated();
    } catch (e) {
        if (req !== finReq) return;
        console.error('loadFinance error:', e);
        box.innerHTML = '<p class="fin-msg">โหลดรายรับไม่สำเร็จ</p>';
    }
}

loadFinance();
bbhPoll(loadFinance, 5 * 60 * 1000);   // API cache 5 นาที
</script>

<?php

include 'templates/footer.php';
