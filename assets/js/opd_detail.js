function formatThaiDate(dateString) {
    const parts = dateString.split('-').map(Number);
    if (parts.length !== 3) return dateString;

    const thaiMonths = [
        'มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน',
        'กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'
    ];

    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return `${d.getDate()} ${thaiMonths[d.getMonth()]} ${d.getFullYear() + 543}`;
}

// กลุ่มสิทธิ์หลักตาม pttype.hipdata_code — จัดกลุ่มเดียวกับการ์ดรายรับหน้าแรก (FIN_GROUPS ใน api/finance_income_pttype.php)
// PVT = ครูเอกชน (เบิกได้), GOF = เบิกต้นสังกัด → อยู่กลุ่มข้าราชการ/เบิกต้นสังกัด
const PAYER_GROUPS = {
    UCS: 'บัตรทอง (UC)',
    SSS: 'ประกันสังคม',
    SSI: 'ประกันสังคม',
    OFC: 'ข้าราชการ / เบิกต้นสังกัด',
    BKK: 'ข้าราชการ / เบิกต้นสังกัด',
    GOF: 'ข้าราชการ / เบิกต้นสังกัด',
    PVT: 'ข้าราชการ / เบิกต้นสังกัด',
    LGO: 'ท้องถิ่น (อปท.)',
    NRH: 'ต่างด้าว',
    STP: 'ผู้มีปัญหาสถานะและสิทธิ',
    INS: 'พ.ร.บ.',
    OTH: 'ชำระเงินเอง / อื่นๆ'
};

// ชุดสีกราฟหน้า OPD: เขียวเป็นหลัก (ตามธีม opd_theme.css) · แท่งแต่ละแถวมีชื่อกำกับอยู่แล้ว จึงใช้เขียวไล่เฉดสีเดียว
// สีเสริมมีเฉพาะที่มีความหมาย: ยังไม่มา/ไม่มาตามนัด = ส้ม, เส้นแนวโน้ม = ส้มเข้ม · "อื่นๆ" = เทา
const G = { light: '#5fb98a', main: '#22894f', dark: '#146c3c', deep: '#0f5132', soft: '#9fd3b5' };
// แท่งสีเรียบ (ไม่ไล่เฉด) เข้าชุดแถบในหน้าแรก — gCol(a, b) ใช้สีที่ 2 ซึ่งเป็นเฉดหลักของชุดนั้น
const gCol = (from, to = G.main) => to;
// แท่งกราฟที่มี point.drill = [type, key, label?, slot?] คลิกแล้วเปิดรายชื่อ (แท่ง "อื่นๆ" ที่รวมหลายกลุ่มไม่มี drill)
const DRILL_BAR = {
    cursor: 'pointer',
    point: { events: { click() { const d = this.options.drill; if (d) openDrill(d[0], d[1], d[2] || this.name, d[3]); } } }
};

// ธีมกราฟหน้า OPD (เข้าชุดหน้าแรก): 'BBH Sans Chart' = Prompt ย่อ 88% → 14px ≈ Prompt 12.3px
// พื้นโปร่ง (กระจกของการ์ด), เส้น grid จาง, ไม่มีเส้นแกน, แท่งมุมมน
Highcharts.setOptions({
    chart: { backgroundColor: 'transparent', spacing: [8, 8, 8, 4], style: { fontFamily: 'BBH Sans Chart' } },
    title: { style: { fontSize: '17px', fontWeight: '600' } },
    subtitle: { style: { fontSize: '14px' } },
    xAxis: { lineWidth: 0, tickLength: 0, labels: { style: { fontSize: '14px' } }, title: { style: { fontSize: '14px' } } },
    yAxis: { gridLineDashStyle: 'Dash', labels: { style: { fontSize: '13px' } }, title: { style: { fontSize: '14px' } } },
    tooltip: { borderRadius: 10, borderWidth: 0, shadow: { color: 'rgba(19,32,26,.18)', offsetY: 4, width: 12 }, style: { fontSize: '15px' } },
    legend: { itemStyle: { fontSize: '14px', fontWeight: '500' }, symbolRadius: 3 },
    plotOptions: {
        bar: { pointWidth: 14, borderRadius: 7, borderWidth: 0 },
        column: { maxPointWidth: 40, borderRadius: 6, borderWidth: 0 }
    },
    // มือถือ: กราฟแท่งแนวนอน ชื่อแคบลง + เว้นที่ท้ายแท่งให้ป้ายตัวเลข "79 (18 นาที)" ไม่ถูกตัด
    responsive: { rules: [{
        condition: { callback() { return this.inverted && this.chartWidth <= 420; } },
        chartOptions: { xAxis: { labels: { style: { width: '110px' } } }, yAxis: { maxPadding: 0.65 } }
    }] }
});

/*
ส่วนช่วงเวลา (วันนี้ / เดือนนี้ / ปีงบ / กำหนดเอง — assets/js/period_filter.js, OPD ทั้งหมด)
คลิกดูรายชื่อตามช่วงวันที่ — api/opd_visit_list.php?scope=all&d1=&d2=
point.drill = [type, key, label, d1, d2]
*/
const isoDate = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const FY_DRILL = {
    cursor: 'pointer',
    point: { events: { click() { const d = this.options.drill; if (d) openFyDrill(d[0], d[1], d[2], d[3], d[4]); } } }
};

function getSelectedServiceDate() {
    const input = document.getElementById('opd-service-date');
    if (input && input.value) return input.value;

    return getTodayServiceDate();
}

function getTodayServiceDate() {
    const today = new Date();
    return today.getFullYear() + '-' +
        String(today.getMonth() + 1).padStart(2, '0') + '-' +
        String(today.getDate()).padStart(2, '0');
}

// แท็บตรวจโรคทั่วไป/คลินิคพิเศษใช้แผงเดียวกัน — opdScope = ชุดแผนกที่กำลังดู (config/opd.php)
// ผลที่กลับมาหลังสลับแท็บแล้ว (scope ไม่ตรง) ทิ้งไป ไม่ให้ตัวเลขแท็บเก่าทับแท็บใหม่
let opdScope = 'general';
const SCOPE_NAMES = { general: 'ตรวจโรคทั่วไป', special: 'คลินิคพิเศษ' };
const opdQs = () => `date=${encodeURIComponent(getSelectedServiceDate())}&scope=${opdScope}`;

async function loadChart() {

    // ช่วงสั้น (≤ 62 วัน) API คืนรายวัน นอกนั้นรายเดือน พร้อม label ของแต่ละช่อง (config/period.php)
    const response = await fetch('../api/service_trend.php?' + bbhPeriod.query());
    const json = await response.json();

    if (json.error) {
        console.error('OPD trend API error:', json.error);
        return;
    }

    const s = bbhPeriod.state;
    const trend = json.trend;
    const isDay = json.unit === 'day';
    // ช่องสุดท้ายยังไม่จบ (วันนี้ / เดือนนี้) เมื่อช่วงที่เลือกสิ้นสุดวันนี้: แท่งสีอ่อน และเส้นช่วงสุดท้ายเป็นจุดไข่ปลา
    const lastPartial = trend.length > 0 && s.d2 === getTodayServiceDate();
    const partialText = isDay ? 'วันนี้ (ยังไม่จบวัน)' : 'เดือนปัจจุบัน (ยังไม่ครบเดือน)';

    // คลิกแท่ง = รายชื่อ visit ของวัน/เดือนนั้น (OPD ทั้งหมด) ตัดให้อยู่ในช่วงที่เลือก
    const columnData = trend.map((t, i) => {
        let d2 = t.start;
        if (!isDay) { const [y, m] = t.start.split('-').map(Number); d2 = isoDate(new Date(y, m, 0)); }
        const d1 = t.start < s.d1 ? s.d1 : t.start;
        if (d2 > s.d2) d2 = s.d2;
        const p = { y: t.opd, drill: t.opd ? ['all', '', (isDay ? 'วันที่ ' : 'เดือน') + t.label, d1, d2] : null };
        return lastPartial && i === trend.length - 1 ? { ...p, color: G.soft, partial: true } : p;
    });

    Highcharts.chart('opd-chart', {

        chart: {
            style: {
                fontFamily: 'BBH Sans Chart'
            }
        },

        title: {
            text: 'จำนวนครั้งที่มารับบริการผู้ป่วยนอก ' + (isDay ? 'รายวัน' : 'รายเดือน')
        },

        subtitle: {
            text: lastPartial ? `แท่งสีอ่อน / เส้นจุดไข่ปลา = ${partialText}` : null
        },

        xAxis: {
            categories: trend.map(t => t.label)
        },

        yAxis: {
            min: 0,
            title: {
                text: 'จำนวน (ครั้ง)'
            }
        },

        legend: {
            enabled: true
        },

        credits: {
            enabled: false
        },

        tooltip: {
            pointFormatter: function () {
                const note = this.options.partial ? (isDay ? ' (ยังไม่จบวัน)' : ' (ยังไม่ครบเดือน)') : '';
                return `${this.series.name}: <b>${Math.round(this.y).toLocaleString()} ครั้ง</b>${note}`;
            }
        },

        plotOptions: {
            column: { maxPointWidth: 56 }   // ต้นปีงบ / เดือนนี้มีไม่กี่แท่ง แท่งจะกว้างเต็มจอ
        },

        series: [{
            type: 'column',
            name: 'ผู้ป่วยนอก',
            color: gCol(G.main, G.dark),
            ...FY_DRILL,
            data: columnData,
            dataLabels: {
                enabled: trend.length <= 16,   // รายวันหลายแท่ง ป้ายตัวเลขจะทับกัน
                color: '#17241d',
                style: {
                    fontSize: '14px',
                    fontWeight: '600',
                    textOutline: 'none'
                }
            }
        }, {
            // เส้นแนวโน้ม: ลากต่อกันทุกช่องตามยอดจริง
            type: 'spline',
            name: 'แนวโน้ม',
            color: '#c2410c',
            lineWidth: 2,
            marker: { enabled: trend.length <= 31, radius: 4, fillColor: '#fff', lineWidth: 2, lineColor: '#c2410c' },
            data: columnData.map(p => (p.partial ? { y: p.y, partial: true } : p.y)),
            zoneAxis: 'x',
            zones: lastPartial ? [{ value: trend.length - 2 }, { dashStyle: 'Dot' }] : []
        }]

    });

}
loadChart();

async function loadPttypeChart(){

    const scope = opdScope;
    const response =
        await fetch('../api/opd_pttype_today.php?' + opdQs());

    const data =
        await response.json();
    if (scope !== opdScope) return;

    if (!Array.isArray(data)) {
        console.error('pttype API error:', data && data.error);
        return;
    }

    // รหัสสิทธิ์ย่อยมี 40+ รหัส จึงรวมเป็นกลุ่มสิทธิ์หลักตาม hipdata_code แล้วแสดงรายการย่อยใน tooltip
    const groups = {};
    data.forEach(row => {
        const name = PAYER_GROUPS[row.hipdata_code] || 'อื่นๆ';
        const n = parseInt(row.total_patient, 10) || 0;
        const g = groups[name] || (groups[name] = { name, y: 0, subs: [] });
        g.y += n;
        g.subs.push({ name: row.pttype_name || 'ไม่ระบุสิทธิ์', n });
    });
    const total = data.reduce((s, row) => s + (parseInt(row.total_patient, 10) || 0), 0);
    renderBars('opd-pttype-chart', Object.values(groups).sort((a, b) => b.y - a.y).map(g => {
        // คลิกดูรายชื่อ: ส่งรหัส hipdata ทุกตัวของกลุ่ม ("อื่นๆ" ที่ไม่มีรหัสในตาราง คลิกไม่ได้)
        const codes = Object.keys(PAYER_GROUPS).filter(c => PAYER_GROUPS[c] === g.name);
        const subs = g.subs.sort((a, b) => b.n - a.n);
        const tip = subs.slice(0, 6).map(s => `${s.name}: ${fmtN(s.n)}`);
        if (subs.length > 6) tip.push(`และอีก ${subs.length - 6} รายการ`);
        return { name: g.name, y: g.y, text: sharePct(g.y, total), tip: tip.join('\n'),
                 drill: codes.length ? ['payer', codes.join(',')] : null };
    }), 'ไม่มีผู้มารับบริการในวันที่เลือก');

}

async function loadOpdTodaySummary() {

    try {

        const scope = opdScope;
        const response =
            await fetch(
                '../api/opd_visit_today.php?' + opdQs()
            );

        const data =
            await response.json();
        if (scope !== opdScope) return;

        /*
        =========================
        ERROR CHECK
        =========================
        */

        if (data.error) {

            console.error(data.error);

            return;
        }

        /*
        =========================
        OPD TODAY TOTAL
        =========================
        */

        document.getElementById(
            'opd_total_today'
        ).innerHTML =

            Number(
                data.opd_total_today || 0
            ).toLocaleString();

        /*
        =========================
        WALK IN
        =========================
        */

        document.getElementById(
            'walkin_today'
        ).innerHTML =

            Number(
                data.walkin || 0
            ).toLocaleString();

        /*
        =========================
        APPOINTMENT
        =========================
        */

        document.getElementById(
            'appoint_today'
        ).innerHTML =

            Number(
                data.appoint_today || 0
            ).toLocaleString();

        /*
        =========================
        MISS APPOINTMENT
        =========================
        */

        document.getElementById(
            'miss_today'
        ).innerHTML =

            Number(
                data.miss_today || 0
            ).toLocaleString();

        // ระหว่างวันยังสรุปไม่ได้ว่าใครไม่มา และสถานะ "รอ" มีความหมายเฉพาะวันนี้
        const isToday = getSelectedServiceDate() === getTodayServiceDate();
        setOpdLive(isToday);

        document.getElementById('miss_label').textContent =
            isToday ? 'ยังไม่มา' : 'ไม่มาตามนัด';

        document.getElementById('wait_triage').innerHTML =
            isToday ? Number(data.wait_triage || 0).toLocaleString() : '—';

        document.getElementById('wait_exam').innerHTML =
            isToday ? Number(data.wait_exam || 0).toLocaleString() : '—';

        document.getElementById(
            'finish_exam'
        ).innerHTML =

            Number(
                data.finish_exam
            ).toLocaleString();

        // 4 ช่องรวมได้ยอดรวม — วันที่ผ่านมาแล้วไม่มีสถานะ "รอ" ทุกคนที่ไม่มีบันทึกพบแพทย์อยู่ช่องนี้
        setText('no_doctor', fmtN(isToday ? data.no_doctor : data.opd_total_today - data.finish_exam));

        /*
        =========================
        OPD SUCCESS (มาตามนัด)
        =========================
        */

        document.getElementById(
            'oapp_success'
        ).innerHTML =

            Number(
                data.oapp_success || 0
            ).toLocaleString();

        /*
        =========================
        ก่อนเวลาราชการ (20:01 - 07:59)
        =========================
        */

        document.getElementById(
            'before_time'
        ).innerHTML =

            Number(
                data.before_time || 0
            ).toLocaleString();

        /*
        =========================
        ในเวลาราชการ (08:00 - 15:59)
        =========================
        */

        document.getElementById(
            'worktime'
        ).innerHTML =

            Number(
                data.worktime || 0
            ).toLocaleString();

        /*
        =========================
        นอกเวลาราชการ (16:00 - 20:00)
        =========================
        */

        document.getElementById(
            'after_time'
        ).innerHTML =

            Number(
                data.after_time || 0
            ).toLocaleString();

        renderOpdExtras(data, isToday);

    } catch(error) {

        console.error(
            'Load OPD Summary Error:',
            error
        );

    }

}

const fmtN = n => Number(n || 0).toLocaleString();

// ป้าย LIVE ใน navbar (templates/navbar.php) ข้อความเดียวกับหน้าแรก — แสดงเฉพาะตอนดูวันนี้ ซึ่งรีเฟรชทุก 60 วินาที
function setOpdLive(isToday) {
    const box = document.getElementById('live-status');
    if (!box) return;
    box.style.display = isToday ? '' : 'none';
    if (!isToday) return;
    const now = new Date();
    const text = 'ข้อมูล ณ วันที่ ' +
        now.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) +
        ' เวลา ' +
        now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' น.';
    document.getElementById('last-updated').textContent = text;
    box.title = text;   // จอเล็กซ่อนข้อความยาว ดูได้จาก tooltip
}

function setText(id, value) {
    document.getElementById(id).textContent = value;
}

// A1–A3 + % นัด + กราฟแผนก/เวลานัด — ทุกค่ามาจาก opd_visit_today.php ของวันที่เลือก
function renderOpdExtras(data, isToday) {

    setText('opd_total_people', fmtN(data.total_people));
    // นับเป็นคน (HN) ให้ ใหม่ + เก่า = จำนวนคนทั้งหมด
    setText('new_patient', fmtN(data.new_patient));
    setText('old_patient', fmtN(data.total_people - data.new_patient));
    setText('opd_admit', fmtN(data.admit));
    setText('opd_refer', fmtN(data.refer));

    // มากกว่า = เขียว ▲, น้อยกว่า = แดง ▼ (มีลูกศรกำกับ ไม่พึ่งสีอย่างเดียว)
    const change = prev => {
        if (!prev) return '';
        const p = Math.round((data.opd_total_today - prev) * 100 / prev);
        if (p === 0) return ' <span class="opd-delta">(เท่ากัน)</span>';
        return ` <span class="opd-delta ${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
    };
    // เทียบวันเดียวกันของสัปดาห์ก่อน (จันทร์กับจันทร์) — ถ้าเป็นวันหยุด API ถอยไปอีกสัปดาห์ (prev_date)
    const prev = new Date((data.prev_date || getSelectedServiceDate()) + 'T00:00:00');
    if (!data.prev_date) prev.setDate(prev.getDate() - 7);
    const prevLabel = prev.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });
    document.getElementById('opd-compare').innerHTML =
        `เทียบ${prevLabel} ${fmtN(data.prev_week)} ครั้ง${change(data.prev_week)}` +
        (isToday ? ' — นับถึงเวลาเดียวกัน' : '');

    // % คิดจากนัดที่ไม่ได้ยกเลิก (มา + ไม่มา)
    const apptBase = data.oapp_success + data.miss_today;
    const apptPct = n => apptBase ? Math.round(n * 100 / apptBase) + '%' : '–';
    setText('oapp_success_pct', `(${apptPct(data.oapp_success)})`);
    setText('miss_pct', `(${apptPct(data.miss_today)})`);
    document.getElementById('appt-progress-bar').style.width = apptPct(data.oapp_success).replace('–', '0%');
    document.getElementById('appt-miss-bar').style.width = apptPct(data.miss_today).replace('–', '0%');
    const missText = isToday ? 'ยังไม่มา' : 'ไม่มาตามนัด';
    document.getElementById('appt-progress').setAttribute('aria-label',
        `มาตามนัด ${apptPct(data.oapp_success)} ${missText} ${apptPct(data.miss_today)}`);

    // Walk-in + มาตามนัด = ยอดรวม (นิยามใน config/opd.php)
    const total = data.opd_total_today;
    const share = n => total ? Math.round(n * 100 / total) + '%' : '0%';
    document.getElementById('mix-walkin-bar').style.width = share(data.walkin);
    document.getElementById('mix-appt-bar').style.width = share(data.oapp_success);
    setText('mix-walkin-n', fmtN(data.walkin));
    setText('mix-appt-n', fmtN(data.oapp_success));
    setText('mix-walkin-pct', `(${share(data.walkin)})`);
    setText('mix-appt-pct', `(${share(data.oapp_success)})`);
    document.getElementById('visit-mix-bar').setAttribute('aria-label',
        `Walk-in ${share(data.walkin)} มาตามนัด ${share(data.oapp_success)} ของทั้งหมด ${fmtN(total)} ครั้ง`);

    // นัดที่เลื่อน/ยกเลิกออกจากวันนี้ (ไม่อยู่ในนัดทั้งหมด) · ผู้ยังไม่มาที่มีนัดครั้งใหม่แล้ว
    setText('appt_moved', fmtN(data.appt_moved));
    setText('appt_cancel', fmtN(data.appt_cancel));

    // สถานะการตรวจ: ตรวจเสร็จ % ของทั้งหมด · กลับบ้านแล้ว (นับซ้อน) + ที่เหลือ = Admit / ยังไม่ปิด visit
    const home = data.follow?.home || 0;
    const open = total - home - data.admit;
    setText('finish_pct', `(${share(data.finish_exam)})`);
    setText('home_sub', `${share(home)} ของทั้งหมด · ${isToday ? 'ยังอยู่ใน รพ.' : 'ยังไม่ปิด visit'} ${fmtN(open)}`);

    // รอใบนัด/รอแล็บมีความหมายเฉพาะวันนี้ (เหมือนรอซักประวัติ/รอตรวจ)
    Object.entries(data.follow || {}).forEach(([k, n]) =>
        setText('fl_' + k, !isToday && TODAY_ONLY.includes(k) ? '—' : fmtN(n)));
    // การ์ด Walk-in: แยกคลินิกเฉพาะ Walk-in (ไม่ปนผู้มาตามนัด) · คลิกเปิดรายชื่อ Walk-in ของแผนกนั้น
    renderShare('visit-clinic-share', (data.depts || []).filter(d => d.walkin)
        .map(d => ({ name: d.name, total: d.walkin })).sort((a, b) => b.total - a.total), 'walkin_dept');

    // วงแหวนช่วงเวลา: % ของยอดรวม (3 วงรวมกัน = ผู้มารับบริการทั้งหมด)
    ['before_time', 'worktime', 'after_time'].forEach(id => {
        setText(id + '_pct', share(data[id]));
        document.getElementById(id + '_ring').style.strokeDashoffset = data[id] ? 100 - data[id] * 100 / total : 101;
    });

    renderDeptChart(data.depts || []);
    renderApptTimeChart(data.appt_times || []);
    renderNationChart(data.nations || []);
}

// สัดส่วนรายคลินิกในการ์ด 2–3: เลื่อนดูได้ทุกแถวในกรอบ · % ของผลรวมทุกแถว · คลิกแถวดูรายชื่อ
function renderShare(id, rows, type) {
    const box = document.getElementById(id);
    const sum = rows.reduce((s, r) => s + r.total, 0);
    if (!sum) { box.innerHTML = '<p class="er-note">ไม่มีข้อมูลในวันที่เลือก</p>'; return; }
    const row = r => {
        const pct = r.total * 100 / sum;
        return `<button type="button" class="opd-share" data-drill="${type}" data-key="${escHtml(r.name)}" title="คลิกเพื่อดูรายชื่อ">
            <span>${escHtml(r.name.replace(/^\d+\s*/, ''))}</span>
            <span><b>${fmtN(r.total)}</b> ${pct < 1 ? '&lt;1' : Math.round(pct)}%</span>
            <span class="er-meter" aria-hidden="true"><span style="width:${pct}%"></span></span>
        </button>`;
    };
    box.innerHTML = rows.map(row).join('');
}

const sharePct = (n, total) => { const p = total ? n * 100 / total : 0; return p > 0 && p < 1 ? '<1%' : Math.round(p) + '%'; };

// รายการจัดอันดับในการ์ด 6: หน้าตาเดียวกับ renderShare แต่แถบยาวเทียบกับแถวที่มากที่สุด
// row = { name, y, text?, tip?, drill: [type, key]?, segs?: [[จำนวน, class สี, type]] } · segs = แถบแบ่งสี คลิกแยกสีได้
// แสดงไม่เกิน n แถว ที่เหลือเลื่อนดูในกรอบ — ความสูงวัดจากแถวจริง (แผงที่ซ่อนอยู่วัดไม่ได้ ใช้ 54px/แถว)
function capRows(box, n = 10) {
    const rows = box.children;
    box.classList.toggle('is-capped', rows.length > n);
    box.style.maxHeight = rows.length > n ? ((rows[n].offsetTop - rows[0].offsetTop) || n * 54) + 'px' : '';
}

function renderBars(id, rows, empty) {
    const box = document.getElementById(id);
    box.classList.remove('is-capped');
    box.style.maxHeight = '';
    if (!rows.length) { emptyBox(id, empty); return; }
    const max = Math.max(...rows.map(r => r.y), 1);
    requestAnimationFrame(() => capRows(box));
    box.innerHTML = rows.map(r => {
        const attr = r.drill ? ` type="button" data-drill="${r.drill[0]}" data-key="${escHtml(r.drill[1])}" data-label="${escHtml(r.name.replace(/^\d+\s*/, ''))}"` : '';
        const tip = [r.tip, r.drill && 'คลิกเพื่อดูรายชื่อ'].filter(Boolean).join('\n');
        const segs = (r.segs || [[r.y, '', '']]).filter(s => s[0]).map(([n, cls, type]) =>
            `<span class="${cls}" style="width:${n * 100 / max}%"${type ? ` data-drill="${type}" data-key="${escHtml(r.drill[1])}" data-label="${escHtml(r.name)}"` : ''}></span>`).join('');
        const tag = r.drill ? 'button' : 'div';
        return `<${tag} class="opd-share"${attr} title="${escHtml(tip)}">
            <span>${escHtml(r.name.replace(/^\d+\s*/, ''))}</span>
            <span><b>${fmtN(r.y)}</b> ${escHtml(r.text || '')}</span>
            <span class="er-meter opd-bar" aria-hidden="true">${segs}</span>
        </${tag}>`;
    }).join('');
}

// สัญชาติ (patient.nationality)
function renderNationChart(nations) {

    const total = nations.reduce((s, r) => s + r.total, 0);
    const thai = nations.filter(r => r.name === 'ไทย').reduce((s, r) => s + r.total, 0);
    const pct = n => total ? (n * 100 / total).toFixed(1) : '0';
    setText('nation-note', total
        ? `ไทย ${pct(thai)}% · ไม่ใช่ไทย ${fmtN(total - thai)} ครั้ง (${pct(total - thai)}%)`
        : '—');

    renderBars('opd-nation-chart', nations.map(r => ({ name: r.name, y: r.total, text: sharePct(r.total, total),
        tip: `${fmtN(r.people)} คน`, drill: ['nation', r.name] })), 'ไม่มีผู้มารับบริการในวันที่เลือก');
}

// A4: แผนกที่ลงทะเบียน
function renderDeptChart(depts) {
    const total = depts.reduce((s, d) => s + d.total, 0);
    renderBars('opd-dept-chart', depts.map(d => ({ name: d.name, y: d.total, text: sharePct(d.total, total), drill: ['dept', d.name] })),
        'ไม่มีผู้มารับบริการในวันที่เลือก');
}

// กราฟตามเวลา 2 ช่องของการ์ด 6: สูงเท่ากัน แท่งแบบเดียวกัน
const DAY_CHART_H = 300;
const DAY_COLUMN = { borderRadius: 4, groupPadding: 0.12, pointPadding: 0.04,
    dataLabels: { enabled: true, color: '#17241d', style: { fontSize: '13px', fontWeight: '600', textOutline: 'none' } } };

// A5: จำนวนนัดตามเวลานัด — เห็นว่านัดกระจุกเวลาเดียวกันแค่ไหน
function renderApptTimeChart(times) {

    const total = times.reduce((s, t) => s + t.total, 0);
    const note = document.getElementById('appt-time-note');

    if (!total) {
        document.getElementById('opd-appt-time-chart').innerHTML = '<p class="text-muted text-center py-5">ไม่มีนัดในวันที่เลือก</p>';
        note.textContent = '';
        return;
    }

    const peak = times.reduce((a, b) => (b.total > a.total ? b : a));
    note.textContent = `นัดมากสุดช่วง ${peak.time} น. ${fmtN(peak.total)} ราย (${sharePct(peak.total, total)} ของทั้งหมด)`;

    Highcharts.chart('opd-appt-time-chart', {
        chart: { type: 'column', height: DAY_CHART_H },
        title: { text: null },
        xAxis: { categories: times.map(t => t.time), title: { text: 'เวลานัด (ช่วงละ 30 นาที)' } },
        yAxis: { allowDecimals: false, min: 0, title: { text: 'จำนวนนัด (ราย)' } },
        tooltip: { headerFormat: '<b>{point.key} น.</b><br>', pointFormat: 'นัด <b>{point.y} ราย</b><br>คลิกเพื่อดูรายชื่อ' },
        plotOptions: {
            column: { ...DAY_COLUMN, ...DRILL_BAR }
        },
        credits: { enabled: false },
        legend: { enabled: false },
        // คลิกแท่ง = รายชื่อนัดของช่วง 30 นาทีนั้น (นับเหมือนกราฟ: เวลานัดแรกของแต่ละราย)
        series: [{ name: 'นัดหมาย', color: G.main,
            data: times.map(t => ({ y: t.total, drill: ['appt', '', `ช่วง ${t.time}${t.time === 'ไม่ระบุ' ? '' : ' น.'}`, t.time] })) }]
    });
}

/*
============================================================
การไหลของผู้ป่วย / จุดตรวจแพทย์ / นัดรายคลินิก (api/opd_general_today.php)
และเวลารอเฉลี่ย (api/opd_service_kpi.php?scope=general|special — นิยามเดียวกับแท็บเวลารอ)
============================================================
*/

const emptyBox = (id, text) => { document.getElementById(id).innerHTML = `<p class="text-muted text-center py-5">${text}</p>`; };
const hh = h => String(h).padStart(2, '0') + ':00';

async function loadOpdGeneralExtras() {
    const date = getSelectedServiceDate();
    const isToday = date === getTodayServiceDate();
    const scope = opdScope;
    try {
        const res = await fetch('../api/opd_general_today.php?' + opdQs());
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error);
        if (scope !== opdScope) return;
        renderFlowChart(data.hours || []);
        renderRoomChart(data.rooms || []);
        renderClinicChart(data.clinics || [], isToday);
        renderShare('appt-clinic-share', (data.clinics || []).map(c => ({ name: c.name, total: c.came + c.miss })).sort((a, b) => b.total - a.total), 'appt');
    } catch (e) {
        console.error('Load OPD general extras:', e);
    }
    try {
        const res = await fetch(`../api/opd_service_kpi.php?scope=${scope}&d1=${encodeURIComponent(date)}&d2=${encodeURIComponent(date)}`);
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error);
        if (scope !== opdScope) return;
        renderWaitList(data, isToday);
    } catch (e) {
        console.error('Load OPD wait times:', e);
        emptyBox('opd-wait-list', 'โหลดเวลารอไม่สำเร็จ');
    }
}

// คนเข้ามากกว่าคนได้พบแพทย์ในชั่วโมงไหน = คิวสะสมช่วงนั้น
function renderFlowChart(hours) {
    if (!hours.length) {
        emptyBox('opd-flow-chart', 'ไม่มีผู้มารับบริการในวันที่เลือก');
        setText('flow-note', '—');
        return;
    }
    const from = hours[0].h, to = hours[hours.length - 1].h;
    const byH = new Map(hours.map(r => [r.h, r]));
    const cats = [], arrive = [], seen = [];
    for (let h = from; h <= to; h++) {
        cats.push(hh(h));
        arrive.push(byH.get(h)?.arrive || 0);
        seen.push(byH.get(h)?.seen || 0);
    }
    const peak = arr => arr.reduce((b, v, i) => (v > arr[b] ? i : b), 0);
    const pa = peak(arrive), ps = peak(seen);
    // คลิกแท่ง = รายชื่อของชั่วโมงนั้น (มาลงทะเบียน / พบแพทย์ครั้งแรก)
    const hourPts = (arr, type) => arr.map((y, i) => ({ y, drill: y ? [type, String(from + i), `ช่วง ${cats[i]} น.`] : null }));
    setText('flow-note', `มาลงทะเบียนมากสุดช่วง ${cats[pa]} น. (${fmtN(arrive[pa])} ครั้ง) · ` +
        `พบแพทย์มากสุดช่วง ${cats[ps]} น. (${fmtN(seen[ps])} ครั้ง)`);

    Highcharts.chart('opd-flow-chart', {
        chart: { type: 'column', height: DAY_CHART_H },
        title: { text: null },
        xAxis: { categories: cats, title: { text: 'ช่วงเวลา (ชั่วโมง)' } },
        yAxis: { allowDecimals: false, min: 0, title: { text: 'จำนวน (ครั้ง)' } },
        tooltip: { shared: true, headerFormat: '<b>{point.key} น.</b><br>' },
        plotOptions: { column: { ...DAY_COLUMN, ...DRILL_BAR } },
        credits: { enabled: false },
        // สองชุดเขียวต่างความเข้ม: มาลงทะเบียน = อ่อน, พบแพทย์ = เข้ม
        series: [
            { name: 'มาลงทะเบียน', color: gCol('#a9dcbd', G.light), data: hourPts(arrive, 'hour_in') },
            { name: 'พบแพทย์', color: G.dark, data: hourPts(seen, 'hour_seen') }
        ]
    });
}

function renderRoomChart(rooms) {
    renderBars('opd-room-chart', rooms.map(r => ({ name: r.name, y: r.seen, text: r.wait != null ? `(รอ ${r.wait} นาที)` : '', drill: ['room', r.name] })),
        'ยังไม่มีบันทึกพบแพทย์ในวันที่เลือก');
}

function renderClinicChart(clinics, isToday) {
    const missLabel = isToday ? 'ยังไม่มา' : 'ไม่มาตามนัด';
    document.getElementById('clinic-note').innerHTML =
        `<i class="er-dot mix-appt" aria-hidden="true"></i>มาตามนัด &nbsp; <i class="er-dot mix-miss" aria-hidden="true"></i>${missLabel}`;
    const rows = clinics.map(c => ({ ...c, total: c.came + c.miss })).sort((a, b) => b.total - a.total);
    renderBars('opd-clinic-chart', rows.map(c => ({ name: c.name, y: c.total, text: `(มา ${fmtN(c.came)})`, drill: ['appt', c.name],
        tip: `มาตามนัด ${fmtN(c.came)}, ${missLabel} ${fmtN(c.miss)}`,
        segs: [[c.came, 'mix-appt', 'appt_came'], [c.miss, 'mix-miss', 'appt_miss']] })), 'ไม่มีนัดในวันที่เลือก');
}

function renderWaitList(data, isToday) {
    const steps = (data.steps || []).filter(s => s.avg != null);
    // ภาพรวมย่อ (ข้อมูล/นิยามเดียวกับแท็บเวลารอ ของวันและแท็บเดียวกัน) — รายละเอียดดูที่แท็บเวลารอ
    setText('wait-note', `ค่ากลาง (นาที) ผู้ป่วยทั่วไป ${fmtN((data.groups || [])[0]?.count)} ราย`);
    if (!steps.length) {
        emptyBox('opd-wait-list', 'ยังไม่มีบันทึกเวลา');
        return;
    }
    // ตัวเลข = Median · ผ่านเมื่อผู้ป่วยทันเป้า ≥ targets.pass % (เกณฑ์เดียวกับแท็บเวลารอ)
    const pass = data.targets?.pass ?? 80;
    // แถวละขั้น บรรทัดเดียว: ชื่อ | Median | ป้ายผ่าน/ไม่ผ่าน (ข้อความ ไม่พึ่งสีอย่างเดียว) · % ทันเป้าและเป้าอยู่ใน title
    const box = document.getElementById('opd-wait-list');
    box.innerHTML = steps.map(s => {
        const ok = s.ok_pct ?? 0;
        const over = ok < pass;
        return `<div class="opd-wait-row${over ? ' over' : ''}" title="ทันเป้า ${ok}% จาก ${fmtN(s.n)} ราย (เป้าไม่เกิน ${s.target} นาที, ผ่านเมื่อทันเป้า ${pass}% ขึ้นไป)">
            <span class="opd-wait-name">${escHtml(s.label)}</span>
            <span class="opd-wait-val"><b>${s.p50 ?? '–'}</b> นาที</span>
            <span class="opd-wait-tag">${over ? 'ไม่ผ่าน' : 'ผ่าน'}</span>
        </div>`;
    }).join('');
    capRows(box);
}

function initOpdServiceDateFilter() {
    const input = document.getElementById('opd-service-date');
    const title = document.getElementById('opd-selected-date-title');

    if (!input) return;

    const today = new Date();
    const todayString =
        today.getFullYear() + '-' +
        String(today.getMonth() + 1).padStart(2, '0') + '-' +
        String(today.getDate()).padStart(2, '0');

    input.max = todayString;
    input.value = todayString;

    const isoOf = d =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const dayButtons = document.querySelectorAll('[data-opd-day]');

    function refreshDateSummary() {
        const selected = input.value || todayString;

        setText('opd-service-date-text', formatThaiDate(selected));
        dayButtons.forEach(b => {
            const d = new Date(today);
            d.setDate(d.getDate() - Number(b.dataset.opdDay));
            b.setAttribute('aria-pressed', String(isoOf(d) === selected));
        });

        // วันนี้: ชื่อแท็บ + ป้าย Live (ข้อมูลเรียลไทม์) · วันอื่น: ต่อท้ายด้วยวันที่
        const isLive = selected === todayString;
        if (title) {
            title.textContent = 'ผู้มารับบริการ' + SCOPE_NAMES[opdScope] + (isLive ? '' : ' วันที่ ' + formatThaiDate(selected));
        }
        const live = document.getElementById('opd-live-badge');
        if (live) live.hidden = !isLive;

        const dayText = selected === todayString ? 'วันนี้' : 'วันที่ ' + formatThaiDate(selected);
        setText('opd-day-title', 'ข้อมูลผู้มารับบริการ' + dayText);
        setText('appt-section-title', 'ผู้ป่วยที่มีนัดหมาย' + dayText);

        loadOpdTodaySummary();
        loadPttypeChart();
        loadOpdGeneralExtras();
    }

    // รีเฟรชอัตโนมัติเฉพาะเมื่อดูวันนี้ — วันย้อนหลังตัวเลขไม่เปลี่ยนแล้ว
    bbhPoll(() => {
        if ((input.value || todayString) === getTodayServiceDate()) {
            loadOpdTodaySummary();
            loadPttypeChart();
            loadOpdGeneralExtras();
        }
    }, 60000);

    // ปุ่ม "ดูรายละเอียดที่แท็บเวลารอ" สลับไปแท็บนั้น
    document.querySelectorAll('[data-goto-tab]').forEach(b => b.addEventListener('click', () =>
        document.querySelector(`[data-opd-tab="${b.dataset.gotoTab}"]`)?.click()));

    // สลับตรวจโรคทั่วไป ↔ คลินิคพิเศษ: แผงเดิม โหลดข้อมูลชุดแผนกใหม่ (วันที่ที่เลือกไว้คงเดิม)
    window.addEventListener('opdTabChanged', e => {
        const tab = e.detail.tab;
        if (!SCOPE_NAMES[tab] || tab === opdScope) return;
        opdScope = tab;
        refreshDateSummary();
        loadOpdTop10Table();
    });

    input.addEventListener('change', refreshDateSummary);
    input.addEventListener('click', () => { try { input.showPicker(); } catch (e) { /* เบราว์เซอร์เก่า: ใช้ปฏิทินปกติ */ } });

    dayButtons.forEach(b => b.addEventListener('click', () => {
        const d = new Date(today);
        d.setDate(d.getDate() - Number(b.dataset.opdDay));
        input.value = isoOf(d);
        refreshDateSummary();
    }));

    refreshDateSummary();
}

initOpdServiceDateFilter();

document.getElementById(
    'budget-year'
).addEventListener(
    'change',
    loadChart
);
/*
============================================================
Top 10 Diagnosis OPD
============================================================
*/

// 10 อันดับโรคตามแท็บที่เปิด (ตรวจโรคทั่วไป / คลินิคพิเศษ แยกอาคาร ไม่รวมกัน) · ผลของแท็บเก่าที่มาช้าทิ้งไป
async function loadOpdTop10Table() {
const scope = opdScope;
setText('opd-top10-scope', SCOPE_NAMES[scope]);

const tbody =
    document.getElementById('opd-top10-tbody');

tbody.innerHTML = `
    <tr>
        <td colspan="6" class="text-center text-muted py-4">
            <i class="fa-solid fa-spinner fa-spin me-2"></i>
            กำลังโหลดข้อมูล…
        </td>
    </tr>`;

try {

    const response = await fetch('../api/opd_top10_disease.php?' + bbhPeriod.query() + '&scope=' + scope);
    const data     = await response.json();
    if (scope !== opdScope) return;

    if (data.error) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-danger py-3">
                    เกิดข้อผิดพลาด: ${data.error}
                </td>
            </tr>`;
        return;
    }

    if (!data.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-muted py-3">
                    ไม่พบข้อมูล
                </td>
            </tr>`;
        return;
    }

    const rankColor = {
        1: 'background:#FFD700;color:#333;',
        2: 'background:#C0C0C0;color:#333;',
        3: 'background:#CD7F32;color:#1f1f1f;',
    };

    let html = '';

    data.forEach(row => {

        const badgeStyle = rankColor[row.rank]
            ? rankColor[row.rank]
            : 'background:#198754;color:#fff;';


        // คลิกแถว = รายชื่อ visit ที่มีการวินิจฉัยหลักนี้ในช่วงที่เลือก
        const dxName = escHtml(row.diag_th || row.diag_en || row.icd10);
        html += `
            <tr${row.icd10 ? ` data-pdx="${escHtml(row.icd10)}" data-dx="${dxName}" tabindex="0" aria-label="ดูรายชื่อ ${dxName}"` : ''}>
                <td class="text-center">
                    <span class="rank-badge" style="${badgeStyle}">
                        ${row.rank}
                    </span>
                </td>
                <td class="text-center d-none d-sm-table-cell">
                    <span class="badge bg-secondary"
                          style="font-size:14px;letter-spacing:1px">
                        ${row.icd10 || '—'}
                    </span>
                </td>
                <td>${row.icd10 ? `<span class="badge bg-secondary opd-icd-inline d-sm-none">${escHtml(row.icd10)}</span>` : ''}${diagCell(row.diag_th, row.diag_en)}</td>

                <td class="text-center fw-bold text-success">
                    ${row.total.toLocaleString()}
                </td>
                <td class="text-center" style="color:#2563eb">
                    ${row.male.toLocaleString()}
                </td>
                <td class="text-center" style="color:#be185d">
                    ${row.female.toLocaleString()}
                </td>
            </tr>`;
    });

    tbody.innerHTML = html;

} catch (e) {
    tbody.innerHTML = `
        <tr>
            <td colspan="6" class="text-center text-danger py-3">
                ไม่สามารถโหลดข้อมูลได้
            </td>
        </tr>`;
}

}

loadOpdTop10Table();

document
    .getElementById('budget-year')
    .addEventListener('change', loadOpdTop10Table);
/*
============================================================
กลุ่มอายุผู้ป่วย OPD — การ์ดสรุปตามช่วงเวลาที่เลือก (ไม่มีกราฟ / ไม่มีรายชื่อ เพื่อลดภาระเซิร์ฟเวอร์)
============================================================
*/

async function loadAgeGroupChart() {

try {

    const response = await fetch('../api/opd_age_group.php?' + bbhPeriod.query());
    const data     = await response.json();

    if (data.error) {
        console.error('AgeGroup API error:', data.error);
        return;
    }

    const total = data.reduce((s, d) => s + d.total, 0);
    // กลุ่มอายุเรียงจากเด็กไปผู้สูงอายุ → เขียวอ่อนไปเข้มตามลำดับ (แทนสีจาก API)
    const AGE_GREENS = ['#7cc49b', '#3fa36a', '#22894f', '#0f5132'];

    let cardHtml = '';
    data.forEach((d, i) => {
        const pct = total > 0
            ? ((d.total / total) * 100).toFixed(1)
            : '0.0';
        const color = AGE_GREENS[Math.min(i, AGE_GREENS.length - 1)];

        cardHtml += `
            <div class="col-xl-3 col-md-6 mb-2">
                <div class="opd-age-card">
                    <div style="font-size:19px;font-weight:600;color:#333;margin-bottom:6px">
                        <span aria-hidden="true" style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${color};margin-right:6px"></span>${escHtml(d.name)}
                    </div>
                    <div style="font-size:32px;font-weight:bold;color:#333;line-height:1;font-variant-numeric:tabular-nums">
                        ${d.total.toLocaleString()}
                        <span style="font-size:18px;font-weight:normal;color:#555">
                            ครั้ง (${pct}%)
                        </span>
                    </div>
                    <div style="font-size:17px;margin-top:6px;color:#555">
                        <span style="color:#2563eb">♂ ชาย ${d.male.toLocaleString()}</span>
                        &nbsp;|&nbsp;
                        <span style="color:#be185d">♀ หญิง ${d.female.toLocaleString()}</span>
                    </div>
                </div>
            </div>`;
    });

    const summaryEl = document.getElementById('opd-age-summary');
    if (summaryEl) summaryEl.innerHTML = cardHtml;

} catch (e) {
    console.error('loadAgeGroupChart error:', e);
}

}

loadAgeGroupChart();

document
    .getElementById('budget-year')
    .addEventListener('change', loadAgeGroupChart);

// ชื่อโรค: ไทยเป็นหลัก อังกฤษตัวเล็กใต้ชื่อ (ไม่แสดงซ้ำถ้าเหมือนกันหรือไม่มีชื่อไทย) — ใช้รูปแบบเดียวกันทั้งหน้า OPD / IPD / ER
function diagCell(th, en) {
    th = (th || '').trim();
    en = (en || '').trim();
    const sub = th && en && th !== en ? `<div class="diag-en">${en}</div>` : '';
    return `<div>${th || en || '—'}</div>${sub}`;
}

/*
============================================================
รายชื่อผู้ป่วยเมื่อคลิกตัวเลข / แท่งกราฟ (แท็บตรวจโรคทั่วไป)
ข้อมูลจาก api/opd_visit_list.php (ต้อง login) · เงื่อนไขเดียวกับตัวเลขบนการ์ด
หน้าต่าง/ค้นหา/ตัวกรอง/แบ่งหน้า/Export ใช้ assets/js/bbh_drill.js ร่วมกับหน้า ER
============================================================
*/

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
const wardUrl = r => r.admit_ward_code ? 'ipd_ward_detail.php?ward=' + encodeURIComponent(r.admit_ward_code) : null;

// key = ค่าของแท่งที่คลิก (แผนก/สิทธิ์/สัญชาติ/ชั่วโมง/จุดตรวจ/คลินิก) · slot = ช่วงเวลานัด 30 นาที (กราฟการกระจายเวลานัด)
function openDrill(type, key, label, slot) {

    const date = getSelectedServiceDate();
    const isToday = date === getTodayServiceDate();
    if (!isToday && TODAY_ONLY.includes(type)) return;
    if (!isToday && type === 'no_doctor') type = 'not_seen';

    const qs = new URLSearchParams({ date, type, scope: opdScope });
    if (key) qs.set('key', key);
    if (slot) qs.set('slot', slot);
    const spec = DRILL_SPECS[type] || DRILL_SPECS.all;

    bbhDrill.open({
        title: key || slot ? `${DRILL_TITLES[type]}: ${label || key || slot}` : DRILL_TITLES[type],
        sub: SCOPE_NAMES[opdScope] + ' · วันที่ ' + formatThaiDate(date),
        url: '../api/opd_visit_list.php?' + qs,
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

// รายชื่อของส่วนช่วงเวลา: ช่วงวันที่ d1–d2 · type = all (รายวัน/รายเดือน) | pdx
function openFyDrill(type, key, label, d1, d2) {
    // pdx ตามแท็บเดียวกับ 10 อันดับโรค · all (กราฟรายวัน/รายเดือน) = OPD ทั้งหมด
    const scope = type === 'pdx' ? opdScope : 'all';
    const qs = new URLSearchParams({ type, scope, d1, d2 });
    if (key) qs.set('key', key);
    const titles = { all: 'ผู้มารับบริการ', pdx: 'การวินิจฉัยหลัก' };
    const spec = DRILL_SPECS.range;
    bbhDrill.open({
        title: `${titles[type]}: ${label}`,
        sub: `${scope === 'all' ? 'OPD ทั้งหมด' : SCOPE_NAMES[scope]} · ${formatThaiDate(d1)} – ${formatThaiDate(d2)}`,
        url: '../api/opd_visit_list.php?' + qs,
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

// แถว 10 อันดับโรค: คลิกหรือ Enter/Space
function bindFyRows(el, sel, open) {
    if (!el) return;
    el.addEventListener('click', e => { const t = e.target.closest(sel); if (t) open(t); });
    el.addEventListener('keydown', e => {
        const t = e.target.closest(sel);
        if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t); }
    });
}
bindFyRows(document.getElementById('opd-top10-tbody'), 'tr[data-pdx]', t => {
    const s = bbhPeriod.state;
    openFyDrill('pdx', t.dataset.pdx, `${t.dataset.pdx} ${t.dataset.dx}`, s.d1, s.d2);
});

// ตัวเลข/การ์ดที่คลิกได้ในแท็บตรวจโรคทั่วไป (แท่งกราฟเรียก openDrill ผ่าน DRILL_BAR)
const opdGeneralTab = document.getElementById('opd-tab-general');
// แถบสัดส่วนในการ์ด 2–3: คลิกแต่ละสีเปิดรายชื่อ (คีย์บอร์ดใช้ข้อความใต้แถบ ซึ่งเป็น data-drill)
document.querySelectorAll('.er-mix-bar [data-seg]').forEach(s => {
    s.title = 'คลิกเพื่อดูรายชื่อ';
    s.addEventListener('click', () => openDrill(s.dataset.seg));
});
if (opdGeneralTab) bbhDrill.bind(opdGeneralTab, (type, n) => openDrill(type, n.dataset.key, n.dataset.label || n.dataset.key?.replace(/^\d+\s*/, '')));
