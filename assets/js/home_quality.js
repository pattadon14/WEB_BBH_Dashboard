/*
 * หัวข้อ "คุณภาพบริการวันนี้" หน้าแรก (index.php) — ไม่มีข้อมูลรายคน ไม่ต้อง login
 * ใช้ API ชุดเดียวกับหน้ารายละเอียด ตัวเลขจึงตรงกับหน้า OPD (แท็บเวลารอ) และหน้า ER (ภาพรวม/Door-to-Doctor/สถานะตอนนี้)
 *   OPD: api/opd_service_kpi.php?d1=วันนี้&d2=วันนี้ (เป้าหมายนาทีมาจาก API — แก้ที่ SK_SLA / SK_TARGET_*)
 *   ER : api/er_los.php (now), api/er_d2d.php, api/er_today_summary.php
 * สถานะทุกช่องมีทั้งไอคอนและข้อความ ไม่สื่อด้วยสีอย่างเดียว
 */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const fmt = n => Number(n).toLocaleString('th-TH');
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    const STATE = {
        ok:   ['fa-circle-check', 'ทันเป้า'],
        bad:  ['fa-circle-xmark', 'เกินเป้า'],
        warn: ['fa-triangle-exclamation', 'เฝ้าระวัง']
    };

    // ช่องตัวเลข: label, value (ตัวเลขหรือ null), unit, sub (บรรทัดล่าง), state (ok|bad|warn|null), stateText ทับข้อความสถานะ,
    // meter = % ทันเป้า (แถบใต้ตัวเลข, null = ช่องว่าง)
    // ทุกช่องมีลูก 4 ชิ้นเสมอ (หัว / ตัวเลข / แถบ / คำอธิบาย) — home.css ใช้ subgrid ให้แต่ละชั้นตรงกันทั้งแถว
    // href = ทั้งช่องเป็นลิงก์ (การ์ด ER → ส่วนที่เกี่ยวข้องในหน้า ER)
    const tile = t => `
        <${t.href ? `a href="${t.href}"` : 'div'} class="q-tile${t.state ? ' is-' + t.state : ''}${t.wide ? ' is-wide' : ''}"${t.tip || t.sub ? ` title="${t.tip || t.sub}"` : ''}>
            <div class="q-top">
                <span class="q-label">${t.label}</span>
                ${t.state ? `<span class="q-state"><i class="fa-solid ${STATE[t.state][0]}" aria-hidden="true"></i> ${t.stateText || STATE[t.state][1]}</span>` : ''}
            </div>
            <span class="q-value">${t.value === null || t.value === undefined ? '—' : `<b>${t.value}</b>`}${t.unit && t.value !== null ? ` <small>${t.unit}</small>` : ''}</span>
            <span class="q-meter${t.meter == null ? ' is-empty' : ''}" aria-hidden="true">${t.meter == null ? '' : `<i style="width:${Math.max(0, Math.min(100, t.meter))}%"></i>`}</span>
            <span class="q-sub">${t.sub || ''}</span>
        </${t.href ? 'a' : 'div'}>`;

    async function getJson(url) {
        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || 'โหลดข้อมูลไม่สำเร็จ');
        return data;
    }

    async function loadOpd() {
        const box = $('q-opd');
        try {
            const day = iso(new Date());
            const d = await getJson(`api/opd_service_kpi.php?d1=${day}&d2=${day}`);
            const t = d.targets || {};
            const pass = t.pass ?? 80;
            // สถานะ 3 ระดับสูตรเดียวกับแท็บเวลารอ (opd_quality.js level): ต่ำกว่า pass = เกินเป้า
            // · pass ถึงต่ำกว่า pass/0.9 (80–88%) = ใกล้เกินเป้า · ที่เหลือ = ทันเป้า · น้อยกว่า 5 รายไม่ตัดสิน (แกว่งมาก)
            const lv = (pct, n) => pct === null || pct === undefined || !(n >= 5) ? null
                : pct < pass ? 'bad' : pct < pass / 0.9 ? 'warn' : 'ok';
            const WARN = 'ใกล้เกินเป้า';
            const OPD = 'pages/opd_detail.php#quality';   // ทุกช่องกดไปแท็บเวลารอของหน้า OPD
            // ตัวเลข = Median · ผ่านเมื่อผู้ป่วยทันเป้า ≥ pass % · ขั้นย่อย = กลุ่มผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ) ทุกแผนก
            const step = (s, label, note) => ({
                href: OPD, label: label || s.label,
                value: s.p50 === null ? null : fmt(s.p50), unit: 'นาที',
                state: lv(s.ok_pct, s.n), stateText: lv(s.ok_pct, s.n) === 'warn' ? WARN : '',
                meter: s.n ? s.ok_pct : null,
                // บรรทัดล่าง = เป้า + % ทันเป้า (ผ่านเกณฑ์เมื่อ ≥ pass)
                sub: `เป้า ≤ ${s.target} นาที` + (s.n ? ` · ทัน ${s.ok_pct}%` : ''),
                tip: s.n ? `Median ${s.p50} นาที · ทันเป้า ${s.ok_pct}% จาก ${fmt(s.n)} ราย${note || ''} (ผ่านเมื่อ ≥ ${pass}%)` : ''
            });
            const GEN = ' · ผู้ป่วยทั่วไป (ไม่มี Lab/หัตถการ)';
            const by = k => d.steps.find(s => s.key === k);
            box.innerHTML = [
                step(d.d2d, null, ' · ทุกกลุ่ม'),
                step(by('wait_scr'), null, GEN),
                step(by('wait_dr'), null, GEN),
                step(by('rx'), null, GEN),
                {
                    // ตัวเลข = Median · ผ่านเมื่อ % จบใน 2 ชม. (= ทันเป้าเวลารวม) ≥ pass
                    // ตัวหาร = visit ที่จบบริการแล้ว (คนละชุดกับแต่ละขั้น) จึงบอกจำนวนรายกำกับ
                    wide: true, href: OPD,   // 5 ช่องในตาราง 3 คอลัมน์: ช่องนี้กว้าง 2 ให้แถวที่สองเต็ม
                    label: 'เวลารวมต่อราย', value: d.kpi.total === null ? null : fmt(d.kpi.total), unit: 'นาที',
                    state: lv(d.kpi.done, d.kpi.fin), stateText: lv(d.kpi.done, d.kpi.fin) === 'warn' ? WARN : '',
                    meter: d.kpi.done,
                    sub: `เป้า ≤ ${t.total} นาที` + (d.kpi.done === null ? '' : ` · จบใน 2 ชม. ${d.kpi.done}%`),
                    tip: (d.kpi.fin ? `จาก ${fmt(d.kpi.fin)} รายที่จบบริการ` : '')
                        + (d.kpi.done === null ? '' : ` · จบใน 2 ชม. ${d.kpi.done}% (เป้า ≥ ${t.done}%)`)
                }
            ].map(tile).join('');
        } catch (e) {
            box.innerHTML = '<p class="q-msg">โหลดข้อมูลไม่สำเร็จ</p>';
        }
    }

    async function loadEr() {
        const box = $('q-er');
        try {
            const [los, d2d, sum] = await Promise.all([
                getJson('api/er_los.php'), getJson('api/er_d2d.php'), getJson('api/er_today_summary.php')
            ]);
            const now = los.now || {};
            $('q-er-at').textContent = now.at ? `สถานะผู้ป่วยในห้องฉุกเฉิน ณ ${now.at} น.` : 'สถานะผู้ป่วยในห้องฉุกเฉิน';
            // Door-to-Doctor ทันเป้า: รวมระดับ 1–5 (ไม่รวม Black) ตัวหาร = รายที่มีเวลาพบแพทย์ เหมือนหน้า ER
            const within = d2d.items.reduce((s, i) => s + i.within, 0);
            const timed = d2d.items.reduce((s, i) => s + i.timed, 0);
            const urgent = d2d.items.filter(i => i.level <= 2);
            const uw = urgent.reduce((s, i) => s + i.within, 0), ut = urgent.reduce((s, i) => s + i.timed, 0);
            const p = timed ? Math.round(within * 100 / timed) : null;
            // เป้าพบแพทย์ตามระดับ (config/er.php ER_D2D_TARGET_LABEL) อยู่ใน tooltip ของช่อง
            // ทุกช่องกดไปส่วนที่เกี่ยวข้องในหน้า ER
            const ER = 'pages/ER_detail.php';
            box.innerHTML = [
                { href: `${ER}#er-summary`, label: 'อยู่ใน ER', value: fmt(now.in_er ?? 0), unit: 'ราย', sub: `ระดับ 1–2: ${fmt(now.l12 ?? 0)} ราย` },
                {
                    href: `${ER}#er-summary`,
                    label: 'ยังไม่พบแพทย์', value: fmt(now.waiting ?? 0), unit: 'ราย', state: now.waiting ? 'warn' : null, stateText: 'รอ',   // ป้ายสั้น: ชื่อ + ป้ายบรรทัดเดียว ช่องจึงตรงแถวกับการ์ด OPD
                    sub: 'ยังไม่มีเวลาพบแพทย์ในบันทึก'
                },
                {
                    // เกณฑ์ สป. อยู่ ER ไม่เกิน 2 ชม. (120 นาที) — ผู้ใช้กำหนด 19 ธ.ค. 2569 · หน้า ER ยังแสดงเกิน 4 ชม.
                    href: `${ER}#er-los-title`,
                    label: 'อยู่เกิน 2 ชม.', value: fmt(now.over2h ?? 0), unit: 'ราย', state: now.over2h ? 'bad' : null, stateText: 'ควรติดตาม',
                    sub: 'เป้า ≤ 2 ชม.' + (now.longest == null ? '' : ` · นานสุด ${hm(now.longest)} ชม.`)
                },
                {
                    // ไม่มีเป้ารวม (หน้า ER ตั้งเป้าแยกตามระดับ) จึงไม่ใส่สถานะ
                    wide: true, href: `${ER}#er-d2d-title`,
                    label: 'Door-to-Doctor ทันเป้า', value: p, unit: '%', meter: p,
                    sub: timed ? `ทัน ${fmt(within)} จาก ${fmt(timed)} ราย` : 'ยังไม่มีเวลาพบแพทย์',
                    tip: timed ? `${fmt(within)} จาก ${fmt(timed)} ราย · เป้าตามระดับความเร่งด่วน` + (ut ? ` · ระดับ 1–2 ทัน ${fmt(uw)}/${fmt(ut)} ราย` : '') : ''
                },
                { href: `${ER}#er-sec7`, label: 'Admit / Refer วันนี้', value: `${fmt(sum.admit)} / ${fmt(sum.refer)}`, unit: 'ราย' }
            ].map(tile).join('');
        } catch (e) {
            box.innerHTML = '<p class="q-msg">โหลดข้อมูลไม่สำเร็จ</p>';
        }
    }

    function load() { loadOpd(); loadEr(); }
    load();
    bbhPoll(load, 60000);   // ER now เก็บผล 60 วินาที · OPD เวลารอ (opd_service_kpi) และ Door-to-Doctor ER เก็บ 5 นาที
})();
