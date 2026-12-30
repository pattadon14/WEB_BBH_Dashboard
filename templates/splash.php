<?php
/*
 * หน้าโหลดตอนเข้าเว็บ (splash) — ขึ้นครั้งเดียวต่อการเปิดแท็บ ที่หน้าแรกที่เข้า ไม่ขึ้นซ้ำตอนเปลี่ยนหน้า
 * แสดงเมื่อ <html> มีคลาส bbh-splash-on (ตั้งใน header.php ก่อนวาดหน้า) · หน้าตาอยู่ท้าย assets/css/sidebar.css
 * ปิดเมื่อหน้าโหลดเสร็จ (อย่างน้อย 1.4 วินาทีให้เห็นโลโก้ครบ) และไม่เกิน 4 วินาที — ไม่รอ API เพราะ HOSxP ช้าแล้วผู้ใช้ต้องไม่ติดอยู่หน้านี้
 * include หลัง pdpa.php: ถ้าประกาศ PDPA เปิดอยู่ ให้ประกาศขึ้นอย่างเดียว
 */
$splashLogo = BASE_URL . 'assets/img/logo-bbh.png';
?>
<div class="bbh-splash" id="bbh-splash" role="status">
    <!-- โลโก้ไฟล์เดียว ซ้อน 4 ชั้น ตัดด้วย clip-path ให้มือซ้าย/ขวา กากบาท และชื่อ รพ. ขยับแยกกัน -->
    <div class="sp-logo" aria-hidden="true">
        <?php foreach (['cross', 'left', 'right', 'name'] as $part): ?><img class="sp-<?= $part ?>" src="<?= $splashLogo ?>" alt="" width="300" height="225"><?php endforeach; ?>
    </div>
    <b>BBH Dashboard</b>
    <div class="sp-bar" aria-hidden="true"><i></i><i></i><i></i></div>
    <span class="visually-hidden">กำลังโหลด</span>
</div>
<script>
(function () {
    var root = document.documentElement, box = document.getElementById('bbh-splash'), start = Date.now();
    if (!root.classList.contains('bbh-splash-on')) return;
    if (document.querySelector('dialog[open]')) { root.classList.remove('bbh-splash-on'); return; }
    function hide() { box.classList.add('is-done'); setTimeout(function () { root.classList.remove('bbh-splash-on'); }, 400); }
    var cap = setTimeout(hide, 4000);
    window.addEventListener('load', function () {
        if (box.classList.contains('is-done')) return;
        clearTimeout(cap);
        setTimeout(hide, Math.max(0, 1400 - (Date.now() - start)));
    });
})();
</script>
