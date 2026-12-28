// คลิกกราฟ/ตาราง/แถว → รายชื่อผู้ป่วยของช่วงเวลาที่เลือก (erList.open ใน er_list.js · api/er_visit_list.php ต้อง login)
// o = { title, type, v?, d1?, d2?, sub?, keep? }
function erPeriodList(o) {
    const s = bbhPeriod.state;
    erList.open({ d1: s.d1, d2: s.d2, sub: bbhPeriod.label(), ...o });
}
const erIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/*
============================================================
สถิติตามช่วงเวลา (ดีไซน์ใหม่ 25 ธ.ค. 2569): แนวโน้ม + วงแหวนเวร · ระดับ / ประเภท = แถวแบบเดียวกับกล่อง Refer · 10 อันดับโรค
สีอยู่ที่ er_theme.css (--er-c-*) โหมดมืดที่ dark.css · ระดับใช้สีป้ายหน้าห้อง ER (.er-tri-*)
============================================================
*/

const erNum = n => Number(n).toLocaleString();
const erPct = (n, t) => t ? (n * 100 / t).toFixed(1) : '0.0';
const erEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// โหลด API ตามช่วงเวลาที่เลือก (period_filter.js) ครั้งแรกและทุกครั้งที่เปลี่ยนช่วง · คำตอบของช่วงเก่าที่มาช้าไม่นำมาแสดง
function erLoad(api, draw, fail) {
    const run = async () => {
        const q = bbhPeriod.query();
        let d;
        try { d = await (await fetch('../api/' + api + '.php?' + q)).json(); } catch (e) { d = { error: e.message }; }
        if (q !== bbhPeriod.query()) return;
        if (d.error) { console.error(api, d.error); fail(); return; }
        draw(d);
    };
    run();
    document.getElementById('budget-year').addEventListener('change', run);
}
const erFail = id => () => { document.getElementById(id).innerHTML = '<p class="er-note">โหลดข้อมูลไม่สำเร็จ</p>'; };

// แถวสัดส่วน: ไอคอน | ชื่อ + รายละเอียด | แถบ (ยาวเต็ม = 100%) | จำนวน + % · คลิก/Enter = รายชื่อ
// row = { ico (html), name, sub?, y, fill? (class ของแถบ), list? (ค่าที่ส่งให้ erPeriodList) }
function erDist(id, rows) {
    const host = document.getElementById(id), total = rows.reduce((s, r) => s + r.y, 0);
    host.innerHTML = rows.map((r, i) => `
        <div class="er-dist-row"${r.list ? ` data-i="${i}" role="button" tabindex="0" title="คลิกเพื่อดูรายชื่อ"` : ''}>
            ${r.ico}
            <span class="er-dist-nm">${erEsc(r.name)}${r.sub ? `<small>${erEsc(r.sub)}</small>` : ''}</span>
            <span class="er-meter" aria-hidden="true"><span class="${r.fill || ''}" style="width:${erPct(r.y, total)}%"></span></span>
            <span class="er-dist-n"><b>${erNum(r.y)}</b><small>${erPct(r.y, total)}%</small></span>
        </div>`).join('');
    host.onclick = host.onkeydown = e => {
        const row = e.target.closest('[data-i]');
        if (!row) return;
        if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); }
        erPeriodList(rows[row.dataset.i].list);
    };
}
const erIco = (name, cls = '') => `<span class="er-ico ${cls}" aria-hidden="true"><i class="fa-solid fa-${name}"></i></span>`;

/* ---------- แนวโน้ม + ประเภทผู้ป่วย (api/er_chart.php) ---------- */
const ER_TYPE_ICO = { 1: 'heart-pulse', 2: 'car-burst', 3: 'stethoscope', 4: 'syringe', 5: 'bandage' };

erLoad('er_chart', json => {
    const s = bbhPeriod.state, today = erIso(new Date()), trend = json.trend;
    // วันแรก–วันสุดท้ายของแต่ละแท่ง ตัดให้อยู่ในช่วงที่เลือกและไม่เกินวันนี้
    const span = t => {
        let d2 = t.start;
        if (json.unit === 'month') { const [y, m] = t.start.split('-').map(Number); d2 = erIso(new Date(y, m, 0)); }
        return [t.start < s.d1 ? s.d1 : t.start, [d2, s.d2, today].sort()[0]];
    };
    const days = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 86400000) + 1);
    const perDay = trend.map(t => Math.round(t.er / days(...span(t))));

    const total = trend.reduce((n, t) => n + t.er, 0), acc = trend.reduce((n, t) => n + t.accident, 0);
    const nDays = days(s.d1, s.d2 < today ? s.d2 : today);
    document.getElementById('er-trend-sum').innerHTML =
        `<span><small>ทั้งหมด</small><b>${erNum(total)}</b> ครั้ง</span>`
        + (nDays > 1 ? `<span><small>เฉลี่ยวันละ</small><b>${erNum(Math.round(total / nDays))}</b> ครั้ง</span>` : '')
        + `<span><small><i class="er-key is-acc" aria-hidden="true"></i>อุบัติเหตุ</small><b>${erNum(acc)}</b> ครั้ง (${erPct(acc, total)}%)</span>`
        + `<span><small><i class="er-key" aria-hidden="true"></i>ผู้ป่วยอื่น</small><b>${erNum(total - acc)}</b> ครั้ง</span>`;

    // ป้ายแกนล่าง: จอแคบเว้นช่วง (step) แทนการเอียงหรือตัดตัวหนังสือ
    // รายเดือน: บอกเฉลี่ยต่อวันใต้ชื่อเดือน เพราะเดือนที่ยังไม่จบแท่งเตี้ยกว่าทั้งที่ผู้ป่วยไม่ได้ลดลง · รายวัน: เลขวัน บอกเดือนที่แท่งแรกและวันที่ 1
    const axis = { style: { fontSize: '14px', color: 'var(--er-muted-text)' } };
    const month = json.unit === 'month', long = !month && trend.length > 31;
    const slot = ((document.getElementById('er-chart').clientWidth || Math.min(innerWidth - 90, 900)) - 50) / trend.length;   // แท็บซ่อนอยู่ได้ 0
    const step = Math.ceil((month ? 62 : long ? 60 : 24) / slot);
    const tick = i => {
        const t = trend[i].label;
        if (month) return t + (step === 1 ? `<span>วันละ ${erNum(perDay[i])}</span>` : '');
        return long || (i && !t.startsWith('1 ')) ? (long ? t : t.split(' ')[0]) : t.replace(' ', '<span>') + '</span>';
    };
    Highcharts.chart('er-chart', {
        chart: { type: 'column', backgroundColor: 'transparent', style: { fontFamily: 'BBH Sans Chart' }, spacing: [12, 8, 4, 4] },
        title: { text: null },
        credits: { enabled: false },
        legend: { enabled: false },   // สีอธิบายที่แถวตัวเลขเหนือกราฟ
        xAxis: { categories: trend.map(t => t.label), lineColor: 'var(--er-line)', tickLength: 0, labels: {
            style: { ...axis.style, textOverflow: 'none' }, step, autoRotation: false, useHTML: true, formatter() { return `<div class="er-tick">${tick(this.pos)}</div>`; }
        } },
        yAxis: {
            min: 0, title: { text: null }, gridLineColor: 'var(--er-line)', tickAmount: 4,
            labels: { ...axis, format: '{value:,.0f}' },
            stackLabels: {
                enabled: slot >= 44,   // แท่งแคบ ป้ายตัวเลขจะทับกัน (ดูที่ tooltip แทน)
                format: '{total:,.0f}',
                style: { fontSize: '16px', textOutline: 'none', color: 'var(--er-ink-text)' }
            }
        },
        tooltip: {
            shared: true, useHTML: true,
            formatter() {
                const i = this.points[0].point.index, t = trend[i];
                return `<b>${t.label}</b><br>ทั้งหมด <b>${erNum(t.er)}</b> ครั้ง`
                    + (month ? ` (เฉลี่ยวันละ ${erNum(perDay[i])})` : '')
                    + `<br>อุบัติเหตุ <b>${erNum(t.accident)}</b> ครั้ง (${erPct(t.accident, t.er)}%)<br>ผู้ป่วยอื่น <b>${erNum(t.er - t.accident)}</b> ครั้ง`;
            }
        },
        plotOptions: {
            column: {
                stacking: 'normal', maxPointWidth: 88, pointPadding: 0.06, groupPadding: 0.06, borderWidth: 0,
                borderRadius: { radius: 6, where: 'end', scope: 'stack' }, cursor: 'pointer',
                // คลิกแท่ง → รายชื่อของวัน/เดือนนั้น แยกตามส่วนที่คลิก
                point: { events: { click() {
                    const t = trend[this.index], [d1, d2] = span(t), isAcc = this.series.index === 1;
                    erPeriodList({
                        title: isAcc ? 'ผู้ป่วยอุบัติเหตุ' : 'ผู้ป่วยอื่น (ไม่ใช่อุบัติเหตุ)', sub: t.label, d1, d2,
                        type: isAcc ? 'pt' : 'non_accident', v: isAcc ? 2 : undefined
                    });
                } } }
            }
        },
        series: [
            { name: 'ผู้ป่วยอื่น', color: 'var(--er-c-other)', data: trend.map(t => t.er - t.accident) },
            { name: 'อุบัติเหตุ', color: 'var(--er-c-acc)', data: trend.map(t => t.accident) }
        ]
    });

    erDist('er-type-dist', json.pie.map(d => ({
        ico: erIco(ER_TYPE_ICO[d.code] || 'ellipsis'), name: d.name, y: d.y,
        sub: `ระดับ 1–2: ${erNum(d.l12)}, Admit: ${erNum(d.admit)}`,
        list: d.code ? { title: 'ประเภท: ' + d.name, type: 'pt', v: d.code } : null
    })));
    document.getElementById('er-wound-note').textContent =
        `ห้องทำแผลทั้งหมด (078, 047) ${erNum(json.wound)} ครั้ง ไม่รวมในยอดนี้ เพราะส่วนใหญ่ไม่ได้ลงทะเบียน ER`;
}, () => { erFail('er-chart')(); erFail('er-type-dist')(); });

/* ---------- ระดับความเร่งด่วน (api/er_triage.php) ---------- */
erLoad('er_triage', data => {
    const total = data.reduce((n, d) => n + d.y, 0), l12 = data.reduce((n, d) => n + (d.id === 1 || d.id === 2 ? d.y : 0), 0);
    erDist('er-triage-dist', data.map(d => ({
        ico: `<span class="er-ico er-lvl-chip er-tri-${d.id}" aria-hidden="true">${d.id >= 1 && d.id <= 5 ? d.id : ''}</span>`,
        name: d.name.replace(/^\d /, ''), y: d.y, fill: 'er-tri er-tri-' + d.id,
        list: { title: 'ระดับความเร่งด่วน: ' + d.name, type: 'lvl', v: d.id }
    })));
    const note = document.getElementById('er-triage-note');
    note.textContent = `ระดับ 1–2 รวม ${erNum(l12)} ครั้ง (${erPct(l12, total)}%)`;
    note.onclick = () => erPeriodList({ title: 'ระดับ 1–2 (ฉุกเฉินวิกฤต / เจ็บป่วยรุนแรง)', type: 'l12' });
}, erFail('er-triage-dist'));

/* ---------- เวร (api/er_timeslot.php) ---------- */
const ER_SHIFT = {   // key = order ของ API
    1: { type: 'shift_morning', cls: 'is-day', ico: 'sun' },
    2: { type: 'shift_evening', cls: 'is-eve', ico: 'cloud-sun' },
    3: { type: 'shift_night', cls: 'is-night', ico: 'moon' }
};
erLoad('er_timeslot', data => {
    const list = data.map(d => ({ title: 'เวร' + d.name, type: ER_SHIFT[d.order].type }));
    document.getElementById('er-shift-total').textContent = erNum(data.reduce((n, d) => n + d.y, 0));
    Highcharts.chart('er-timeslot-chart', {
        chart: { type: 'pie', backgroundColor: 'transparent', style: { fontFamily: 'BBH Sans Chart' }, spacing: [0, 0, 0, 0] },
        title: { text: null },
        credits: { enabled: false },
        tooltip: { formatter() { return `<b>เวร${this.point.name}</b><br>${erNum(this.y)} ครั้ง (${erPct(this.y, this.point.total)}%)`; } },
        plotOptions: { pie: {
            size: '94%', innerSize: '72%', borderWidth: 3, borderColor: 'var(--er-page-bg)', borderRadius: 6,
            dataLabels: { enabled: false }, cursor: 'pointer',
            point: { events: { click() { erPeriodList(list[this.index]); } } }
        } },
        series: [{ data: data.map(d => ({ name: d.name, y: d.y, color: `var(--er-c-${ER_SHIFT[d.order].cls.slice(3)})` })) }]
    });
    erDist('er-shift-dist', data.map((d, i) => {
        const [name, time] = d.name.split(' (');
        return { ico: erIco(ER_SHIFT[d.order].ico, ER_SHIFT[d.order].cls), name: 'เวร' + name, sub: time ? time.replace(')', ' น.') : '', y: d.y, list: list[i] };
    }));
}, erFail('er-shift-dist'));

/* ---------- 10 อันดับโรค (api/er_top10_diagnosis.php) ---------- */
const erTopMsg = msg => { document.getElementById('er-top10-tbody').innerHTML = `<tr><td colspan="6" class="text-center er-note py-4">${msg}</td></tr>`; };
erLoad('er_top10_diagnosis', data => {
    if (!data.length) { erTopMsg('ไม่พบข้อมูล'); return; }
    // คลิกแถว → รายชื่อผู้ป่วยโรคนั้น (นิยามเดียวกับตาราง: ไม่นับงานบริการ 4, 5) · หน้าตาเดียวกับตารางหน้า OPD (อันดับ 1–3 ทอง เงิน ทองแดง) ที่เหลือสีแดงของ ER
    const medal = { 1: '#FFD700;color:#333', 2: '#C0C0C0;color:#333', 3: '#CD7F32;color:#1f1f1f' };
    document.getElementById('er-top10-tbody').innerHTML = data.map(row => `
        <tr data-pdx="${row.icd10}" data-dx="${erEsc(row.diag_th || row.diag_en || '')}" role="button" tabindex="0" title="คลิกเพื่อดูรายชื่อ">
            <td class="text-center"><span class="rank-badge"${medal[row.rank] ? ` style="background:${medal[row.rank]};"` : ''}>${row.rank}</span></td>
            <td class="text-center d-none d-sm-table-cell"><span class="badge bg-secondary er-icd">${row.icd10 || '—'}</span></td>
            <td><span class="badge bg-secondary er-icd d-sm-none">${row.icd10 || '—'}</span>${diagCell(row.diag_th, row.diag_en)}</td>
            <td class="text-center fw-bold er-total">${erNum(row.total)}</td>
            <td class="text-center" style="color:#2563eb">${erNum(row.male)}</td>
            <td class="text-center" style="color:#be185d">${erNum(row.female)}</td>
        </tr>`).join('');
}, () => erTopMsg('โหลดข้อมูลไม่สำเร็จ'));

(function () {
    const tbody = document.getElementById('er-top10-tbody');
    const go = e => {
        const tr = e.target.closest('tr[data-pdx]');
        if (!tr) return;
        if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); }
        erPeriodList({ title: `${tr.dataset.pdx} ${tr.dataset.dx}`.trim(), type: 'pdx', v: tr.dataset.pdx });
    };
    tbody.addEventListener('click', go);
    tbody.addEventListener('keydown', go);
})();

/*
============================================================
การส่งต่อ 3 กล่อง (api/er_refer.php): ส่งต่อออกจาก ER · Admit แล้วส่งต่อจากหอผู้ป่วย · รับส่งต่อเข้า ER
แต่ละแถว (รพ. / เหตุผล / ไม่มีใบ / อื่น ๆ) และหัวกล่อง คลิกดูรายชื่อได้ — รายชื่อใช้ใบเดียวกับที่นับ
(refer_dest / ipd_dest / refer_src ของ api/er_visit_list.php) จึงตรงกับตัวเลข
============================================================
*/

const REFER_BOX = [
    { key: 'out', cls: 'is-out', icon: 'arrow-right-from-bracket', title: 'ส่งต่อออกจาก ER', sub: 'Refer out ส่งไปที่ไหน',
      type: 'refer', field: 'refer_dest', reason: 'refer_reason', noDoc: 'ไม่มีใบส่งต่อ (ไม่ทราบปลายทาง)' },
    { key: 'ipd', cls: 'is-ipd', icon: 'bed-pulse', title: 'Admit แล้วส่งต่อ', sub: 'ส่งต่อจากหอผู้ป่วย',
      type: 'ipd_refer', field: 'ipd_dest', reason: 'ipd_reason', noDoc: 'จำหน่าย By Transfer แต่ไม่มีใบส่งต่อ' },
    { key: 'in', cls: 'is-in', icon: 'arrow-right-to-bracket', title: 'รับส่งต่อเข้า ER', sub: 'Refer in รับมาจากที่ไหน',
      type: 'refer_in', field: 'refer_src', noDoc: 'ไม่มีใบรับส่งต่อ (ไม่ทราบต้นทาง)' }
];
let referData = null;

async function loadRefer() {
    const host = document.getElementById('er-refer-panel');
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const fmt = n => Number(n).toLocaleString();
    const pct = (n, t) => t ? Math.round(n * 100 / t) : 0;

    let data;
    try {
        data = await (await fetch('../api/er_refer.php?' + bbhPeriod.query())).json();
    } catch (e) {
        data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
    }
    if (data.error) {
        host.innerHTML = `<p class="er-note">${esc(data.error)}</p>`;
        return;
    }
    referData = data;

    // แถว: [ชื่อ | แถบ | จำนวน %] · data-pick = เงื่อนไขกรองรายชื่อ (ดู openReferList)
    const line = (box, label, n, total, pick, l12) => `
        <li role="button" tabindex="0" data-box="${box.key}" data-pick="${esc(pick)}" title="คลิกเพื่อดูรายชื่อ">
            <span class="er-refer-nm">${esc(label)}${l12 ? `<small>ระดับ 1–2: ${fmt(l12)}</small>` : ''}</span>
            <span class="er-meter" aria-hidden="true"><span style="width:${pct(n, total)}%"></span></span>
            <span class="er-refer-n">${fmt(n)}<small>${pct(n, total)}%</small></span>
        </li>`;

    host.innerHTML = REFER_BOX.map(box => {
        const g = data[box.key], max = 6;
        const top = g.items.slice(0, max), rest = g.items.slice(max);
        let list = top.map(x => line(box, x.name, x.n, g.total, 'name:' + x.name, x.l12)).join('');
        if (rest.length) list += line(box, `อื่น ๆ (${rest.length} แห่ง)`, rest.reduce((s, x) => s + x.n, 0), g.total, 'rest:' + top.map(x => x.name).join('|'));
        if (g.no_doc) list += line(box, box.noDoc, g.no_doc, g.total, 'none');
        if (!g.total) list = '<li class="is-empty"><span class="er-refer-nm">ไม่มีในช่วงนี้</span></li>';

        const share = data.er_total ? (g.total * 100 / data.er_total).toFixed(1) : '0.0';
        const stats = [`${share}% ของผู้ป่วย ER, ระดับ 1–2: ${fmt(g.l12)} ครั้ง`];
        if (box.key === 'ipd' && g.total) stats.push(`จำหน่าย By Transfer ${fmt(g.transfer)}, จำหน่ายแบบอื่นแต่มีใบส่งต่อ ${fmt(g.total - g.transfer)}`);
        const warn = box.key === 'in' && g.self ? `<p class="er-refer-warn"><i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i> ลงต้นทางเป็น รพ.บ้านบึงเอง ${fmt(g.self)} ครั้ง ควรตรวจการบันทึก</p>` : '';
        const reasons = box.reason && g.reasons.length ? `
            <h4 class="er-refer-sub">เหตุผลการส่งต่อ</h4>
            <ol class="er-refer-list is-reason">${g.reasons.slice(0, 3).map(x => line(box, x.name, x.n, g.total - g.no_doc, 'reason:' + x.name)).join('')}</ol>` : '';

        return `
            <section class="er-chart er-refer-box ${box.cls}" aria-label="${esc(box.title)}">
                <header class="er-refer-head" role="button" tabindex="0" data-box="${box.key}" data-pick="all" title="คลิกเพื่อดูรายชื่อทั้งหมด">
                    <span class="er-ref" aria-hidden="true"><i class="fa-solid fa-${box.icon}"></i></span>
                    <span class="er-refer-name">${esc(box.title)}<small>${esc(box.sub)}</small></span>
                    <span class="er-refer-total"><b>${fmt(g.total)}</b> ครั้ง</span>
                </header>
                <p class="er-refer-stats">${stats.map(esc).join('<br>')}</p>
                <ol class="er-refer-list">${list}</ol>
                ${warn}${reasons}
            </section>`;
    }).join('');
}

// คลิกแถว/หัวกล่อง → รายชื่อของช่วงเวลาเดียวกัน กรองตาม รพ. / เหตุผล / ไม่มีใบ / อื่น ๆ
function openReferList(node) {
    const box = REFER_BOX.find(b => b.key === node.dataset.box);
    const pick = node.dataset.pick, sep = pick.indexOf(':');
    const kind = sep < 0 ? pick : pick.slice(0, sep), val = sep < 0 ? '' : pick.slice(sep + 1);
    const keep = {
        all:    () => true,
        none:   r => !r[box.field],
        name:   r => r[box.field] === val,
        rest:   r => !!r[box.field] && !val.split('|').includes(r[box.field]),
        reason: r => r[box.reason] === val
    }[kind];
    const what = { all: '', none: ' — ' + box.noDoc, name: ' — ' + val, rest: ' — แห่งอื่น ๆ', reason: ' — เหตุผล: ' + val }[kind];
    erPeriodList({ title: box.title + what, type: box.type, keep });
}

(function () {
    const host = document.getElementById('er-refer-panel');
    const go = e => {
        const n = e.target.closest('[data-pick]');
        if (!n || !host.contains(n)) return;
        if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); }
        openReferList(n);
    };
    host.addEventListener('click', go);
    host.addEventListener('keydown', go);
})();

loadRefer();

document
    .getElementById('budget-year')
    .addEventListener('change', loadRefer);

// ชื่อโรค: ไทยเป็นหลัก อังกฤษตัวเล็กใต้ชื่อ (ไม่แสดงซ้ำถ้าเหมือนกันหรือไม่มีชื่อไทย) — ใช้รูปแบบเดียวกันทั้งหน้า OPD / IPD / ER
function diagCell(th, en) {
    th = (th || '').trim();
    en = (en || '').trim();
    const sub = th && en && th !== en ? `<div class="diag-en">${en}</div>` : '';
    return `<div>${th || en || '—'}</div>${sub}`;
}