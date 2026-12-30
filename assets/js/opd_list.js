/* หน้าต่างรายชื่อผู้ป่วย OPD — ที่เดียว ใช้ทั้งหน้า OPD (opd_detail.js, opd_quality.js) และหน้าแรก (home_drill.js) หน้าตาและข้อมูลจึงเหมือนกันเสมอ
 *   opdList.open({ type, scope, date, key?, label?, slot? })      รายวัน (api/opd_visit_list.php ต้อง login · เงื่อนไขเดียวกับตัวเลขบนการ์ด)
 *   opdList.openRange({ type, scope, key?, label, d1, d2 })        ช่วงวันที่ (กราฟรายวัน/รายเดือน, 10 อันดับโรค)
 *   opdList.openCheck({ title, sub, v, d1, d2, note })             กระดิ่ง "ข้อมูลที่ควรตรวจสอบ" (er_check.js) 1 แถว = 1 เรื่อง
 *   opdList.openWait('d2d' | 'wait_scr' | 'wait_dr' | 'rx' | 'total')   เวลารอวันนี้ (api/opd_wait_list.php SQL ชุดเดียวกับตัวเลข) */
window.opdList = (function () {
    'use strict';

    const SCOPE_NAMES = { general: 'ตรวจโรคทั่วไป', special: 'คลินิคพิเศษ' };
    const scopeName = s => SCOPE_NAMES[s] || 'OPD ทั้งหมด';
    const fmtN = n => Number(n || 0).toLocaleString();
    const thaiDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }); };

    const DRILL_TITLES = {
        all: 'ผู้มารับบริการทั้งหมด', new: 'ผู้ป่วยใหม่', old: 'ผู้ป่วยเก่า', walkin: 'Walk-in',
        appt: 'นัดหมายทั้งหมด', appt_came: 'มาตามนัด', appt_miss: 'ยังไม่มา / ไม่มาตามนัด',
        appt_moved: 'เลื่อนนัดไปวันอื่น', appt_cancel: 'ยกเลิกนัด',
        night: 'ก่อนเวลาราชการ (20:01–07:59 น.)', morning: 'ในเวลาราชการ (08:00–15:59 น.)', evening: 'นอกเวลาราชการ (16:00–20:00 น.)',
        wait_triage: 'รอซักประวัติ', wait_exam: 'รอตรวจ', finish: 'ตรวจเสร็จแล้ว', no_doctor: 'ไม่มีบันทึกพบแพทย์', not_seen: 'ไม่มีบันทึกพบแพทย์',
        home: 'กลับบ้านแล้ว', admit: 'Admit', refer: 'Refer ส่งต่อ',
        dept: 'แผนก', walkin_dept: 'Walk-in', payer: 'สิทธิ์', nation: 'สัญชาติ',
        hour_in: 'มาลงทะเบียน', hour_seen: 'พบแพทย์ (ครั้งแรก)', room: 'จุดตรวจ',
        wheel: 'Walk-in: รถนั่ง', bed: 'Walk-in: รถนอน', appt_wheel: 'มาตามนัด: รถนั่ง', appt_bed: 'มาตามนัด: รถนอน',
        next_appt: 'มีนัดครั้งต่อไป', wait_slip: 'รอรับใบนัด', lab_draw: 'รอเจาะเลือด', lab_result: 'รอผล Lab'
    };
    // สถานะ "รอ" ของวันที่ผ่านมาแล้วแสดง "—" และไม่เปิดรายชื่อ
    const TODAY_ONLY = ['wait_triage', 'wait_exam', 'wait_slip', 'lab_draw', 'lab_result'];

    const escHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtShortDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); return y ? `${d}/${m}/${String(y + 543).slice(2)}` : ''; };
    // นาที → "2 ชม. 5 น." (ใช้กับเวลาอยู่ใน รพ. / รอมาแล้ว)
    const fmtDur = n => n >= 60 ? `${Math.floor(n / 60)} ชม.${n % 60 ? ` ${n % 60} น.` : ''}` : `${n} น.`;
    const shortHosp = v => String(v).replace(/โรงพยาบาลส่งเสริมสุขภาพตำบล/g, 'รพ.สต.').replace(/โรงพยาบาล/g, 'รพ.');

    /*
     คลังคอลัมน์ของหน้าต่างรายชื่อ [key, หัวคอลัมน์, ตัวเลือก] — ตัวเลือก (bbh_drill.js): nowrap = บรรทัดเดียว,
     short = ตัดรหัสนำหน้า "115 " / "77- ", max = ยาวเกินตัดด้วย …, display = ย่อเฉพาะตอนแสดง
     แต่ละหน้าต่างเลือกคอลัมน์ที่ตรงกับความหมายของตัวเลขนั้น (DRILL_SPECS) · ทุกคอลัมน์คลิกหัวเพื่อเรียงได้
    */
    const NW = { nowrap: true };
    const COL = {
        hn: ['hn', 'HN', NW], name: ['name', 'ชื่อ-สกุล', NW], vsttime: ['vsttime', 'เวลามา', NW],
        vstdate: ['vstdate', 'วันที่', { nowrap: true, display: fmtShortDate }],
        main_dep: ['main_dep', 'แผนกที่ลงทะเบียน', { short: true, max: '13em' }],
        cur_dep: ['cur_dep', 'อยู่ที่ตอนนี้', { short: true, max: '10em' }],
        pttype: ['pttype', 'สิทธิ์', { short: true, max: '13em' }], nation: ['nation', 'สัญชาติ', NW],
        ptkind: ['ptkind', 'ผู้ป่วยใหม่/เก่า', NW], visit_type: ['visit_type', 'ประเภทการมา', NW],
        screen_at: ['screen_at', 'ซักประวัติ', NW], doctor_at: ['doctor_at', 'พบแพทย์', NW],
        doctor: ['doctor', 'แพทย์ผู้ตรวจ', { max: '14em' }], room: ['room', 'ห้องตรวจ', { short: true, max: '11em' }],
        los: ['los', 'อยู่ใน รพ.', NW], wait_now: ['wait_now', 'รอมาแล้ว', NW], out_at: ['out_at', 'เวลากลับบ้าน', NW],
        admit_at: ['admit_at', 'เวลา Admit', NW], admit_ward: ['admit_ward', 'Admit ไปที่', { max: '13em' }],
        refer_to: ['refer_to', 'ส่งต่อไปที่', { display: shortHosp, max: '16em' }], refer_dx: ['refer_dx', 'การวินิจฉัย (ใบส่งต่อ)', { max: '20em' }],
        ward_link: ['ward_link', '', NW],
        // รอผล Lab
        lab_doctor: ['lab_doctor', 'แพทย์ผู้สั่ง Lab', { max: '14em' }], lab_order_at: ['lab_order_at', 'เวลาสั่ง', NW],
        lab_wait: ['lab_wait', 'รอผลมาแล้ว', NW], lab_status: ['lab_status', 'สถานะผล Lab', { max: '20em' }],
        next_date: ['next_date', 'วันนัดครั้งถัดไป', NW], next_clinic: ['next_clinic', 'คลินิกที่นัด', { max: '12em' }],
        next_cause: ['next_cause', 'สาเหตุที่นัด', { max: '12em' }], next_note: ['next_note', 'รายละเอียดนัด', { max: '18em' }],
        // นัดหมาย
        appt_time: ['appt_time', 'เวลานัด', NW], clinic: ['clinic', 'คลินิก', { short: true, max: '13em' }],
        status: ['status', 'สถานะ', NW], appt_cause: ['appt_cause', 'สาเหตุที่นัด', { max: '12em' }],
        appt_note: ['appt_note', 'รายละเอียดนัด', { max: '16em' }], rebook: ['rebook', 'นัดใหม่', NW],
        new_date: ['new_date', 'เลื่อนไปวันที่', NW], reason: ['reason', 'เหตุผล / หมายเหตุ', { max: '18em' }],
        cancel_type: ['cancel_type', 'ประเภทการยกเลิก', { max: '12em' }],
        logged_on: ['logged_on', 'บันทึกเมื่อ', { nowrap: true, display: fmtShortDate }]
    };
    const BASE = ['hn', 'name', 'vsttime'];
    // cols = คอลัมน์ตามลำดับ · filters = ตัวกรอง (คีย์ของ COL หรือ ptkind/rebook ที่ mapRows เติม)
    const STAY = { cols: [...BASE, 'main_dep', 'visit_type', 'doctor_at', 'cur_dep', 'los'], filters: ['main_dep', 'visit_type', 'cur_dep', 'pttype', 'ptkind'] };
    const DRILL_SPECS = {
        all:  { cols: [...BASE, 'main_dep', 'visit_type', 'pttype', 'nation', 'cur_dep', 'los'], filters: ['main_dep', 'visit_type', 'cur_dep', 'pttype', 'nation', 'ptkind'] },
        walkin: { cols: [...BASE, 'main_dep', 'pttype', 'screen_at', 'doctor_at', 'cur_dep', 'los'], filters: ['main_dep', 'cur_dep', 'pttype', 'nation', 'ptkind'] },
        get walkin_dept() { return this.walkin; },   // แถวแยกคลินิกในการ์ด Walk-in ใช้คอลัมน์เดียวกับ Walk-in
        night: STAY, morning: STAY, evening: STAY, wheel: STAY, bed: STAY, appt_wheel: STAY, appt_bed: STAY,
        wait_triage: { cols: [...BASE, 'main_dep', 'visit_type', 'cur_dep', 'wait_now'], filters: ['main_dep', 'cur_dep', 'visit_type', 'ptkind'],
            labels: { wait_now: 'รอมาแล้ว (นับจากเวลามา)' } },
        wait_exam: { cols: [...BASE, 'main_dep', 'screen_at', 'cur_dep', 'wait_now'], filters: ['cur_dep', 'main_dep', 'visit_type', 'ptkind'],
            labels: { wait_now: 'รอแพทย์มาแล้ว (นับจากซักประวัติ)' } },
        finish: { cols: [...BASE, 'screen_at', 'doctor_at', 'doctor', 'room', 'cur_dep', 'los'], filters: ['room', 'doctor', 'cur_dep', 'main_dep', 'visit_type'] },
        no_doctor: { cols: [...BASE, 'main_dep', 'visit_type', 'screen_at', 'cur_dep', 'los'], filters: ['main_dep', 'cur_dep', 'visit_type', 'pttype'] },
        home: { cols: [...BASE, 'main_dep', 'doctor_at', 'doctor', 'out_at', 'los'], filters: ['main_dep', 'doctor', 'visit_type', 'pttype'] },
        admit: { cols: [...BASE, 'main_dep', 'doctor', 'admit_at', 'admit_ward', 'los', 'pttype', 'ward_link'], filters: ['admit_ward', 'main_dep', 'doctor', 'pttype'],
            labels: { los: 'อยู่ OPD ก่อน Admit' } },
        refer: { cols: [...BASE, 'main_dep', 'doctor', 'refer_to', 'refer_dx', 'pttype'], filters: ['refer_to', 'main_dep', 'doctor', 'pttype'] },
        hour_in: { cols: [...BASE, 'main_dep', 'doctor_at', 'doctor', 'room'], filters: ['main_dep', 'doctor', 'room', 'visit_type'] },
        room: { cols: [...BASE, 'doctor', 'screen_at', 'doctor_at', 'main_dep', 'visit_type'], filters: ['doctor', 'main_dep', 'visit_type', 'ptkind'] },
        next_appt: { cols: [...BASE, 'main_dep', 'doctor', 'next_date', 'next_clinic', 'next_cause', 'next_note'], filters: ['next_clinic', 'next_cause', 'doctor', 'main_dep'] },
        wait_slip: { cols: [...BASE, 'doctor_at', 'doctor', 'cur_dep', 'los'], filters: ['cur_dep', 'doctor', 'main_dep'] },
        lab_draw: { cols: [...BASE, 'main_dep', 'doctor_at', 'cur_dep', 'los'], filters: ['cur_dep', 'main_dep', 'visit_type'] },
        lab_result: { cols: [...BASE, 'main_dep', 'lab_doctor', 'lab_order_at', 'lab_wait', 'lab_status', 'cur_dep'], filters: ['lab_doctor', 'cur_dep', 'main_dep', 'visit_type'],
            labels: { lab_wait: 'รอผลมาแล้ว (นับจากเวลาสั่ง)' } },
        // นัดหมาย (kind appt / moved / cancel)
        appt: { cols: ['hn', 'name', 'appt_time', 'clinic', 'status', 'vsttime', 'appt_cause', 'appt_note', 'rebook'], filters: ['clinic', 'status', 'appt_cause', 'rebook', 'nation'] },
        appt_came: { cols: ['hn', 'name', 'appt_time', 'clinic', 'vsttime', 'appt_cause', 'appt_note', 'pttype'], filters: ['clinic', 'appt_cause', 'pttype', 'nation'] },
        appt_miss: { cols: ['hn', 'name', 'appt_time', 'clinic', 'appt_cause', 'appt_note', 'rebook'], filters: ['clinic', 'appt_cause', 'rebook', 'nation'] },
        appt_moved: { cols: ['hn', 'name', 'appt_time', 'clinic', 'appt_cause', 'appt_note', 'new_date', 'reason', 'logged_on'], filters: ['clinic', 'appt_cause', 'nation'],
            labels: { appt_time: 'เวลานัดเดิม', reason: 'เหตุผลที่เลื่อน' } },
        appt_cancel: { cols: ['hn', 'name', 'appt_time', 'clinic', 'appt_cause', 'appt_note', 'cancel_type', 'reason', 'logged_on'], filters: ['cancel_type', 'clinic', 'nation'] },
        // ส่วนช่วงเวลา (หลายวัน)
        range: { cols: ['hn', 'name', 'vstdate', 'vsttime', 'main_dep', 'visit_type', 'pttype', 'nation', 'doctor'], filters: ['vstdate', 'main_dep', 'visit_type', 'pttype', 'nation', 'ptkind'] }
    };
    ['new', 'old', 'dept', 'payer', 'nation'].forEach(t => { DRILL_SPECS[t] = DRILL_SPECS.all; });
    DRILL_SPECS.hour_seen = DRILL_SPECS.hour_in;
    DRILL_SPECS.not_seen = DRILL_SPECS.no_doctor;

    const FILTER_NAMES = { ptkind: 'ผู้ป่วยใหม่/เก่า', rebook: 'นัดใหม่', vstdate: 'วันที่' };
    // Export: เวลาซักประวัติ/พบแพทย์แยกคอลัมน์เวลารอ · ระยะเวลาเป็นนาที
    const EXPORT_EXTRA = { screen_at: [['wait_screen', 'รอซักประวัติ (นาที)']], doctor_at: [['wait_doctor', 'รอแพทย์ (นาที)']],
        next_date: [['next_time', 'เวลานัดครั้งถัดไป']], new_date: [['new_time', 'เวลานัดใหม่']], admit_ward: [['an', 'AN']], rebook: [['rebook_date', 'วันนัดใหม่']] };
    const EXPORT_NAMES = { los: 'อยู่ใน รพ. (นาที)', wait_now: 'รอมาแล้ว (นาที)', lab_wait: 'รอผลมาแล้ว (นาที)' };

    function specCols(spec) {
        return spec.cols.map(k => { const c = COL[k]; return spec.labels?.[k] ? [c[0], spec.labels[k], c[2]] : c; });
    }
    const specExport = spec => specCols(spec).filter(([, t]) => t).flatMap(([k, t]) => [[k, EXPORT_NAMES[k] || t], ...(EXPORT_EXTRA[k] || [])]);
    const specFilters = spec => spec.filters.map(k => [k, FILTER_NAMES[k] || COL[k][1]]);
    const drillRows = data => data.rows.map(r => ({
        ...r,
        ptkind: r.is_new ? 'ผู้ป่วยใหม่' : 'ผู้ป่วยเก่า',
        // ยังไม่มาตามนัด: มีนัดใหม่หลังวันนั้นแล้วหรือยัง (มาแล้ว = ว่าง)
        rebook: r.status === 'ยังไม่มา' ? (r.rebook_date ? 'มีนัดใหม่แล้ว' : 'ยังไม่มีนัดใหม่') : '',
        // รอผล Lab: ใบสั่งที่รายงานแล้ว/ทั้งหมดของวันนั้น + ฟอร์มที่ยังรอ — ข้อความเดียวกันใช้ทั้งตาราง ค้นหา และ Export
        lab_status: r.heads ? `รายงานแล้ว ${r.heads_done}/${r.heads} ใบ${r.lab_forms ? ` (รอ ${r.lab_forms})` : ''}` : ''
    }));

    // เซลล์พิเศษ · ค่าอื่นให้ bbh_drill.js แสดงเอง (undefined)
    function drillCell(r, k) {
        if (k === 'name' && r.is_new) return `${escHtml(r.name)} <span class="opd-drill-tag">ใหม่</span>`;
        if (k === 'status') {
            const cls = r.status === 'มาตามนัด' ? 'came' : r.status === 'ยกเลิกนัด' ? 'cancel' : 'miss';
            return `<span class="opd-drill-status ${cls}">${escHtml(r.status)}</span>`;
        }
        // ซักประวัติ / พบแพทย์: เวลา + "รอ n น." ต่อท้าย (ค่ารอติดลบ/ว่างไม่แสดง)
        const waitKey = { screen_at: 'wait_screen', doctor_at: 'wait_doctor' }[k];
        if (waitKey && r[k]) {
            const w = r[waitKey];
            return escHtml(r[k]) + (w !== null && w !== undefined && w >= 0 ? `<span class="bbh-wait">รอ ${fmtN(w)} น.</span>` : '');
        }
        if ((k === 'los' || k === 'wait_now' || k === 'lab_wait') && r[k] != null) {
            return fmtDur(r[k]) + (k === 'los' && r.los_open ? '<span class="bbh-wait">ยังอยู่ใน รพ.</span>' : '');
        }
        // Admit: ชื่อ ward เป็นข้อความ · ปุ่มไอคอนท้ายแถวเปิดหน้ารายละเอียดหอผู้ป่วยในแท็บใหม่
        if (k === 'ward_link') {
            return r.admit_ward_code
                ? `<a class="opd-drill-ward" href="${wardUrl(r)}" target="_blank" rel="noopener" title="เปิดหน้าหอผู้ป่วย ${escHtml(r.admit_ward)} ในแท็บใหม่" aria-label="เปิดหน้าหอผู้ป่วย ${escHtml(r.admit_ward)} ในแท็บใหม่"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>`
                : '';
        }
        if (k === 'next_date' && r.next_date) {
            return fmtShortDate(r.next_date) + (r.next_time ? ` <span class="bbh-wait">${escHtml(r.next_time)} น.</span>` : '')
                + (r.next_n > 1 ? `<span class="bbh-wait">นัดอีก ${fmtN(r.next_n - 1)} รายการ</span>` : '');
        }
        if (k === 'new_date' && r.new_date) {
            return fmtShortDate(r.new_date) + (r.new_time ? ` <span class="bbh-wait">${escHtml(r.new_time)} น.</span>` : '');
        }
        if (k === 'rebook' && r.rebook) {
            return r.rebook_date
                ? `<span class="opd-drill-status came">นัดใหม่ ${fmtShortDate(r.rebook_date)}</span>`
                : `<span class="opd-drill-status miss">ยังไม่มีนัดใหม่</span>`;
        }
        return undefined;
    }

    const UNITS = { appt: 'ราย', moved: 'นัด', cancel: 'นัด' };
    // หน้ารายละเอียดหอผู้ป่วยที่ Admit ไป (รายชื่อ Admit: คลิกแถวหรือปุ่มท้ายแถว เปิดแท็บใหม่)
    const wardUrl = r => r.admit_ward_code ? bbhDrill.root + 'pages/ipd_ward_detail.php?ward=' + encodeURIComponent(r.admit_ward_code) : null;

    // key = ค่าของแท่งที่คลิก (แผนก/สิทธิ์/สัญชาติ/ชั่วโมง/จุดตรวจ/คลินิก) · slot = ช่วงเวลานัด 30 นาที (กราฟการกระจายเวลานัด)
    function open({ type, scope, date, key, label, slot }) {
        const qs = new URLSearchParams({ date, type, scope });
        if (key) qs.set('key', key);
        if (slot) qs.set('slot', slot);
        const spec = DRILL_SPECS[type] || DRILL_SPECS.all;
        bbhDrill.open({
            title: key || slot ? `${DRILL_TITLES[type]}: ${label || key || slot}` : DRILL_TITLES[type],
            sub: scopeName(scope) + ' · วันที่ ' + thaiDate(date), tone: 'opd',
            url: bbhDrill.root + 'api/opd_visit_list.php?' + qs,
            placeholder: 'ค้นหา HN / ชื่อ / แผนก / สิทธิ์',
            cols: specCols(spec),
            exportCols: specExport(spec),
            filters: specFilters(spec),
            searchKeys: [...new Set(['hn', 'name', ...spec.cols, ...spec.filters])],
            mapRows: drillRows,
            cell: drillCell,
            rowLink: type === 'admit' ? wardUrl : null,
            file: `OPD_${type}${key ? '_' + key.replace(/[^\wก-๙]+/g, '-') : ''}_${date}.csv`,
            summary: (rows, data) =>
                `${fmtN(rows.length)} ${UNITS[data.kind] || 'ครั้ง'} (${fmtN(new Set(rows.map(r => r.hn)).size)} คน)`
        });
    }

    // ช่วงวันที่ d1–d2 · type = all (รายวัน/รายเดือน) | pdx
    function openRange({ type, scope, key, label, d1, d2 }) {
        const qs = new URLSearchParams({ type, scope, d1, d2 });
        if (key) qs.set('key', key);
        const titles = { all: 'ผู้มารับบริการ', pdx: 'การวินิจฉัยหลัก' };
        const spec = DRILL_SPECS.range;
        bbhDrill.open({
            title: `${titles[type]}: ${label}`,
            sub: `${scopeName(scope)} · ${thaiDate(d1)} – ${thaiDate(d2)}`, tone: 'opd',
            url: bbhDrill.root + 'api/opd_visit_list.php?' + qs,
            placeholder: 'ค้นหา HN / ชื่อ / แผนก / สิทธิ์',
            cols: specCols(spec),
            exportCols: specExport(spec),
            filters: specFilters(spec),
            mapRows: drillRows,
            cell: drillCell,
            file: `OPD_${type}${key ? '_' + key : ''}_${d1}_${d2}.csv`,
            summary: rows => `${fmtN(rows.length)} ครั้ง (${fmtN(new Set(rows.map(r => r.hn)).size)} คน)`
        });
    }

    // กระดิ่ง: เวลาที่เกี่ยวข้องอยู่ในช่อง "สิ่งที่พบ" · คอลัมน์ "เรื่อง" เฉพาะรายชื่อที่รวมหลายเรื่อง
    function openCheck({ title, sub, v, d1, d2, note }) {
        const CHECK = ['check', 'เรื่อง', { max: '16em' }];
        const cols = [COL.vstdate, COL.vsttime, COL.hn, COL.name, COL.main_dep, ...(v === 'all' ? [CHECK] : []), ['check_detail', 'สิ่งที่พบ', { max: '26em' }], COL.doctor];
        bbhDrill.open({
            title, sub: `OPD ทั้งหมด · ${sub}`, tone: 'opd', note,
            url: bbhDrill.root + 'api/opd_visit_list.php?' + new URLSearchParams({ type: 'check', key: v, scope: 'all', d1, d2 }),
            placeholder: 'ค้นหา HN / ชื่อ / แผนก',
            cols,
            exportCols: [...cols.map(c => c.slice(0, 2)), ...(v === 'all' ? [] : [CHECK.slice(0, 2)]), ['cur_dep', 'อยู่ที่ตอนนี้'], ['visit_type', 'ประเภทการมา']],
            filters: [['vstdate', 'วันที่'], ...(v === 'all' ? [['check', 'เรื่อง']] : []), ['main_dep', 'แผนกที่ลงทะเบียน'], ['doctor', 'แพทย์ผู้ตรวจ'], ['cur_dep', 'อยู่ที่ตอนนี้']],
            mapRows: drillRows,
            cell: drillCell,
            file: `OPD_check_${v}_${d1}_${d2}.csv`,
            summary: rows => `${fmtN(rows.length)} รายการ จาก ${fmtN(new Set(rows.map(r => r.vstdate + r.vsttime + r.hn)).size)} ครั้งที่มา OPD`
        });
    }

    // เวลารอวันนี้ทั้ง OPD: [ชื่อ, หัวคอลัมน์เริ่ม, หัวคอลัมน์สิ้นสุด, หัวคอลัมน์จุดบริการ, คำอธิบาย]
    const GEN = 'ผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ)';
    const WAIT = {
        d2d: ['Door-to-Doctor', 'ลงทะเบียน', 'พบแพทย์', 'ห้องตรวจ', 'ลงทะเบียน → แพทย์เข้าชื่อครั้งแรก · ผู้ป่วยทุกกลุ่ม'],
        wait_scr: ['รอซักประวัติ', 'ลงทะเบียน', 'เริ่มซักประวัติ', 'จุดซักประวัติ', 'ลงทะเบียน → เริ่มซักประวัติ · ' + GEN],
        wait_dr: ['รอตรวจ', 'ซักประวัติเสร็จ', 'พบแพทย์', 'จุดรอตรวจ', 'ซักประวัติเสร็จ → แพทย์เข้าชื่อคนไข้ · ' + GEN],
        rx: ['รับยา', 'ส่งชื่อถึงห้องยา', 'รับยาเสร็จ', 'ห้องจ่ายยา', 'ส่งชื่อถึงห้องจ่ายยา → ส่งกลับบ้าน/จุดถัดไป · ' + GEN],
        total: ['เวลารวมต่อราย', 'ลงทะเบียน', 'จบบริการ', null, 'ลงทะเบียน → จบบริการ · เฉพาะรายที่จบบริการแล้ว']
    };
    function openWait(step) {
        const [title, from, to, station, sub] = WAIT[step];
        const st = station ? [['station', station, { short: true, max: '13em' }]] : [];
        bbhDrill.open({
            title: `${title} — รายชื่อวันนี้`, sub, tone: 'opd',
            url: bbhDrill.root + 'api/opd_wait_list.php?step=' + step,
            cols: [COL.hn, COL.name, ['from_at', from, NW], ['to_at', to, NW], ['mins', 'ใช้เวลา', { nowrap: true, display: fmtDur, sort: r => r.mins }],
                ['result', 'ผล', NW], ...st, COL.main_dep, COL.visit_type],
            exportCols: [['hn', 'HN'], ['name', 'ชื่อ-สกุล'], ['from_at', from], ['to_at', to], ['mins', 'ใช้เวลา (นาที)'], ['result', 'ผล'],
                ...st.map(c => c.slice(0, 2)), ['main_dep', 'แผนกที่ลงทะเบียน'], ['visit_type', 'ประเภทการมา']],
            filters: [['result', 'ผล'], ...st.map(c => c.slice(0, 2)), ['main_dep', 'แผนกที่ลงทะเบียน'], ['visit_type', 'ประเภทการมา']],
            mapRows: d => d.rows.map(r => ({ ...r, result: r.ok ? 'ทันเป้า' : 'เกินเป้า' })),
            cell: (r, k) => k === 'result' ? `<span class="opd-drill-status ${r.ok ? 'came' : 'miss'}">${r.result}</span>` : undefined,
            file: `OPD_${step}.csv`,
            summary: (rows, d) => rows.length
                ? `Median ${fmtN(d.p50)} นาที · ทันเป้า ≤ ${d.target} นาที ${fmtN(rows.filter(r => r.ok).length)} จาก ${fmtN(rows.length)} ราย = ${d.ok_pct}% (ผ่านเมื่อ ≥ ${d.pass}%)`
                : 'ยังไม่มีรายที่บันทึกเวลาครบ'
        });
    }

    return { open, openRange, openWait, openCheck, SCOPE_NAMES, TODAY_ONLY, escHtml };
})();
