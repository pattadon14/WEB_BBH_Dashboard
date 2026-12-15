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
// เครื่องทดสอบในเครื่องเท่านั้น (php -S + session ปลอมของ tools/local-check) ไม่ขึ้นประกาศ — production ใช้ php-fpm ไม่เข้าเงื่อนไขนี้
if (PHP_SAPI === 'cli-server' && ($_SESSION['provider_auth']['provider_id'] ?? '') === 'local-test') {
    echo '<script>window.bbhPdpaOk = true;</script>';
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
        <!-- ทุกข้อตรงกับที่เว็บทำจริง (ตรวจโค้ด 12 ธ.ค. 2569) · แก้ระบบแล้วต้องแก้ข้อความนี้ให้ตรงด้วย -->
        <p>เว็บนี้แสดง<b>ชื่อ-สกุล HN และข้อมูลการรับบริการ</b>ของผู้ป่วย ซึ่งเป็นข้อมูลสุขภาพที่กฎหมายคุ้มครองเป็นพิเศษ โปรดอ่านและรับทราบก่อนใช้งาน</p>

        <p class="pdpa-h">1 · ข้อมูลที่แสดงในระบบ</p>
        <ul>
            <li>ดึงจากฐานข้อมูล HOSxP ของโรงพยาบาลบ้านบึง<b>แบบอ่านอย่างเดียว</b> เว็บนี้ไม่แก้ไข ไม่ลบ และไม่บันทึกข้อมูลกลับเข้า HOSxP</li>
            <li>ข้อมูลระบุตัวตน: HN, ชื่อ-สกุล, เพศ, อายุ, หมู่ที่ (รายชื่อตามพื้นที่ตำบล หน้าแรก) และบ้านเลขที่/หมู่ (เฉพาะรายชื่อหญิงตั้งครรภ์ ANC)</li>
            <li>ข้อมูลสุขภาพและการรับบริการ: การวินิจฉัย (ICD-10), ผล Lab, สิทธิการรักษา, นัดหมาย, การ Admit/Refer, หอผู้ป่วยและเตียง, เวลารับบริการแต่ละจุด</li>
            <li>ข้อมูลผู้ใช้งาน: เลข Provider ID ชื่อ-สกุล และหน่วยงาน จาก MOPH Provider ID ใช้ระหว่างเข้าสู่ระบบเท่านั้น</li>
        </ul>

        <p class="pdpa-h">2 · วัตถุประสงค์การใช้งาน</p>
        <ul>
            <li>ติดตามภาระงาน ตัวชี้วัด และเวลารอรับบริการของ OPD, ER, IPD และ ANC เพื่อบริหารและพัฒนาคุณภาพบริการ</li>
            <li>ดูรายชื่อผู้ป่วยเพื่อตรวจสอบและติดตามการดูแลตามหน้าที่</li>
        </ul>
        <p class="pdpa-ok"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> ไม่นำข้อมูลไปใช้เพื่อการพาณิชย์หรือการตลาด และไม่ส่งข้อมูลผู้ป่วยให้ระบบ AI ใดประมวลผล</p>

        <p class="pdpa-h">3 · การจัดเก็บข้อมูล</p>
        <ul>
            <li>ข้อมูลบนหน้าจออ่านสดจาก HOSxP รายชื่อผู้ป่วยไม่ถูกบันทึกลงเครื่องแม่ข่ายของเว็บ</li>
            <li>ยอดสรุปที่ไม่ระบุตัวบุคคล พักไว้ชั่วคราว 5 นาที – 1 ชั่วโมง เพื่อให้เปิดหน้าเร็วขึ้น แล้วแทนที่ด้วยข้อมูลใหม่</li>
            <li>ข้อมูลผู้ใช้งานถูกล้างเมื่อออกจากระบบ</li>
        </ul>

        <p class="pdpa-h">4 · การส่งต่อข้อมูล</p>
        <ul>
            <li>ไม่จำหน่าย แลกเปลี่ยน หรือส่งข้อมูลผู้ป่วยให้บุคคลหรือหน่วยงานภายนอก</li>
            <li>การเข้าสู่ระบบใช้ MOPH Provider ID ของกระทรวงสาธารณสุข ซึ่งรับส่งเฉพาะข้อมูลยืนยันตัวตนผู้ใช้งาน ไม่มีข้อมูลผู้ป่วย</li>
        </ul>

        <p class="pdpa-h">5 · มาตรการรักษาความปลอดภัย</p>
        <ul>
            <li>เห็นรายชื่อผู้ป่วยได้เฉพาะบุคลากรของโรงพยาบาลบ้านบึงที่เข้าสู่ระบบด้วย MOPH Provider ID ผู้ที่ไม่ได้เข้าสู่ระบบเห็นเฉพาะยอดรวม</li>
            <li>ต้องรับทราบข้อตกลงนี้วันละครั้ง และทุกครั้งที่เข้าสู่ระบบใหม่</li>
        </ul>

        <p class="pdpa-h">6 · ข้อปฏิบัติของผู้ใช้งาน</p>
        <ul>
            <li>ใช้ข้อมูลเพื่อดูแลผู้ป่วยและบริหารงานบริการของโรงพยาบาล ตามหน้าที่ของท่านเท่านั้น</li>
            <li class="pdpa-no-li">ห้ามเปิดดูข้อมูลของคนที่ไม่เกี่ยวข้องกับงาน เช่น ญาติ เพื่อน หรือคนรู้จัก</li>
            <li class="pdpa-no-li">ห้ามถ่ายภาพหน้าจอ ส่งต่อทาง LINE หรือโพสต์ข้อมูลที่ระบุตัวผู้ป่วยได้</li>
            <li class="pdpa-no-li">ห้ามให้ผู้อื่นใช้บัญชีของท่าน หรือเปิดหน้าจอทิ้งไว้ให้คนอื่นเห็น</li>
            <li>ไฟล์รายชื่อที่ดาวน์โหลด (CSV) หรือพิมพ์ออกไป เก็บในที่ปลอดภัย และลบหรือทำลายเมื่อใช้เสร็จ</li>
            <li>ออกจากระบบเมื่อเลิกใช้งาน โดยเฉพาะเครื่องที่ใช้ร่วมกัน</li>
        </ul>

        <p class="pdpa-h">7 · ช่องทางติดต่อ</p>
        <ul>
            <li>สงสัยการใช้งาน พบปัญหา หรือพบ/สงสัยว่าข้อมูลรั่วไหล แจ้งหัวหน้างาน หรือหน่วยงานเทคโนโลยีสารสนเทศและพัฒนาระบบสุขภาพดิจิทัล <b>โทร. 555</b> ทันที</li>
            <li>การขอเข้าถึงหรือแก้ไขข้อมูลเวชระเบียนของผู้ป่วย ติดต่อโรงพยาบาลตามช่องทางปกติ (เว็บนี้แก้ไขข้อมูลไม่ได้)</li>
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
