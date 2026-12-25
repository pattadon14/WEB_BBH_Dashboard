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

    window.BBH_ER = {};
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
            'er-total': data.total, 'er-total-mast': data.total, 'er-people': data.people, 'er-ems': data.ems, 'er-ems-fr': data.ems_fr, 'er-ems-bls': data.ems_bls, 'er-ems-als': data.ems_als, 'er-refer-in': data.refer_in,
            'er-l12': data.l1 + data.l2,
            'er-pt-emergency': data.pt_emergency, 'er-pt-accident': data.pt_accident,
            'er-pt-general': data.pt_general, 'er-pt-service': data.pt_service, 'er-wound': data.wound,
            'er-shift-night': data.shift_night, 'er-shift-morning': data.shift_morning, 'er-shift-evening': data.shift_evening,
            'er-home': data.home, 'er-gone': data.gone, 'er-no-dch': data.no_dch, 'er-other-dch': data.other_dch,
            'er-admit': data.admit, 'er-refer': data.refer_all, 'er-refer-out': data.refer
        };
        Object.keys(map).forEach(id => { $(id).textContent = fmt(map[id]); });

        // สถานะผู้ป่วยออกจากห้อง ER: แถวตามรายการสถานะใน HOSxP (0 = ยังไม่ลง) · คลิก = รายชื่อ
        const LEAVE_ICO = { 6: 'house', 1: 'bed-pulse', 2: 'truck-medical', 3: 'brain', 4: 'pills', 5: 'eye', 7: 'ribbon', 0: 'user-clock' };
        $('er-leave-list').innerHTML = data.leave.map(x => `<div class="er-stat" data-drill="leave:${x.id}:${bbhDrill.esc(x.name)}" role="button" tabindex="0" title="คลิกเพื่อดูรายชื่อ">
                <span class="er-stat-label"><span class="er-ico" aria-hidden="true"><i class="fa-solid fa-${LEAVE_ICO[x.id] || 'ellipsis'}"></i></span>${bbhDrill.esc(x.name)}</span>
                <span class="er-stat-value"><b>${fmt(x.n)}</b> ครั้ง</span>
            </div>`).join('');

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

    const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
    const min = n => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
    const hm = m => m === null ? '—' : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

    /* แถวเวลา 1 บรรทัด (Door-to-Doctor / Length of Stay): ชื่อ | เกณฑ์ | Median | แท่งสัดส่วน ผ่าน (เขียว) / ไม่ผ่าน (แดง) จาก n ราย
     * tip = คำอธิบายตอนชี้เมาส์ · drill = กดดูรายชื่อ (แถวสร้างหลัง bbhDrill.bind จึงใส่ role/tabindex เอง — การคลิกจับที่ #er-summary อยู่แล้ว) */
    const fitRow = o => {
        const late = o.median !== null && o.median > o.target, fail = o.n - o.pass;
        const seg = (n, cls) => n ? `<span class="${cls}" style="flex-grow:${n}">${fmt(n)}</span>` : '';
        return `<div class="er-row ${o.cls || ''}"${o.drill ? ` data-drill="${o.drill}" role="button" tabindex="0"` : ''} title="${[o.tip, o.drill && 'คลิกเพื่อดูรายชื่อ'].filter(Boolean).join(' · ')}">
            <div class="er-fit-key">${o.icon}<span>${o.key}</span></div>
            <small class="er-fit-goal">≤ ${o.target} นาที</small>
            <div class="er-fit-num${late ? ' is-bad' : ''}">${o.median === null ? '<b>—</b>' : `<b>${min(o.median)}</b> <small>นาที</small>${late ? ' <i class="fa-solid fa-circle-exclamation" title="Median เกินเกณฑ์" role="img" aria-label="เกินเกณฑ์"></i>' : ''}`}</div>
            <div class="er-fit-bar">${o.n ? `<div class="er-seg" role="img" aria-label="ผ่าน ${fmt(o.pass)} ราย ไม่ผ่าน ${fmt(fail)} ราย">${seg(o.pass, 'is-pass')}${seg(fail, 'is-fail')}</div><small>ผ่าน ${pct(o.pass, o.n)}%</small>` : `<small>${o.none}</small>`}</div>
        </div>`;
    };

    /* Door-to-Doctor แยกตามระดับ: Median + ทันเป้า (จากรายที่มีเวลาพบแพทย์) */
    async function loadD2D(date, my) {
        const grid = $('er-d2d-grid'), note = $('er-d2d-note');
        let data;
        try {
            data = await (await fetch('../api/er_d2d.php?date=' + encodeURIComponent(date), { cache: 'no-store' })).json();
        } catch (e) {
            data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        window.BBH_ER.d2d = data.items;   // ตัวอย่างการคำนวณในปุ่ม (i)
        if (data.error) { grid.innerHTML = ''; note.textContent = data.error; return; }

        grid.innerHTML = data.items.map(it => fitRow({
            cls: 'er-tri-' + it.level, drill: it.n ? 'lvl:' + it.level : null,
            icon: `<span class="er-ico er-lvl-chip" aria-hidden="true">${it.level}</span>`, key: `<span class="visually-hidden">ระดับ ${it.level} </span>${window.ER_LEVEL_NAME[it.level]}`,
            target: it.target, median: it.median, pass: it.within, n: it.timed,
            none: it.n ? 'ยังไม่มีเวลาพบแพทย์' : 'ไม่มีผู้ป่วย'
        })).join('');
        const all = f => data.items.reduce((s, it) => s + f(it), 0), t = all(it => it.timed);
        const from = k => `${pct(all(it => it.first[k]), t)}%`;
        note.textContent = t ? `เวลาพบแพทย์มาจาก: แพทย์กดเริ่มตรวจ ${from('doc')}, สั่ง X-ray ${from('xray')}, สั่ง Lab ${from('lab')}, สั่งยา ${from('rx')} (มีเวลา ${fmt(t)} จาก ${fmt(all(it => it.n))} ราย)` : '';
    }

    /* สถานะ ER ตอนนี้ (เฉพาะวันนี้) + LOS / เข้า ER ถึง Admit / Refer ของวันที่เลือก (Median ทุกแถว) */
    async function loadLos(date, my) {
        const grid = $('er-los-grid'), note = $('er-los-note');
        let data;
        try {
            data = await (await fetch('../api/er_los.php?date=' + encodeURIComponent(date), { cache: 'no-store' })).json();
        } catch (e) {
            data = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        window.BBH_ER.now = data.now;
        window.BBH_ER.los = data.error ? null : data;
        $('er-now').hidden = !data.now;
        $('er-steps').hidden = !data.now || !data.now.in_er;
        $('er-now-at').textContent = data.now ? `และสถานะตอนนี้ ณ ${data.now.at} น.` : '';
        if (data.error) { grid.innerHTML = ''; note.textContent = data.error; return; }

        if (data.now) {
            $('er-now-in').textContent = fmt(data.now.in_er);
            $('er-now-l12').textContent = fmt(data.now.l12);
            $('er-now-wait').textContent = fmt(data.now.waiting);
            $('er-now-over').textContent = fmt(data.now.over2h);   // เกณฑ์ สป. 2 ชม.
            $('er-now-med').textContent = hm(data.now.median);
            const on = data.now.steps.filter(x => x.n);
            $('er-steps-bar').innerHTML = on.map(x => `<span class="er-step-${x.key}" style="width:${x.n * 100 / data.now.in_er}%"></span>`).join('');
            $('er-steps-list').innerHTML = on.map(x => `<button type="button" class="er-step-chip" data-drill="now_step:${x.key}:${bbhDrill.esc(x.name)}" title="คลิกเพื่อดูรายชื่อ"><i class="er-dot er-step-${x.key}" aria-hidden="true"></i>${bbhDrill.esc(x.name)} <b>${fmt(x.n)}</b></button>`).join('');
            $('er-now-long').textContent = hm(data.now.longest);
        }

        const L = data.los, A = data.admit, R = data.refer, b = data.boarding_min;
        const line = (icon, key, tip, drill, median, over, n, none) => fitRow({
            icon: `<span class="er-ico" aria-hidden="true"><i class="fa-solid fa-${icon}"></i></span>`, key, tip, drill, target: b, median, pass: n - over, n, none
        });
        const noA = A.total ? 'ยังไม่มีเวลา' : 'ไม่มีผู้ป่วย Admit', noR = R.total ? 'ไม่มีใบส่งต่อ' : 'ไม่มีผู้ป่วย Refer';
        grid.innerHTML = line('hourglass-half', 'ออกจาก ER (ทุกราย)', 'เข้า ER จนออกจากห้อง ER ไม่ว่าจะกลับบ้าน Admit หรือส่งต่อ', null, L.median, L.over2h, L.timed, 'ยังไม่มีเวลาออก')
            + line('bed-pulse', 'ลงทะเบียน Admit', 'เข้า ER จนได้เลขผู้ป่วยใน (AN) ผู้ป่วยอาจยังรอเตียงอยู่ใน ER', A.total ? 'admit' : null, A.median, A.over, A.n, noA)
            + line('bed-pulse', 'Admit ออกจาก ER', 'เข้า ER จนผู้ป่วย Admit ออกจากห้อง ER', A.total ? 'admit' : null, A.leave_median, A.leave_over, A.leave_n, noA)
            + line('truck-medical', 'ออกใบส่งต่อ Refer', 'เข้า ER จนถึงเวลาในใบส่งต่อ ผู้ป่วยอาจยังรอรถอยู่ใน ER', R.total ? 'refer' : null, R.median, R.over, R.n, noR)
            + line('truck-medical', 'Refer ออกจาก ER', 'เข้า ER จนผู้ป่วยส่งต่อออกจากห้อง ER', R.total ? 'refer' : null, R.leave_median, R.leave_over, R.leave_n, R.total ? 'ยังไม่มีเวลาออก' : noR);
        note.textContent = `นับเฉพาะรายที่มีเวลานั้น: ออกจาก ER ${fmt(L.timed)} จาก ${fmt(L.n)} ราย`
            + (R.total > R.n ? `, Refer ไม่มีใบส่งต่อ ${fmt(R.total - R.n)} ราย` : '') + ` · อยู่เกิน 4 ชม. ${fmt(L.over4h)} ราย`;
    }

    /* คลิกการ์ด/ตัวเลข → รายชื่อผู้ป่วย (assets/js/er_list.js ใช้ร่วมกับหน้าแรก) */
    bbhDrill.bind($('er-summary'), key => {
        const date = input.value || today(), m = /^leave:(\d+):(.+)$/.exec(key), st = /^now_step:(\w+):(.+)$/.exec(key);
        if (st) erList.open({ title: 'อยู่ใน ER ตอนนี้: ' + st[2], sub: $('er-now-at').textContent.replace('และ', ''), type: 'now_step', v: st[1], date });
        else if (m) erList.open({ title: 'สถานะออกจากห้อง ER: ' + m[2], sub: 'วันที่ ' + thai(date), type: 'leave', v: m[1], date });
        else erList.openKey(key, date);
    });

    input.addEventListener('change', load);
    buttons.forEach(b => b.addEventListener('click', () => { input.value = daysAgo(Number(b.dataset.erDay)); load(); }));
    bbhPoll(() => { if ((input.value || today()) === today()) load(); }, 60000);
    load();
})();
