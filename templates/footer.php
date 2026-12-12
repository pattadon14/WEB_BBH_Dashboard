    <!-- ลิขสิทธิ์ / ผู้พัฒนา / ติดต่อ (ทุกหน้าที่ include footer · สไตล์ .bbh-footer ใน sidebar.css) -->
    <footer class="bbh-footer">
        <p><span>ลิขสิทธิ์ © <?= date('Y') + 543 ?> โรงพยาบาลบ้านบึง</span> <span class="bbh-footer-sep" aria-hidden="true">|</span>
            <span>พัฒนาระบบโดย <b class="bbh-nw">นายพัทธดลย์ เนื่องจำนงค์</b> <b class="bbh-nw">นักวิชาการคอมพิวเตอร์</b></span>
            <span>หน่วยงานเทคโนโลยีสารสนเทศและพัฒนาระบบสุขภาพดิจิทัล</span></p>
        <p><span>หากมีข้อสงสัยหรือพบปัญหาการใช้งาน</span> <span>ติดต่อ <a href="tel:555"><i class="fa-solid fa-phone" aria-hidden="true"></i> โทร. 555</a></span></p>
    </footer>
</div>

<script>window.BBH_CURRENT_FISCAL_YEAR = <?= date('Y') + 543 + (date('n') >= 10 ? 1 : 0) ?>;</script>

<!-- ค่าเริ่มต้นกราฟทุกหน้า: พื้นขาว + tooltip มุมมน (หน้าใดตั้งเองจะทับค่านี้) -->
<script>
if (window.Highcharts) {
    Highcharts.setOptions({
        chart: { backgroundColor: '#ffffff' },
        tooltip: { borderRadius: 10, borderWidth: 1, shadow: false },
        // กราฟที่มีข้อมูลไม่กี่เดือน (ต้นปีงบ) แท่งไม่กว้างเต็มกรอบ
        plotOptions: { column: { maxPointWidth: 90 }, bar: { maxPointWidth: 44 } }
    });
}
</script>

<!-- AdminLTE 4 เป็น vanilla JS ไม่ต้องใช้ jQuery และโค้ดของเว็บไม่ได้ใช้ Bootstrap JS (modal/sidebar เขียนเอง) -->
<script src="<?= BASE_URL ?>assets/AdminLTE/dist/js/adminlte.min.js"></script>

<!-- BBH Sidebar -->
<script src="<?= BASE_URL ?>assets/js/sidebar.js?v=<?= filemtime(__DIR__ . '/../assets/js/sidebar.js') ?>"></script>

<!-- Guest access (หน้าต่างกรุณาเข้าสู่ระบบ) / Ward card click — ?v= ให้ browser โหลดไฟล์ใหม่ทุกครั้งที่แก้ -->
<script src="<?= BASE_URL ?>assets/js/login.js?v=<?= filemtime(__DIR__ . '/../assets/js/login.js') ?>"></script>

<!-- IPD Ward Patient Filter / Sort -->
<script src="<?= BASE_URL ?>assets/js/ipd_ward_filter.js?v=<?= filemtime(__DIR__ . '/../assets/js/ipd_ward_filter.js') ?>"></script>

<!-- IPD Ward Historical Statistics -->
<script src="<?= BASE_URL ?>assets/js/ipd_ward_history.js?v=<?= filemtime(__DIR__ . '/../assets/js/ipd_ward_history.js') ?>"></script>

<!-- IPD Ward Management / Patient Flow / Export -->
<script src="<?= BASE_URL ?>assets/js/ipd_ward_management.js?v=<?= filemtime(__DIR__ . '/../assets/js/ipd_ward_management.js') ?>"></script>

</body>

</html>