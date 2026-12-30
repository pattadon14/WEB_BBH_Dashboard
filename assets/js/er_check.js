/* กระดิ่งแจ้งเตือนหน้า ER (ข้างแท็บ): การบันทึกข้อมูลที่ควรตรวจสอบ — api/er_check.php · นิยามใน config/er_check.php
 * ตัวเลขบนกระดิ่ง = ครั้งที่มา ER ของเมื่อวานและวันนี้ที่มีอย่างน้อย 1 เรื่อง · คลิกเรื่อง → รายชื่อ (erList type check) */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const btn = $('er-check-btn'), panel = $('er-check-panel'), body = $('er-check-body');
    if (!btn) return;

    const DAYS = { 2: 'เมื่อวานและวันนี้', 7: '7 วันล่าสุด', 30: '30 วันล่าสุด' };
    const fmt = n => Number(n || 0).toLocaleString();
    let days = 2, data = null, seq = 0;

    function badge(n) {
        $('er-check-n').textContent = n > 99 ? '99+' : n;
        $('er-check-n').hidden = !n;
        btn.setAttribute('aria-label', n ? `ข้อมูลที่ควรตรวจสอบ เมื่อวานและวันนี้ ${n} ครั้ง` : 'ข้อมูลที่ควรตรวจสอบ เมื่อวานและวันนี้ไม่มีรายการ');
    }

    // แสดงเฉพาะเรื่องที่มีรายการ · ชื่อเรื่องมาจากค่าคงที่ใน config/er_check.php
    function render() {
        const esc = bbhDrill.esc;
        const row = (key, name, effect, tail, cls) => `<button type="button" class="er-check-row ${cls || ''}" data-check="${key}">
                <span>${esc(name)}<small>${esc(effect)}</small></span><b>${tail}</b></button>`;
        const groups = data.groups.map(g => ({ ...g, rules: g.rules.filter(r => r.n).sort((a, b) => b.n - a.n) })).filter(g => g.rules.length);
        body.innerHTML = (data.n
            ? row('all', `ควรตรวจสอบ ${fmt(data.n)} ครั้ง`, `จาก ${fmt(data.visits)} ครั้งที่มา ER และจบการรักษาแล้ว กดแต่ละเรื่องเพื่อดูรายชื่อและวิธีแก้`, 'ดูทั้งหมด', 'is-all')
            : '<p class="er-check-msg">ไม่พบรายการที่ควรตรวจสอบในช่วงนี้</p>')
            + groups.map(g => `<h3 class="er-check-group">${esc(g.title)}</h3>` + g.rules.map(r => row(r.key, r.name, r.effect, fmt(r.n))).join('')).join('');
    }

    // วิธีตรวจและแก้ใน HOSxP เหนือรายชื่อ (ER_CHECK_GUIDE) · เรื่องเดียวกางไว้ให้ ดูทั้งหมด/จอเล็กพับไว้
    function guide(rules) {
        const esc = bbhDrill.esc, box = (title, a) => `<div><b>${title}</b><ul>${a.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
        const one = rules.length === 1, tips = box('ก่อนแก้ทุกครั้ง', data.tips);
        return `<details class="er-guide"${one && innerWidth >= 768 ? ' open' : ''}><summary><i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i> วิธีตรวจและแก้ใน HOSxP</summary>`
            + (one ? '' : `<div class="er-guide-cols">${tips}</div>`)
            + rules.map(r => `${one ? '' : `<h4>${esc(r.name)}</h4>`}<div class="er-guide-cols">${box('ตรวจอะไร', r.guide.check)}${box('แก้อย่างไร', r.guide.fix)}${one ? tips : ''}</div>`).join('') + '</details>';
    }

    async function load() {
        const my = ++seq, want = days;
        body.setAttribute('aria-busy', 'true');
        if (!data) body.innerHTML = '<p class="er-check-msg">กำลังตรวจข้อมูล…</p>';
        let d;
        try {
            d = await (await fetch('../api/er_check.php?days=' + want, { cache: 'no-store' })).json();
        } catch (e) {
            d = { error: 'โหลดข้อมูลไม่สำเร็จ' };
        }
        if (my !== seq) return;
        body.removeAttribute('aria-busy');
        if (d.error) { data = null; body.innerHTML = `<p class="er-check-msg">${bbhDrill.esc(d.error)}</p>`; return; }
        data = d;
        if (want === 2) badge(d.n);
        render();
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
        erList.open({ title: rule ? rule.name : 'ข้อมูลที่ควรตรวจสอบ', sub: DAYS[data.days], type: 'check', v: key, d1: data.d1, d2: data.d2, note: guide(rules) });
    });

    bbhPoll(() => { if (panel.hidden && days === 2) load(); }, 5 * 60 * 1000);   // หน้าจอที่เปิดค้างไว้: ตัวเลขบนกระดิ่งไม่ค้างของเก่า
    load();
})();
