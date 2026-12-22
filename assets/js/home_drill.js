/* คลิกการ์ด/ช่องตัวเลขหน้าแรก (data-drill) → หน้าต่างรายละเอียดเบื้องหลังตัวเลขนั้น (assets/js/bbh_drill.js)
 * จำนวนแถวในหน้าต่าง = ตัวเลขบนการ์ด เพราะ API รายชื่อใช้นิยามชุดเดียวกับ API ตัวเลข
 * รายชื่อผู้ป่วย/รายรับต้อง login (API ตรวจเอง · guest คลิกแล้ว login.js เปิดหน้าต่างเข้าสู่ระบบ)
 * data-open = ยอดรวมเท่านั้น ดูได้โดยไม่ต้อง login */
(function () {
    'use strict';

    const hx = document.getElementById('hx');
    if (!hx || !window.bbhDrill) return;
    const fmt = n => Number(n).toLocaleString('th-TH');
    const NW = { nowrap: true };
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const today = () => iso(new Date());
    const nowText = () => 'สถานะ ณ ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';

    /* รายชื่อ/รายละเอียดที่มีในหน้า OPD / ER / IPD ใช้ไฟล์เดียวกับหน้านั้น (opd_list.js, opd_step.js, er_list.js, ipd_list.js)
     * แก้คอลัมน์ ตัวกรอง หรือสีที่ไฟล์กลาง แล้วเปลี่ยนพร้อมกันทั้งสองหน้า */
    // เวลารอ: ขั้นที่หน้า OPD มีหน้าต่างรายจุดบริการ เปิดหน้าต่างเดียวกัน (มีปุ่มดูรายชื่อ) · Door-to-Doctor / เวลารวม หน้า OPD ไม่มี → เปิดรายชื่อเลย
    function openWait(step) {
        const d = (window.BBH_HOME || {}).opdWait;
        if (step === 'd2d' || step === 'total' || !d) return opdList.openWait(step);
        opdStep.open({ data: d, group: 'gen', key: step, scope: 'ภาพรวมทั้งหมด', period: d.period.label, list: true });
    }

    /* ---------- ผู้ป่วยใน ---------- */
    const wardUrl = w => 'pages/ipd_ward_detail.php?ward=' + encodeURIComponent(w);
    const RIGHTS = { uc: 'สิทธิ์ UC', mo: 'ชำระ/เบิกได้', ot: 'สิทธิ์อื่น ๆ' };
    function openBeds() {
        const HOME_WARD = '23';
        bbhDrill.open({
            title: 'เตียงว่างรายหอ', sub: nowText() + ' · คลิกแถวเปิดหน้าหอผู้ป่วย',
            tone: 'ipd', url: 'api/index_ward_bed.php', placeholder: 'ค้นหาหอผู้ป่วย', pageSize: 20,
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

    const day = () => ({ d1: today(), d2: today() });
    const OPEN = {
        opd: () => opdList.open({ type: 'all', scope: 'all', date: today() }),
        wait: n => openWait(n.dataset.key),
        er: () => erList.openKey('all', today()),
        er_list: n => erList.openKey(n.dataset.key, today()),
        admit: () => ipdList.open({ type: 'admit', ...day() }), dch: () => ipdList.open({ type: 'dch', ...day() }),
        current: () => ipdList.open({ type: 'current' }),
        ward: n => ipdList.open({ type: 'ward_current', key: n.dataset.key, label: n.dataset.label }),
        right: n => ipdList.open({ type: 'current', right: n.dataset.key, label: RIGHTS[n.dataset.key] }),
        beds: openBeds, heat: n => openHeat(n.dataset.key), trend: openTrend, fin: openFinance
    };
    bbhDrill.bind(hx, (type, n) => OPEN[type](n));

    // การ์ดยอดใหญ่: คลิกตรงไหนของการ์ดก็ได้ (ยกเว้นปุ่ม/ลิงก์ในการ์ด) = คลิกที่ตัวเลข
    hx.querySelectorAll('.hx-kpi').forEach(k => k.addEventListener('click', e => {
        if (!e.target.closest('a, button, [data-drill]')) k.querySelector('[data-drill]').click();
    }));
})();
