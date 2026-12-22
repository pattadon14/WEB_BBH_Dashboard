/* ปุ่ม (i) ข้างหัวข้อหน้า ER → หน้าต่างอธิบายที่มาของข้อมูล: ตาราง HOSxP, เงื่อนไข, นิยาม/ตัวชี้วัด, ข้อจำกัด, แนวคิด
 * ปุ่ม: <button type="button" class="er-info-btn" data-info="<key>" aria-label="..."> ในหัวข้อ (pages/ER_detail.php)
 * เนื้อหาเขียนตามโค้ดจริง — ถ้าแก้ SQL/นิยามใน config/er.php หรือ api/er_*.php ให้แก้ข้อความที่นี่ด้วย
 * ข้อความคงที่ทั้งหมด (ไม่มีค่าจากผู้ใช้/ฐานข้อมูล) จึงใส่เป็น HTML ได้ */
(function () {
    'use strict';

    const T = s => `<code>${s}</code>`;   // ชื่อตาราง/คอลัมน์

    // ป้ายหัวข้อย่อยของทุกหน้าต่าง (เรียงตามนี้ ไม่มีข้อมูลก็ข้าม)
    const LABELS = {
        src:   ['database', 'ที่มาของข้อมูล'],
        cond:  ['filter', 'เงื่อนไขการนับ'],
        def:   ['ruler', 'นิยามและตัวชี้วัด'],
        calc:  ['calculator', 'ตัวอย่างการคำนวณ (ตัวเลขบนหน้าตอนนี้)'],   // ฟังก์ชัน คืนรายการข้อความตอนเปิดหน้าต่าง
        limit: ['triangle-exclamation', 'ข้อจำกัดที่ควรรู้'],
        idea:  ['lightbulb', 'แนวคิด']
    };

    const SCREENED = `ER คัดกรองแล้ว = มีเวลาเข้า ER (${T('enter_er_time')}) มีระดับความเร่งด่วน และมีประเภทผู้ป่วย`;
    const LEVEL = `ระดับ = ${T('er_emergency_type.export_code')} ของประเภทที่เลือก ถ้าไม่มีใช้ ${T('er_regist.er_emergency_level_id')}
        (รหัสประเภทของบ้านบึงไม่เรียงตามความรุนแรง เช่น 1 = Emergency, 2 = Resuscitation จึงต้องแปลงผ่าน export_code)
       , ประเภท 6 = Black (เสียชีวิต), ไม่มีทั้งสองค่า = ไม่ระบุระดับ`;
    const DCH = `ผลจำหน่าย (เรียงตามลำดับการตัดสิน): <b>Admit</b> = ${T('er_dch_type')} 3 หรือมีรายการ Admit ใน ${T('ipt')} ของ visit นี้
        → <b>Refer</b> = ${T('er_dch_type')} 2 หรือมีใบส่งต่อ ${T('referout')} ที่ออกจากจุด ER (ไม่นับใบที่ยกเลิก)
        → นอกนั้นตาม ${T('er_dch_type')}: 1 กลับบ้าน, 6 ไม่รอตรวจ, 7 หนีกลับ, 8 ปฏิเสธการรักษา, ว่าง = ยังไม่ลงผล,
        ที่เหลือ (5 สังเกตอาการ, 4/9/10 เสียชีวิต, รหัสอื่น) = ผลจำหน่ายอื่น ๆ`;
    const PT = `ประเภทผู้ป่วย ${T('er_regist.er_pt_type')}: 1 ฉุกเฉิน (ไม่ใช่อุบัติเหตุ), 2 อุบัติเหตุ, 3 ตรวจโรคทั่วไป,
        4 บริการอื่น (ทำแผล ฉีดยา ใบรับรองแพทย์), 5 ทำแผล (ลงทะเบียน ER)`;
    const SHIFT = `เวรตามชั่วโมงของเวลาเข้า ER (${T('enter_er_time')}): ดึก 00:00–07:59, เช้า 08:00–15:59, บ่าย 16:00–23:59`;
    const D2D = `Door-to-Doctor = นาทีจากเข้า ER ถึง "การกระทำแรกของแพทย์" ใช้เวลาที่เร็วที่สุดของ
        แพทย์กดเริ่มตรวจ (${T('ovst_service_time')} OPD-DOCTOR ครั้งแรกของแพทย์ ไม่นับวิชาชีพอื่น), สั่ง Lab (${T('lab_head')}),
        สั่ง X-ray (${T('xray_report')}) และสั่งยา (${T('opitemrece')} + ${T('drugitems')})
       , แต่ละแหล่งนับเฉพาะ 0–240 นาทีหลังเข้า ER`;
    const REFER_IN = `Refer in = วิธีมา ${T('ovst.ovstist')} 04 (รับส่งต่อ) หรือมีใบรับส่งต่อ ${T('referin')} ของ visit นี้`;
    const ACCIDENT_GAP = `"อุบัติเหตุ" นับตามประเภทที่ ER เลือก (${T('er_pt_type')} = 2) ไม่ใช่ตามการวินิจฉัย
       , ข้อมูล 1 ต.ค.–18 พ.ย. 2569 มีอีกราว 630 ครั้งที่การวินิจฉัยหลักเป็นการบาดเจ็บ (รหัส S/T) แต่ลงประเภทอื่น
        ต้นแบบ er-dashboard นับตามรหัสการวินิจฉัย S/T/V จึงได้ตัวเลขสูงกว่าราว 18%`;
    const PERIOD = `ตามช่วงเวลาที่เลือกด้านบน (วันนี้ / เดือนนี้ / ปีงบประมาณ ต.ค.–ก.ย. / กำหนดเอง ไม่เกิน 400 วัน)
        นับตามวันที่มารับบริการ (${T('er_regist.vstdate')})`;

    // หน้าอื่น (เช่น OPD) ใช้หน้าต่างเดียวกันโดยตั้ง window.BBH_INFO = { key: { title, sql, src, cond, def, limit, idea } } ก่อนโหลดไฟล์นี้
    const INFO = window.BBH_INFO || {
        mast: {
            title: 'ผู้มารับบริการ ER (หัวหน้า)',
            sql: [['er_today_summary']],
            src: [`${T('er_regist')} ทะเบียนผู้ป่วย ER ของ HOSxP (1 แถว = 1 visit ที่ผ่าน ER)`],
            cond: ['นับทุก visit ของวันที่เลือก',
                   'เทียบกับวันเดียวกันของสัปดาห์ก่อน ถ้าดูวันนี้จะนับถึงเวลาเดียวกัน เพื่อให้เทียบกันได้ระหว่างวัน'],
            limit: ['ดูวันนี้: ตัวเลขรีเฟรชทุก 60 วินาที และยังเพิ่มขึ้นจนจบวัน'],
            idea: ['ตอบคำถามแรกของหัวหน้า ER: วันนี้คนมากหรือน้อยกว่าปกติ']
        },
        sec1: {
            title: '1 ภาพรวม ER',
            sql: [['er_today_summary']],
            src: [`${T('er_regist')} (visit ER, เวลาเข้า/ออก ER, ระดับ, ประเภท)`,
                  `${T('ovst')} (วิธีมา ${T('ovstist')}, แผนกปัจจุบัน ${T('cur_dep')})`,
                  `เวลาพบแพทย์: ${T('ovst_service_time')}, ${T('lab_head')}, ${T('xray_report')}, ${T('opitemrece')}`],
            cond: ['ผู้มารับบริการ = ทุก visit ของวันที่เลือก นับเป็นครั้ง และนับคนจาก HN ไม่ซ้ำ',
                   `EMS นำส่ง = วิธีมา ${T('ovstist')} 09 FR, 10 BLS, 11 ALS`,
                   `ช่อง "ตอนนี้" (แสดงเฉพาะเมื่อดูวันนี้) = ยังไม่มีเวลาออกจาก ER (${T('leave_datetime')} ว่าง)
                    และแผนกปัจจุบันเป็น ER (011, 040, 065) และเข้า ER ภายใน 24 ชม.`],
            def: ['ระดับ 1–2 ตอนนี้: ' + LEVEL,
                  'ยังไม่พบแพทย์ = ยังไม่มีเวลาแพทย์จากแหล่งใดเลย ตามนิยาม Door-to-Doctor (ส่วนที่ 2)',
                  'อยู่เกิน 2 ชม. (เกณฑ์ สป. 120 นาที) / อยู่นานสุด = เวลาตั้งแต่เข้า ER ถึงตอนนี้'],
            limit: ['ลืมลงเวลาออกจาก ER แต่ย้ายแผนกแล้ว = ไม่นับว่าอยู่ใน ER',
                    'ไม่ย้ายแผนกและไม่ลงเวลาออก = ค้างในช่อง "ตอนนี้" จนครบ 24 ชม.',
                    '"ยังไม่พบแพทย์" อาจพบแพทย์แล้วแต่ยังไม่มีการกด/สั่งใด ๆ ในระบบ'],
            idea: ['ดูภาระงานและความเสี่ยงใน ER ขณะนี้ เพื่อจัดกำลังคนและเร่งรายที่รอนาน', 'คลิกช่องเพื่อดูรายชื่อ (ต้อง login)']
        },
        d2d: {
            title: '2 Door-to-Doctor',
            sql: [['er_d2d']],
            src: [`${T('er_regist.enter_er_time')} เวลาเข้า ER`, `${T('ovst_service_time')}, ${T('lab_head')}, ${T('xray_report')}, ${T('opitemrece')} + ${T('drugitems')}`],
            cond: [`เฉพาะ visit ที่ ${SCREENED}`, 'แยกระดับ 1–5 (ไม่รวม Black)'],
            def: [D2D, LEVEL,
                  'ค่าเฉลี่ย = เฉลี่ยนาทีของรายที่มีเวลาพบแพทย์',
                  'ทันเป้า = เวลา ≤ เป้าของระดับ: ระดับ 1–2 ≤ 5 นาที, 3 ≤ 30, 4 ≤ 60, 5 ≤ 120 นาที'],
            limit: [`ไม่ใช้ ${T('door_to_doctor_second')} ของ HOSxP เพราะลงไว้แค่ราว 17% ของ visit`,
                    'ใบสั่ง Lab / X-ray ราว 70% พยาบาลเป็นผู้คีย์ ถ้าสั่งตาม protocol ก่อนแพทย์พบ ค่าที่ได้จะต่ำกว่าจริง (รอหน้างาน ER ยืนยัน)',
                    'รายที่ไม่มีเวลาแพทย์เลยไม่นำมาเฉลี่ย ดูจำนวนในบรรทัด "มีเวลาพบแพทย์ x จาก y ราย"'],
            idea: ['เวลาแพทย์กดเริ่มตรวจใช้แหล่งเดียวกับหน้า OPD (ตรวจกับข้อมูลจริง 19 ธ.ค. 2569)', 'คลิกแถวเพื่อดูรายชื่อระดับนั้น']
        },
        los: {
            title: '3 Length of Stay',
            sql: [['er_los']],
            src: [`${T('er_regist')} (${T('enter_er_time')}, ${T('leave_datetime')})`, `${T('ipt')} เวลาลงทะเบียน Admit (${T('regdate')} + ${T('regtime')})`, `${T('referout')} เวลาส่งต่อ (${T('refer_date')} + ${T('refer_time')})`],
            cond: [`เฉพาะ visit ที่ ${SCREENED}`, 'LOS ไม่นับงานบริการ (ประเภท 4, 5 ทำแผล ฉีดยา)',
                   'นับเฉพาะค่า 0–1,440 นาที (ติดลบหรือเกิน 1 วัน = บันทึกผิด)'],
            def: ['LOS = เวลาออกจาก ER − เวลาเข้า ER, แสดงค่าเฉลี่ย มัธยฐาน และจำนวนที่เกิน 2 ชม. (เกณฑ์ สป. 120 นาที แถบสี) / 4 ชม.',
                  'เข้า ER ถึง Admit = ถึงเวลาลงทะเบียน Admit, เข้า ER ถึง Refer = ถึงเวลาใบส่งต่อใบแรก (ผลจำหน่าย = Refer)',
                  'รอเกินเกณฑ์ = เกิน 120 นาที (เกณฑ์ boarding ชุดเดียวกับต้นแบบ)'],
            limit: [`${T('leave_datetime')} ลงไว้ราว 89% ของ visit, รายที่ไม่มีไม่นำมาคิด`,
                    'เวลาลงทะเบียน Admit อาจไม่ใช่เวลาที่ผู้ป่วยออกจาก ER จริง (รอเตียง / รอย้าย)',
                    'แถว Admit / Refer นับเฉพาะรายที่มีเวลา แต่รายชื่อที่คลิกแสดงทุกรายของวัน'],
            idea: ['ER แออัดเมื่อผู้ป่วยค้างนาน โดยเฉพาะรายที่รอ Admit / Refer']
        },
        sec4: {
            title: '4 ระดับความเร่งด่วน',
            sql: [['er_today_summary']],
            src: [`${T('er_regist')} + ${T('er_emergency_type')}`, `${T('ovst.ovstist')}, ${T('referin')}, ${T('referout')} (การส่งต่อ)`],
            cond: ['ทุก visit ของวันที่เลือก (รวม Black และไม่ระบุระดับ) แถบสีรวมได้ยอดทั้งหมด'],
            def: [LEVEL, REFER_IN,
                  'Refer out = ผลจำหน่าย Refer (ดูส่วนที่ 7), Refer รวม = รับเข้าหรือส่งออก visit ที่มีทั้งสองนับครั้งเดียว'],
            limit: [`ใช้ export_code ของประเภท (ลงไว้ 99%) ก่อน ${T('er_emergency_level_id')} (ว่างราว 20%) ถ้าสองค่าขัดกันเชื่อ export_code`,
                    'Refer in ของหน้านี้สูงกว่าต้นแบบ เพราะต้นแบบนับเฉพาะวิธีมา 04 แต่บางรายมีใบรับส่งต่อโดยลงวิธีมาอื่น (เช่น ALS)'],
            idea: ['สัดส่วนระดับ 1–2 บอกความหนักของงานได้ดีกว่ายอดรวม']
        },
        sec5: {
            title: '5 ประเภทผู้ป่วย',
            sql: [['er_today_summary']],
            src: [`${T('er_regist.er_pt_type')} (ชื่อจากตาราง ${T('er_pt_type')} ย่อให้อ่านง่าย)`],
            cond: ['ทุก visit ของวันที่เลือก, การ์ดรวมประเภท 4 และ 5 เป็น "รับบริการอื่น"',
                   `ห้องทำแผลทั้งหมด = visit ที่ผ่านแผนก 078 หรือ 047 (${T('ovst')}, ${T('opd_dep_queue')}) ยอดเดียวกับการ์ดหน้าแรก ไม่รวมในยอด ER เพราะส่วนใหญ่ไม่ได้ลงทะเบียน ER`],
            def: [PT],
            limit: ['เป็นประเภทที่เจ้าหน้าที่เลือกตอนลงทะเบียน ไม่ได้มาจากการวินิจฉัย มีบางรายลงไม่ตรง เช่น "ตรวจโรคทั่วไป" แต่ระดับ 1–2', ACCIDENT_GAP],
            idea: ['แยกงานฉุกเฉินจริงออกจากงานตรวจทั่วไปและงานบริการที่มาใช้ ER']
        },
        sec6: {
            title: '6 แยกตามเวร',
            sql: [['er_today_summary']],
            src: [`${T('er_regist.enter_er_time')}`],
            cond: ['ทุก visit ของวันที่เลือก'],
            def: [SHIFT],
            limit: ['ใช้เวลาเข้า ER ไม่ใช่เวลาพบแพทย์, ต้นแบบใช้ขอบเวร 08:01 / 16:01 ต่างกันไม่เกิน 1 นาที'],
            idea: ['ดูว่าเวรไหนรับภาระมาก เพื่อจัดอัตรากำลัง']
        },
        sec7: {
            title: '7 ผลการจำหน่าย',
            sql: [['er_today_summary']],
            src: [`${T('er_regist.er_dch_type')} (${T('er_dch_type')})`, `${T('ipt')} (Admit), ${T('referout')} (ส่งต่อ)`],
            cond: ['ทุก visit ของวันที่เลือก, 6 แถวรวมกันได้ยอดทั้งหมด (แต่ละ visit อยู่แถวเดียว)'],
            def: [DCH],
            limit: [`${T('er_dch_type')} ว่างราว 46% และลง Admit ไว้แค่ราวครึ่งของที่ Admit จริง จึงเติมจาก ${T('ipt')} / ${T('referout')}, "ยังไม่ลงผล" จึงยังสูง`],
            idea: ['ใช้ข้อมูลที่เกิดขึ้นจริงในระบบ (Admit, ใบส่งต่อ) ก่อนค่าที่ ER เลือก เพื่อไม่ให้นับขาด']
        },
        stats: {
            title: '8 สถิติงานอุบัติเหตุและฉุกเฉิน',
            sql: [['er_chart'], ['er_triage'], ['er_timeslot'], ['er_refer'], ['er_top10_diagnosis']],
            src: [`${T('er_regist')} เป็นหลัก ร่วมกับ ${T('ovst')}, ${T('ipt')}, ${T('referout')}, ${T('referin')}, ${T('vn_stat')}, ${T('icd101')}, ${T('patient')}`],
            cond: [PERIOD, 'ช่วงไม่เกิน 62 วันแสดงรายวัน ยาวกว่านั้นแสดงรายเดือน',
                   'ทุกกราฟนับเป็นครั้ง (visit) และยอดรวมของทุกกราฟเท่ากัน'],
            limit: ['ข้อมูลเก็บสำเนาไว้ 5 นาที (10 อันดับโรค 30 นาที) ตัวเลขล่าสุดอาจช้าได้ไม่เกินนั้น'],
            idea: ['ดูแนวโน้มและสัดส่วนงาน ER ระยะยาว', 'คลิกแท่งกราฟ แถวการส่งต่อ หรือแถวในตาราง เพื่อดูรายชื่อ (ต้อง login)']
        },
        trend: {
            title: 'จำนวนผู้รับบริการ ER',
            sql: [['er_chart', /bucket/]],
            src: [`${T('er_regist')} (${T('vstdate')}, ${T('er_pt_type')})`],
            cond: [PERIOD],
            def: ['ความสูงแท่ง = ผู้รับบริการ ER ทั้งหมด, ส่วนสีส้ม = อุบัติเหตุ (ประเภท 2), ส่วนสีแดง = ผู้ป่วยอื่น'],
            limit: [ACCIDENT_GAP],
            idea: ['แท่งซ้อนกันเพราะอุบัติเหตุเป็นส่วนหนึ่งของทั้งหมด (วางคู่กันจะชวนให้บวกกัน)']
        },
        triage: {
            title: 'ระดับความเร่งด่วน (Triage)',
            sql: [['er_triage']],
            src: [`${T('er_regist')} + ${T('er_emergency_type')}`],
            cond: [PERIOD, 'แสดง Black และไม่ระบุระดับเป็นแท่งของตัวเอง (ต้นแบบรวม Black ไว้ในระดับ 5)'],
            def: [LEVEL, 'สีตามป้ายจำแนกผู้ป่วยหน้าห้อง ER (แดง ชมพู เหลือง เขียว ขาว)'],
            idea: ['ดูว่า ER รับผู้ป่วยหนักมากน้อยเพียงใดในช่วงนั้น']
        },
        type: {
            title: 'ประเภทผู้ป่วย',
            sql: [['er_chart', /typename/]],
            src: [`${T('er_regist.er_pt_type')}, ${T('ipt')} (Admit), ${T('er_emergency_type')} (ระดับ)`],
            cond: [PERIOD],
            def: [PT, 'ชี้ที่แท่งเพื่อดูจำนวนระดับ 1–2 และ Admit (มีรายการใน ipt) ของแต่ละประเภท'],
            limit: ['ประเภทเลือกตอนลงทะเบียน ไม่ได้มาจากการวินิจฉัย', ACCIDENT_GAP],
            idea: ['เปลี่ยนจากโดนัทเป็นแท่ง เพราะเทียบความยาวแท่งได้แม่นกว่าเทียบขนาดชิ้น']
        },
        shift: {
            title: 'แยกตามเวร',
            sql: [['er_timeslot']],
            src: [`${T('er_regist.enter_er_time')}`],
            cond: [PERIOD],
            def: [SHIFT],
            idea: ['ภาระงานตามเวรในระยะยาว (ส่วนที่ 6 คือของวันเดียว)']
        },
        refer: {
            title: 'การส่งต่อผู้ป่วย (Refer)',
            sql: [['er_refer']],
            src: [`${T('referout')} ใบส่งต่อ (ปลายทาง ${T('refer_hospcode')}, เหตุผล ${T('rfrcs')})`,
                  `${T('referin')} ใบรับส่งต่อ (ต้นทาง ${T('refer_hospcode')})`, `${T('ipt')} (Admit, แบบจำหน่าย ${T('dchtype')})`,
                  `${T('hospcode')} ชื่อสถานพยาบาล, ${T('opdconfig')} รหัส รพ.บ้านบึง`],
            cond: [PERIOD, '1 visit นับ 1 ครั้ง แม้มีใบส่งต่อหลายใบ, ไม่นับใบที่ยกเลิก'],
            def: ['<b>ส่งต่อออกจาก ER</b> = ผลจำหน่าย Refer (ส่วนที่ 7), ปลายทางใช้ใบที่ออกจากจุด ER ก่อน',
                  '<b>Admit แล้วส่งต่อ</b> = มาทาง ER แล้ว Admit และจำหน่ายแบบ By Transfer (dchtype 04) หรือมีใบส่งต่อจากหอผู้ป่วย/จุดอื่นที่ไม่ใช่ ER (ไม่นับใบ "Follow up ตามนัด"), ไม่ซ้ำกับส่งต่อออกจาก ER',
                  '<b>รับส่งต่อเข้า ER</b> = ' + REFER_IN,
                  'ชื่อ รพ. ย่อ และรวมรหัสต่างกันที่เป็นแห่งเดียวกัน, แสดง 6 แห่งแรก ที่เหลือรวมเป็น "อื่น ๆ"'],
            limit: ['ลงผลจำหน่าย Refer แต่ไม่ได้ออกใบส่งต่อ = ไม่ทราบปลายทาง (แสดงเป็นแถวแยก)',
                    'ลงวิธีมารับส่งต่อแต่ไม่มีใบรับส่งต่อ = ไม่ทราบต้นทาง, บางรายลงต้นทางเป็น รพ.บ้านบึงเอง (แสดงคำเตือน)',
                    'Admit แล้วส่งต่อ: ราวครึ่งหนึ่งลงแบบจำหน่ายอื่น (เช่น With Approval) ทั้งที่มีใบส่งต่อ จึงนับจากใบส่งต่อด้วย'],
            idea: ['ดูว่าส่งต่อไปที่ไหนมาก ด้วยเหตุผลอะไร และงานส่งต่อทั้งจาก ER และจากหอผู้ป่วย', 'คลิกชื่อ รพ. เหตุผล หรือหัวกล่องเพื่อดูรายชื่อ']
        },
        top10: {
            title: '10 อันดับโรค/การวินิจฉัย',
            sql: [['er_top10_diagnosis']],
            src: [`${T('vn_stat.pdx')} การวินิจฉัยหลักของ visit, ${T('icd101')} ชื่อโรค, ${T('patient.sex')} เพศ`],
            cond: [PERIOD, 'ไม่นับงานบริการ (ประเภท 4, 5) และการวินิจฉัยรหัส Z (ทำแผล ตัดไหม วัคซีน ติดตามอาการ)',
                   'ไม่นับ visit ที่ยังไม่มีการวินิจฉัยหลัก'],
            def: ['นับเป็นครั้ง (visit) ตามรหัส ICD-10 ของการวินิจฉัยหลัก แยกชาย / หญิง'],
            limit: ['ใช้เฉพาะการวินิจฉัยหลัก โรคร่วมไม่ถูกนับ, รหัสใกล้เคียงกัน (เช่น S06.0 กับ S06.00) แยกอันดับกัน'],
            idea: ['นิยามเดียวกับต้นแบบ er-dashboard', 'คลิกแถวเพื่อดูรายชื่อ']
        },

        /* ---------- แท็บระยะเวลารอคอยและคุณภาพบริการ (api/er_wait.php) ---------- */
        w_mast: {
            title: 'ระยะเวลารอคอยและคุณภาพบริการ ER',
            sql: [['er_wait']],
            src: [`${T('er_regist')} (เข้า/ออก ER, ระดับ, ประเภท, ผลจำหน่าย)`, `${T('ovst_service_time')} เวลาเริ่มคัดกรองที่จุด 011 และเวลาแพทย์`,
                  `${T('ipt')} ลงทะเบียน Admit, ${T('referout')} ใบส่งต่อ, ${T('lab_head')} Lab, ${T('xray_report')} X-ray`],
            cond: ['ช่วงวันที่ที่เลือก (ไม่เกินวันนี้ ปีงบ = ต.ค.–ก.ย.) นับตามวันที่มา ER',
                   'ไม่นับงานบริการ (ประเภท 4, 5 ทำแผล ฉีดยา ใบรับรองแพทย์) และ Black ชุดเดียวกับ LOS ของแท็บภาพรวม แต่นับรายที่ยังไม่ระบุระดับด้วย ยอดจึงต่างจากแท็บภาพรวมเล็กน้อย',
                   'ตัวกรองระดับ: เลือกได้หลายระดับ ไม่เลือก = ทุกระดับรวมไม่ระบุ · Lab / X-ray = มีใบสั่งระหว่างอยู่ ER (6 ชม. แรก)'],
            def: ['เกณฑ์แกนหลัก สป.: เข้า ER ถึงแพทย์ตรวจ 20 + ตรวจถึงตรวจเสร็จ 70 + ตรวจเสร็จถึงออกจาก ER 30 = รวม 120 นาที'],
            limit: ['ตัวเลขอยู่ใน cache 5 นาที', 'แต่ละช่วงนับเฉพาะรายที่มีเวลาครบทั้งสองจุด ฐานของแต่ละช่วงจึงต่างกัน'],
            idea: ['รูปแบบเดียวกับรายงานเวลารอคอยห้องฉุกเฉินของ สป. ใช้ข้อมูลจริงของบ้านบึง']
        },
        w_axis: {
            title: '1 แกนหลัก 20 + 70 + 30 = 120 นาที',
            sql: [['er_wait']],
            src: [`${T('er_regist.enter_er_time')} เข้า ER, ${T('er_regist.leave_datetime')} ออกจาก ER`,
                  `แพทย์ตรวจ = Door-to-Doctor ชุดเดียวกับแท็บภาพรวม (${T('ovst_service_time')}, ${T('lab_head')}, ${T('xray_report')}, ${T('opitemrece')})`],
            def: ['เข้าประตู ER → แพทย์ตรวจ = Door-to-Doctor (เร็วสุดของแพทย์กดเริ่มตรวจ สั่ง Lab, X-ray, ยา)',
                  `ตรวจเสร็จ = เวลาตัดสินใจจำหน่าย: Admit = ลงทะเบียน Admit (${T('ipt')}), Refer = ใบส่งต่อใบแรกที่ไม่ยกเลิก (${T('referout')}),
                   กลับบ้าน/อื่น ๆ หรือไม่มีเวลาข้างต้น = แพทย์บันทึกตรวจครั้งสุดท้ายเสร็จ (${T('ovst_service_time')} OPD-DOCTOR)`,
                  'รวมทั้งหมด = เข้า ER → ออกจาก ER (LOS)',
                  'ได้ตามเป้า = ร้อยละของรายที่ใช้เวลาไม่เกินเกณฑ์ · สีเขียว/แดง = ค่าเฉลี่ยไม่เกิน/เกินเกณฑ์',
                  'ช่องแรกแสดงเป้าตามระดับของ รพ. (ระดับ 1–2 ≤ 5 นาที ชุดเดียวกับแท็บภาพรวม) คู่กับเกณฑ์ สป. 20 นาที'],
            limit: [`${T('disposition_decision_datetime')} ของ HOSxP ใช้ไม่ได้ เพราะตรงกับเวลาออกจาก ER 99%`,
                    'ใบสั่ง Lab / X-ray ราว 70% พยาบาลเป็นผู้คีย์ ถ้าสั่งตาม protocol ก่อนแพทย์พบ ช่องแรกจะต่ำกว่าจริง (รอหน้างาน ER ยืนยัน)',
                    'ตรวจเสร็จของผู้ป่วยกลับบ้านใช้เวลาที่แพทย์ปิดบันทึก อาจไม่ใช่เวลาที่บอกผู้ป่วยกลับบ้านจริง',
                    'นับเฉพาะ 0–720 นาทีต่อช่วง (รวม 0–1,440) ติดลบ = บันทึกย้อน/ผิดลำดับ ไม่นับ'],
            idea: ['ดูว่าช่วงไหนกินเวลามากที่สุด เพื่อแก้ให้ตรงจุด']
        },
        w_sub: {
            title: '2 จุดที่ผู้ป่วยรอ',
            sql: [['er_wait']],
            src: [`${T('ovst_service_time')} OPD-ER ที่จุดคัดกรอง ER (011) เวลาเริ่ม`, `${T('lab_head')} (${T('receive_date')}, ${T('report_date')})`, `${T('ipt')} ลงทะเบียน Admit`],
            def: ['รอคัดกรอง = เข้า ER → เริ่มคัดกรอง · รอตรวจ = เริ่มคัดกรอง → แพทย์ตรวจ (สองช่องรวมกัน = เข้าประตู ER → แพทย์ตรวจ)',
                  'แพทย์ทำก่อนเริ่มคัดกรอง (ราว 19% เช่น ระดับ 1 แพทย์รับทันที) = รอคัดกรองถึงแพทย์ตรวจ และรอตรวจ 0 นาที',
                  'รอผล Lab = ห้อง Lab รับสิ่งส่งตรวจใบแรก → รายงานผลใบสุดท้าย (ยืนยันผลครบทุกใบ) นิยามเดียวกับหน้า OPD',
                  'Admit → ออกจาก ER = ลงทะเบียน Admit → ออกจาก ER'],
            limit: [`ไม่ใช้ ${T('er_regist.triage_datetime')} เพราะเป็นเวลาบันทึกคัดกรองเสร็จ`,
                    'รอ X-ray ไม่มีข้อมูล: HOSxP มีแค่เวลารับใบสั่ง ไม่มีเวลาถ่ายภาพ/อ่านผล',
                    'Admit: ไม่มีเวลาผู้ป่วยถึงหอผู้ป่วยในระบบ จึงไม่ใช่ "สั่ง Admit → เข้าหอผู้ป่วย" ของ สป.',
                    'สั่ง Lab ถึงห้อง Lab รับสิ่งส่งตรวจ (มัธยฐานราว 5 นาที) ไม่รวมในช่องรอผล Lab'],
            idea: ['ช่องที่ค่าเฉลี่ยสูงหรือฐานต่ำผิดปกติ = คอขวด หรือจุดที่ยังไม่บันทึกเวลา']
        },
        w_kpi: {
            title: '3 ผู้ป่วย Admit และช่วงเวลาที่คนมาก',
            sql: [['er_wait']],
            src: [`${T('er_regist')}, ${T('ipt')}`],
            def: ['Admit = ผลจำหน่าย Admit (มี ipt ของ visit นี้) ชุดเดียวกับแท็บภาพรวม',
                  'เวลาอยู่ใน ER (ผู้ป่วย Admit) = เข้า ER → ออกจาก ER · Admit เสร็จภายใน 120 นาที = ร้อยละของรายนั้นที่ไม่เกิน 120 นาที',
                  'ช่วงผู้ป่วยมากที่สุด = ชั่วโมงที่มาถึง ER มากที่สุดในช่วงที่เลือก'],
            limit: ['รายที่ไม่มีเวลาออกจาก ER ไม่อยู่ในฐานของเวลาอยู่ใน ER'],
            idea: ['Admit ค้างใน ER นาน = รอเตียง/รอย้าย ทำให้ ER แออัด']
        },
        w_lvl: {
            title: '4 รอตรวจ ตามระดับความเร่งด่วน',
            sql: [['er_wait']],
            src: [`${T('er_regist')} + ${T('er_emergency_type')} (ระดับ)`],
            def: ['แท่ง = รอตรวจเฉลี่ย (เริ่มคัดกรอง → แพทย์ตรวจ) ของแต่ละระดับ', LEVEL,
                  'ชี้แท่งดู: เข้าประตู ER → แพทย์ตรวจ, จำนวนผู้ป่วย, ร้อยละที่มี Lab / X-ray และร้อยละ Admit'],
            limit: ['ไม่ระบุระดับไม่แสดงในกราฟ (ยังนับในยอดรวมเมื่อไม่ได้เลือกระดับ)'],
            idea: ['ระดับรุนแรงควรรอสั้นกว่า ถ้าไม่เป็นแบบนั้น = ต้องทบทวนการคัดกรอง']
        },
        w_hour: {
            title: '5 ผู้ป่วย ER ตามชั่วโมงที่มาถึง',
            sql: [['er_wait']],
            src: [`${T('er_regist.enter_er_time')}`],
            def: ['แท่ง = จำนวนรายที่มาถึงในชั่วโมงนั้น (รวมทุกวันในช่วงที่เลือก) · เส้น = รอตรวจเฉลี่ยของผู้ที่มาถึงในชั่วโมงนั้น'],
            idea: ['ใช้จัดกำลังคนตามช่วงเวลาที่คนมากและรอนาน']
        },
        w_trend: {
            title: '6 แนวโน้มเวลารอก่อนพบแพทย์',
            sql: [['er_wait']],
            src: [`${T('er_regist')}, ${T('ovst_service_time')}`],
            def: ['แท่งซ้อน = รอคัดกรอง + รอตรวจ เฉลี่ยต่อราย รายวัน (ช่วงไม่เกิน 62 วัน) หรือรายเดือน',
                  'แทนกราฟเปรียบเทียบตามจังหวัดของ สป. (รพ.เดียว จึงเทียบตามช่วงเวลาแทน)'],
            idea: ['ดูว่าเวลารอดีขึ้นหรือแย่ลงหลังปรับกระบวนการ']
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
        export_code: 'รหัสระดับมาตรฐานของประเภท', er_pt_type: 'ประเภทผู้ป่วย ER', er_dch_type: 'ผลการจำหน่ายจาก ER',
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
        dlg.querySelector('.er-info-body').innerHTML = Object.entries(LABELS)
            .filter(([k]) => info[k] && info[k].length)
            .map(([k, [icon, label]]) => `
                <section class="er-info-sec">
                    <h4><i class="fa-solid fa-${icon}" aria-hidden="true"></i> ${label}</h4>
                    <ul>${info[k].map(t => `<li>${t}</li>`).join('')}</ul>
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
