/* หน้าต่างรายชื่อผู้ป่วย ER — ที่เดียว ใช้ทั้งหน้า ER (er_summary.js, ER_detail.js) และหน้าแรก (home_drill.js) หน้าตาและข้อมูลจึงเหมือนกันเสมอ
 *   erList.open({ title, sub, type, v?, date? | d1?, d2?, keep? })   รายชื่อ 1 รายการ
 *   erList.openKey('now_in' | 'all' | 'lvl:1' | 'wound' …, 'YYYY-MM-DD')   ชื่อหัวเรื่อง/วันที่ตั้งให้เอง */
window.erList = (function () {
    'use strict';

    const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
        'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    const thai = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${TH_MONTHS[m - 1]} ${y + 543}`; };
    const fmt = n => Number(n || 0).toLocaleString();

    /* คลิกการ์ด/ตัวเลข → รายชื่อผู้ป่วย (api/er_visit_list.php · ต้อง login · เงื่อนไขเดียวกับตัวเลขบนการ์ด) */
    const DRILL_TITLES = {
        all: 'ผู้มารับบริการ ER ทั้งหมด', ems: 'หน่วยกู้ชีพนำส่ง (FR / BLS / ALS)', refer_in: 'Refer in — รับส่งต่อจากสถานพยาบาลอื่น',
        home: 'กลับบ้าน', gone: 'ไม่รอตรวจ / หนีกลับ / ปฏิเสธการรักษา', no_dch: 'ยังไม่ลงผลจำหน่าย', other_dch: 'ผลจำหน่ายอื่น ๆ',
        admit: 'Admit', refer: 'Refer out — ส่งต่อไปสถานพยาบาลอื่น',
        refer_all: 'Refer ทั้งหมด (รับเข้า + ส่งออก)',
        now_in: 'อยู่ใน ER ตอนนี้', now_l12: 'ระดับ 1–2 ที่อยู่ใน ER ตอนนี้',
        now_wait: 'อยู่ใน ER และยังไม่พบแพทย์', now_over: 'อยู่ใน ER เกิน 2 ชม.',
        d2d: 'Door-to-Doctor', adm_ref: 'Admit / Refer'   // ช่องหน้าแรก
    };
    // ตัวเลือกคอลัมน์ (bbh_drill.js) แบบเดียวกับหน้า OPD: nowrap = บรรทัดเดียว · max = ยาวเกินตัด … (ชี้/แตะดูเต็ม) · display = ย่อเฉพาะตอนแสดง
    const NW = { nowrap: true };
    const shortHosp = v => String(v).replace(/โรงพยาบาลส่งเสริมสุขภาพตำบล/g, 'รพ.สต.').replace(/โรงพยาบาล/g, 'รพ.');
    const COLS = [
        ['enter_at', 'เข้า ER', NW], ['hn', 'HN', NW], ['name', 'ชื่อ-สกุล', { max: '12em' }], ['age', 'อายุ', { nowrap: true, display: v => v + ' ปี' }],
        ['lvl', 'ระดับ', NW], ['pt', 'ประเภท', NW], ['arrival', 'วิธีมา', { max: '8em' }],
        // การวินิจฉัยบรรทัดเดียว: "รหัส ชื่อไทย" · ชื่ออังกฤษอยู่ใน tooltip / แตะดู (ค่าเต็ม "… / English")
        ['dx', 'การวินิจฉัย', { max: '12em', display: v => v.split(' / ')[0] }],
        ['d2d', 'Door-to-Doctor', { nowrap: true, display: v => v + ' น.' }], ['dch', 'ผลจำหน่าย', NW]
    ];
    // คอลัมน์ที่ค่าเหมือนกันทั้งรายการ → แสดงข้อมูลที่บอกมากกว่าแทน [คอลัมน์ที่ถูกแทน, คอลัมน์ใหม่...]
    //   Admit / Refer out: ผลจำหน่าย → ปลายทาง · Refer in: วิธีมา → รพ.ต้นทาง (ใบ referin)
    //   Refer รวม: วิธีมา → สัญลักษณ์ in/out + รพ.ต้นทาง/ปลายทาง (คงผลจำหน่ายไว้ เห็นว่าเคสรับเข้าจบอย่างไร · ไม่มี Door-to-Doctor ให้พอดีจอ)
    const DEST_COL = {
        admit:    ['dch', ['admit_ward', 'Admit ไปที่', { max: '13em' }]],
        // ปลายทาง/เหตุผล = ใบเดียวกับที่ api/er_refer.php นับ (refer_dest) — คลิกชื่อ รพ. แล้วรายชื่อตรงกับตัวเลข
        refer:    ['dch', ['refer_dest', 'ส่งต่อไปที่', { max: '16em' }], ['refer_reason', 'เหตุผล', { max: '12em' }]],
        refer_in: ['arrival', ['refer_src', 'รับจาก', { max: '16em' }]],
        // Admit แล้วส่งต่อจากหอผู้ป่วย: ผลจำหน่าย (Admit ทุกราย) → ward + ปลายทาง + เหตุผล + แบบจำหน่ายของ ipt
        ipd_refer: ['dch', ['admit_ward', 'Admit ที่', { max: '10em' }], ['ipd_dest', 'ส่งต่อไปที่', { max: '14em' }],
                    ['ipd_reason', 'เหตุผล', { max: '12em' }], ['ipd_transfer', 'การจำหน่าย', NW]],
        // สถานะผู้ป่วยออกจากห้อง ER: แสดงคู่กับผลการรักษาที่ ER ให้เห็นรายที่ลงไม่ตรงกัน
        leave: ['dch', ['dch', 'ผลการรักษาที่ ER', NW], ['leave_name', 'สถานะออกจาก ER', NW]],
        d2d: ['d2d', ['d2d', 'Door-to-Doctor', { nowrap: true, display: v => v + ' น.' }], ['d2d_result', 'ผล', NW]],
        adm_ref: ['dch', ['dch', 'ผลจำหน่าย', NW], ['dch_to', 'ไปที่', { max: '14em' }]],
        refer_all: ['arrival', ['ref_dir', 'In / Out', NW], ['ref_place', 'รับจาก / ส่งไป', { display: shortHosp, max: '10em' }]]
    };
    // ช่อง "ตอนนี้": ยังไม่มีผลจำหน่าย → แสดงเวลาที่อยู่ใน ER แล้ว (ชม.:นาที) แทน
    const STAY_COL = ['dch', ['now_step', 'ขั้นตอนนี้', { max: '14em' }], ['stay', 'อยู่มาแล้ว', { nowrap: true, display: m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} ชม.` }]];
    ['now_in', 'now_l12', 'now_wait', 'now_over', 'now_step'].forEach(k => { DEST_COL[k] = STAY_COL; });
    // กระดิ่งแจ้งเตือน (type check · er_check.js): 1 แถว = 1 เรื่อง · เวลาที่เกี่ยวข้องอยู่ในช่อง "สิ่งที่พบ" · ปุ่ม "ตรวจแล้ว" ท้ายแถว (o.act / o.onAct)
    // คอลัมน์ "เรื่อง" เฉพาะรายชื่อที่รวมหลายเรื่อง
    const checkCols = v => [COLS[0], COLS[1], COLS[2], ['lvl', 'ระดับ', NW], ...(['all', 'done'].includes(v) ? [['check', 'เรื่อง', { max: '14em' }]] : []),
        ['check_detail', 'สิ่งที่พบ', { max: '24em' }], ['doc_dep', 'แพทย์ตรวจที่', { short: true, max: '9em' }]];
    const CHECK_EXPORT = [...checkCols('all').map(c => c.slice(0, 2)), ['shift', 'เวร'], ['dch', 'ผลจำหน่าย'], ['leave_name', 'สถานะออกจาก ER'], ['done_by', 'ผู้ตรวจ'], ['done_at', 'ตรวจเมื่อ']];
    const SHIFTS = ['ดึก', 'เช้า', 'บ่าย'];
    const withDest = (list, type) => DEST_COL[type] ? list.flatMap(c => c[0] === DEST_COL[type][0] ? DEST_COL[type].slice(1) : [c]) : list;
    // Export: ค่าเต็ม หน่วยอยู่ที่หัวคอลัมน์ แยกรหัส/ชื่อโรค
    const EXPORT_COLS = [
        ['enter_at', 'เข้า ER'], ['hn', 'HN'], ['name', 'ชื่อ-สกุล'], ['age', 'อายุ (ปี)'], ['lvl', 'ระดับ'], ['pt', 'ประเภท'],
        ['arrival', 'วิธีมา'], ['pdx', 'ICD-10'], ['diag_th', 'ชื่อโรค (ไทย)'], ['diag_en', 'ชื่อโรค (อังกฤษ)'],
        ['d2d', 'Door-to-Doctor (นาที)'], ['dch', 'ผลจำหน่าย']
    ];
    const esc = bbhDrill.esc;

    // ป้ายระดับ: จุดสีตามป้ายจำแนกผู้ป่วยของ รพ. (.er-tri-* ใน er_theme.css)
    function drillCell(r, k) {
        if (k === 'lvl') {
            const m = /^ระดับ (\d)$/.exec(r.lvl);
            const n = m ? m[1] : r.lvl === 'Black' ? '6' : '0';
            return `<span class="er-lvl er-tri-${n}">${esc(r.lvl)}</span>`;
        }
        // ทิศทาง Refer: สัญลักษณ์ (รูปต่างกัน ไม่พึ่งสีอย่างเดียว) + ข้อความสำหรับโปรแกรมอ่านหน้าจอ / tooltip
        if (k === 'ref_dir' && r.ref_dir) {
            const sym = {
                in:  '<span class="er-ref er-ref-in" title="Refer in: รับเข้า"><i class="fa-solid fa-arrow-right-to-bracket" aria-hidden="true"></i><span class="visually-hidden">Refer in</span></span>',
                out: '<span class="er-ref er-ref-out" title="Refer out: ส่งออก"><i class="fa-solid fa-truck-medical" aria-hidden="true"></i><span class="visually-hidden">Refer out</span></span>'
            };
            return r.ref_dir.split(' + ').map(d => sym[d.replace('Refer ', '')] || '').join(' ');
        }
        if (k === 'd2d_result' && r.d2d_result) return `<span class="opd-drill-status ${r.d2d_ok ? 'came' : 'miss'}">${r.d2d_result}</span>`;
        return undefined;   // ค่าปกติ (bbh_drill.js จัดการตามตัวเลือกคอลัมน์)
    }

    const DIR_LABEL = { in: 'Refer in', out: 'Refer out', 'in+out': 'Refer in + Refer out' };
    const withDx = r => ({
        ...r,
        shift: r.enter_at ? SHIFTS[Math.floor(Number(r.enter_at.slice(0, 2)) / 8)] : null,   // เวรที่เข้า ER
        // Refer รวม: ทิศทางเป็นข้อความ (กรอง/ค้นหา/Export) · สถานที่ตามทิศทาง
        ref_dir: r.ref_dir ? DIR_LABEL[r.ref_dir] : null,
        ref_place: r.ref_dir === 'in' ? r.refer_from : r.ref_dir === 'out' ? r.refer_to
            : r.ref_dir ? `รับจาก ${r.refer_from || '–'} · ส่งต่อ ${r.refer_to || '–'}` : null,
        d2d_result: r.d2d_ok === null || r.d2d_ok === undefined ? null : r.d2d_ok ? 'ทันเป้า' : 'เกินเป้า',   // เป้าตามระดับ (ER_D2D_TARGET)
        dch_to: r.dch === 'Admit' ? r.admit_ward : r.refer_dest,
        dx: r.pdx ? [`${r.pdx} ${r.diag_th || r.diag_en || ''}`.trim(), r.diag_th && r.diag_en && r.diag_th !== r.diag_en ? r.diag_en : '']
            .filter(Boolean).join(' / ') : null
    });
    /* รายชื่อผู้ป่วย 1 รายการ — ใช้ทั้งการ์ดรายวัน (date) และกราฟสถิติตามช่วงเวลา (d1, d2 → มีคอลัมน์วันที่)
     * o = { title, sub, type, v?, date? | d1?, d2?, keep?: row => bool (กรองต่อในหน้า เช่น ชื่อ รพ. ที่คลิก) } */
    // ข้อความสรุปนำหน้าจำนวนครั้ง (ช่องหน้าแรก)
    const extra = (type, rows) => {
        const n = f => rows.filter(f).length;
        if (type === 'd2d' && rows.length) return `ทันเป้าของระดับตัวเอง ${fmt(n(r => r.d2d_ok))} จาก ${fmt(rows.length)} ราย = ${Math.round(n(r => r.d2d_ok) * 100 / rows.length)}% · `;
        return type === 'adm_ref' ? `Admit ${fmt(n(r => r.dch === 'Admit'))} · Refer ${fmt(n(r => r.dch !== 'Admit'))} · ` : '';
    };
    const thaiShort = s => { const [y, m, d] = s.split('-').map(Number); return `${d}/${m}/${String(y + 543).slice(2)}`; };
    function openList(o) {
        const range = !o.date;
        const params = range ? { d1: o.d1, d2: o.d2, type: o.type } : { date: o.date, type: o.type };
        if (o.v !== undefined) params.v = o.v;
        const check = o.type === 'check';
        const cols = check ? [...checkCols(o.v), ['check_act', '', NW]] : withDest(COLS, o.type).filter(c => !(o.type === 'refer_all' && c[0] === 'd2d'));
        const dateCol = ['vstdate', 'วันที่', { nowrap: true, display: thaiShort }];
        bbhDrill.open({
            title: o.title,
            sub: o.sub,
            note: o.note,
            tone: 'er',
            url: bbhDrill.root + 'api/er_visit_list.php?' + new URLSearchParams(params),
            cols: range ? [dateCol, ...cols] : cols,
            exportCols: (range ? [['vstdate', 'วันที่']] : []).concat(check ? CHECK_EXPORT : EXPORT_COLS, DEST_COL[o.type] ? DEST_COL[o.type].slice(1).map(c => c.slice(0, 2)) : []),
            mapRows: data => data.rows.map(withDx).filter(o.keep || (() => true)),
            placeholder: check ? 'ค้นหา HN / ชื่อ' : 'ค้นหา HN / ชื่อ / การวินิจฉัย',
            searchKeys: ['hn', 'name', 'dx', 'arrival', 'dch', 'admit_ward', 'refer_to', 'refer_from', 'ref_dir', 'refer_dest', 'refer_src', 'ipd_dest'],
            filters: check ? [['vstdate', 'วันที่'], ['check', 'เรื่อง'], ['shift', 'เวรที่เข้า ER'], ['doc_dep', 'แพทย์ตรวจที่']] : withDest([['lvl', 'ระดับ'], ['pt', 'ประเภท'], ['arrival', 'วิธีมา'], ['dch', 'ผลจำหน่าย']], o.type),
            cell: (r, k) => k === 'check_act' ? o.act(r) : drillCell(r, k),
            onAct: o.onAct,
            file: `ER_${o.type}${o.v !== undefined ? '_' + o.v : ''}_${range ? o.d1 + '_' + o.d2 : o.date}.csv`,
            summary: rows => check ? `${fmt(rows.length)} รายการ จาก ${fmt(new Set(rows.map(r => r.vstdate + r.enter_at + r.hn)).size)} ครั้งที่มา ER` : extra(o.type, rows) + (o.type === 'refer_all' ? `in ${fmt(rows.filter(r => /Refer in/.test(r.ref_dir || '')).length)} · out ${fmt(rows.filter(r => /Refer out/.test(r.ref_dir || '')).length)} · ` : '') + `${fmt(rows.length)} ครั้ง (${fmt(new Set(rows.map(r => r.hn)).size)} คน)`
        });
    }
    // ห้องทำแผล: รายชื่อชุดเดียวกับ popup หน้าแรก (ไม่ใช่ทะเบียน ER จึงใช้คนละ API)
    function openWound(date) {
        bbhDrill.open({
            title: 'ห้องทำแผลทั้งหมด (078, 047)',
            sub: 'วันที่ ' + thai(date),
            tone: 'er',
            url: bbhDrill.root + 'api/service_detail.php?' + new URLSearchParams({ svc: 'wound', date }),
            cols: [['time', 'เวลา', NW], ['hn', 'HN', NW], ['name', 'ชื่อ-สกุล', { max: '14em' }],
                ['dep', 'แผนกที่ลงทะเบียน', { max: '14em' }], ['pttype', 'สิทธิ์', { max: '14em' }]],
            mapRows: data => {
                if (!data.rows) throw new Error('กรุณาเข้าสู่ระบบ Provider ID เพื่อดูรายชื่อผู้ป่วย');
                return data.rows;
            },
            placeholder: 'ค้นหา HN / ชื่อ',
            filters: [['dep', 'แผนก'], ['pttype', 'สิทธิ์']],
            file: `ER_wound_${date}.csv`,
            summary: rows => `${fmt(rows.length)} ครั้ง (${fmt(new Set(rows.map(r => r.hn)).size)} คน)`
        });
    }

    // การ์ดรายวัน: data-drill="<type>" หรือ "lvl:<ระดับ>" (แถว Door-to-Doctor)
    function openKey(key, date) {
        const lv = /^lvl:(\d)$/.exec(key);
        if (lv) return openList({ title: `ผู้ป่วยระดับ ${lv[1]} ${(window.ER_LEVEL_NAME || {})[lv[1]] || ''}`.trim(), sub: 'วันที่ ' + thai(date), type: 'lvl', v: lv[1], date });
        if (key === 'wound') return openWound(date);
        if (!DRILL_TITLES[key]) return;
        if (key.startsWith('now_')) {   // ไม่ขึ้นกับวันที่ (ช่องนี้แสดงเฉพาะตอนดูวันนี้)
            const t = new Date();
            return openList({ title: DRILL_TITLES[key], sub: `สถานะ ณ ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} น.`, type: key, date });
        }
        openList({ title: DRILL_TITLES[key], sub: 'วันที่ ' + thai(date), type: key, date });
    }

    return { open: openList, openKey };
})();
