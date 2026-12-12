<?php
/*
 * ข้อตกลงการใช้ข้อมูลผู้ป่วย (PDPA) — ขึ้นทุกหน้าหลังเข้าสู่ระบบ ยอมรับวันละครั้ง (ขึ้นใหม่เมื่อขึ้นวันใหม่ หรือเข้าสู่ระบบใหม่ · ผู้ใช้กำหนด 12 ธ.ค. 2569)
 * ปุ่ม "ประกาศ PDPA" มุมขวาล่าง เปิดอ่านซ้ำได้ตลอด
 * include หลัง <body> · หน้าเว็บเช็ค window.bbhPdpaOk หรือรอ event "bbh-pdpa" ก่อนโหลดชื่อผู้ป่วยได้
 * ผู้ที่ไม่ได้เข้าสู่ระบบไม่เห็นข้อมูลผู้ป่วยรายคน จึงไม่แสดง
 */
if (!provider_is_logged_in()) {
    return;
}
// เปลี่ยนคน/ล็อกอินใหม่ = session ใหม่ ต้องยอมรับอีกครั้ง
$pdpaKey = substr(hash('sha256', 'pdpa' . session_id()), 0, 16);
?>
<link rel="stylesheet" href="<?= BASE_URL ?>assets/css/pdpa.css?v=<?= filemtime(__DIR__ . '/../assets/css/pdpa.css') ?>">
<dialog class="pdpa" id="pdpa" aria-labelledby="pdpaTitle">
    <header>
        <span class="pdpa-icon"><i class="fa-solid fa-user-shield" aria-hidden="true"></i></span>
        <span><b id="pdpaTitle">ข้อตกลงการใช้ข้อมูลผู้ป่วย</b><small>พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)</small></span>
    </header>
    <div class="pdpa-body">
        <p>เว็บนี้แสดง<b>ชื่อ-สกุล HN และข้อมูลการรับบริการ</b>ของผู้ป่วย ซึ่งเป็นข้อมูลสุขภาพที่กฎหมายคุ้มครองเป็นพิเศษ ก่อนใช้งาน โปรดรับทราบว่า</p>
        <p class="pdpa-h">ทำได้</p>
        <ul>
            <li>ใช้ดูแลผู้ป่วยและบริหารงานบริการของโรงพยาบาล ตามหน้าที่ของท่านเท่านั้น</li>
        </ul>
        <p class="pdpa-h pdpa-no">ห้ามทำ</p>
        <ul>
            <li>เปิดดูข้อมูลของคนที่ไม่เกี่ยวข้องกับงาน เช่น ญาติ เพื่อน หรือคนรู้จัก</li>
            <li>ถ่ายภาพหน้าจอ ส่งต่อทาง LINE หรือโพสต์ข้อมูลที่ระบุตัวผู้ป่วยได้</li>
            <li>ให้ผู้อื่นใช้บัญชีของท่าน หรือเปิดหน้าจอทิ้งไว้ให้คนอื่นเห็น</li>
        </ul>
        <p class="pdpa-h">ต้องทำ</p>
        <ul>
            <li>เก็บไฟล์ที่บันทึกหรือพิมพ์ออกไปในที่ปลอดภัย และลบหรือทำลายเมื่อใช้เสร็จ</li>
            <li>ออกจากระบบเมื่อเลิกใช้งาน โดยเฉพาะเครื่องที่ใช้ร่วมกัน</li>
            <li>หากข้อมูลรั่วไหลหรือสงสัยว่ารั่วไหล แจ้งหัวหน้างานหรือผู้ดูแลระบบทันที</li>
        </ul>
        <p class="pdpa-note">การเปิดเผยข้อมูลผู้ป่วยโดยไม่มีสิทธิ อาจมีความผิดทางวินัยและทางกฎหมาย</p>
    </div>
    <footer>
        <a href="<?= BASE_URL ?>auth/logout.php">ไม่ยอมรับ ออกจากระบบ</a>
        <button type="button" id="pdpaOk">รับทราบและยอมรับ</button>
    </footer>
</dialog>
<button type="button" class="pdpa-open" id="pdpaOpen" aria-haspopup="dialog"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> ประกาศ PDPA</button>
<script>
(function () {
    // วันที่ตามเครื่องผู้ใช้ (เวลาไทย) — เซิร์ฟเวอร์เป็น UTC จึงไม่ใช้วันที่ฝั่ง PHP
    var key = '<?= $pdpaKey ?>|' + new Date().toLocaleDateString('sv'), box = document.getElementById('pdpa');
    try { window.bbhPdpaOk = localStorage.getItem('bbh-pdpa') === key; } catch (e) {}
    box.addEventListener('close', function () { if (!window.bbhPdpaOk) box.showModal(); });   // กด Esc ไม่ถือว่ายอมรับ
    document.getElementById('pdpaOpen').onclick = function () { box.showModal(); };   // ยอมรับแล้ว: อ่านซ้ำ ปิดด้วย Esc หรือปุ่มยอมรับ
    document.getElementById('pdpaOk').onclick = function () {
        var first = !window.bbhPdpaOk;
        window.bbhPdpaOk = true;
        try { localStorage.setItem('bbh-pdpa', key); } catch (e) {}
        box.close();
        if (first) document.dispatchEvent(new Event('bbh-pdpa'));   // หน้าเว็บโหลดชื่อผู้ป่วยครั้งเดียว ไม่ยิงซ้ำตอนอ่านซ้ำ
    };
    if (window.bbhPdpaOk) return;
    box.showModal();
    document.getElementById('pdpaOk').focus({ preventScroll: true });
})();
</script>
