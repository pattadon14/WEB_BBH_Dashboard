/* ปุ่ม (i) ข้างหัวข้อหน้า ER → หน้าต่างอธิบายที่มาของข้อมูล: ตาราง HOSxP, เงื่อนไข, นิยาม/ตัวชี้วัด, ข้อจำกัด, แนวคิด
 * ปุ่ม: <button type="button" class="er-info-btn" data-info="<key>" aria-label="..."> ในหัวข้อ (pages/ER_detail.php)
 * เนื้อหาเขียนตามโค้ดจริง — ถ้าแก้ SQL/นิยามใน config/er.php หรือ api/er_*.php ให้แก้ข้อความที่นี่ด้วย
 * ข้อความคงที่ทั้งหมด (ไม่มีค่าจากผู้ใช้/ฐานข้อมูล) จึงใส่เป็น HTML ได้ */
(function () {
    'use strict';

    const T = s => `<code>${s}</code>`;   // ชื่อตาราง/คอลัมน์

    // ป้ายหัวข้อย่อยของทุกหน้าต่าง (เรียงตามนี้ ไม่มีข้อมูลก็ข้าม)
    const LABELS = {
        pic:   ['image', 'ดูเป็นภาพ (ตัวอย่างสมมติ)'],   // HTML จาก pic() ไม่ใช่รายการข้อ
        src:   ['database', 'ที่มาของข้อมูล'],
        cond:  ['filter', 'เงื่อนไขการนับ'],
        def:   ['ruler', 'นิยามและตัวชี้วัด'],
        calc:  ['calculator', 'ตัวอย่างการคำนวณ (ตัวเลขบนหน้าตอนนี้)'],   // ฟังก์ชัน คืนรายการข้อความตอนเปิดหน้าต่าง
        limit: ['triangle-exclamation', 'ข้อจำกัดที่ควรรู้'],
        idea:  ['lightbulb', 'แนวคิด']
    };

    // หน้า ER: คำนิยามก่อน ชื่อตารางไว้ท้าย (หน้าอื่นที่ตั้ง window.BBH_INFO ใช้ลำดับตาม LABELS)
    const ORDER = window.BBH_INFO ? Object.keys(LABELS) : ['pic', 'def', 'calc', 'cond', 'limit', 'idea', 'src'];

    // ข้อความของหน้า ER: ภาษาคนอ่านทั่วไป สั้น ข้อละเรื่อง · ชื่อตาราง/คอลัมน์อยู่ที่ src เท่านั้น (IT ดูเงื่อนไขเต็มได้ที่คำสั่ง SQL)
    // ร้อยละที่อ้างถึงวัดจากข้อมูลจริง 24 พ.ย.–23 ธ.ค. 2569 (30 วัน) ยกเว้นที่ระบุวันไว้
    const SRC_LEVEL = `ระดับ: ${T('er_emergency_type.export_code')} ถ้าว่างใช้ ${T('er_regist.er_emergency_level_id')}`;
    const SRC_DOC = `เวลาพบแพทย์: ${T('ovst_service_time')}, ${T('lab_head')}, ${T('xray_report')}, ${T('opitemrece')}`;
    const LEVEL = 'ระดับตามที่ ER เลือก ชื่อตามป้ายหน้าห้อง ER: 1 ฉุกเฉินวิกฤต (Resuscitation), 2 เจ็บป่วยรุนแรง (Emergency), 3 ฉุกเฉินเร่งด่วน (Urgency), 4 ฉุกเฉินไม่รุนแรง (Semi-Urgency), 5 ผู้ป่วยทั่วไป (Non-Urgency)';
    const BLACK = 'Black = เสียชีวิต นับในยอดผู้ป่วย แต่ไม่นับในตัวชี้วัดเวลา · ไม่ได้เลือกระดับ = ไม่ระบุระดับ';
    const MEDIAN = '<b>Median</b> = เวลาของคนตรงกลางเมื่อเรียงจากเร็วไปช้า เช่น 5 คนใช้ 40, 60, <b>71</b>, 90, 300 นาที Median คือ 71 (ถ้าใช้ค่าเฉลี่ยจะได้ 112 เพราะคนที่ 300 นาทีดึงขึ้น) · จำนวนคนเป็นเลขคู่ใช้กึ่งกลางของสองคนตรงกลาง';
    const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} ชม.`;
    const D2D_TARGET = 'เป้าของ รพ.: ระดับ 1–2 ไม่เกิน 5 นาที, ระดับ 3 ไม่เกิน 30, ระดับ 4 ไม่เกิน 60, ระดับ 5 ไม่เกิน 120';
    const NURSE_ORDER = 'ใบสั่ง Lab / X-ray ราว 70% พยาบาลเป็นผู้คีย์ และมักมาก่อนแพทย์กดเริ่มตรวจ เวลาที่แสดงจึงอาจสั้นกว่าเวลาที่แพทย์พบผู้ป่วยจริง (รอหน้างาน ER ยืนยัน)';
    const REFER_IN = 'Refer in = ลงวิธีมาเป็นรับส่งต่อ หรือมีใบรับส่งต่อ';
    const PT = 'ใช้ประเภทที่เจ้าหน้าที่เลือกตอนลงทะเบียน ER ไม่ใช่การวินิจฉัย';
    const ACCIDENT = 'มีราว 360 ครั้งต่อเดือนที่วินิจฉัยเป็นการบาดเจ็บ แต่ลงประเภทอื่น ยอดอุบัติเหตุจึงอาจต่ำกว่าจริง';
    const SHIFT = 'แบ่งตามเวลาเข้า ER: ดึก 00:00–07:59, เช้า 08:00–15:59, บ่าย 16:00–23:59';
    const PERIOD = 'นับทุกครั้งที่มา ER ในช่วงเวลาที่เลือก';

    // ภาพประกอบ: แท่งเวลาหลายแถวเริ่มจากจุดเดียวกัน · bars = [ชื่อ, เวลาที่หยุดนับ, นาที, สี is-pass / is-fail / is-mute]
    const pic = (cap, start, goal, bars) => {
        const max = Math.max(goal, ...bars.map(b => b[2])) * 1.05, w = m => (m * 100 / max).toFixed(1) + '%';
        return `<p class="er-pic-cap">${cap}</p><div class="er-pic">` + bars.map(([name, at, m, cls]) =>
            `<div class="er-pic-row"><span>${name}</span><span>${start} → ${at} = <b>${m} นาที</b></span>
                <div class="er-pic-track" aria-hidden="true"><i class="${cls}" style="width:${w(m)}"></i><u style="left:${w(goal)}"></u></div></div>`).join('')
            + `</div><p class="er-pic-cap">เส้นประ = เกณฑ์ ${goal} นาที</p>`;
    };

    // หน้าอื่น (เช่น OPD) ใช้หน้าต่างเดียวกันโดยตั้ง window.BBH_INFO = { key: { title, sql, pic, src, cond, def, limit, idea } } ก่อนโหลดไฟล์นี้
    const INFO = window.BBH_INFO || {
        /* ---------- แท็บภาพรวม + รายวัน ---------- */
        mast: {
            title: 'ผู้มารับบริการ ER',
            sql: [['er_today_summary']],
            src: [T('er_regist')],
            def: ['นับทุกครั้งที่ลงทะเบียน ER ในวันที่เลือก (คนเดียวมา 2 ครั้ง = 2 ครั้ง)',
                  'เทียบกับวันเดียวกันของสัปดาห์ก่อน ถ้าดูวันนี้จะเทียบถึงเวลาเดียวกัน'],
            limit: ['ดูวันนี้: ตัวเลขอัปเดตเองทุก 1 นาที (Door-to-Doctor ช้าได้ไม่เกิน 5 นาที)']
        },
        sec1: {
            title: 'ภาพรวม ER',
            sql: [['er_today_summary'], ['er_los']],
            src: [`${T('er_regist')}, ${T('ovst')}`, SRC_DOC],
            def: ['ผู้มารับบริการ = จำนวนครั้ง และจำนวนคนไม่ซ้ำ',
                  'หน่วยกู้ชีพนำส่ง = ลงวิธีมาเป็น FR (อาสา / กู้ภัย), BLS หรือ ALS นำส่ง นับทุกหน่วย ไม่ได้แปลว่าทีม ER ออกรับเอง ตัวเลขแยกหน่วยอยู่ใต้ยอด',
                  'อยู่ใน ER ตอนนี้ = เข้า ER ไม่เกิน 24 ชม. ยังไม่ลงเวลาออก และยังอยู่ที่แผนก ER (แสดงเฉพาะเมื่อดูวันนี้)',
                  'ยังไม่พบแพทย์ = แพทย์ยังไม่กดเริ่มตรวจ และยังไม่สั่ง Lab, X-ray หรือยา',
                  'อยู่เกิน 2 ชม. = เข้า ER มาแล้วเกิน 120 นาที (เกณฑ์ สป.)',
                  'อยู่นานสุด = เวลาตั้งแต่เข้า ER ถึงตอนนี้ ของคนที่อยู่นานที่สุด · ตัวเล็กด้านล่าง = Median ของทุกคนที่อยู่ตอนนี้', MEDIAN,
                  '<b>อยู่ขั้นไหน</b> = ดูจากสิ่งที่บันทึกล่าสุดใน HOSxP 1 คนอยู่ขั้นเดียว รวมกันเท่ากับยอด "อยู่ใน ER ตอนนี้"'],
            calc: () => { const n = (window.BBH_ER || {}).now; return n && n.in_er ? [`ตอนนี้อยู่ใน ER ${n.in_er} ราย: ครึ่งหนึ่งอยู่มาไม่เกิน ${hm(n.median)} และคนที่นานที่สุดอยู่มา ${hm(n.longest)}`] : []; },
            limit: ['ผู้ป่วยออกไปแล้วแต่ยังไม่ลงเวลาออกและไม่ย้ายแผนก จะค้างในช่อง "ตอนนี้" จนครบ 24 ชม.',
                    'แพทย์ตรวจแล้วแต่ยังไม่บันทึกในระบบ จะยังขึ้นว่ายังไม่พบแพทย์',
                    'รอ X-ray แยกไม่ได้ เพราะระบบไม่บันทึกเวลาถ่ายภาพและอ่านผล จึงรวมอยู่ในขั้นกำลังรักษา / สังเกตอาการ หรือผล Lab ครบ']
        },
        d2d: {
            title: 'Door-to-Doctor',
            sql: [['er_d2d']],
            src: [`เวลาเข้า ER: ${T('er_regist.enter_er_time')}`, SRC_DOC, SRC_LEVEL],
            pic: pic('ผู้ป่วยระดับ 3 เข้า ER 10:00 น. มี 4 เหตุการณ์ตามแท่งด้านล่าง ระบบใช้<b>เหตุการณ์แรก</b> คือสั่ง Lab จึงนับเป็น 8 นาที', '10:00', 30,
                [['สั่ง Lab (ใช้ค่านี้)', '10:08', 8, 'is-pass'], ['แพทย์กดเริ่มตรวจ', '10:15', 15, 'is-mute'], ['สั่ง X-ray', '10:20', 20, 'is-mute'], ['สั่งยา', '10:40', 40, 'is-mute']]),
            def: ['<b>Door-to-Doctor</b> = ผู้ป่วยรอนานแค่ไหนตั้งแต่เข้า ER จนแพทย์เริ่มดูแล',
                  '<b>เริ่มนับ</b> = เวลาเข้า ER ที่ลงใน HOSxP',
                  '<b>หยุดนับ</b> = เหตุการณ์แรกใน 4 อย่าง: แพทย์กดเริ่มตรวจ, สั่ง Lab, สั่ง X-ray หรือสั่งยา (ภายใน 4 ชม. หลังเข้า ER)', D2D_TARGET, MEDIAN],
            calc: () => ((window.BBH_ER || {}).d2d || []).filter(x => x.timed).map(x => `ระดับ ${x.level}: Median ${x.median} นาที จาก ${x.timed} ราย (เหตุการณ์แรก: แพทย์กดเริ่มตรวจ ${x.first.doc}, สั่ง Lab ${x.first.lab}, X-ray ${x.first.xray}, ยา ${x.first.rx})`
                + (x.doc_median === null ? '' : ` · ถ้านับเฉพาะแพทย์กดเริ่มตรวจ = ${x.doc_median} นาที`)),
            cond: ['Median และทันเป้า คิดจากรายที่มีเวลาพบแพทย์เท่านั้น (ตัวเลขบนแท่ง = จำนวนราย)', 'ไม่รวม Black และรายที่ไม่ระบุระดับ'],
            limit: [NURSE_ORDER]
        },
        los: {
            title: 'Length of Stay',
            sql: [['er_los']],
            src: [`${T('er_regist')} (${T('enter_er_time')}, ${T('leave_datetime')})`, `${T('ipt')} เวลา Admit, ${T('referout')} เวลาส่งต่อ`],
            pic: pic('ผู้ป่วยเข้า ER 10:00 น. ทุกแท่งเริ่มพร้อมกัน แต่<b>หยุดนับคนละจุด</b>', '10:00', 120,
                [['ลงทะเบียน Admit (ได้เลข AN)', '11:30', 90, 'is-pass'], ['Admit ออกจาก ER (ย้ายไปหอ)', '12:10', 130, 'is-fail'],
                 ['ออกใบส่งต่อ Refer', '11:30', 90, 'is-pass'], ['Refer ออกจาก ER (ออกเดินทาง)', '11:51', 111, 'is-pass']]),
            def: ['<b>Length of Stay</b> = ผู้ป่วยอยู่ในห้อง ER นานแค่ไหน นับตั้งแต่เวลาเข้า ER',
                  '<b>ออกจาก ER (ทุกราย)</b> = จนออกจากห้อง ER ไม่ว่าจะกลับบ้าน Admit หรือส่งต่อ',
                  '<b>ลงทะเบียน Admit</b> = จนได้เลขผู้ป่วยใน (AN) ผู้ป่วยอาจยังรอเตียงอยู่ใน ER',
                  '<b>Admit ออกจาก ER</b> = จนผู้ป่วย Admit ออกจากห้อง ER',
                  '<b>ออกใบส่งต่อ Refer</b> = จนถึงเวลาที่ลงในใบส่งต่อ ผู้ป่วยอาจยังรอรถอยู่ใน ER',
                  '<b>Refer ออกจาก ER</b> = จนผู้ป่วยส่งต่อออกจากห้อง ER',
                  '<b>ผ่าน (เขียว)</b> = ไม่เกิน 120 นาที · <b>ไม่ผ่าน (แดง)</b> = เกิน 120 นาที ตัวเลขบนแท่งคือจำนวนราย', MEDIAN],
            calc: () => {
                const d = (window.BBH_ER || {}).los;
                if (!d) return [];
                const L = d.los, out = [];
                if (L.timed) out.push(`ออกจาก ER: มีเวลาออก ${L.timed} จาก ${L.n} ราย Median ${L.median} นาที · ผ่าน ${L.timed - L.over2h} ไม่ผ่าน ${L.over2h} = ผ่าน ${Math.round((L.timed - L.over2h) * 100 / L.timed)}%`);
                [['Admit', 'ลงทะเบียน Admit', d.admit], ['Refer', 'ออกใบส่งต่อ', d.refer]].forEach(([who, first, x]) => {
                    if (!x.n && !x.leave_n) return;
                    const part = (label, m, n) => n ? `${label} Median ${m} นาที (จาก ${n} ราย)` : `${label} ยังไม่มีเวลา`;
                    out.push(`${who} ${x.total} ราย: ${part(first, x.median, x.n)} · ${part('ออกจาก ER', x.leave_median, x.leave_n)}`
                        + (x.n !== x.leave_n ? ' — จำนวนรายไม่เท่ากัน จึงนำสองค่านี้มาลบกันไม่ได้' : ''));
                });
                return out;
            },
            cond: ['นับเฉพาะรายที่ลงระดับความเร่งด่วนแล้ว', 'แถวแรกไม่นับ Black และงานบริการ (ทำแผล ฉีดยา ใบรับรองแพทย์)',
                   'ไม่นับเวลาที่ติดลบหรือเกิน 1 วัน เพราะบันทึกผิด'],
            limit: ['บางวัน "ออกใบส่งต่อ" อาจนานกว่า "Refer ออกจาก ER" มักไม่ได้แปลว่าออกก่อนมีใบ แต่เพราะบางรายไม่มีใบส่งต่อ หรือไม่ได้ลงเวลาออก สองแถวจึงคิดจากผู้ป่วยไม่ครบชุดเดียวกัน (Admit ก็เช่นกัน)',
                    'โดยทั่วไปผู้ป่วยออกจาก ER หลังออกใบส่งต่อราว 21 นาที (Median)',
                    'ราว 14% ไม่ได้ลงเวลาออกจาก ER จึงไม่ถูกนำมาคิด แต่ยังอยู่ในรายชื่อเมื่อคลิกดู']
        },
        sec4: {
            title: 'ระดับความเร่งด่วน',
            sql: [['er_today_summary']],
            src: [`${T('er_regist')}, ${T('ovst')}, ${T('referin')}, ${T('referout')}`, SRC_LEVEL],
            def: [LEVEL, BLACK, REFER_IN, 'Refer รวม = Refer in และ Refer out รายที่มีทั้งสองนับครั้งเดียว'],
            cond: ['นับทุกครั้งของวันที่เลือก ทุกระดับรวมกันได้ยอดทั้งหมด']
        },
        sec5: {
            title: 'ประเภทผู้ป่วย',
            sql: [['er_today_summary']],
            src: [`${T('er_regist.er_pt_type')}`, `ห้องทำแผล: ${T('ovst')}, ${T('opd_dep_queue')}`],
            def: [PT,
                  'รับบริการอื่น = ทำแผล ฉีดยา ใบรับรองแพทย์ ที่ลงทะเบียน ER',
                  'ห้องทำแผล (078, 047) = ทุกคนที่ผ่านห้องทำแผล ตรงกับการ์ดหน้าแรก ไม่รวมในยอด ER เพราะส่วนใหญ่ไม่ได้ลงทะเบียน ER'],
            limit: [ACCIDENT]
        },
        sec6: {
            title: 'แยกตามเวร',
            sql: [['er_today_summary']],
            src: [T('er_regist.enter_er_time')],
            def: [SHIFT]
        },
        sec7: {
            title: 'การจำหน่าย',
            sql: [['er_today_summary']],
            src: [`ผลการรักษาที่ ER: ${T('er_regist.er_dch_type')}, ${T('ipt')} (Admit), ${T('referout')} (ส่งต่อ)`, `สถานะออกจากห้อง ER: ${T('er_leave_status')}`],
            def: ['<b>ผลการรักษาที่ ER</b> และ <b>สถานะผู้ป่วยออกจากห้อง ER</b> = 2 ช่องในหน้าจอการจำหน่ายของ HOSxP',
                  'ช่องซ้ายเติมให้ด้วย: มีการ Admit จริงนับเป็น Admit, มีใบส่งต่อจาก ER ที่ไม่ยกเลิกนับเป็น Refer out (มีทั้งสองนับเป็น Admit)',
                  'ช่องขวาแสดงตามที่ลงจริง ไม่เติมหรือแก้ให้',
                  'ไม่รอตรวจ / หนีกลับ รวมปฏิเสธการรักษา · อื่น ๆ = สังเกตอาการ หรือเสียชีวิต'],
            cond: ['แต่ละช่องรวมกันได้ยอดทั้งหมด'],
            limit: ['สองช่องอาจไม่ตรงกัน เพราะเจ้าหน้าที่ลงแยกกัน คลิกแถวช่องขวาเพื่อดูเทียบกันรายคน',
                    'ช่องผลการรักษาที่ ER เริ่มลงข้อมูล 9 ต.ค. 2569 (ปีงบ 2567 ถึงก่อนหน้านั้นไม่มีข้อมูล) วันก่อนหน้านั้นจึงขึ้น "ยังไม่ลงผล" มาก ให้ดูช่องขวาแทน',
                    'ข้อมูลของวันนี้รวมผู้ที่ยังอยู่ใน ER']
        },

        /* ---------- แท็บการส่งต่อ ---------- */
        refer: {
            title: 'การส่งต่อผู้ป่วย (Refer)',
            sql: [['er_refer']],
            src: [`${T('referout')} ใบส่งต่อ, ${T('referin')} ใบรับส่งต่อ`, `${T('ipt')} การ Admit, ${T('hospcode')} ชื่อสถานพยาบาล`],
            def: ['<b>ส่งต่อออกจาก ER</b> = Refer out ชุดเดียวกับผลการรักษาที่ ER ในแท็บผู้ป่วยรายวัน',
                  '<b>Admit แล้วส่งต่อ</b> = มาทาง ER แล้ว Admit จากนั้นส่งต่อจากหอผู้ป่วย (จำหน่ายแบบ By Transfer หรือมีใบส่งต่อ ไม่นับใบติดตามตามนัด)',
                  '<b>รับส่งต่อเข้า ER</b> = ลงวิธีมาเป็นรับส่งต่อ หรือมีใบรับส่งต่อ'],
            cond: [PERIOD, 'มีใบส่งต่อหลายใบนับครั้งเดียว ไม่นับใบส่งต่อที่ยกเลิก', 'แสดง 6 แห่งแรก ที่เหลือรวมเป็น "อื่น ๆ"'],
            limit: ['ก่อน 9 ต.ค. 2569 นับ Refer out ได้เฉพาะรายที่มีใบส่งต่อ เพราะยังไม่มีการลงผลการรักษาที่ ER',
                    'ไม่มีใบส่งต่อ = ไม่ทราบปลายทางหรือต้นทาง แสดงเป็นแถวแยก',
                    'บางรายลงต้นทางเป็น รพ.บ้านบึงเอง ระบบจะแสดงคำเตือน']
        },

        /* ---------- แท็บสถิติ ---------- */
        stats: {
            title: 'สถิติงานอุบัติเหตุและฉุกเฉิน',
            sql: [['er_chart'], ['er_triage'], ['er_timeslot'], ['er_top10_diagnosis']],
            src: [`${T('er_regist')} เป็นหลัก`, `10 อันดับโรค: ${T('vn_stat')}, ${T('icd101')}, ${T('patient')}`],
            def: [PERIOD, 'กราฟทั้ง 4 นับเป็นครั้ง ยอดรวมเท่ากัน (ตาราง 10 อันดับโรคไม่นับบางกลุ่ม)'],
            cond: ['ปีงบประมาณ = ต.ค.–ก.ย. แสดงรายเดือน', 'กำหนดช่วงเองได้ไม่เกิน 400 วัน (ไม่เกิน 62 วันแสดงรายวัน)'],
            limit: ['ตัวเลขช้าได้ไม่เกิน 5 นาที (10 อันดับโรคไม่เกิน 30 นาที)']
        },
        trend: {
            title: 'จำนวนผู้รับบริการ ER',
            sql: [['er_chart', /bucket/]],
            src: [`${T('er_regist')} (${T('vstdate')}, ${T('er_pt_type')})`],
            def: ['ความสูงแท่ง = ผู้รับบริการทั้งหมด · สีส้ม = อุบัติเหตุ · สีแดง = ผู้ป่วยอื่น', PT],
            limit: [ACCIDENT]
        },
        triage: {
            title: 'ระดับความเร่งด่วน (Triage)',
            sql: [['er_triage']],
            src: [SRC_LEVEL],
            def: [LEVEL, BLACK, 'สีตามป้ายจำแนกผู้ป่วยหน้าห้อง ER'],
            cond: [PERIOD]
        },
        type: {
            title: 'ประเภทผู้ป่วย',
            sql: [['er_chart', /typename/]],
            src: [`${T('er_regist.er_pt_type')}, ${T('ipt')} (Admit)`],
            def: [PT, 'ชี้ที่แท่งเพื่อดูจำนวนระดับ 1–2 และ Admit ของประเภทนั้น'],
            cond: [PERIOD],
            limit: [ACCIDENT]
        },
        shift: {
            title: 'แยกตามเวร',
            sql: [['er_timeslot']],
            src: [T('er_regist.enter_er_time')],
            def: [SHIFT],
            cond: [PERIOD]
        },
        top10: {
            title: '10 อันดับโรค/การวินิจฉัย',
            sql: [['er_top10_diagnosis']],
            src: [`${T('vn_stat.pdx')}, ${T('icd101')} ชื่อโรค, ${T('patient.sex')}`],
            def: ['นับเป็นครั้ง ตามการวินิจฉัยหลัก (ICD-10) ไม่นับโรคร่วม'],
            cond: ['ไม่นับงานบริการ (ทำแผล ฉีดยา ใบรับรองแพทย์)', 'ไม่นับรหัส Z เช่น ทำแผล ตัดไหม วัคซีน ติดตามอาการ', 'ไม่นับรายที่ยังไม่ลงการวินิจฉัย'],
            limit: ['รหัสย่อยต่างกันแยกอันดับกัน เช่น S06.0 กับ S06.00']
        },

        /* ---------- แท็บระยะเวลารอคอย (api/er_wait.php) ---------- */
        w_mast: {
            title: 'ระยะเวลารอคอยและคุณภาพบริการ ER',
            sql: [['er_wait']],
            src: [`${T('er_regist')}, ${T('ovst_service_time')}`, `${T('ipt')}, ${T('referout')}, ${T('lab_head')}, ${T('xray_report')}`],
            def: ['เกณฑ์ สป.: เข้า ER ถึงแพทย์ตรวจ 20 + ตรวจจนเสร็จ 70 + ตรวจเสร็จถึงออกจาก ER 30 = 120 นาที'],
            cond: ['นับตามวันที่มา ER ไม่รวมงานบริการ (ทำแผล ฉีดยา ใบรับรองแพทย์) และ Black',
                   'ไม่เลือกระดับ = ทุกระดับ รวมรายที่ไม่ระบุระดับ',
                   'มี Lab / X-ray = มีใบสั่งภายใน 6 ชม. หลังเข้า ER'],
            limit: ['แต่ละช่วงนับเฉพาะรายที่มีเวลาครบ จำนวนรายของแต่ละช่วงจึงไม่เท่ากัน',
                    'ยอดต่างจากแท็บภาพรวม เพราะไม่นับงานบริการและ Black', 'ตัวเลขช้าได้ไม่เกิน 5 นาที']
        },
        w_axis: {
            title: 'แกนหลัก 20 + 70 + 30 = 120 นาที',
            sql: [['er_wait']],
            src: [`เข้า / ออก ER: ${T('er_regist')}`, SRC_DOC, `ตรวจเสร็จ: ${T('ipt')}, ${T('referout')}, ${T('ovst_service_time')}`],
            def: ['เข้าประตู ER → แพทย์ตรวจ = Door-to-Doctor ชุดเดียวกับแท็บภาพรวม',
                  'ตรวจเสร็จ: Admit = เวลาลงทะเบียน Admit · Refer = เวลาที่ออกใบส่งต่อ · อื่น ๆ = แพทย์ปิดบันทึกครั้งสุดท้าย',
                  'รวมทั้งหมด = เข้า ER ถึงออกจาก ER',
                  MEDIAN, 'ได้ตามเป้า = ร้อยละของรายที่ใช้เวลาไม่เกินเกณฑ์',
                  'ช่องแรกแสดงเป้าตามระดับของ รพ. คู่กับเกณฑ์ สป. 20 นาที'],
            limit: [NURSE_ORDER, 'ผู้ป่วยกลับบ้าน: เวลาที่แพทย์ปิดบันทึกอาจไม่ใช่เวลาที่ตรวจเสร็จจริง',
                    'ไม่นับเวลาที่ติดลบหรือนานผิดปกติ (เกิน 12 ชม. ต่อช่วง หรือรวมเกิน 1 วัน)']
        },
        w_sub: {
            title: 'จุดที่ผู้ป่วยรอ',
            sql: [['er_wait']],
            src: [`คัดกรอง: ${T('ovst_service_time')} ที่จุด 011`, `Lab: ${T('lab_head')}, Admit: ${T('ipt')}`],
            def: ['รอคัดกรอง = เข้า ER ถึงเริ่มคัดกรอง',
                  'รอตรวจ = เริ่มคัดกรองถึงแพทย์ตรวจ',
                  'รอผล Lab = ห้อง Lab รับสิ่งส่งตรวจถึงผลออกครบทุกใบ',
                  'Admit → ออกจาก ER = ลงทะเบียน Admit ถึงออกจาก ER'],
            limit: ['ราว 20% แพทย์ตรวจก่อนคัดกรอง (เช่น ระดับ 1) นับรอตรวจเป็น 0 นาที',
                    'รอผล Lab ไม่รวมช่วงสั่งจนถึงห้อง Lab รับ (ราว 8 นาที)',
                    'รอ X-ray: ระบบไม่บันทึกเวลาถ่ายภาพและอ่านผล',
                    'ไม่มีเวลาที่ผู้ป่วยถึงหอผู้ป่วย จึงวัดได้ถึงตอนออกจาก ER']
        },
        w_kpi: {
            title: 'ผู้ป่วย Admit และช่วงเวลาที่คนมาก',
            sql: [['er_wait']],
            src: [`${T('er_regist')}, ${T('ipt')}`],
            def: ['เวลาอยู่ใน ER = Median ตั้งแต่เข้า ER ถึงออกจาก ER ของผู้ป่วย Admit',
                  'Admit เสร็จภายใน 120 นาที = ร้อยละของผู้ป่วย Admit ที่ออกจาก ER ภายใน 120 นาที',
                  'ช่วงผู้ป่วยมากที่สุด = ชั่วโมงที่มีผู้ป่วยมาถึงมากที่สุด รวมทุกวันที่เลือก'],
            limit: ['ผู้ป่วย Admit ที่ไม่มีเวลาออกจาก ER ไม่ถูกนำมาคิดเวลา']
        },
        w_lvl: {
            title: 'รอตรวจ ตามระดับความเร่งด่วน',
            sql: [['er_wait']],
            src: [SRC_LEVEL],
            def: ['แท่ง = Median เวลารอตรวจ (เริ่มคัดกรองถึงแพทย์ตรวจ)', 'ระดับที่รุนแรงกว่าควรรอสั้นกว่า'],
            cond: ['ไม่แสดงรายที่ไม่ระบุระดับ']
        },
        w_hour: {
            title: 'ผู้ป่วย ER ตามชั่วโมงที่มาถึง',
            sql: [['er_wait']],
            src: [T('er_regist.enter_er_time')],
            def: ['แท่ง = จำนวนรายที่มาถึงในชั่วโมงนั้น รวมทุกวันที่เลือก', 'เส้น = Median เวลารอตรวจของผู้ที่มาในชั่วโมงนั้น']
        },
        w_trend: {
            title: 'แนวโน้มเวลารอก่อนพบแพทย์',
            sql: [['er_wait']],
            src: [`${T('er_regist')}, ${T('ovst_service_time')}`],
            def: ['แท่ง = Median เวลาเข้า ER ถึงแพทย์ตรวจ', 'เส้น = Median ของรอคัดกรอง และรอตรวจ (Median ของสองช่วงบวกกันไม่เท่ากับแท่งพอดี)'],
            cond: ['ช่วงไม่เกิน 62 วันแสดงรายวัน ยาวกว่านั้นหรือปีงบแสดงรายเดือน']
        }
    };

    // คำอธิบายชื่อตาราง/คอลัมน์/รหัสของ HOSxP — ใส่ต่อท้าย <code> ครั้งแรกที่พบในแต่ละหน้าต่าง ทุกหน้าที่ใช้หน้าต่างนี้
    // ไม่พบชื่อเต็ม (ตาราง.คอลัมน์) → ใช้คำอธิบายของคอลัมน์ · ชื่อที่ไม่มีในรายการแสดงตามเดิม
    const GLOSS = {
        ovst: 'ข้อมูลการมารับบริการผู้ป่วยนอก 1 แถว = 1 visit', vstdate: 'วันที่มารับบริการ', 'ovst.vsttime': 'เวลาลงทะเบียน',
        an: 'เลขผู้ป่วยใน มีค่า = Admit', main_dep: 'แผนกหลักของ visit', cur_dep: 'แผนกที่ผู้ป่วยอยู่ล่าสุด',
        ovstist: 'วิธีมารับบริการ เช่น มาเอง มาตามนัด รับส่งต่อ', pttype: 'สิทธิการรักษา',
        'pttype.hipdata_code': 'รหัสกลุ่มสิทธิมาตรฐาน', pcode: 'รหัสกลุ่มสิทธิ เช่น UC เบิกได้',
        ovst_service_time: 'เวลาแต่ละขั้นบริการของ visit เช่น ซักประวัติ พบแพทย์ ห้องยา', depcode: 'รหัสแผนก',
        'OPD-SCREEN': 'ขั้นซักประวัติ', 'OPD-DOCTOR': 'ขั้นแพทย์ตรวจ', 'OPD-RX-ENTRY': 'ห้องยารับใบสั่งยา',
        'OPD-RX-DISPENSE': 'จ่ายยาให้ผู้ป่วย', begin_time: 'เวลาเริ่มขั้นบริการ',
        opd_dep_queue: 'บันทึกการส่งผู้ป่วยไปแผนก เวลาส่ง / รับคิว / เสร็จ', kskdepartment: 'รายชื่อแผนก / จุดบริการ',
        service_time: 'เวลาบริการแต่ละจุดของ visit (จุดละครั้ง)', 'service_time.service2': 'เวลาแพทย์กดเริ่มตรวจ',
        oapp: 'ใบนัดหมาย', visit_vn: 'visit ที่มาตามนัดใบนี้', 'oapp.clinic': 'คลินิกที่นัด', 'oapp.depcode': 'แผนกที่นัด',
        nexttime: 'เวลานัด', nextdate: 'วันนัด', clinic: 'รายชื่อคลินิก',
        patient: 'ทะเบียนผู้ป่วยของ รพ.', sex: 'เพศ', birthday: 'วันเกิด', 'patient.death': 'สถานะเสียชีวิต',
        firstday: 'วันที่มา รพ. ครั้งแรก', nationality: 'สัญชาติ',
        er_regist: 'ทะเบียนผู้ป่วยห้องฉุกเฉิน', enter_er_time: 'เวลาเข้า ER', leave_datetime: 'เวลาออกจาก ER',
        er_emergency_level_id: 'ระดับความเร่งด่วน (Triage)', er_emergency_type: 'ประเภทความเร่งด่วนที่ ER เลือก',
        export_code: 'รหัสระดับมาตรฐานของประเภท', er_pt_type: 'ประเภทผู้ป่วย ER', er_dch_type: 'ผลการรักษาที่ ER', er_leave_status: 'สถานะผู้ป่วยออกจากห้อง ER',
        door_to_doctor_second: 'วินาทีจากเข้า ER ถึงพบแพทย์ที่ HOSxP คำนวณ',
        lab_head: 'ใบสั่งตรวจแล็บ (เวลาสั่ง / รับสิ่งส่งตรวจ)', lab_order: 'รายการแล็บที่สั่ง',
        xray_report: 'ใบสั่ง X-Ray / Ultrasound', xray_head: 'ใบสั่ง X-Ray', xray_items: 'รายการ X-Ray',
        request_date: 'วันที่ส่งตรวจ', order_date: 'วันที่สั่ง',
        opitemrece: 'รายการยา เวชภัณฑ์ ค่าบริการที่สั่งใน visit', drugitems: 'รายชื่อยา', did: 'รหัสยามาตรฐาน 24 หลัก',
        opdscreen: 'ข้อมูลซักประวัติ (สัญญาณชีพ อาการ)', hpi: 'ประวัติการเจ็บป่วยปัจจุบันที่พยาบาลจด', pmh: 'ประวัติการเจ็บป่วยในอดีต',
        ovstdiag: 'การวินิจฉัยของ visit', vn_stat: 'สรุปข้อมูลแต่ละ visit', pdx: 'การวินิจฉัยหลัก', icd101: 'รายชื่อโรค ICD-10',
        ipt: 'ข้อมูลการ Admit 1 แถว = 1 AN', regdate: 'วันที่ Admit', regtime: 'เวลา Admit', dchdate: 'วันที่จำหน่าย',
        dchtype: 'วิธีจำหน่าย', ward: 'หอผู้ป่วย', plan_admit: 'Admit ตามแผน (นัดนอน)', bedcount: 'จำนวนเตียง',
        ward_active: 'หอผู้ป่วยที่เปิดใช้งาน', an_stat: 'สรุปข้อมูลผู้ป่วยในแต่ละ AN', 'an_stat.admdate': 'จำนวนวันนอน',
        iptdiag: 'การวินิจฉัยผู้ป่วยใน', iptoprt: 'หัตถการผู้ป่วยใน', ipt_newborn: 'ข้อมูลทารกแรกเกิด',
        ipt_labour_infant: 'ทารกจากการคลอด',
        referout: 'ใบส่งต่อผู้ป่วยออก', referin: 'ใบรับส่งต่อผู้ป่วยเข้า', refer_hospcode: 'รหัสสถานพยาบาลปลายทาง / ต้นทาง',
        refer_date: 'วันที่ส่งต่อ', refer_time: 'เวลาส่งต่อ', rfrcs: 'เหตุผลการส่งต่อ', hospcode: 'ทะเบียนสถานพยาบาล',
        opdconfig: 'ค่าตั้งค่าของ รพ. (รหัส รพ.)',
        operation_list: 'รายการผ่าตัด', doctor_operation: 'หัตถการที่แพทย์ทำ', operation_date: 'วันที่ผ่าตัด',
        dtmain: 'งานทันตกรรม', pregnancy: 'ตรวจฟันหญิงตั้งครรภ์', dttm: 'รายการหัตถการทันตกรรม',
        health_med_service: 'บริการแพทย์แผนไทย', health_med_operation_item: 'หัตถการแพทย์แผนไทย',
        physic_list: 'บริการกายภาพบำบัด', physic_items: 'รายการกายภาพบำบัด', physic_plan: 'แผนการกายภาพบำบัด',
        person: 'ทะเบียนประชากรในเขตรับผิดชอบ', birthdate: 'วันเกิด', death_date: 'วันที่เสียชีวิต',
        person_anc: 'ทะเบียนหญิงตั้งครรภ์', anc_register_date: 'วันที่ลงทะเบียนฝากครรภ์', labor_date: 'วันคลอด',
        labour_hospcode: 'สถานที่คลอด', person_anc_service: 'การมาฝากครรภ์แต่ละครั้ง', anc_service_date: 'วันที่มาฝากครรภ์',
        person_anc_lab: 'ผลแล็บฝากครรภ์', person_anc_classifying: 'การจำแนกความเสี่ยงหญิงตั้งครรภ์',
        person_anc_other_precare: 'บริการระหว่างตั้งครรภ์อื่น ๆ', person_anc_preg_care: 'บันทึกการดูแลการตั้งครรภ์',
        'post_labor_service1–3_date': 'วันตรวจหลังคลอดครั้งที่ 1–3', pa_week: 'อายุครรภ์ (สัปดาห์)',
        person_vaccine: 'วัคซีนที่ประชากรในเขตได้รับ', ovst_vaccine: 'วัคซีนที่ฉีดใน visit', thalassaemia_result: 'ผลตรวจธาลัสซีเมีย'
    };
    function gloss(term) {
        if (GLOSS[term]) return GLOSS[term];
        if (term.startsWith('config/')) return 'ไฟล์ตั้งค่าของเว็บนี้ ไม่ใช่ HOSxP';
        const col = term.slice(term.lastIndexOf('.') + 1);
        return term.includes('.') ? GLOSS[col] : undefined;
    }
    function addGloss(body) {
        const seen = new Set();
        body.querySelectorAll('code').forEach(c => {
            const t = c.textContent.trim(), g = gloss(t);
            if (!g || seen.has(t)) return;
            seen.add(t);
            c.insertAdjacentHTML('afterend', ` <span class="er-gloss">(${g})</span>`);
        });
    }

    /* ---------- คำสั่ง SQL สำหรับเจ้าหน้าที่ IT (login เท่านั้น) ----------
     * info.sql = [[ชื่อไฟล์ api, เลือกคำสั่ง (regex), เลือก URL (regex)], …] · SQL มาจากเซิร์ฟเวอร์ตอนกดเปิด (config/sql_view.php)
     * ใช้ URL ล่าสุดที่หน้านี้เรียก วันที่ใน SQL จึงตรงกับที่เลือกบนหน้า */
    const calls = [];
    new PerformanceObserver(l => l.getEntries().forEach(e => {
        if (/\/api\/\w+\.php/.test(e.name) && !e.name.includes('_sql=1')) calls.push(e.name);
        if (calls.length > 300) calls.shift();
    })).observe({ type: 'resource', buffered: true });

    function lastCall(api, urlRe) {
        const hit = calls.filter(u => u.includes('/api/' + api + '.php') && (!urlRe || urlRe.test(u)));
        const period = window.bbhPeriod && window.bbhPeriod.query();   // การ์ดแนวโน้มเรียก API เดียวกันหลายช่วง → เอาช่วงที่เลือก
        return hit.filter(u => period && u.includes(period)).pop() || hit.pop();
    }

    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const thDate = d => new Date(d + 'T00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    const EDIT = /'\d{4}-\d\d-\d\d'|\bCURRENT_DATE\b/g;

    function dedent(sql) {
        const lines = sql.replace(/\t/g, '    ').replace(/\r/g, '').replace(/^\s*\n/, '').trimEnd().split('\n');
        const pad = Math.min(...lines.slice(1).filter(l => l.trim()).map(l => l.search(/\S/)), Infinity);
        return lines.map((l, i) => i ? l.slice(pad === Infinity ? 0 : pad) : l.trimStart()).join('\n') + ';';
    }

    // จุดที่ต้องแก้ของคำสั่งหนึ่ง: วันที่แต่ละค่า + คอลัมน์/บทบาทที่ใช้
    function editPoints(sql) {
        const out = new Map();
        for (const m of sql.matchAll(EDIT)) {
            if (m[0] === 'CURRENT_DATE') {
                out.set(m[0], new Set(['วันนี้ · ดูวันอื่นให้แทนด้วย DATE \'ปี-เดือน-วัน\'']));
                continue;
            }
            const before = sql.slice(0, m.index), after = sql.slice(m.index + m[0].length);
            const role = /BETWEEN\s+(DATE\s+|CAST\()?$/i.test(before) || /^ AS date\) AS s(tart_date)?\b/i.test(after) ? 'วันเริ่ม'
                : /BETWEEN\s+\S*'[\d-]+'\S*( AS date\))?\s+AND\s+(DATE\s+|CAST\()?$/i.test(before) || /^ AS date\)\s*\+ 1/i.test(after) ? 'วันสิ้นสุด (รวมวันนั้นด้วย)'
                : /<\s*(CAST\()?$/.test(before) || /^ AS date\)(, CURRENT_DATE \+ 1\))? AS (u|e|end_date)\b/i.test(after) ? 'วันถัดจากวันสุดท้าย (ไม่รวมวันนั้น)'
                : />=\s*(CAST\()?$/.test(before) ? 'วันเริ่ม' : 'วันที่ที่ดู';
            const col = (before.match(/([\w.]+)\s*(?:BETWEEN\s+(?:\S+\s+AND\s+)?|[<>=]+\s*)(?:CAST\()?$/i) || [])[1];
            if (!out.has(m[0])) out.set(m[0], new Set());
            out.get(m[0]).add(role + (col ? ' ของ ' + col : ''));
        }
        return [...out].map(([v, roles]) =>
            `<li><mark>${v}</mark> ${v[0] === "'" ? '(' + thDate(v.slice(1, -1)) + ') ' : ''}= ${[...roles].join(', ')}</li>`).join('');
    }

    function sqlHtml(list) {
        const all = list.map(q => q.sql).join('\n');
        const tips = [
            'วิธีง่ายที่สุด: เลือกวันที่/ช่วงเวลาบนหน้าเว็บก่อน แล้วเปิดหน้าต่างนี้ใหม่ วันที่ในคำสั่งจะเปลี่ยนตามให้เอง คัดลอกไปรันได้ทันที',
            'ถ้าแก้เอง: แก้เฉพาะ<mark>ส่วนที่ไฮไลต์</mark> ใช้ปี ค.ศ. รูปแบบ <mark>\'ปี-เดือน-วัน\'</mark> เช่น 3 ธ.ค. 2569 = \'2026-12-03\' และค่าเดียวกันต้องแก้ให้ครบทุกจุด',
            'ดูวันเดียว: ใส่วันเริ่มและวันสิ้นสุดเป็นวันเดียวกัน · ถ้าวันที่ในคำสั่งห่างกัน ให้เลื่อนทุกค่าไปเท่า ๆ กัน'
        ];
        if (/\b(main_dep|cur_dep|depcode|dep_code|ward)\b[^\n]{0,12}\bIN\s*\(\s*'/i.test(all)) tips.push('ตัวเลขใน IN (…) คือรหัสแผนก/หอผู้ป่วย แก้เมื่อต้องการดูเฉพาะบางแผนก (ชื่อดูที่ตาราง kskdepartment / ward)');
        if (list.some(q => !/\b(COUNT|SUM|AVG)\s*\(/i.test(q.sql))) tips.push('คำสั่งที่ได้ผลเป็นรายแถว (ไม่มี COUNT/SUM) เว็บนำแถวไปนับต่อ ตัวเลขบนการ์ดจึงไม่ใช่จำนวนแถวโดยตรง');
        tips.push('รันกับฐาน HOSxP (PostgreSQL) เป็นคำสั่งอ่านอย่างเดียว · ข้อมูลของวันนี้เปลี่ยนตลอด ผลอาจต่างจากหน้าเว็บเล็กน้อย ให้ทดสอบกับวันที่ผ่านมาแล้ว');
        return `<h5>ก่อนนำไปทดสอบ</h5><ul>${tips.map(t => `<li>${t}</li>`).join('')}</ul>` + list.map((q, i) => {
            const pts = editPoints(q.sql);
            return `<div class="er-sql-q">
                <div class="er-sql-bar"><b>คำสั่งที่ ${i + 1}/${list.length}</b> <span>${esc(q.at)}</span>
                    <button type="button" class="er-sql-copy"><i class="fa-regular fa-copy" aria-hidden="true"></i> <span aria-live="polite">คัดลอก</span></button></div>
                ${pts ? `<ul>${pts}</ul>` : ''}
                <pre tabindex="0" aria-label="คำสั่ง SQL ที่ ${i + 1}">${esc(dedent(q.sql)).replace(EDIT, '<mark>$&</mark>')}</pre></div>`;
        }).join('');
    }

    async function loadSql(box, specs) {
        box.textContent = 'กำลังโหลดคำสั่ง SQL…';
        try {
            const parts = await Promise.all(specs.map(async ([api, sqlRe, urlRe]) => {
                const url = lastCall(api, urlRe);
                if (!url) return [];
                const res = await fetch(url + (url.includes('?') ? '&' : '?') + '_sql=1');
                const d = await res.json();
                if (!d.queries) throw new Error(d.error);
                return d.queries.filter(q => (!sqlRe || sqlRe.test(q.sql)) && !/^\s*SELECT depcode, department FROM kskdepartment\s*$/.test(q.sql));
            }));
            const list = parts.flat();
            if (list.length) box.innerHTML = sqlHtml(list);
            else box.textContent = 'ยังไม่มีข้อมูลของส่วนนี้บนหน้า รอให้ตัวเลขโหลดเสร็จแล้วเปิดใหม่';
        } catch (e) {
            box.textContent = 'โหลดคำสั่ง SQL ไม่สำเร็จ ลองเปิดใหม่อีกครั้ง หรือเข้าสู่ระบบใหม่';
        }
    }

    function addSql(body, specs) {
        if (!specs || !document.querySelector('[data-provider-logged-in="1"]')) return;
        body.insertAdjacentHTML('beforeend', `<details class="er-sql"><summary><i class="fa-solid fa-code" aria-hidden="true"></i> คำสั่ง SQL (สำหรับเจ้าหน้าที่ IT)</summary><div class="er-sql-box"></div></details>`);
        const det = body.lastElementChild, box = det.querySelector('.er-sql-box');
        det.addEventListener('toggle', () => { if (det.open && !box.querySelector('pre')) loadSql(box, specs); });
        box.addEventListener('click', e => {
            const b = e.target.closest('.er-sql-copy');
            if (!b) return;
            // เว็บภายใน รพ. เป็น http → navigator.clipboard ใช้ไม่ได้ จึงเลือกข้อความแล้วสั่ง copy
            getSelection().selectAllChildren(b.closest('.er-sql-q').querySelector('pre'));
            b.querySelector('span').textContent = document.execCommand('copy') ? 'คัดลอกแล้ว' : 'กด Ctrl+C';
        });
    }

    let dlg;
    function build() {
        dlg = document.createElement('dialog');
        dlg.className = 'er-info-dlg';
        dlg.setAttribute('aria-labelledby', 'er-info-title');
        dlg.innerHTML = `
            <header class="er-info-head">
                <span class="er-ico" aria-hidden="true"><i class="fa-solid fa-circle-info"></i></span>
                <h3 id="er-info-title"></h3>
                <button type="button" class="er-info-close" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
            </header>
            <div class="er-info-body"></div>`;
        (document.querySelector('.content-wrapper') || document.body).appendChild(dlg);   // ได้สีธีม .er-theme
        dlg.querySelector('.er-info-close').addEventListener('click', () => dlg.close());
        dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // คลิกพื้นหลังเพื่อปิด
    }

    function open(key) {
        if (!INFO[key]) return;
        const info = { ...INFO[key], calc: INFO[key].calc?.() };
        if (!dlg) build();
        dlg.querySelector('#er-info-title').textContent = 'ที่มาของข้อมูล: ' + info.title;
        dlg.querySelector('.er-info-body').innerHTML = ORDER
            .filter(k => info[k] && info[k].length)
            .map(k => [k, LABELS[k]])
            .map(([k, [icon, label]]) => `
                <section class="er-info-sec">
                    <h4><i class="fa-solid fa-${icon}" aria-hidden="true"></i> ${label}</h4>
                    ${typeof info[k] === 'string' ? info[k] : `<ul>${info[k].map(t => `<li>${t}</li>`).join('')}</ul>`}
                </section>`).join('');
        addGloss(dlg.querySelector('.er-info-body'));
        addSql(dlg.querySelector('.er-info-body'), info.sql);
        dlg.querySelector('.er-info-body').scrollTop = 0;
        if (!dlg.open) dlg.showModal();
    }

    // ปุ่มอยู่ทั้งในการ์ดรายวันและกราฟ → จับที่ document · stopPropagation ไม่ให้ไปเปิดรายชื่อของการ์ดที่ปุ่มอยู่
    document.addEventListener('click', e => {
        const b = e.target.closest('.er-info-btn[data-info]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        open(b.dataset.info);
    }, true);

    window.erInfo = { open };
})();
