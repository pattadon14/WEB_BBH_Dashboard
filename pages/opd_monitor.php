<?php
/*
 * 3D Monitor ผู้ป่วยนอก (OPD) — ผัง 2.5D แบบ live / replay
 * เอนจินวาดผังพอร์ตจาก flow.js ของ opd-dashboard-wnk (MIT, © 2569 นายเผด็จชัย สิงหล รพ.วังน้ำเขียว)
 */
require_once __DIR__ . '/../auth/provider.php';
require_once __DIR__ . '/../config/app.php';

date_default_timezone_set('Asia/Bangkok');   // เซิร์ฟเวอร์เป็น UTC
$today = date('Y-m-d');
$d = $_GET['d'] ?? $today;
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) || $d > $today) {
    $d = $today;
}
$loggedIn = provider_is_logged_in();
// ยอมรับเงื่อนไข PDPA ครั้งเดียวต่อการเข้าสู่ระบบ — เปลี่ยนคน/ล็อกอินใหม่ต้องยอมรับอีกครั้ง
$pdpaKey = $loggedIn ? substr(hash('sha256', 'pdpa' . session_id()), 0, 16) : '';
?>
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>3D Monitor OPD — โรงพยาบาลบ้านบึง</title>
    <!-- ไอคอนแท็บ = ไอคอนเดียวกับเว็บหลัก รพ. (WordPress Site Icon ที่ /favicon.ico ของโดเมนหลัก)
         ใช้ URL เต็มเพื่อให้เครื่องทดสอบ (localhost) เห็นเหมือนเว็บจริง และเปลี่ยนตามเมื่อเว็บหลักเปลี่ยนไอคอน -->
    <link rel="icon" href="https://banbunghospital.moph.go.th/favicon.ico">
    <!-- ไอคอนเมื่อบันทึกลงหน้าจอโทรศัพท์ -->
    <link rel="apple-touch-icon" href="<?= BASE_URL ?>assets/img/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kanit:wght@400;500;600&display=swap">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <!-- ?v= เวลาแก้ไฟล์ — กันเบราว์เซอร์ใช้ไฟล์เก่าจากแคช -->
    <link rel="stylesheet" href="<?= BASE_URL ?>assets/css/opd_monitor.css?v=<?= filemtime(__DIR__ . '/../assets/css/opd_monitor.css') ?>">
</head>
<body>
<canvas id="map" aria-label="ผังผู้ป่วยนอกแบบ 3 มิติ"></canvas>
<div id="tip" class="tip" hidden></div>

<header class="top">
    <a class="brand card" href="<?= BASE_URL ?>index.php" title="กลับหน้าหลัก">
        <img class="brand-icon brand-logo-img" src="<?= BASE_URL ?>assets/img/logo-bbh-mark.png" alt="" width="36" height="36">
        <span><b>โรงพยาบาลบ้านบึง</b><small>ผู้ป่วยนอก (OPD) · 3D Monitor</small></span>
    </a>
    <form class="search card" id="search" role="search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input id="q" inputmode="numeric" autocomplete="off"
            placeholder="<?= $loggedIn ? 'ค้นหา HN (ไม่ต้องใส่ 0 นำหน้า) หรือเลขคิว' : 'เข้าสู่ระบบเพื่อค้นหา HN / เลขคิว' ?>"
            <?= $loggedIn ? '' : 'disabled' ?> aria-label="ค้นหา HN หรือเลขคิว">
    </form>
</header>

<div class="clockcard card">
    <div class="now"><span><b id="clock">--:--</b> น.</span><small id="dateLabel"></small></div>
    <div class="modes" role="group" aria-label="โหมดเวลา">
        <button type="button" id="mLive" title="ดูข้อมูลสดตอนนี้" aria-pressed="true"><span class="dot"></span> สด</button>
        <button type="button" id="mReplay" title="เล่นย้อนหลังตั้งแต่ต้นวัน (R)" aria-pressed="false"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> Replay</button>
    </div>
</div>

<section class="kpis">
    <div class="kpi card"><button type="button" class="kopen" id="kInList" aria-label="ดูรายชื่อผู้ป่วยใน รพ." title="ดูรายชื่อ"></button><small>ผู้ป่วยใน รพ.</small><button type="button" class="kinfo" data-kinfo="kIn" aria-label="ที่มาของข้อมูล"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></button><b id="kIn">0</b><span>คน <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span></div>
    <div class="kpi card"><small>รอเฉลี่ย</small><button type="button" class="kinfo" data-kinfo="kWait" aria-label="ที่มาของข้อมูล"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></button><b id="kWait">0</b><span>นาที</span></div>
    <div class="kpi card"><small>ความหนาแน่น</small><button type="button" class="kinfo" data-kinfo="kDens" aria-label="ที่มาของข้อมูล"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></button><b id="kDens">0%</b><em class="chip" id="kDensT">ว่าง</em></div>
    <div class="kpi card"><small>กลับบ้านแล้ว</small><button type="button" class="kinfo" data-kinfo="kLeft" aria-label="ที่มาของข้อมูล"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></button><b id="kLeft">0</b><span>คน</span></div>
    <div class="kpi kpi-sm card"><small>Telemed / PCU</small><button type="button" class="kinfo" data-kinfo="kPcu" aria-label="ที่มาของข้อมูล"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></button><b id="kPcu">0</b><span>ราย</span></div>
    <div class="kpi kpi-sm card"><small>เวลาครบคู่</small><button type="button" class="kinfo" data-kinfo="kQual" aria-label="ที่มาของข้อมูล"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></button><b id="kQual">0%</b><span id="kQualSub"></span></div>
</section>

<nav class="zoom card" aria-label="ซูม">
    <button id="zIn" title="ซูมเข้า"><i class="fa-solid fa-plus"></i></button>
    <button id="zOut" title="ซูมออก"><i class="fa-solid fa-minus"></i></button>
    <button id="zFit" title="พอดีจอ"><i class="fa-solid fa-house"></i></button>
    <button id="zFull" title="เต็มจอ"><i class="fa-solid fa-expand"></i></button>
    <button id="zUi" title="ซ่อนเมนู (H)" aria-label="ซ่อนเมนู" aria-pressed="false"><i class="fa-solid fa-eye-slash"></i></button>
</nav>

<nav class="menu card collapsed" id="menu" aria-label="เมนู">
    <button type="button" data-act="toggle"><i class="fa-solid fa-bars" aria-hidden="true"></i><span>เมนู</span></button>
    <button type="button" data-act="panel"><i class="fa-solid fa-list-ul" aria-hidden="true"></i><span>จุดบริการ</span></button>
    <button type="button" data-act="date"><i class="fa-regular fa-calendar" aria-hidden="true"></i><span>วันที่</span></button>
    <button type="button" data-act="dep"><i class="fa-solid fa-filter" aria-hidden="true"></i><span>แผนก</span></button>
    <button type="button" data-act="staff"><i class="fa-solid fa-user-doctor" aria-hidden="true"></i><span>แพทย์</span></button>
    <button type="button" data-act="bydep" title="สรุปตามแผนก"><i class="fa-solid fa-chart-column" aria-hidden="true"></i><span>สรุป</span></button>
    <button type="button" data-act="wait" title="รายงานเวลารอ"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i><span>เวลารอ</span></button>
    <button type="button" data-act="insight" title="วิเคราะห์ &amp; แนะนำ"><i class="fa-regular fa-lightbulb" aria-hidden="true"></i><span>วิเคราะห์</span></button>
    <button type="button" data-act="how" title="วิธีคำนวณ"><i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>วิธีคิด</span></button>
</nav>
<div class="datepop card" id="datePop" role="dialog" aria-label="เลือกวันที่ย้อนดู" hidden>
    <b>เลือกวันที่ย้อนดู</b>
    <button type="button" class="dpx" id="dpClose" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    <div>
        <select id="dpD" aria-label="วัน"></select><select id="dpM" aria-label="เดือน"></select><select id="dpY" aria-label="ปี พ.ศ."></select>
        <button type="button" class="mbtn on" id="dpGo">เปิดดู</button>
        <button type="button" class="mbtn" data-back="1">เมื่อวาน</button>
        <button type="button" class="mbtn" data-back="0">วันนี้</button>
    </div>
</div>

<aside class="panel card" id="panel">
    <header>
        <h3>จุดบริการ</h3>
        <button type="button" class="pcsv" id="panelCsv" title="บันทึกเป็นไฟล์ CSV (เปิดด้วย Excel)"><i class="fa-solid fa-download" aria-hidden="true"></i> CSV</button>
        <button type="button" class="tag" id="depTag" title="เลิกกรองแผนก" hidden></button>
        <button type="button" class="pclose" id="panelClose" aria-label="ปิด"><i class="fa-solid fa-xmark"></i></button>
        <div class="pfilter">
            <select id="fBld" aria-label="กรองอาคาร"></select>
            <select id="fSort" aria-label="เรียงลำดับ">
                <option value="">เรียงตามอาคาร</option>
                <option value="name">ชื่อ ก → ฮ</option>
                <option value="-name">ชื่อ ฮ → ก</option>
                <option value="-n">คนมาก → น้อย</option>
                <option value="n">คนน้อย → มาก</option>
                <option value="-avg">รอนาน → สั้น</option>
                <option value="avg">รอสั้น → นาน</option>
                <option value="-dens">หนาแน่นมาก → น้อย</option>
                <option value="dens">หนาแน่นน้อย → มาก</option>
            </select>
            <button type="button" id="panelReset" title="ล้างตัวกรอง" aria-label="ล้างตัวกรอง" disabled><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
        </div>
    </header>
    <div id="rows"></div>
    <div class="remote" id="remote"></div>
</aside>

<aside class="track card" id="track" hidden aria-live="polite">
    <header>
        <span class="tr-icon"><i class="fa-solid fa-location-crosshairs"></i></span>
        <span class="tr-who"><b id="trName"></b><small id="trHn"></small></span>
        <button type="button" id="trClose" aria-label="เลิกติดตาม"><i class="fa-solid fa-xmark"></i></button>
    </header>
    <div id="trBody"></div>
    <button type="button" class="trfollow" id="trFollow" hidden><i class="fa-solid fa-video"></i> กล้องติดตามผู้ป่วย</button>
</aside>

<footer class="legend card">
    <b title="คนในจุด ÷ ที่นั่ง">ความหนาแน่น</b>
    <span><i style="background:#1fa463"></i>ว่าง &lt;45%</span>
    <span><i style="background:#f59e0b"></i>ปานกลาง</span>
    <span><i style="background:#e5484d"></i>แน่น ≥80%</span>
</footer>

<section class="player card">
    <button class="play" id="btnPlay" title="เล่น / หยุด"><i class="fa-solid fa-play"></i></button>
    <div class="pmain">
        <div class="prow">
            <span class="chips">
                <span class="chip2"><i class="fa-solid fa-user-doctor"></i> <span id="chipDr">แพทย์ 0 คน</span></span>
                <span class="chip2"><i class="fa-solid fa-capsules"></i> <span id="chipRx">ห้องยา 0 คน</span></span>
            </span>
            <b class="ptime" id="tlTime">--:-- น.</b>
        </div>
        <canvas id="timeline" aria-label="กราฟจำนวนผู้ป่วยตลอดวัน ลากเพื่อเลื่อนเวลา"></canvas>
        <div class="prow">
            <span class="speeds" id="jumps">
                <button type="button" data-j="-30" title="ย้อน 30 นาที"><i class="fa-solid fa-backward" aria-hidden="true"></i> 30 นาที</button>
                <button type="button" data-j="30" title="ไปข้างหน้า 30 นาที">30 นาที <i class="fa-solid fa-forward" aria-hidden="true"></i></button>
            </span>
            <span class="speeds" id="speeds">
                <button data-s="1">×1</button><button data-s="10">×10</button><button data-s="30">×30</button>
                <button data-s="60">×60</button><button data-s="120">×120</button><button data-s="300">×300</button>
            </span>
            <span class="note" id="note">กำลังโหลดข้อมูล…</span>
        </div>
    </div>
</section>

<dialog class="modal card" id="modal" aria-labelledby="modalTitle">
    <header>
        <span class="micon"><i id="modalIcon" aria-hidden="true"></i></span>
        <span class="mtitle"><b id="modalTitle"></b><small id="modalSub"></small></span>
        <button type="button" id="modalClose" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </header>
    <div id="modalBody"></div>
</dialog>

<?php if ($loggedIn): ?>
<dialog class="modal card pdpa" id="pdpa" aria-labelledby="pdpaTitle">
    <header>
        <span class="micon"><i class="fa-solid fa-user-shield" aria-hidden="true"></i></span>
        <span class="mtitle"><b id="pdpaTitle">ข้อตกลงการใช้ข้อมูลผู้ป่วย</b><small>พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)</small></span>
    </header>
    <div class="pdbody">
        <p>หน้านี้แสดง<b>ชื่อ-สกุล HN และข้อมูลการรับบริการ</b>ของผู้ป่วย ซึ่งเป็นข้อมูลสุขภาพที่กฎหมายคุ้มครองเป็นพิเศษ ก่อนใช้งาน โปรดรับทราบว่า</p>
        <p class="ihead">ทำได้</p>
        <ul class="how">
            <li>ใช้ดูแลผู้ป่วยและบริหารงานบริการของโรงพยาบาล ตามหน้าที่ของท่านเท่านั้น</li>
        </ul>
        <p class="ihead high">ห้ามทำ</p>
        <ul class="how">
            <li>เปิดดูข้อมูลของคนที่ไม่เกี่ยวข้องกับงาน เช่น ญาติ เพื่อน หรือคนรู้จัก</li>
            <li>ถ่ายภาพหน้าจอ ส่งต่อทาง LINE หรือโพสต์ข้อมูลที่ระบุตัวผู้ป่วยได้</li>
            <li>ให้ผู้อื่นใช้บัญชีของท่าน หรือเปิดหน้าจอทิ้งไว้ให้คนอื่นเห็น</li>
        </ul>
        <p class="ihead">ต้องทำ</p>
        <ul class="how">
            <li>เก็บไฟล์ CSV ที่บันทึกออกไปในที่ปลอดภัย และลบทิ้งเมื่อใช้เสร็จ</li>
            <li>ออกจากระบบเมื่อเลิกใช้งาน โดยเฉพาะเครื่องที่ใช้ร่วมกัน</li>
            <li>หากข้อมูลรั่วไหลหรือสงสัยว่ารั่วไหล แจ้งหัวหน้างานหรือผู้ดูแลระบบทันที</li>
        </ul>
        <p class="muted">การเปิดเผยข้อมูลผู้ป่วยโดยไม่มีสิทธิ อาจมีความผิดทางวินัยและทางกฎหมาย</p>
    </div>
    <footer>
        <a class="mbtn" href="<?= BASE_URL ?>index.php">ไม่ยอมรับ กลับหน้าหลัก</a>
        <button type="button" class="mbtn on" id="pdpaOk">รับทราบและยอมรับ</button>
    </footer>
</dialog>
<?php endif; ?>

<script>
window.FLOW = {
    api: '<?= BASE_URL ?>api/opd_flow.php',
    find: '<?= BASE_URL ?>api/opd_flow_find.php',
    people: '<?= BASE_URL ?>api/opd_flow_people.php',
    date: '<?= htmlspecialchars($d) ?>',
    today: '<?= $today ?>',
    pdpa: '<?= $pdpaKey ?>',
    loggedIn: <?= $loggedIn ? 'true' : 'false' ?>
};
</script>
<script src="<?= BASE_URL ?>assets/js/opd_monitor_layout.js?v=<?= filemtime(__DIR__ . '/../assets/js/opd_monitor_layout.js') ?>"></script>
<script src="<?= BASE_URL ?>assets/js/opd_monitor.js?v=<?= filemtime(__DIR__ . '/../assets/js/opd_monitor.js') ?>"></script>
</body>
</html>
