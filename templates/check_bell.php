<!-- กระดิ่ง: การบันทึกข้อมูลที่ควรตรวจสอบ (ผู้ใช้สั่ง 30 ธ.ค. 2569) ใช้ร่วมกันทุกหน้า · $checkPage = er | opd · assets/js/er_check.js -->
<div class="er-check" id="er-check" data-check-page="<?= $checkPage ?>">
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
