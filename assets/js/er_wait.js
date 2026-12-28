/* แท็บ ER_detail: สลับ 3 แท็บ (ภาพรวม + ผู้ป่วยรายวัน + สถิติตามช่วงเวลา / การส่งต่อ / ระยะเวลารอคอย) + แท็บระยะเวลารอคอยและคุณภาพบริการ (api/er_wait.php)
 * แกนหลักตามเกณฑ์ สป. 20 + 70 + 30 = 120 นาที · นิยามจุดเวลาอยู่ใน comment ของ api/er_wait.php
 * โหลดข้อมูลเวลารอครั้งแรกเมื่อเปิดแท็บ · ลิงก์ตรง ER_detail.php#refer / #wait · #patients / #stats = ส่วนในแท็บภาพรวม (id ของส่วนนั้น) */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const panel = $('er-tab-wait');
    if (!panel) return;

    /* ---------- สลับแท็บ (แบบเดียวกับหน้า OPD) ----------
     * 2 แท็บแรกอยู่ใน #er-tab-main เดียวกัน: ตั้ง data-view แล้ว er_theme.css แสดงเฉพาะส่วนที่ data-v ตรงกัน */
    const main = $('er-tab-main'), tabs = [...document.querySelectorAll('[data-er-tab]')];
    let started = false;
    function showTab(name) {
        const isWait = name === 'wait';
        tabs.forEach(t => {
            const on = t.dataset.erTab === name;
            t.classList.toggle('active', on);
            t.setAttribute('aria-selected', String(on));
        });
        [[main, !isWait], [panel, isWait]].forEach(([p, on]) => { p.classList.toggle('active', on); p.hidden = !on; });
        if (isWait) {
            if (!started) { started = true; load(); }
        } else {
            main.dataset.view = name;
            main.setAttribute('aria-labelledby', 'er-tabbtn-' + name);
        }
        // กราฟที่วาดตอนแท็บซ่อนอยู่ได้ความกว้างไม่ตรง → ปรับขนาดใหม่เมื่อแสดง
        Highcharts.charts.forEach(c => c && c.renderTo.offsetParent && c.setSize(null, null, false));
    }
    tabs.forEach(t => t.addEventListener('click', () => {
        const name = t.dataset.erTab;
        showTab(name);
        history.replaceState(null, '', name === 'overview' ? location.pathname + location.search : '#' + name);
    }));

    /* ---------- ช่วงวันที่และตัวกรอง ---------- */
    const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const thai = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${TH_MONTHS[m - 1]} ${y + 543}`; };
    const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
    const fmt = (n, dp = 0) => n === null || n === undefined ? '—' : Number(n).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
    const median = xs => { const a = [...xs].sort((x, y) => x - y), c = a.length; return (a[(c - 1) >> 1] + a[c >> 1]) / 2; };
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
    let seq = 0, lastQuery = null;
    async function load() {
        markDays();
        const my = ++seq;
        const q = new URLSearchParams(state.year ? { year: state.year } : { d1: d1.value, d2: d2.value });
        if (state.lvl.size) q.set('lvl', [...state.lvl].sort().join(','));
        if (state.lab !== 'all') q.set('lab', state.lab);
        panel.setAttribute('aria-busy', 'true');
        lastQuery = q;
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

    const LVL_NAME = { ...window.ER_LEVEL_NAME, 0: 'ไม่ระบุ' };   // ชื่อจาก config/er.php

    /* ---------- รายชื่อผู้ป่วย (api/er_wait_list.php · ต้อง login · ตัวกรองและนิยามเดียวกับตัวเลข) ---------- */
    // การ์ดที่สร้างหลัง bbhDrill.bind ใส่ role/tabindex เอง — การคลิก/Enter จับที่ panel อยู่แล้ว
    const DRILL_ATTR = key => `data-drill="${key}" role="button" tabindex="0" title="คลิกเพื่อดูรายชื่อ"`;
    const STEP = {
        triage: 'รอคัดกรอง', wait: 'รอตรวจ', door: 'เข้า ER → แพทย์', exam: 'ตรวจ → ตรวจเสร็จ',
        exit: 'ตรวจเสร็จ → ออก ER', total: 'รวมอยู่ใน ER', lab: 'รอผล Lab', admit: 'Admit → ออก ER'
    };
    const TARGET = { door: 20, exam: 70, exit: 30, total: 120 };   // = ER_WAIT_TARGET ใน config/er_wait.php
    const AXIS_KEYS = ['door', 'exam', 'exit', 'total'];
    const thaiShort = s => { const [y, m, dd] = s.split('-').map(Number); return `${dd}/${m}/${String(y + 543).slice(2)}`; };
    const NW = { nowrap: true };
    const minCol = k => [k, STEP[k] + ' (นาที)', { nowrap: true, sort: r => r[k] }];

    function openDrill(key) {
        if (!lastQuery) return;
        const [type, v] = key.split(':');
        const titles = {
            all: 'ผู้ป่วย ER ทั้งหมด', admitted: 'ผู้ป่วย Admit', admit_los: 'ผู้ป่วย Admit ที่มีเวลาอยู่ใน ER',
            lvl: `ระดับ ${v} ${LVL_NAME[v] || ''}`, hour: `มาถึง ER ช่วง ${String(v).padStart(2, '0')}:00–${String(v).padStart(2, '0')}:59 น.`,
            bucket: 'ช่วง ' + (last && (last.trend.find(t => t.start === v) || {}).label || v)
        };
        const isStep = !!STEP[type];
        // คอลัมน์เวลา: ขั้นที่คลิกก่อน (เรียงนานสุดก่อน) ตามด้วยแกนหลัก · Lab / Admit แสดงเมื่อเกี่ยวข้อง
        const steps = [...new Set([...(isStep ? [type] : []), ...(type === 'triage' || type === 'wait' ? ['triage', 'wait'] : []),
            ...AXIS_KEYS, ...(type.startsWith('admit') ? ['admit'] : [])])];
        const q = new URLSearchParams(lastQuery);
        q.set('type', type);
        if (v !== undefined) q.set('v', v);
        bbhDrill.open({
            title: isStep ? STEP[type] + (TARGET[type] ? ` (เกณฑ์ ${TARGET[type]} นาที)` : '') : titles[type],
            sub: $('erw-period').textContent,
            url: '../api/er_wait_list.php?' + q,
            cols: [['vstdate', 'วันที่', { nowrap: true, display: thaiShort }], ['enter_at', 'เข้า ER', NW], ['hn', 'HN', NW],
                ['name', 'ชื่อ-สกุล', { max: '12em' }], ['lvl', 'ระดับ', NW], ['dch', 'ผลจำหน่าย', NW], ...steps.map(minCol)],
            filters: [['lvl', 'ระดับ'], ['pt', 'ประเภท'], ['dch', 'ผลจำหน่าย']],
            exportCols: [['vstdate', 'วันที่'], ['enter_at', 'เข้า ER'], ['hn', 'HN'], ['name', 'ชื่อ-สกุล'], ['age', 'อายุ (ปี)'],
                ['lvl', 'ระดับ'], ['pt', 'ประเภท'], ['dch', 'ผลจำหน่าย'], ...Object.keys(STEP).map(k => [k, STEP[k] + ' (นาที)'])],
            placeholder: 'ค้นหา HN / ชื่อ',
            searchKeys: ['hn', 'name'],
            cell(r, k) {
                if (k === 'lvl') {
                    const n = (/\d/.exec(r.lvl) || ['0'])[0];
                    return `<span class="er-lvl er-tri-${n}">${bbhDrill.esc(r.lvl)}</span>`;
                }
                if (STEP[k]) {
                    if (r[k] === null) return '<span class="erw-none">–</span>';
                    return TARGET[k] && r[k] > TARGET[k] ? `<b class="erw-over" title="เกินเกณฑ์ ${TARGET[k]} นาที">${fmt(r[k])}</b>` : fmt(r[k]);
                }
                return undefined;
            },
            pageSize: 20,
            file: `ER_wait_${type}${v !== undefined ? '_' + v : ''}_${q.get('d1') || q.get('year')}_${q.get('d2') || ''}.csv`,
            summary: rows => {
                let s = `${fmt(rows.length)} ราย`;
                if (isStep) {
                    const xs = rows.map(r => r[type]).filter(x => x !== null);
                    if (xs.length) s += ` · Median ${fmt(median(xs), 1)} นาที`;
                    if (TARGET[type]) s += ` · เกินเกณฑ์ ${fmt(xs.filter(x => x > TARGET[type]).length)} ราย`;
                }
                return s;
            }
        });
    }
    let last = null;
    bbhDrill.bind(panel, openDrill);

    function render(d) {
        last = d;
        (window.BBH_ER = window.BBH_ER || {}).wait = d;   // ตัวอย่างการคำนวณในปุ่ม (i)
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
            const s = S[k], ok = erPass(s.within, s.n);   // เกณฑ์ 80% ที่เดียวกับแท็บภาพรวม (er_summary.js)
            const op = i === 0 ? '' : `<span class="erw-op" aria-hidden="true">${i === 3 ? '=' : '→'}</span>`;
            return `${op}<article class="erw-step ${cls}"${s.n ? ` ${DRILL_ATTR(k)}` : ''}>
                <div class="erw-ring" aria-hidden="true"><b>${s.target}</b><small>นาที</small></div>
                <div class="erw-step-body">
                    <h3>${title}</h3><p class="erw-step-sub">${sub} · เกณฑ์ ${s.target} นาที</p>
                    <p class="erw-step-avg">Median <b class="${ok === null ? '' : ok ? 'is-good' : 'is-bad'}">${fmt(s.median, 1)}</b> นาที</p>
                    <p class="erw-step-meta">ได้ตามเป้า ${s.n ? fmt(pct(s.within, s.n), 1) + '%' : '—'} · ฐาน ${fmt(s.n)} ราย${s.avg !== null ? ` · ค่าเฉลี่ย ${fmt(s.avg, 1)}` : ''}</p>
                    ${k === 'door' ? lvlLine : ''}
                </div></article>`;
        }).join('');
        $('erw-axis-note').textContent = `เขียว = ได้ตามเป้า 80% ขึ้นไป, แดง = ต่ำกว่า 80% (น้อยกว่า 5 รายไม่ตัดสิน) · แต่ละช่วงนับเฉพาะรายที่มีเวลาครบ (จาก ${fmt(d.n)} ราย) สามช่วงรวมกันจึงไม่เท่ากับช่องรวมพอดี`;

        // 2 จุดที่ผู้ป่วยรอ
        const sub = (no, title, s, note, key) => {
            const has = s && s.n;
            return `<article class="erw-sub${has ? '' : ' is-empty'}"${has ? ` ${DRILL_ATTR(key)}` : ''}>
                <h3><span class="erw-sub-no" aria-hidden="true">${no}</span>${title}</h3>
                ${has ? `<p class="erw-sub-num"><b>${fmt(s.median, 1)}</b> นาที <small>Median</small></p>
                <p class="erw-sub-meta">ค่าเฉลี่ย ${fmt(s.avg, 1)} นาที · ฐาน ${fmt(s.n)} ราย (${fmt(s.share, 1)}%)</p>`
                    : `<p class="erw-sub-num"><b>—</b></p>`}
                <p class="erw-sub-note">${note}</p></article>`;
        };
        $('erw-subs').innerHTML =
            sub(1, 'รอคัดกรอง', S.triage, 'เข้า ER → เริ่มคัดกรอง', 'triage') +
            sub(2, 'รอตรวจ', S.wait, 'เริ่มคัดกรอง → แพทย์ตรวจ', 'wait') +
            sub(3, 'รอผล Lab', S.lab, `ห้อง Lab รับสิ่งส่งตรวจ → ผลครบ · สั่ง Lab ${fmt(d.lab_n)} ราย`, 'lab') +
            sub(4, 'รอ X-ray', null, `ยังไม่มีข้อมูล: HOSxP ไม่บันทึกเวลาถ่ายภาพ/อ่านผล · สั่ง X-ray ${fmt(d.xray_n)} ราย`) +
            sub(5, 'Admit → ออกจาก ER', S.admit, 'ลงทะเบียน Admit → ออกจาก ER (ไม่มีเวลาถึงหอผู้ป่วย)', 'admit');

        // 3 Admit / ช่วงคนมาก
        const A = d.admit, aOk = erPass(A.within, A.los_n);
        const kpi = (label, val, unit, meta, bad, drill) => `<article class="erw-kpi"${drill ? ` ${DRILL_ATTR(drill)}` : ''}>
            <span>${label}</span><p><b class="${bad === undefined || bad === null ? '' : bad ? 'is-bad' : 'is-good'}">${val}</b> <small>${unit}</small></p><small>${meta}</small></article>`;
        $('erw-kpis').innerHTML =
            kpi('เวลาอยู่ใน ER ของผู้ป่วย Admit (Median)', fmt(A.los_median, 1), 'นาที', `เข้า ER → ออกจาก ER · ฐาน ${fmt(A.los_n)} ราย`, aOk === null ? null : !aOk, A.los_n && 'admit_los') +
            kpi('Admit เสร็จภายใน 120 นาที', fmt(A.within_pct, 1), '%', `${fmt(A.within)} จาก ${fmt(A.los_n)} ราย`, null, A.los_n && 'admit_los') +
            kpi('Admit', fmt(A.pct, 1), '%', `${fmt(A.n)} จาก ${fmt(d.n)} ราย`, null, A.n && 'admitted') +
            kpi('ช่วงผู้ป่วยมากที่สุด', d.peak ? String(d.peak.hour).padStart(2, '0') + ':00' : '—', 'น.', d.peak ? `${fmt(d.peak.n)} รายในช่วงที่เลือก` : '', null, d.peak && 'hour:' + d.peak.hour);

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
                    return `<b>ระดับ ${x.level} ${LVL_NAME[x.level]}</b><br>รอตรวจ (Median) <b>${fmt(x.wait, 1)}</b> นาที (ฐาน ${fmt(x.wait_n)} ราย)<br>`
                        + `เข้า ER → แพทย์ตรวจ ${fmt(x.door, 1)} นาที<br>ผู้ป่วย ${fmt(x.n)} ราย · มี Lab / X-ray ${fmt(x.labx_pct, 1)}% · Admit ${fmt(x.admit_pct, 1)}%`;
                }
            },
            plotOptions: { bar: { borderRadius: 3, cursor: 'pointer', point: { events: { click() { openDrill('lvl:' + lv[this.index].level); } } }, dataLabels: { enabled: true, format: '{y:.1f} นาที', style: { fontSize: '13px', fontWeight: 'normal', textOutline: 'none' } } } },
            series: [{ name: 'รอตรวจ', color: '#c8312a', data: lv.map(x => x.wait) }]
        }));

        charts.hour && charts.hour.destroy();
        charts.hour = Highcharts.chart('erw-hour-chart', Object.assign(base(), {
            xAxis: { categories: d.hours.map(h => String(h.hour).padStart(2, '0') + ':00'), labels: { ...axisLabel, step: 2 } },
            yAxis: [{ min: 0, title: { text: 'ราย' }, labels: axisLabel }, { min: 0, title: { text: 'นาที' }, labels: axisLabel, opposite: true }],
            tooltip: { ...base().tooltip, shared: true, valueDecimals: 0 },
            series: [
                { type: 'column', name: 'ผู้ป่วย ER', color: '#f2a59e', borderRadius: 2, cursor: 'pointer',
                  point: { events: { click() { if (this.y) openDrill('hour:' + this.index); } } }, data: d.hours.map(h => h.n), tooltip: { valueSuffix: ' ราย' } },
                { type: 'spline', name: 'รอตรวจ (Median)', color: '#d93a2f', yAxis: 1, data: d.hours.map(h => h.wait), marker: { radius: 3, fillColor: '#ffffff', lineWidth: 2, lineColor: '#d93a2f' }, tooltip: { valueSuffix: ' นาที', valueDecimals: 1 } }
            ]
        }));

        $('erw-trend-sub').textContent = `Median ราย${d.unit === 'day' ? 'วัน' : 'เดือน'} · แท่ง = เข้า ER ถึงแพทย์ตรวจ, เส้น = ช่วงย่อย`;
        charts.trend && charts.trend.destroy();
        charts.trend = Highcharts.chart('erw-trend-chart', Object.assign(base(), {
            xAxis: { categories: d.trend.map(t => t.label), labels: axisLabel },
            yAxis: { min: 0, title: { text: 'นาที' }, labels: axisLabel },
            tooltip: { ...base().tooltip, shared: true, valueDecimals: 1, valueSuffix: ' นาที',
                footerFormat: '', headerFormat: '<b>{point.key}</b><br>' },
            plotOptions: { series: { cursor: 'pointer',
                point: { events: { click() { if (d.trend[this.index].n) openDrill('bucket:' + d.trend[this.index].start); } } } } },
            series: [
                // Median ของสองช่วงบวกกันไม่เท่า Median รวม จึงไม่ซ้อนแท่ง
                { type: 'column', name: 'เข้า ER ถึงแพทย์ตรวจ', color: '#f2a59e', borderRadius: 2, data: d.trend.map(t => t.door),
                  dataLabels: { enabled: true, format: '{y:.0f}', style: { fontSize: '12px', fontWeight: 'normal', textOutline: 'none', color: '#6b5753' } } },
                { type: 'spline', name: 'รอคัดกรอง', color: '#b45309', data: d.trend.map(t => t.triage), marker: { radius: 3 } },
                { type: 'spline', name: 'รอตรวจ', color: '#b3261e', data: d.trend.map(t => t.wait), marker: { radius: 3 } }
            ]
        }));
    }

    // ลิงก์ตรงแท็บ เช่น ER_detail.php#wait
    const start = location.hash.slice(1);
    if (tabs.some(t => t.dataset.erTab === start)) showTab(start);
    // ลิงก์เดิมของแท็บที่รวมเข้าภาพรวมแล้ว: เลื่อนไปส่วนนั้นเมื่อหน้าโหลดเสร็จ (เบราว์เซอร์เลื่อนเองตอนการ์ดด้านบนยังไม่มีข้อมูล ตำแหน่งจึงไม่ตรง)
    if (['patients', 'stats'].includes(start)) window.addEventListener('load', () => setTimeout(() => $(start).scrollIntoView({ behavior: 'instant' }), 1500));
})();
