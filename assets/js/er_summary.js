/* การ์ดสรุปผู้รับบริการ ER รายวัน (pages/ER_detail.php) — ข้อมูลจาก api/er_today_summary.php
 * ตัวเลือกวันที่แยกจากตัวกรองช่วงเวลาของกราฟด้านล่าง เหมือนการ์ดสรุปหน้า OPD
 * ดูวันนี้: รีเฟรชทุก 60 วินาที (bbhPoll ใน templates/header.php) */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const input = $('er-date');
    if (!input) return;

    const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
        'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const thai = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${TH_MONTHS[m - 1]} ${y + 543}`; };
    const fmt = n => Number(n || 0).toLocaleString();
    const today = () => iso(new Date());
    const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
    const buttons = document.querySelectorAll('[data-er-day]');

    input.max = today();
    input.value = today();

    let seq = 0;   // ผลที่กลับมาช้ากว่าการเปลี่ยนวันที่รอบหลัง ทิ้งไป
    async function load() {
        const date = input.value || today(), isToday = date === today(), my = ++seq;

        $('er-date-text').textContent = thai(date);
        // วันนี้: ชื่อ + ป้าย Live (รีเฟรชทุก 60 วินาที) · วันอื่น: ต่อท้ายด้วยวันที่ — แบบเดียวกับหน้า OPD
        $('er-day-title').textContent = 'ผู้มารับบริการ ER' + (isToday ? '' : ' วันที่ ' + thai(date));
        if (!isToday) window.bbhSetLive(false, 'er-live-badge');
        buttons.forEach(b => b.setAttribute('aria-pressed', String(daysAgo(Number(b.dataset.erDay)) === date)));

        loadD2D(date, my);
        loadLos(date, my);

        let data;
        try {
            data = await (await fetch('../api/er_today_summary.php?date=' + encodeURIComponent(date), { cache: 'no-store' })).json();
        } catch (e) {
            data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        if (data.error) { $('er-compare').textContent = data.error; return; }
        window.bbhSetLive(isToday, 'er-live-badge');   // เวลาใน navbar = เวลาที่โหลดสำเร็จล่าสุด

        const map = {
            'er-total': data.total, 'er-people': data.people, 'er-ems': data.ems, 'er-refer-in': data.refer_in,
            'er-l12': data.l1 + data.l2,
            'er-pt-emergency': data.pt_emergency, 'er-pt-accident': data.pt_accident,
            'er-pt-general': data.pt_general, 'er-pt-service': data.pt_service, 'er-wound': data.wound,
            'er-shift-night': data.shift_night, 'er-shift-morning': data.shift_morning, 'er-shift-evening': data.shift_evening,
            'er-home': data.home, 'er-gone': data.gone, 'er-no-dch': data.no_dch, 'er-other-dch': data.other_dch,
            'er-admit': data.admit, 'er-refer': data.refer_all, 'er-refer-out': data.refer
        };
        Object.keys(map).forEach(id => { $(id).textContent = fmt(map[id]); });

        // แถบสัดส่วนระดับ 1–5 / Black / ไม่ระบุ — Black กับไม่ระบุซ่อนจากคำอธิบายเมื่อเป็น 0
        const share = n => data.total ? (n * 100 / data.total) + '%' : '0%';
        [1, 2, 3, 4, 5, 6, 0].forEach(l => {
            $('er-bar-' + l).style.width = share(data['l' + l]);
            $('er-l' + l).textContent = fmt(data['l' + l]);
        });
        $('er-lg-6').hidden = !data.l6;
        $('er-lg-0').hidden = !data.l0;
        $('er-level-bar').setAttribute('aria-label', [1, 2, 3, 4, 5].map(l => `ระดับ ${l} ${fmt(data['l' + l])}`).join(' · ') +
            ` จากทั้งหมด ${fmt(data.total)} ครั้ง`);

        // เทียบวันเดียวกันของสัปดาห์ก่อน (เหมือนหน้า OPD) — มากกว่า ▲ เขียว / น้อยกว่า ▼ แดง
        const prev = new Date(date + 'T00:00:00');
        prev.setDate(prev.getDate() - 7);
        const label = prev.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });
        let delta = '';
        if (data.prev_week) {
            const p = Math.round((data.total - data.prev_week) * 100 / data.prev_week);
            delta = p === 0 ? ' <span class="opd-delta">(เท่ากัน)</span>'
                : ` <span class="opd-delta ${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
        }
        $('er-compare').innerHTML = `เทียบ${label} ${fmt(data.prev_week)} ครั้ง${delta}` + (isToday ? ' — นับถึงเวลาเดียวกัน' : '');
    }

    /* Door-to-Doctor แยกตามระดับ: เฉลี่ย (นาที) + ทันเป้า (จากรายที่มีเวลาพบแพทย์) */
    async function loadD2D(date, my) {
        const grid = $('er-d2d-grid'), note = $('er-d2d-note');
        let data;
        try {
            data = await (await fetch('../api/er_d2d.php?date=' + encodeURIComponent(date), { cache: 'no-store' })).json();
        } catch (e) {
            data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        if (data.error) { grid.innerHTML = ''; note.textContent = data.error; return; }

        grid.innerHTML = data.items.map(it => {
            const p = pct(it.within, it.timed);
            const avg = it.avg === null ? null : it.avg.toLocaleString(undefined, { maximumFractionDigits: 1 });
            const late = it.avg !== null && it.avg > it.target;
            return row({
                cls: 'er-tri-' + it.level, drill: it.n ? 'lvl:' + it.level : null, icon: `<span class="er-ico er-lvl-chip" aria-hidden="true">${it.level}</span>`,
                key: `ระดับ ${it.level}`, sub: `เป้า ${it.target_label}`,
                avg, late,
                meter: it.timed ? { p, label: `ทันเป้า ${p}%`, cls: late ? 'is-bad' : 'is-good' } : null,
                line: it.timed ? `ทันเป้า ${fmt(it.within)} จาก ${fmt(it.timed)} ราย (${p}%)` : (it.n ? 'ยังไม่มีเวลาพบแพทย์' : 'ไม่มีผู้ป่วย')
            });
        }).join('');
        const n = data.items.reduce((s, it) => s + it.n, 0), t = data.items.reduce((s, it) => s + it.timed, 0);
        note.textContent = `มีเวลาพบแพทย์ ${fmt(t)} จาก ${fmt(n)} ราย (${pct(t, n)}%) ไม่รวม Black. ใช้เวลาที่เร็วที่สุดของการที่แพทย์กดเริ่มตรวจ สั่ง Lab, X-ray หรือสั่งยา`;
    }

    /* แถวตัวชี้วัดเวลา (Door-to-Doctor / LOS): ชื่อ + เกณฑ์ | ค่าเฉลี่ย | แถบสัดส่วน + คำอธิบาย */
    const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
    // o.drill = กดดูรายชื่อ (แถวสร้างหลัง bbhDrill.bind จึงใส่ role/tabindex เอง — การคลิกจับที่ #er-summary อยู่แล้ว)
    const row = o => `<div class="er-row ${o.cls || ''}"${o.drill ? ` data-drill="${o.drill}" role="button" tabindex="0" title="คลิกเพื่อดูรายชื่อ"` : ''}>
            <div class="er-row-key">${o.icon || ''}<span>${o.key}</span><small>${o.sub}</small></div>
            <div class="er-row-num">${o.avg === null ? '<b>—</b>' : `<small>เฉลี่ย</small> <b>${o.avg}</b> <small>นาที</small>`}${o.late ? ' <span class="er-flag"><i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i> เกินเป้า</span>' : ''}</div>
            <div class="er-row-bar">${o.meter ? `<div class="er-meter ${o.meter.cls || ''}" role="img" aria-label="${o.meter.label}"><span style="width:${o.meter.p}%"></span></div>` : ''}<small>${o.line}</small></div>
        </div>`;

    /* สถานะ ER ตอนนี้ (เฉพาะวันนี้) + LOS / เข้า ER ถึง Admit / Refer ของวันที่เลือก */
    async function loadLos(date, my) {
        const grid = $('er-los-grid'), note = $('er-los-note');
        let data;
        try {
            data = await (await fetch('../api/er_los.php?date=' + encodeURIComponent(date), { cache: 'no-store' })).json();
        } catch (e) {
            data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        $('er-now').hidden = !data.now;
        $('er-now-at').textContent = data.now ? `และสถานะตอนนี้ ณ ${data.now.at} น.` : '';
        if (data.error) { grid.innerHTML = ''; note.textContent = data.error; return; }

        if (data.now) {
            $('er-now-in').textContent = fmt(data.now.in_er);
            $('er-now-l12').textContent = fmt(data.now.l12);
            $('er-now-wait').textContent = fmt(data.now.waiting);
            $('er-now-over').textContent = fmt(data.now.over2h);   // เกณฑ์ สป. 2 ชม.
            $('er-now-long').textContent = data.now.longest === null ? '—'
                : `${Math.floor(data.now.longest / 60)}:${String(data.now.longest % 60).padStart(2, '0')}`;
        }

        const L = data.los, b = data.boarding_min;
        const ico = (c, i) => `<span class="er-ico" aria-hidden="true"><i class="fa-solid fa-${i}"></i></span>`;   // ไอคอนโทนแดงชุดเดียว
        const ttd = (name, x) => row({
            drill: x.n ? name.toLowerCase() : null,   // 'admit' / 'refer' = รายชื่อชุดเดียวกับการ์ดผลการจำหน่าย
            icon: name === 'Admit' ? ico('blue', 'bed-pulse') : ico('teal', 'truck-medical'),
            key: `เข้า ER ถึง ${name}`, sub: `เกณฑ์ ≤ ${b} นาที`, avg: x.avg === null ? null : fmt(x.avg),
            late: x.avg !== null && x.avg > b,
            meter: x.n ? { p: pct(x.over, x.n), label: `รอเกิน ${pct(x.over, x.n)}%`, cls: 'is-warn' } : null,
            line: x.n ? `รอเกิน ${b} นาที ${fmt(x.over)} จาก ${fmt(x.n)} ราย (${pct(x.over, x.n)}%)` : `ไม่มี${name}`
        });
        grid.innerHTML = row({
            icon: ico('amber', 'hourglass-half'),
            key: 'อยู่ใน ER ทั้งหมด', sub: L.median === null ? 'ยังไม่มีข้อมูล' : `มัธยฐาน ${fmt(L.median)} นาที`,
            avg: L.avg === null ? null : fmt(L.avg),
            meter: L.timed ? { p: pct(L.over2h, L.timed), label: `เกิน 2 ชม. ${pct(L.over2h, L.timed)}%`, cls: 'is-warn' } : null,
            line: L.timed ? `เกิน 2 ชม. (เกณฑ์ สป.) ${fmt(L.over2h)} ราย, เกิน 4 ชม. ${fmt(L.over4h)} ราย` : 'ยังไม่มีเวลาออกจาก ER'
        }) + ttd('Admit', data.admit) + ttd('Refer', data.refer);
        note.textContent = `มีเวลาออกจาก ER ${fmt(L.timed)} จาก ${fmt(L.n)} ราย (${pct(L.timed, L.n)}%) ไม่นับงานบริการทำแผลและฉีดยา. Admit และ Refer นับถึงเวลาลงทะเบียน Admit หรือส่งต่อ`;
    }

    /* คลิกการ์ด/ตัวเลข → รายชื่อผู้ป่วย (assets/js/er_list.js ใช้ร่วมกับหน้าแรก) */
    bbhDrill.bind($('er-summary'), key => erList.openKey(key, input.value || today()));

    input.addEventListener('change', load);
    buttons.forEach(b => b.addEventListener('click', () => { input.value = daysAgo(Number(b.dataset.erDay)); load(); }));
    bbhPoll(() => { if ((input.value || today()) === today()) load(); }, 60000);
    load();
})();
