/* แท็บ ER_detail: สลับแท็บ (ภาพรวม / ระยะเวลารอคอย) + แท็บระยะเวลารอคอยและคุณภาพบริการ (api/er_wait.php)
 * แกนหลักตามเกณฑ์ สป. 20 + 70 + 30 = 120 นาที · นิยามจุดเวลาอยู่ใน comment ของ api/er_wait.php
 * โหลดข้อมูลครั้งแรกเมื่อเปิดแท็บ · ลิงก์ตรง ER_detail.php#wait */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const panel = $('er-tab-wait');
    if (!panel) return;

    /* ---------- สลับแท็บ (แบบเดียวกับหน้า OPD) ---------- */
    const tabs = document.querySelectorAll('[data-er-tab]');
    let started = false;
    function showTab(name) {
        tabs.forEach(t => {
            const on = t.dataset.erTab === name;
            t.classList.toggle('active', on);
            t.setAttribute('aria-selected', String(on));
        });
        document.querySelectorAll('.er-page > .opd-tab-panel').forEach(p => {
            const on = p.id === 'er-tab-' + name;
            p.classList.toggle('active', on);
            p.hidden = !on;
        });
        if (name === 'wait') {
            if (!started) { started = true; load(); }
            // กราฟที่วาดตอนแท็บซ่อนอยู่ได้ความกว้าง 0 → ปรับขนาดใหม่เมื่อแสดง
            requestAnimationFrame(() => Object.values(charts).forEach(c => c && c.reflow()));
        } else {
            window.dispatchEvent(new Event('resize'));
        }
    }
    tabs.forEach(t => t.addEventListener('click', () => {
        showTab(t.dataset.erTab);
        history.replaceState(null, '', t.dataset.erTab === 'wait' ? '#wait' : location.pathname + location.search);
    }));

    /* ---------- ช่วงวันที่และตัวกรอง ---------- */
    const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const thai = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${TH_MONTHS[m - 1]} ${y + 543}`; };
    const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
    const fmt = (n, dp = 0) => n === null || n === undefined ? '—' : Number(n).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
    const pct = (a, b) => b ? Math.round(a * 1000 / b) / 10 : null;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    const d1 = $('erw-d1'), d2 = $('erw-d2');
    const state = { year: null, lvl: new Set(), lab: 'all' };
    d1.max = d2.max = iso(new Date());
    d1.value = daysAgo(29);
    d2.value = iso(new Date());

    const dayBtns = panel.querySelectorAll('[data-erw-days], [data-erw-fy]');
    function markDays() {
        dayBtns.forEach(b => {
            let on;
            if (b.dataset.erwFy) on = state.year !== null;
            else {
                const back = Number(b.dataset.erwBack || 0), n = Number(b.dataset.erwDays);
                on = state.year === null && d2.value === daysAgo(back) && d1.value === daysAgo(back + n - 1);
            }
            b.setAttribute('aria-pressed', String(on));
        });
        $('erw-d1-text').textContent = state.year ? 'ต.ค. ' + (state.year - 1) : thai(d1.value);
        $('erw-d2-text').textContent = state.year ? 'ก.ย. ' + state.year : thai(d2.value);
    }
    dayBtns.forEach(b => b.addEventListener('click', () => {
        if (b.dataset.erwFy) {
            state.year = window.BBH_CURRENT_FISCAL_YEAR;
        } else {
            state.year = null;
            const back = Number(b.dataset.erwBack || 0), n = Number(b.dataset.erwDays);
            d2.value = daysAgo(back);
            d1.value = daysAgo(back + n - 1);
        }
        load();
    }));
    [d1, d2].forEach(el => el.addEventListener('change', () => {
        if (!d1.value || !d2.value) return;
        if (d1.value > d2.value) [d1.value, d2.value] = [d2.value, d1.value];
        state.year = null;
        load();
    }));

    panel.querySelectorAll('[data-erw-lvl]').forEach(b => b.addEventListener('click', () => {
        const v = b.dataset.erwLvl;
        state.lvl.has(v) ? state.lvl.delete(v) : state.lvl.add(v);
        b.setAttribute('aria-pressed', String(state.lvl.has(v)));
        load();
    }));
    panel.querySelectorAll('[data-erw-lab]').forEach(b => b.addEventListener('click', () => {
        state.lab = b.dataset.erwLab;
        panel.querySelectorAll('[data-erw-lab]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        load();
    }));

    /* ---------- โหลดและแสดงผล ---------- */
    let seq = 0;
    async function load() {
        markDays();
        const my = ++seq;
        const q = new URLSearchParams(state.year ? { year: state.year } : { d1: d1.value, d2: d2.value });
        if (state.lvl.size) q.set('lvl', [...state.lvl].sort().join(','));
        if (state.lab !== 'all') q.set('lab', state.lab);
        panel.setAttribute('aria-busy', 'true');
        let data;
        try {
            data = await (await fetch('../api/er_wait.php?' + q, { cache: 'no-store' })).json();
        } catch (e) {
            data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        panel.removeAttribute('aria-busy');
        if (data.error) {
            $('erw-axis').innerHTML = `<p class="er-note">${esc(data.error)}</p>`;
            return;
        }
        render(data);
    }

    const LVL_NAME = { 1: 'วิกฤต', 2: 'ฉุกเฉินมาก', 3: 'ฉุกเฉิน', 4: 'ไม่รุนแรง', 5: 'ทั่วไป', 0: 'ไม่ระบุ' };

    function render(d) {
        $('erw-n').textContent = fmt(d.n);
        const filt = [d.lvl.length ? 'ระดับ ' + d.lvl.join(', ') : 'ทุกระดับ',
            { all: '', yes: 'มี Lab / X-ray', no: 'ไม่มี Lab / X-ray' }[d.lab]].filter(Boolean).join(' · ');
        $('erw-period').textContent = (d.start === d.end ? thai(d.start) : `${thai(d.start)} – ${thai(d.end)}`) + ' · ' + filt;

        // 1 แกนหลัก
        const S = d.steps;
        const AXIS = [
            ['door', 'is-door', 'เข้าประตู ER → แพทย์ตรวจ', 'รอคัดกรอง + รอตรวจ'],
            ['exam', 'is-exam', 'ตรวจ → ตรวจเสร็จ', 'Lab · X-ray · ตัดสินใจ Admit / Refer / กลับบ้าน'],
            ['exit', 'is-exit', 'ตรวจเสร็จ → ออกจาก ER', 'ย้ายหอ · ส่งต่อ · กลับบ้าน'],
            ['total', 'is-total', 'รวมทั้งหมด', 'เข้าประตู ER → ออกจาก ER']
        ];
        const lvlLine = d.door_lvl.timed
            ? `<span class="erw-step-extra">เป้าตามระดับของ รพ. (ระดับ 1–2 ≤ ${d.door_lvl.targets[1]} นาที) ทัน ${fmt(pct(d.door_lvl.within, d.door_lvl.timed), 1)}%</span>` : '';
        $('erw-axis').innerHTML = AXIS.map(([k, cls, title, sub], i) => {
            const s = S[k], late = s.avg !== null && s.avg > s.target;
            const op = i === 0 ? '' : `<span class="erw-op" aria-hidden="true">${i === 3 ? '=' : '→'}</span>`;
            return `${op}<article class="erw-step ${cls}">
                <div class="erw-ring" aria-hidden="true"><b>${s.target}</b><small>นาที</small></div>
                <div class="erw-step-body">
                    <h3>${title}</h3><p class="erw-step-sub">${sub} · เกณฑ์ ${s.target} นาที</p>
                    <p class="erw-step-avg">เฉลี่ย <b class="${late ? 'is-bad' : 'is-good'}">${fmt(s.avg, 1)}</b> นาที</p>
                    <p class="erw-step-meta">ได้ตามเป้า ${s.n ? fmt(pct(s.within, s.n), 1) + '%' : '—'} · ฐาน ${fmt(s.n)} ราย${s.median !== null ? ` · มัธยฐาน ${fmt(s.median, 1)}` : ''}</p>
                    ${k === 'door' ? lvlLine : ''}
                </div></article>`;
        }).join('');
        $('erw-axis-note').textContent = `ฐานแต่ละช่วง = รายที่มีเวลาครบทั้งสองจุด (จาก ${fmt(d.n)} ราย) · สีเขียว = เฉลี่ยไม่เกินเกณฑ์, สีแดง = เกินเกณฑ์ · ช่วงย่อยใช้ฐานต่างกัน ผลรวมเฉลี่ยจึงไม่เท่ากับช่องรวมทั้งหมดพอดี`;

        // 2 จุดที่ผู้ป่วยรอ
        const sub = (no, title, s, note) => {
            const has = s && s.n;
            return `<article class="erw-sub${has ? '' : ' is-empty'}">
                <h3><span class="erw-sub-no" aria-hidden="true">${no}</span>${title}</h3>
                ${has ? `<p class="erw-sub-num"><b>${fmt(s.avg, 1)}</b> นาที <small>เฉลี่ย</small></p>
                <p class="erw-sub-meta">มัธยฐาน ${fmt(s.median, 1)} นาที · ฐาน ${fmt(s.n)} ราย (${fmt(s.share, 1)}%)</p>`
                    : `<p class="erw-sub-num"><b>—</b></p>`}
                <p class="erw-sub-note">${note}</p></article>`;
        };
        $('erw-subs').innerHTML =
            sub(1, 'รอคัดกรอง', S.triage, 'เข้า ER → เริ่มคัดกรอง') +
            sub(2, 'รอตรวจ', S.wait, 'เริ่มคัดกรอง → แพทย์ตรวจ') +
            sub(3, 'รอผล Lab', S.lab, `ห้อง Lab รับสิ่งส่งตรวจ → ผลครบ · สั่ง Lab ${fmt(d.lab_n)} ราย`) +
            sub(4, 'รอ X-ray', null, `ยังไม่มีข้อมูล: HOSxP ไม่บันทึกเวลาถ่ายภาพ/อ่านผล · สั่ง X-ray ${fmt(d.xray_n)} ราย`) +
            sub(5, 'Admit → ออกจาก ER', S.admit, 'ลงทะเบียน Admit → ออกจาก ER (ไม่มีเวลาถึงหอผู้ป่วย)');

        // 3 Admit / ช่วงคนมาก
        const A = d.admit;
        const kpi = (label, val, unit, meta, bad) => `<article class="erw-kpi">
            <span>${label}</span><p><b class="${bad === undefined ? '' : bad ? 'is-bad' : 'is-good'}">${val}</b> <small>${unit}</small></p><small>${meta}</small></article>`;
        $('erw-kpis').innerHTML =
            kpi('เวลาอยู่ใน ER เฉลี่ย (ผู้ป่วย Admit)', fmt(A.los_avg, 1), 'นาที', `เข้า ER → ออกจาก ER · ฐาน ${fmt(A.los_n)} ราย`, A.los_avg !== null && A.los_avg > 120) +
            kpi('Admit เสร็จภายใน 120 นาที', fmt(A.within_pct, 1), '%', `${fmt(A.within)} จาก ${fmt(A.los_n)} ราย`) +
            kpi('Admit', fmt(A.pct, 1), '%', `${fmt(A.n)} จาก ${fmt(d.n)} ราย`) +
            kpi('ช่วงผู้ป่วยมากที่สุด', d.peak ? String(d.peak.hour).padStart(2, '0') + ':00' : '—', 'น.', d.peak ? `${fmt(d.peak.n)} รายในช่วงที่เลือก` : '');

        drawCharts(d);
    }

    /* ---------- กราฟ ---------- */
    const charts = {};
    const FONT = { fontFamily: 'BBH Sans Chart' };
    const base = () => ({
        chart: { backgroundColor: 'transparent', style: FONT, height: 340 },
        title: { text: null }, credits: { enabled: false },
        legend: { itemStyle: { fontSize: '14px', fontWeight: 'normal', color: '#2a1a19' } },
        tooltip: { useHTML: true, style: { fontSize: '14px' } }
    });
    const axisLabel = { style: { fontSize: '13px', color: '#6b5753' } };

    function drawCharts(d) {
        const lv = d.levels.filter(x => x.level >= 1);
        charts.lvl && charts.lvl.destroy();
        charts.lvl = Highcharts.chart('erw-lvl-chart', Object.assign(base(), {
            chart: { ...base().chart, type: 'bar' },
            xAxis: { categories: lv.map(x => `${x.level} ${LVL_NAME[x.level]}`), labels: { style: { fontSize: '14px', color: '#2a1a19' } } },
            yAxis: { min: 0, title: { text: 'นาที' }, labels: axisLabel },
            legend: { enabled: false },
            tooltip: {
                ...base().tooltip,
                formatter() {
                    const x = lv[this.index];
                    return `<b>ระดับ ${x.level} ${LVL_NAME[x.level]}</b><br>รอตรวจเฉลี่ย <b>${fmt(x.wait, 1)}</b> นาที (ฐาน ${fmt(x.wait_n)} ราย)<br>`
                        + `เข้า ER → แพทย์ตรวจ ${fmt(x.door, 1)} นาที<br>ผู้ป่วย ${fmt(x.n)} ราย · มี Lab / X-ray ${fmt(x.labx_pct, 1)}% · Admit ${fmt(x.admit_pct, 1)}%`;
                }
            },
            plotOptions: { bar: { borderRadius: 3, dataLabels: { enabled: true, format: '{y:.1f} นาที', style: { fontSize: '13px', fontWeight: 'normal', textOutline: 'none' } } } },
            series: [{ name: 'รอตรวจ', color: '#c8312a', data: lv.map(x => x.wait) }]
        }));

        charts.hour && charts.hour.destroy();
        charts.hour = Highcharts.chart('erw-hour-chart', Object.assign(base(), {
            xAxis: { categories: d.hours.map(h => String(h.hour).padStart(2, '0') + ':00'), labels: { ...axisLabel, step: 2 } },
            yAxis: [{ min: 0, title: { text: 'ราย' }, labels: axisLabel }, { min: 0, title: { text: 'นาที' }, labels: axisLabel, opposite: true }],
            tooltip: { ...base().tooltip, shared: true, valueDecimals: 0 },
            series: [
                { type: 'column', name: 'ผู้ป่วย ER', color: '#f2a59e', borderRadius: 2, data: d.hours.map(h => h.n), tooltip: { valueSuffix: ' ราย' } },
                { type: 'spline', name: 'รอตรวจเฉลี่ย', color: '#d93a2f', yAxis: 1, data: d.hours.map(h => h.wait), marker: { radius: 3, fillColor: '#ffffff', lineWidth: 2, lineColor: '#d93a2f' }, tooltip: { valueSuffix: ' นาที', valueDecimals: 1 } }
            ]
        }));

        $('erw-trend-sub').textContent = `รอคัดกรอง + รอตรวจ เฉลี่ยต่อราย ราย${d.unit === 'day' ? 'วัน' : 'เดือน'}`;
        charts.trend && charts.trend.destroy();
        charts.trend = Highcharts.chart('erw-trend-chart', Object.assign(base(), {
            chart: { ...base().chart, type: 'column' },
            xAxis: { categories: d.trend.map(t => t.label), labels: axisLabel },
            yAxis: { min: 0, title: { text: 'นาที' }, labels: axisLabel, stackLabels: { enabled: true, format: '{total:.0f}', style: { fontSize: '12px', fontWeight: 'normal', textOutline: 'none', color: '#6b5753' } } },
            tooltip: { ...base().tooltip, shared: true, valueDecimals: 1, valueSuffix: ' นาที',
                footerFormat: '', headerFormat: '<b>{point.key}</b><br>' },
            plotOptions: { column: { stacking: 'normal', borderRadius: 2 } },
            series: [
                { name: 'รอคัดกรอง', color: '#f0806f', data: d.trend.map(t => t.triage) },
                { name: 'รอตรวจ', color: '#b3261e', data: d.trend.map(t => t.wait) }
            ]
        }));
    }

    // ลิงก์ตรงแท็บ: ER_detail.php#wait
    if (location.hash === '#wait') showTab('wait');
})();
