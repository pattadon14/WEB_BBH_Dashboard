/* กระดิ่ง "ข้อมูลที่ควรตรวจสอบ" ข้างแท็บ ใช้ร่วมกันหน้า ER และ OPD (templates/check_bell.php · PAGES = ส่วนที่ต่างกัน)
 * นิยามใน config/er_check.php, config/opd_check.php · ตัวเลขบนกระดิ่ง = ครั้งที่มาของเมื่อวานและวันนี้ที่มีอย่างน้อย 1 เรื่อง
 * แก้ใน HOSxP ครบแล้วหายเอง · คลิกเรื่อง → รายชื่อ (erList / opdList) */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const btn = $('er-check-btn'), panel = $('er-check-panel'), body = $('er-check-body');
    if (!btn) return;

    const PAGES = {
        er: { api: 'er_check', from: 'ครั้งที่มา ER และจบการรักษาแล้ว', open: o => erList.open({ ...o, type: 'check' }), icon: {
            no_leave: 'door-open', leave_bad: 'calendar-xmark', no_doc: 'user-doctor', doc_after: 'user-clock', out_after: 'bed-pulse',
            no_dch: 'clipboard-question', no_level: 'layer-group', no_slip: 'file-circle-question', conflict: 'code-compare', not_er: 'circle-question' } },
        opd: { api: 'opd_check', from: 'ครั้งที่มา OPD และจบบริการแล้ว', open: o => opdList.openCheck(o), icon: {
            no_doc: 'user-doctor', no_scr: 'clipboard-question', scr_after: 'clock-rotate-left', lab_open: 'vial-circle-check',
            no_close: 'house-circle-xmark', doc_place: 'location-dot', scr_end: 'circle-question' } }
    };
    const PAGE = PAGES[$('er-check').dataset.checkPage];
    const DAYS = { 2: 'เมื่อวานและวันนี้', 7: '7 วันล่าสุด', 30: '30 วันล่าสุด' };
    const fmt = n => Number(n || 0).toLocaleString();
    let days = 2, data = null, seq = 0;

    function badge(n) {
        $('er-check-n').textContent = n > 99 ? '99+' : n;
        $('er-check-n').hidden = !n;
        btn.setAttribute('aria-label', n ? `ข้อมูลที่ควรตรวจสอบ เมื่อวานและวันนี้ ${n} ครั้ง` : 'ข้อมูลที่ควรตรวจสอบ เมื่อวานและวันนี้ไม่มีรายการ');
    }

    // แสดงเฉพาะเรื่องที่มีรายการ · ชื่อเรื่องมาจากค่าคงที่ใน config/*_check.php
    function render() {
        const esc = bbhDrill.esc;
        const row = (g, key, name, effect, n) => `<button type="button" class="er-check-row is-${g}" data-check="${key}">
                <i class="fa-solid fa-${PAGE.icon[key]}" aria-hidden="true"></i><span>${esc(name)}<small>${esc(effect)}</small></span><b>${fmt(n)}</b></button>`;
        const groups = data.groups.map(g => ({ ...g, rules: g.rules.filter(r => r.n).sort((a, b) => b.n - a.n) })).filter(g => g.rules.length);
        body.innerHTML = (data.n
            ? `<button type="button" class="er-check-all" data-check="all"><b>${fmt(data.n)}</b><span>ครั้งที่ควรตรวจสอบ<small>จาก ${fmt(data.visits)} ${PAGE.from}</small></span><em>ดูทั้งหมด</em></button>`
            : `<p class="er-check-msg"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> ไม่พบรายการที่ควรตรวจสอบในช่วงนี้</p>`)
            + groups.map(g => `<h3 class="er-check-group">${esc(g.title)}</h3>` + g.rules.map(r => row(g.key, r.key, r.name, r.effect, r.n)).join('')).join('');
    }

    /* วิธีแก้ไขใน HOSxP เหนือรายชื่อ (ER_CHECK_GUIDE) — พับไว้เสมอ ผู้ใช้กดดูเอง (ผู้ใช้กำหนด 30 ธ.ค. 2569)
     * ข้อความแบบ "กรณี: ให้ทำ" แยกเป็นสองช่อง · รายชื่อหลายเรื่อง = กางดูทีละเรื่อง */
    function guide(rules) {
        const esc = bbhDrill.esc;
        const li = t => { const i = t.indexOf(': '); return i < 0 ? `<li>${esc(t)}</li>` : `<li class="is-case"><b>${esc(t.slice(0, i))}</b><span>${esc(t.slice(i + 2))}</span></li>`; };
        const step = (n, title, a) => `<section><h5><span aria-hidden="true">${n}</span>${title}</h5><ul>${a.map(li).join('')}</ul></section>`;
        const steps = r => `<div class="er-guide-steps">${step(1, 'ตรวจสอบก่อน', r.guide.check)}${step(2, 'แก้ไข', r.guide.fix)}</div>`;
        return `<details class="er-guide"><summary><i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i>วิธีแก้ไขใน HOSxP<i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary><div class="er-guide-in">`
            + (rules.length === 1 ? steps(rules[0]) : rules.map(r => `<details class="er-guide-rule" name="er-guide-rule"><summary>${esc(r.name)}<i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>${steps(r)}</details>`).join(''))
            + `<section class="er-guide-tips"><h5><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>ก่อนแก้ทุกครั้ง</h5><ul>${data.tips.map(li).join('')}</ul></section></div></details>`;
    }

    async function load() {
        const my = ++seq, want = days;
        if (data?.days !== want) body.setAttribute('aria-busy', 'true');   // เปลี่ยนช่วงเวลาเท่านั้น รอบรีเฟรชไม่กะพริบ
        if (!data) body.innerHTML = '<p class="er-check-msg">กำลังตรวจข้อมูล…</p>';
        let d;
        try {
            d = await (await fetch('../api/' + PAGE.api + '.php?days=' + want, { cache: 'no-store' })).json();
        } catch (e) {
            d = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        body.removeAttribute('aria-busy');
        if (d.error) { data = null; body.innerHTML = `<p class="er-check-msg">${bbhDrill.esc(d.error)}</p>`; return; }
        const same = JSON.stringify(d) === JSON.stringify(data);
        data = d;
        badge(d.bell);
        if (!same) render();   // ไม่เปลี่ยน ไม่วาดใหม่ (ตำแหน่งเลื่อนและโฟกัสไม่หาย)
    }

    function toggle(open) {
        panel.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        if (open) load();   // เปิดทุกครั้งโหลดใหม่ แก้ใน HOSxP แล้วเห็นผลทันที
    }
    btn.addEventListener('click', () => toggle(panel.hidden));
    $('er-check-close').addEventListener('click', () => { toggle(false); btn.focus(); });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) { toggle(false); btn.focus(); }
    });
    // คลิกนอกแผงเพื่อปิด (ยกเว้นหน้าต่างรายชื่อ/คำอธิบายที่เปิดจากแผงนี้ ปิดแล้วกลับมาดูต่อได้)
    document.addEventListener('click', e => {
        if (!panel.hidden && !e.target.closest('.er-check, dialog')) toggle(false);
    });

    panel.addEventListener('click', e => {
        const seg = e.target.closest('[data-check-days]');
        if (seg) {
            days = Number(seg.dataset.checkDays);
            panel.querySelectorAll('[data-check-days]').forEach(b => b.setAttribute('aria-pressed', String(b === seg)));
            load();
            return;
        }
        const r = e.target.closest('[data-check]');
        if (!r || !data) return;
        const key = r.dataset.check;
        const rule = data.groups.flatMap(g => g.rules).find(x => x.key === key);
        const rules = rule ? [rule] : data.groups.filter(g => g.key !== 'ask').flatMap(g => g.rules).filter(x => x.n);
        const title = rule ? rule.name : 'ข้อมูลที่ควรตรวจสอบ';
        PAGE.open({ title, sub: DAYS[data.days], v: key, d1: data.d1, d2: data.d2, note: guide(rules) });
    });

    bbhPoll(load, 60000);   // แก้ใน HOSxP แล้วหายจากกระดิ่งเองภายใน 1 นาที ไม่ต้องรีเฟรชหน้า
    load();
})();
