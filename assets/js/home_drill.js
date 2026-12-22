/* คลิกการ์ด/ช่องตัวเลขหน้าแรก (data-drill) → หน้าต่างรายละเอียดเบื้องหลังตัวเลขนั้น (assets/js/bbh_drill.js)
 * จำนวนแถวในหน้าต่าง = ตัวเลขบนการ์ด เพราะ API รายชื่อใช้นิยามชุดเดียวกับ API ตัวเลข
 * รายชื่อผู้ป่วย/รายรับต้อง login (API ตรวจเอง · guest คลิกแล้ว login.js เปิดหน้าต่างเข้าสู่ระบบ)
 * data-open = ยอดรวมเท่านั้น ดูได้โดยไม่ต้อง login */
(function () {
    'use strict';

    const hx = document.getElementById('hx');
    if (!hx || !window.bbhDrill) return;
    const fmt = n => Number(n).toLocaleString('th-TH');
    const esc = bbhDrill.esc;
    const NW = { nowrap: true };
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const today = () => iso(new Date());
    const thDate = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '';
    const todayText = () => 'วันนี้ ' + new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
    const nowText = () => 'สถานะ ณ ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
    const people = (rows, unit) => `${fmt(rows.length)} ${unit} (${fmt(new Set(rows.map(r => r.hn)).size)} คน)`;
    const okText = v => v === null || v === undefined ? '' : v ? 'ทันเป้า' : 'เกินเป้า';
    // ทันเป้า/เกินเป้า: ป้ายสี + ข้อความ (.opd-drill-status ของ opd_tabs.css)
    const okCell = (r, k) => k === 'result' && r.result
        ? `<span class="opd-drill-status ${r.result === 'ทันเป้า' ? 'came' : 'miss'}">${r.result}</span>` : undefined;

    /* ---------- OPD ---------- */
    const WAIT = {
        d2d: ['Door-to-Doctor', 'ลงทะเบียน', 'พบแพทย์', 'ห้องตรวจ', 'ลงทะเบียน → แพทย์เข้าชื่อครั้งแรก · ผู้ป่วยทุกกลุ่ม'],
        wait_scr: ['รอซักประวัติ', 'ลงทะเบียน', 'เริ่มซักประวัติ', 'จุดซักประวัติ', 'ลงทะเบียน → เริ่มซักประวัติ · ผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ)'],
        wait_dr: ['รอตรวจ', 'ซักประวัติเสร็จ', 'พบแพทย์', 'จุดรอตรวจ', 'ซักประวัติเสร็จ → แพทย์เข้าชื่อ · ผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ)'],
        rx: ['รับยา', 'ส่งชื่อถึงห้องยา', 'รับยาเสร็จ', 'ห้องจ่ายยา', 'ส่งชื่อถึงห้องจ่ายยา → ส่งกลับบ้าน/จุดถัดไป · ผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ)'],
        total: ['เวลารวมต่อราย', 'ลงทะเบียน', 'จบบริการ', null, 'ลงทะเบียน → ขั้นสุดท้ายที่บันทึกเสร็จ · เฉพาะรายที่จบบริการแล้ว']
    };
    function openWait(step) {
        const [title, from, to, station, sub] = WAIT[step];
        bbhDrill.open({
            title: `${title} วันนี้`, sub,
            url: 'api/opd_wait_list.php?step=' + step,
            cols: [['hn', 'HN', NW], ['name', 'ชื่อ-สกุล', NW], ['from_at', from, NW], ['to_at', to, NW], ['mins', 'ใช้เวลา (นาที)', NW], ['result', 'ผล', NW],
                ...(station ? [['station', station, { short: true, max: '14em' }]] : []),
                ['main_dep', 'แผนกที่ลงทะเบียน', { short: true, max: '14em' }], ['visit_type', 'ประเภทการมา', NW]],
            filters: [['result', 'ผล'], ...(station ? [['station', station]] : []), ['main_dep', 'แผนกที่ลงทะเบียน'], ['visit_type', 'ประเภทการมา']],
            mapRows: d => d.rows.map(r => ({ ...r, result: okText(r.ok) })),
            cell: okCell,
            file: `OPD_${step}_${today()}.csv`,
            summary: (rows, d) => rows.length
                ? `Median ${fmt(d.p50)} นาที · ทันเป้า ≤ ${d.target} นาที ${fmt(rows.filter(r => r.ok).length)} จาก ${fmt(rows.length)} ราย = ${d.ok_pct}% (ผ่านเมื่อ ≥ ${d.pass}%)`
                : 'ยังไม่มีรายที่บันทึกเวลาครบ'
        });
    }
    function openOpd() {
        bbhDrill.open({
            title: 'ผู้ป่วยนอก (OPD) วันนี้', sub: 'ตรวจโรคทั่วไป + คลินิกพิเศษ · ' + todayText(),
            url: 'api/opd_visit_list.php?type=all&scope=all&date=' + today(),
            placeholder: 'ค้นหา HN / ชื่อ / แผนก / สิทธิ์',
            cols: [['hn', 'HN', NW], ['name', 'ชื่อ-สกุล', NW], ['vsttime', 'เวลามา', NW], ['main_dep', 'แผนกที่ลงทะเบียน', { short: true, max: '14em' }],
                ['visit_type', 'ประเภทการมา', NW], ['doctor_at', 'พบแพทย์', NW], ['cur_dep', 'อยู่ที่ตอนนี้', { short: true, max: '12em' }], ['pttype', 'สิทธิ์', { short: true, max: '13em' }]],
            filters: [['main_dep', 'แผนกที่ลงทะเบียน'], ['visit_type', 'ประเภทการมา'], ['cur_dep', 'อยู่ที่ตอนนี้'], ['pttype', 'สิทธิ์']],
            file: `OPD_${today()}.csv`,
            summary: rows => people(rows, 'ครั้ง')
        });
    }

    /* ---------- ER ---------- */
    const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} ชม.`;
    const ER_BASE = [['enter_at', 'เข้า ER', NW], ['hn', 'HN', NW], ['name', 'ชื่อ-สกุล', NW], ['age', 'อายุ (ปี)', NW], ['lvl', 'ระดับ', NW], ['pt', 'ประเภท', NW]];
    const DX = ['dx', 'การวินิจฉัย', { max: '15em' }], DCH = ['dch', 'ผลจำหน่าย', NW], D2D = ['d2d', 'รอพบแพทย์ (นาที)', NW];
    const STAY = ['stay', 'อยู่มาแล้ว', { nowrap: true, display: hm }];
    const ER = {   // type ของ api/er_visit_list.php: [ชื่อ, คอลัมน์ต่อท้าย, ตัวกรองเพิ่ม]
        all: ['ผู้มารับบริการ ER วันนี้', [['arrival', 'วิธีมา', { max: '9em' }], DX, D2D, DCH], [['arrival', 'วิธีมา'], ['dch', 'ผลจำหน่าย']]],
        now_in: ['อยู่ใน ER ตอนนี้', [STAY, D2D, DX], []],
        now_wait: ['อยู่ใน ER และยังไม่พบแพทย์', [STAY, DX], []],
        now_over: ['อยู่ใน ER เกิน 2 ชม.', [STAY, D2D, DX], []],
        d2d: ['Door-to-Doctor ER วันนี้', [D2D, ['result', 'ผล', NW], DX, DCH], [['result', 'ผล']]],
        adm_ref: ['Admit / Refer จาก ER วันนี้', [DCH, ['to', 'ไปที่', { max: '16em' }], DX], [['dch', 'ผลจำหน่าย'], ['to', 'ไปที่']]]
    };
    function openEr(type) {
        const [title, extra, filters] = ER[type];
        bbhDrill.open({
            title, sub: type.startsWith('now_') ? nowText() : todayText(),
            url: 'api/er_visit_list.php?type=' + type,
            placeholder: 'ค้นหา HN / ชื่อ / การวินิจฉัย',
            cols: [...ER_BASE, ...extra],
            filters: [['lvl', 'ระดับ'], ['pt', 'ประเภท'], ...filters],
            mapRows: d => d.rows.map(r => ({
                ...r, result: okText(r.d2d_ok), to: r.dch === 'Admit' ? r.admit_ward : r.refer_dest,
                dx: r.pdx ? `${r.pdx} ${r.diag_th || r.diag_en || ''}`.trim() : ''
            })),
            cell: okCell,
            file: `ER_${type}_${today()}.csv`,
            summary: rows => {
                if (type === 'adm_ref') return `Admit ${fmt(rows.filter(r => r.dch === 'Admit').length)} ราย · Refer ${fmt(rows.filter(r => r.dch !== 'Admit').length)} ราย`;
                if (type !== 'd2d') return people(rows, 'ครั้ง');
                const ok = rows.filter(r => r.d2d_ok).length;
                return rows.length ? `ทันเป้าของระดับตัวเอง ${fmt(ok)} จาก ${fmt(rows.length)} ราย = ${Math.round(ok * 100 / rows.length)}%` : 'ยังไม่มีเวลาพบแพทย์';
            }
        });
    }

    /* ---------- ผู้ป่วยใน ---------- */
    const wardUrl = w => 'pages/ipd_ward_detail.php?ward=' + encodeURIComponent(w);
    const RIGHTS = { uc: 'สิทธิ์ UC', mo: 'ชำระ/เบิกได้', ot: 'สิทธิ์อื่น ๆ' };
    // type = ชนิดของ api/ipd_visit_list.php · o = { key: รหัสหอ, right: กลุ่มสิทธิ }
    function openIpd(type, title, o = {}) {
        const now = type === 'current' || type === 'ward_current';
        const qs = new URLSearchParams(now ? { type } : { type, d1: today(), d2: today() });
        if (o.key) qs.set('key', o.key);
        const date = { nowrap: true, display: thDate };
        bbhDrill.open({
            title,
            sub: o.key ? 'ยังไม่จำหน่าย ณ ตอนนี้ · คลิกแถวเปิดหน้าหอผู้ป่วย'
                : now ? 'ยังไม่จำหน่าย ณ ตอนนี้ · ไม่นับ LR, Observe ER, Home Ward' : todayText() + ' · ทุกหอ',
            url: 'api/ipd_visit_list.php?' + qs,
            placeholder: 'ค้นหา AN / HN / ชื่อ / หอผู้ป่วย',
            cols: [['an', 'AN', NW], ['hn', 'HN', NW], ['name', 'ชื่อ-สกุล', NW], ['age', 'อายุ (ปี)', NW], ['sex', 'เพศ', NW],
                ...(o.key ? [] : [['ward', 'หอผู้ป่วย', { max: '12em' }]]), ['regdate', 'วันที่ Admit', date], ['los', now ? 'นอนมาแล้ว (วัน)' : 'วันนอน', NW],
                ['dx', 'การวินิจฉัยหลัก', { max: '15em' }], ...(type === 'dch' ? [['dchtype', 'สถานะจำหน่าย', NW]] : []), ['pttype', 'สิทธิ์', { short: true, max: '13em' }]],
            filters: [['ward', 'หอผู้ป่วย'], ...(type === 'dch' ? [['dchtype', 'สถานะจำหน่าย']] : []), ['sex', 'เพศ'], ['pttype', 'สิทธิ์']],
            mapRows: d => d.rows.filter(r => !o.right || r.right_grp === o.right)
                .map(r => ({ ...r, dx: r.pdx ? `${r.pdx} ${r.diag_th || r.diag_en || ''}`.trim() : '' })),
            rowLink: o.key ? () => wardUrl(o.key) : null,
            file: `IPD_${type}${o.key || o.right ? '_' + (o.key || o.right) : ''}_${today()}.csv`,
            summary: rows => people(rows, 'ราย')
        });
    }
    function openBeds() {
        const HOME_WARD = '23';
        bbhDrill.open({
            title: 'เตียงว่างรายหอ', sub: nowText() + ' · คลิกแถวเปิดหน้าหอผู้ป่วย',
            url: 'api/index_ward_bed.php', placeholder: 'ค้นหาหอผู้ป่วย', pageSize: 20,
            cols: [['name', 'หอผู้ป่วย', NW], ['beds', 'เตียง', NW], ['admit', 'ผู้ป่วย', NW], ['free', 'ว่าง (ลบ = เกินเตียง)', NW], ['rate', 'ครองเตียง (%)', NW]],
            mapRows: d => d.filter(w => w.ward !== HOME_WARD)
                .map(w => ({ ward: w.ward, name: w.name, beds: +w.bedcount, admit: +w.admitnow, free: +w.available_bed, rate: +w.occupancy_rate }))
                .sort((a, b) => b.free - a.free),
            rowLink: r => wardUrl(r.ward), file: `beds_${today()}.csv`,
            summary: rows => { const s = k => rows.reduce((t, r) => t + r[k], 0); return `เตียง ${fmt(s('beds'))} − ผู้ป่วย ${fmt(s('admit'))} = ว่าง ${fmt(s('free'))}`; }
        });
    }

    /* ---------- ยอดรวม: ภาระงาน แนวโน้ม รายรับ ---------- */
    function openHeat(by) {
        const dept = by === 'dept';
        bbhDrill.open({
            title: dept ? 'ยอดลงทะเบียนรายแผนก วันนี้' : 'ยอดลงทะเบียนรายชั่วโมง วันนี้', sub: 'นับตามแผนกและเวลาที่ลงทะเบียน',
            url: 'api/index_dept_heatmap.php', placeholder: dept ? 'ค้นหาแผนก' : 'ค้นหาชั่วโมง', pageSize: 24,
            cols: dept ? [['name', 'แผนก', NW], ['n', 'จำนวน (visit)', NW], ['pct', 'สัดส่วน (%)', NW], ['peak', 'ชั่วโมงที่มากสุด', NW]]
                : [['name', 'ชั่วโมง', NW], ['n', 'จำนวน (visit)', NW], ['pct', 'สัดส่วน (%)', NW], ['peak', 'แผนกที่มากสุด', NW]],
            mapRows: d => {
                const dep = i => d.depts[i].replace(/^\d+\s*/, '');
                return (dept ? d.depts : d.hours).map((x, i) => {
                    const cells = d.data.filter(c => c[dept ? 1 : 0] === i), n = cells.reduce((s, c) => s + c[2], 0);
                    const top = cells.reduce((m, c) => !m || c[2] > m[2] ? c : m, null);
                    return { name: dept ? dep(i) : x + ' น.', n, pct: d.total ? +(n * 100 / d.total).toFixed(1) : 0,
                        peak: top ? `${dept ? d.hours[top[0]] + ' น.' : dep(top[1])} (${fmt(top[2])})` : '' };
                }).sort((a, b) => b.n - a.n);
            },
            file: `workload_${by}_${today()}.csv`,
            summary: rows => `รวม ${fmt(rows.reduce((s, r) => s + r.n, 0))} visit`
        });
    }
    function openTrend() {
        if (typeof trendData === 'undefined' || !trendData) return;   // ตัวแปรของ index.php (loadTrend)
        const t = trendData;
        bbhDrill.open({
            title: `ผู้ป่วยนอกรายเดือน ปีงบ ${t.fy} เทียบ ${t.fy - 1}`, sub: 'นับเป็นครั้ง (visit) แผนก OPD ทั้งหมด' + (t.live ? ' · เดือนล่าสุดนับถึงวันนี้' : ''),
            url: 'api/service_trend.php?year=' + t.fy, placeholder: 'ค้นหาเดือน', pageSize: 12,
            cols: [['m', 'เดือน', NW], ['cur', `ปีงบ ${t.fy}`, NW], ['prev', `ปีงบ ${t.fy - 1}`, NW], ['diff', 'ต่าง', NW], ['pct', 'ต่าง (%)', NW]],
            // เดือนที่ยังไม่จบไม่คิดผลต่าง (เทียบกับเดือนเต็มของปีก่อนไม่ได้)
            mapRows: () => t.labels.map((m, i) => {
                const cur = t.cur[i] ?? null, prev = t.prev[i] ?? null, done = cur !== null && prev && !(t.live && i === t.cur.length - 1);
                return { m, cur, prev, diff: done ? cur - prev : null, pct: done ? +((cur - prev) * 100 / prev).toFixed(1) : null };
            }),
            file: `OPD_trend_${t.fy}.csv`
        });
    }
    function openFinance() {
        const m = n => (n / 1e6).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const { a, b } = finState, la = finLabel(a, true), lb = finLabel(b, true);   // ตัวเลือกช่วงของ index.php
        const BAHT = { nowrap: true, display: m };
        bbhDrill.open({
            title: 'รายรับทุกสิทธิ (ล้านบาท)', sub: `${la} เทียบ ${lb}`,
            url: `api/finance_income_pttype.php?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`, placeholder: 'ค้นหาสิทธิ', pageSize: 12,
            cols: [['label', 'สิทธิ', NW], ['total', la, BAHT], ['prev', lb, BAHT], ['pct', 'ต่าง (%)', NW], ['opd', 'ผู้ป่วยนอก', BAHT], ['ipd', 'ผู้ป่วยใน', BAHT],
                ['paid', 'ผู้ป่วยจ่ายเอง', BAHT], ['visits', 'ครั้ง (OPD)', { nowrap: true, display: fmt }], ['dch', 'จำหน่าย (ราย)', { nowrap: true, display: fmt }]],
            mapRows: d => d.groups.filter(g => g.a.income || g.b.income).map(g => ({
                label: g.label, total: g.a.income, prev: g.b.income, pct: g.b.income ? +((g.a.income - g.b.income) * 100 / g.b.income).toFixed(1) : null,
                opd: g.a.opd, ipd: g.a.ipd, paid: g.a.paid, visits: g.a.visits, dch: g.a.discharges
            })),
            file: `income_${a}_${b}.csv`,
            summary: rows => `รวม ${m(rows.reduce((s, r) => s + r.total, 0))} ล้านบาท`
        });
    }

    const OPEN = {
        opd: openOpd, er: () => openEr('all'), admit: () => openIpd('admit', 'ผู้ป่วยในรับใหม่ (Admit) วันนี้'),
        wait: n => openWait(n.dataset.key), er_list: n => openEr(n.dataset.key),
        ward: n => openIpd('ward_current', 'ผู้ป่วยใน ' + n.dataset.label, { key: n.dataset.key }),
        current: () => openIpd('current', 'ผู้ป่วยในตอนนี้'), dch: () => openIpd('dch', 'จำหน่ายวันนี้'),
        right: n => openIpd('current', 'ผู้ป่วยในตอนนี้: ' + RIGHTS[n.dataset.key], { right: n.dataset.key }),
        beds: openBeds, heat: n => openHeat(n.dataset.key), trend: openTrend, fin: openFinance
    };
    bbhDrill.bind(hx, (type, n) => OPEN[type](n));

    // การ์ดยอดใหญ่: คลิกตรงไหนของการ์ดก็ได้ (ยกเว้นปุ่ม/ลิงก์ในการ์ด) = คลิกที่ตัวเลข
    hx.querySelectorAll('.hx-kpi').forEach(k => k.addEventListener('click', e => {
        if (!e.target.closest('a, button, [data-drill]')) k.querySelector('[data-drill]').click();
    }));
})();
