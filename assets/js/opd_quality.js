/* =========================================================
   OPD — เวลารอ & คุณภาพบริการ (แท็บที่ 3 ของ opd_detail)
   ข้อมูลจาก api/opd_service_kpi.php · โหลดเมื่อเปิดแท็บครั้งแรก
========================================================= */
(function () {
    const $ = id => document.getElementById(id);
    const d1 = $('oq-d1'), d2 = $('oq-d2');
    if (!d1) return;

    const iso = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    const today = iso(new Date());
    d1.value = d2.value = today;
    d1.max = d2.max = today;

    // แสดงวันที่แบบ พ.ศ. ทับ input date (ซึ่งแสดงตาม locale เครื่อง มักเป็น ค.ศ.) และไฮไลต์ปุ่มลัดที่ตรงกับช่วงปัจจุบัน
    const thaiDate = v => v ? new Date(v + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
    function syncControls() {
        $('oq-d1-text').textContent = thaiDate(d1.value);
        $('oq-d2-text').textContent = thaiDate(d2.value);
        const days = Math.round((new Date(d2.value) - new Date(d1.value)) / 86400000) + 1;
        document.querySelectorAll('[data-oq-days]').forEach(b =>
            b.setAttribute('aria-pressed', String(d2.value === today && Number(b.dataset.oqDays) === days)));
    }
    [d1, d2].forEach(input => input.addEventListener('click', () => { try { input.showPicker(); } catch (e) { /* เบราว์เซอร์เก่า: ใช้ปฏิทินปกติ */ } }));
    syncControls();

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = v => v === null || v === undefined ? '–' : Number(v).toLocaleString('th-TH');

    // ลูกศรเทียบช่วงก่อน · lowerBetter = เวลารอ (ลดลง = ดี)
    function delta(v, lowerBetter) {
        if (v === null || v === undefined) return '<span class="oq-d">ไม่มีข้อมูลช่วงก่อน</span>';
        const good = lowerBetter ? v < 0 : v > 0;
        const cls = v === 0 ? '' : (good ? 'up' : 'down');
        const arrow = v > 0 ? '▲' : (v < 0 ? '▼' : '•');
        return `<span class="oq-d ${cls}">${arrow} ${Math.abs(v)}% เทียบช่วงก่อน</span>`;
    }

    function kpis(k, t, d2dTarget) {
        const card = (label, value, unit, sub, cls = '') =>
            `<div class="oq-kpi card shadow-sm ${cls}"><small>${label}</small><b>${value}<span>${unit}</span></b>${sub}</div>`;
        const lvl = (bad) => bad ? 'bad' : 'ok';
        const goal = m => `<span class="oq-d">เป้า ≤ ${m} นาที</span>`;
        $('oq-kpis').innerHTML = [
            card('ผู้ป่วยนอก (visit)', fmt(k.visits), 'ราย', (k.visits_delta === null ? '<span class="oq-d">ยังไม่จบวัน ไม่เทียบช่วงก่อน</span>' : delta(k.visits_delta, false))
                + (k.remote ? `<span class="oq-d">ไม่รวม Telemed/PCU/ส่งยาไปรษณีย์ ${fmt(k.remote)} ราย</span>` : '')),
            card('Walk-in / นัด', `${fmt(k.walkin)} / ${fmt(k.appt)}`, '', `<span class="oq-d">นัด ${k.visits ? Math.round(k.appt * 100 / k.visits) : 0}%</span>`),
            card('Door-to-Doctor', fmt(k.d2d), 'นาที', goal(d2dTarget) + delta(k.d2d_delta, true), k.d2d !== null ? lvl(k.d2d > d2dTarget) : ''),
            card('เวลารวมต่อราย', fmt(k.total), 'นาที', goal(t.total) + delta(k.total_delta, true), k.total !== null ? lvl(k.total > t.total) : ''),
            card('จบภายใน 2 ชม.', k.done ?? '–', '%', `<span class="oq-d">เป้า ≥ ${t.done}% · ช่วงก่อน ${k.done_prev ?? '–'}%</span>`, k.done !== null ? lvl(k.done < t.done) : ''),
            card('อัตราผิดนัด', k.noshow ?? '–', '%', `<span class="oq-d">เป้า ≤ ${t.noshow}% · ไม่รวมนัดวันนี้</span>`, k.noshow !== null ? lvl(k.noshow > t.noshow) : ''),
        ].join('');
    }

    // ตาราง SLA ตามกลุ่ม (ทั้งหมด / มีหัตถการ / Lab-X-ray) — สลับกลุ่มไม่ต้องโหลดใหม่
    let slaData = null, slaGroup = 'all';
    function sla() {
        $('oq-groups').innerHTML = slaData.groups.map(g =>
            `<button type="button" data-oq-group="${esc(g.key)}" aria-pressed="${g.key === slaGroup}">${esc(g.name)} <small>${fmt(g.count)}</small></button>`).join('');
        const num = (v, t, strong) => `<td class="oq-num${v !== null && v > t ? ' oq-bad' : ''}">${strong ? `<b>${fmt(v)}</b>` : fmt(v)}</td>`;
        $('oq-sla').innerHTML = slaData.sla[slaGroup].map(s => {
            const pass = s.avg === null ? null : s.avg <= s.target;
            const badge = pass === null ? '<span class="text-muted">–</span>'
                : pass ? '<span class="oq-pill ok"><i class="fa-solid fa-check" aria-hidden="true"></i> ทันเป้า</span>'
                    : '<span class="oq-pill bad"><i class="fa-solid fa-xmark" aria-hidden="true"></i> เกินเป้า</span>';
            const late = s.late ? `<small class="oq-step oq-late">ไม่นับ ${fmt(s.late)} รายที่ปิดคิวเกิน ${s.late_min} นาที (ผู้ป่วยกลับแล้ว การเงินปิดคิวภายหลัง)</small>` : '';
            const pct = s.ok_pct ?? 0;
            return `<tr><th scope="row"><span class="oq-step-name">${esc(s.label)}</span><small class="oq-step">${esc(s.desc)}</small>${late}</th>`
                + `<td class="oq-num oq-target">${s.target}</td>${num(s.p50, s.target, true)}${num(s.avg, s.target)}<td class="oq-num oq-max">${fmt(s.max)}</td>`
                + `<td class="oq-pct">${s.ok_pct === null ? '–' : `<span class="oq-pct-bar" aria-hidden="true"><i style="width:${Math.min(pct, 100)}%"></i></span>${pct}%`}</td>`
                + `<td class="oq-num">${fmt(s.n)}</td><td class="oq-res">${badge}</td></tr>`;
        }).join('');
    }
    $('oq-groups').addEventListener('click', e => {
        const b = e.target.closest('[data-oq-group]');
        if (!b || !slaData) return;
        slaGroup = b.dataset.oqGroup;
        sla();
    });

    // รอเกิน 2 ชม.: แถวขั้น (ตัวหนา) ตามด้วยแผนกที่มีรายเกินในขั้นนั้น
    const dur = m => m >= 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} น.` : `${m} น.`;
    function over2(o) {
        $('oq-over-total').innerHTML = o.visits
            ? `<b>${fmt(o.visits)}</b> ราย มีขั้นที่รอเกิน 2 ชม. <span>(1 รายอาจเกินหลายขั้น)</span>`
            : '<b>0</b> ราย ไม่มีขั้นที่รอเกิน 2 ชม.';
        $('oq-over').innerHTML = o.steps.map(s => {
            const deps = o.rows.filter(r => r.key === s.key).slice(0, 5);
            return `<tr class="oq-over-step"><th scope="row">${esc(s.label)}</th><td class="text-right">${fmt(s.n)}</td>`
                + `<td class="text-right text-nowrap">${dur(s.max)}</td><td class="text-right text-nowrap">${dur(s.p50)}</td></tr>`
                + deps.map(r => `<tr><td class="oq-over-dep">${esc(r.name)}</td><td class="text-right">${fmt(r.n)}</td>`
                    + `<td class="text-right text-nowrap">${dur(r.max)}</td><td class="text-right text-nowrap">${dur(r.p50)}</td></tr>`).join('');
        }).join('') || '<tr><td colspan="4" class="text-center text-muted">ไม่มี</td></tr>';
    }

    function funnel(rows) {
        $('oq-funnel').innerHTML = rows.map(r =>
            `<div class="oq-fn"><span>${esc(r.label)}</span><div class="oq-bar"><i style="width:${Math.min(r.pct, 100)}%"></i></div>`
            + `<b>${r.pct}%</b><small>${fmt(r.value)}</small></div>`).join('');
    }

    let chart = null;
    function hours(h, off) {
        const opts = {
            chart: { type: 'column', style: { fontFamily: 'BBH Sans Chart' } },
            title: { text: null }, credits: { enabled: false },
            xAxis: { categories: h.map(x => String(x.h).padStart(2, '0') + ':00') },
            yAxis: { title: { text: 'ราย' }, stackLabels: { enabled: true } },
            tooltip: { shared: true },
            plotOptions: { column: { stacking: 'normal', borderWidth: 0 } },
            series: [
                { name: 'Walk-in', data: h.map(x => x.walkin), color: '#5fb98a' },
                { name: 'นัด', data: h.map(x => x.appt), color: '#146c3c' },
            ],
        };
        if (chart) chart.destroy();
        chart = Highcharts.chart('oq-hours', opts);
        const peak = h.reduce((a, b) => (b.walkin + b.appt > a.walkin + a.appt ? b : a), h[0]);
        $('oq-hours-note').textContent = `ช่วงพีค ${String(peak.h).padStart(2, '0')}:00–${String(peak.h + 1).padStart(2, '0')}:00 น. (${fmt(peak.walkin + peak.appt)} ราย)`
            + (off ? ` · ลงทะเบียนนอกช่วง 06–21 น. ${fmt(off)} ราย` : '');
    }

    function alerts(rows) {
        const lv = { high: ['เร่งด่วน', 'oq-lv-high'], mid: ['เฝ้าระวัง', 'oq-lv-mid'], ok: ['ผ่าน', 'oq-lv-ok'] };
        $('oq-alerts').innerHTML = rows.map(a => `<tr><td>${esc(a.issue)}</td><td class="text-right"><b>${esc(a.value)}</b></td>`
            + `<td class="text-right">${esc(a.target)}</td><td class="text-center"><span class="oq-lv ${lv[a.level][1]}">${lv[a.level][0]}</span></td>`
            + `<td>${a.level === 'ok' ? '<span class="text-muted">–</span>' : esc(a.action)}</td></tr>`).join('')
            || '<tr><td colspan="5" class="text-center text-muted">ไม่มีข้อมูล</td></tr>';
    }

    function deps(rows, d2dTarget) {
        $('oq-deps').innerHTML = rows.map(r => `<tr><td>${esc(r.name)}</td><td class="text-right">${fmt(r.count)}</td>`
            + `<td class="text-right">${fmt(r.seen)}</td>`
            + `<td class="text-right ${r.d2d !== null && r.d2d > d2dTarget ? 'oq-bad' : ''}">${fmt(r.d2d)}</td>`
            + `<td class="text-right">${r.d2d_ok ?? '–'}${r.d2d_ok === null ? '' : '%'}</td>`
            + `<td class="text-right">${fmt(r.rx)}</td><td class="text-right">${fmt(r.total)}</td></tr>`).join('')
            || '<tr><td colspan="7" class="text-center text-muted">ไม่มีข้อมูล</td></tr>';
    }

    let loaded = false, busy = false;
    async function load() {
        if (busy) return;
        busy = true;
        syncControls();
        $('oq-period').textContent = 'กำลังโหลดข้อมูล…';
        try {
            const res = await fetch(`../api/opd_service_kpi.php?d1=${encodeURIComponent(d1.value)}&d2=${encodeURIComponent(d2.value)}`);
            const j = await res.json();
            if (!res.ok || j.error) throw new Error(j.error || res.status);
            d1.value = j.period.d1;
            d2.value = j.period.d2;
            syncControls();
            $('oq-period').textContent = `${j.period.label} · ${j.period.days} วัน · ข้อมูล ณ ${j.generated} น.`;
            kpis(j.kpi, j.targets, j.targets.d2d);
            slaData = j;
            sla();
            over2(j.over2);
            funnel(j.funnel);
            hours(j.hours, j.off_hours);
            alerts(j.alerts);
            deps(j.deps, j.targets.d2d);
            loaded = true;
        } catch (e) {
            $('oq-period').textContent = 'โหลดข้อมูลไม่สำเร็จ: ' + e.message;
        } finally {
            busy = false;
        }
    }

    d1.addEventListener('change', () => { if (d1.value > d2.value) d2.value = d1.value; load(); });
    d2.addEventListener('change', () => { if (d2.value < d1.value) d1.value = d2.value; load(); });
    document.querySelectorAll('[data-oq-days]').forEach(b => b.addEventListener('click', () => {
        const dt = new Date();
        dt.setDate(dt.getDate() - (Number(b.dataset.oqDays) - 1));
        d1.value = iso(dt);
        d2.value = today;
        load();
    }));
    window.addEventListener('opdTabChanged', e => {
        if (e.detail.tab !== 'quality') return;
        if (!loaded) load();
        else if (chart) chart.reflow();
    });
})();
