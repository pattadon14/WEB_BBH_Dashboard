/* หน้าต่างรายชื่อผู้ป่วยเบื้องหลังตัวเลขบนการ์ด (ใช้ที่หน้า ER) — <dialog> + ค้นหา + ตัวกรอง + แบ่งหน้า + Export CSV
 * ใช้ที่หน้า OPD (opd_detail.js) และ ER (er_summary.js) · หน้าตาใช้ class .opd-drill* ของ assets/css/opd_tabs.css
 *
 * bbhDrill.open({
 *   title, sub,            // หัวหน้าต่าง
 *   url,                   // API ที่คืน { rows: [...] } หรือ { error } (ต้อง login — API ตรวจเอง)
 *   cols: [[key, หัวคอลัมน์, ตัวเลือก?], ...] หรือ data => [...] ถ้าคอลัมน์ขึ้นกับผลที่ได้ (เช่น รายการนัด / visit)
 *         ตัวเลือกการแสดงผล (ไม่กระทบค่าที่ค้นหา/กรอง/Export):
 *           { nowrap: true }   ไม่ตัดบรรทัด (ชื่อ, HN, เวลา)
 *           { short: true }    ตัดรหัสนำหน้าออก เช่น "115 จุดซักประวัติ" → "จุดซักประวัติ", "77- บ้านบึง UC" → "บ้านบึง UC"
 *           { max: '12em' }    ยาวเกินตัดด้วย … (ชี้ดู/แตะเพื่อดูข้อความเต็ม)
 *           { display: v => … } ย่อข้อความเฉพาะตอนแสดง เช่น 'โรงพยาบาล' → 'รพ.'
 *           { sort: row => ค่า } ค่าที่ใช้เรียงเมื่อคลิกหัวคอลัมน์ (ไม่ใส่ = ค่าดิบของคอลัมน์)
 *         คลิกหัวคอลัมน์ทุกคอลัมน์เพื่อเรียง (Export เรียงตามที่เห็น)
 *   filters: [[key, ชื่อตัวกรอง], ...]      หรือ data => [...]
 *   mapRows: data => rows,                 (ไม่ใส่ = data.rows) เติมฟิลด์ที่คำนวณได้ เพื่อใช้กรอง/ค้นหา
 *   onAct: (row, button) => …,             // คลิกปุ่ม [data-act] ในแถว
 *   note: html,                            // คำแนะนำเหนือตาราง (ผู้เรียก escape เอง)
 *   placeholder: 'ค้นหา …',               searchKeys: [key, ...] (ไม่ใส่ = ทุกคอลัมน์)
 *   exportCols: [[key, หัว], ...]          (ไม่ใส่ = cols)
 *   cell: (row, key) => html | undefined,   // แสดงเซลล์พิเศษ (ค่าที่คืนต้อง escape เองด้วย bbhDrill.esc)
 *   rowLink: row => url | null,           // คลิกที่แถวเปิด url ในแท็บใหม่ (ปุ่ม/ลิงก์ในแถวทำงานของตัวเอง)
 *   unit: 'ครั้ง', file: 'ER_xxx.csv',
 *   tone: 'er' | 'opd' | 'ipd',             // สีหน้าต่าง (opd_tabs.css [data-tone]) · ไม่ใส่ = สีของหน้านั้น
 *   pageSize: 50,                          // แถวต่อหน้า (ไม่ใส่ = 10)
 *   summary: (rows, data) => ข้อความต่อท้ายหัวรอง เช่น "12 ครั้ง (11 คน)"
 * })
 */
window.bbhDrill = (function () {
    'use strict';

    const PAGE_SIZE = 10;   // ค่าเริ่มต้น · เปลี่ยนต่อหน้าต่างด้วย opts.pageSize (หน้าแรก: รายชื่อตามตำบล 50)
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = n => Number(n || 0).toLocaleString();
    // รหัสนำหน้าชื่อจาก HOSxP: "115 ", "77- ", "5." — ชื่อเต็มยังอยู่ใน tooltip / ค้นหา / Export
    const stripCode = v => String(v ?? '').replace(/^\s*\d+(?:\s*[-.]\s*|\s+)(?=\D)/, '');
    const colOpt = k => ((state.opts.cols || []).find(c => c[0] === k) || [])[2] || {};
    const EMPTY = '\u0000';   // ค่าของตัวเลือก "ไม่ระบุ" ในตัวกรอง (แถวที่ช่องนั้นว่าง)
    // ค่าที่ใช้เรียง: { sort: row => ค่า } ของคอลัมน์ หรือค่าดิบ · ตัวเลขเทียบเป็นตัวเลข ข้อความเทียบแบบไทย ค่าว่างอยู่ท้ายเสมอ
    const sortVal = (r, k) => { const o = colOpt(k); const v = o.sort ? o.sort(r) : r[k]; return v === '' ? null : v; };
    const cmp = (a, b) => typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'th', { numeric: true });
    let dlg, el = {}, state = { rows: [], opts: null, page: 1, sort: null }, seq = 0;

    function build() {
        dlg = document.createElement('dialog');
        dlg.className = 'opd-drill';
        dlg.id = 'bbh-drill';
        dlg.setAttribute('aria-labelledby', 'bbh-drill-title');
        dlg.innerHTML = `
            <header class="opd-drill-head">
                <div>
                    <h3 id="bbh-drill-title"></h3>
                    <p data-el="sub"></p>
                </div>
                <button type="button" class="opd-drill-close" data-el="close" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
            </header>
            <div class="opd-drill-tools">
                <label class="opd-drill-search">
                    <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                    <input type="search" data-el="q" placeholder="ค้นหา HN / ชื่อ / การวินิจฉัย" aria-label="ค้นหาในรายชื่อ">
                </label>
                <span class="opd-drill-count" data-el="count" aria-live="polite"></span>
                <button type="button" class="opd-drill-export" data-el="export"><i class="fa-solid fa-file-excel" aria-hidden="true"></i> Export Excel</button>
            </div>
            <div class="opd-drill-filters" data-el="filters"></div>
            <div class="opd-drill-note" data-el="note" hidden></div>
            <div class="opd-drill-body" data-el="body"></div>
            <nav class="opd-drill-pager" data-el="pager" aria-label="เปลี่ยนหน้ารายชื่อ"></nav>`;
        // วางใต้ .content-wrapper ให้ได้สีธีมของหน้า (เช่น .er-theme)
        (document.querySelector('.content-wrapper') || document.body).appendChild(dlg);
        dlg.querySelectorAll('[data-el]').forEach(n => { el[n.dataset.el] = n; });
        el.title = dlg.querySelector('#bbh-drill-title');

        el.close.addEventListener('click', () => dlg.close());
        dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // คลิกพื้นหลังเพื่อปิด
        const refilter = () => { state.page = 1; render(); };
        el.q.addEventListener('input', refilter);
        el.filters.addEventListener('change', refilter);
        el.pager.addEventListener('click', e => {
            const b = e.target.closest('button[data-page]');
            if (!b || b.disabled) return;
            state.page = Number(b.dataset.page);
            render();
        });
        el.export.addEventListener('click', exportCsv);
        // คลิกหัวคอลัมน์: เรียงน้อยไปมาก → มากไปน้อย
        el.body.addEventListener('click', e => {
            const b = e.target.closest('button[data-sort]');
            if (!b) return;
            const k = b.dataset.sort;
            state.sort = { k, dir: state.sort?.k === k && state.sort.dir === 1 ? -1 : 1 };
            state.page = 1;
            render();
            el.body.querySelector(`button[data-sort="${CSS.escape(k)}"]`)?.focus();
        });
        el.body.addEventListener('click', e => {
            const b = e.target.closest('button[data-act]');
            if (b) state.opts.onAct(state.shown[b.closest('tr').sectionRowIndex], b);
        });
        // แถวที่มีลิงก์ (rowLink): คลิกที่ใดก็ได้ในแถวเปิดแท็บใหม่ · คีย์บอร์ดใช้ลิงก์ในแถว
        el.body.addEventListener('click', e => {
            if (e.target.closest('a, button')) return;
            const tr = e.target.closest('tr[data-href]');
            if (tr) window.open(tr.dataset.href, '_blank', 'noopener');
        });
        // ข้อความที่ถูกตัด (…) แตะ/คลิกเพื่อดูเต็ม — จอสัมผัสไม่มี tooltip
        el.body.addEventListener('click', e => {
            const c = e.target.closest('.bbh-clip');
            if (c) c.classList.toggle('is-open');
        });
    }

    async function open(opts) {
        if (!dlg) build();
        const my = ++seq;
        state = { rows: [], opts, page: 1, sort: null };
        if (opts.tone) dlg.dataset.tone = opts.tone; else delete dlg.dataset.tone;
        el.title.textContent = opts.title;
        el.sub.textContent = opts.sub || '';
        el.count.textContent = '';
        el.q.value = '';
        el.q.placeholder = opts.placeholder || 'ค้นหา HN / ชื่อ';
        el.export.disabled = true;
        el.filters.innerHTML = '';
        el.note.innerHTML = opts.note || '';
        el.note.hidden = !opts.note;
        el.pager.innerHTML = '';
        el.body.innerHTML = '<p class="opd-drill-msg"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> กำลังโหลดรายชื่อ…</p>';
        if (!dlg.open) dlg.showModal();

        try {
            const res = await fetch(opts.url, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.error) throw new Error(data.error || 'โหลดรายชื่อไม่สำเร็จ');
            if (my !== seq) return;   // เปิดรายการอื่นไปแล้ว
            const pick = v => typeof v === 'function' ? v(data) : v;
            state.opts = { ...opts, cols: pick(opts.cols), filters: pick(opts.filters) || [], exportCols: pick(opts.exportCols) };
            state.rows = opts.mapRows ? opts.mapRows(data) : data.rows;
            if (opts.summary) el.sub.textContent = (opts.sub ? opts.sub + ' · ' : '') + opts.summary(state.rows, data);
            el.export.disabled = !state.rows.length;
            renderFilters();
            render();
        } catch (e) {
            if (my !== seq) return;
            el.body.innerHTML = `<p class="opd-drill-msg opd-drill-error"><i class="fa-solid fa-lock" aria-hidden="true"></i> ${esc(e.message)}</p>`;
        }
    }

    // ตัวเลือกสร้างจากข้อมูลจริงของรายการนั้น เรียงตามจำนวนมากไปน้อย · ช่องว่างเป็นตัวเลือก "ไม่ระบุ" จึงผลรวมทุกตัวเลือก = ทั้งหมด
    // ตัวกรองที่มีค่าเดียว (เช่น รายชื่อของแผนกเดียว) ไม่แสดง — ช่องสีเทาที่กดไม่ได้ทำให้ผู้ใช้คิดว่าเสีย (14 ธ.ค. 2569)
    function renderFilters() {
        el.filters.innerHTML = state.opts.filters.map(([k, label]) => {
            const counts = new Map();
            state.rows.forEach(r => { const v = String(r[k] ?? '') || EMPTY; counts.set(v, (counts.get(v) || 0) + 1); });
            if (counts.size < 2) return '';
            const o = colOpt(k);
            const name = v => v === EMPTY ? 'ไม่ระบุ' : o.display ? o.display(v) : o.short ? stripCode(v) : v;
            const opts = [...counts].sort((a, b) => (a[0] === EMPTY) - (b[0] === EMPTY) || b[1] - a[1])
                .map(([v, n]) => `<option value="${esc(v)}">${esc(name(v))} (${fmt(n)})</option>`).join('');
            return `<label class="opd-drill-filter"><span>${esc(label)}</span>
                <select data-filter="${esc(k)}"><option value="">ทั้งหมด</option>${opts}</select></label>`;
        }).join('');
    }

    function filtered() {
        const q = el.q.value.trim().toLowerCase();
        const picks = [...el.filters.querySelectorAll('select')].filter(s => s.value).map(s => [s.dataset.filter, s.value]);
        const keys = state.opts.searchKeys || state.opts.cols.map(([k]) => k);
        const rows = state.rows.filter(r =>
            picks.every(([k, v]) => (String(r[k] ?? '') || EMPTY) === v) &&
            (!q || keys.some(k => String(r[k] ?? '').toLowerCase().includes(q))));
        const s = state.sort;
        if (!s) return rows;
        return rows.map(r => [r, sortVal(r, s.k)])
            .sort(([, a], [, b]) => (a == null) - (b == null) || (a == null ? 0 : cmp(a, b) * s.dir))
            .map(([r]) => r);
    }

    // เลขหน้าแบบย่อ: 1 … 4 5 6 … 20
    function pageList(cur, last) {
        const set = new Set([1, last, cur - 1, cur, cur + 1].filter(p => p >= 1 && p <= last));
        const out = [];
        [...set].sort((a, b) => a - b).forEach((p, i, arr) => { if (i && p - arr[i - 1] > 1) out.push('…'); out.push(p); });
        return out;
    }

    function cellHtml(r, k, o) {
        const custom = state.opts.cell && state.opts.cell(r, k);
        if (custom !== undefined) return custom;
        const v = r[k];
        if (v === null || v === undefined || v === '') return '<span class="text-muted">–</span>';
        const text = o.display ? o.display(v) : o.short ? stripCode(v) : String(v);
        if (!o.max) return esc(text);
        return `<span class="bbh-clip" style="max-width:${esc(o.max)}" title="${esc(v)}">${esc(text)}</span>`;
    }

    function render() {
        const rows = filtered();
        const { cols } = state.opts;
        el.count.textContent = rows.length !== state.rows.length ? `พบ ${fmt(rows.length)} จาก ${fmt(state.rows.length)} รายการ` : '';

        if (!rows.length) {
            el.pager.innerHTML = '';
            el.body.innerHTML = `<p class="opd-drill-msg">${state.rows.length ? 'ไม่พบรายการตามที่ค้นหา/กรอง' : 'ไม่มีรายการในวันที่เลือก'}</p>`;
            return;
        }

        const size = state.opts.pageSize || PAGE_SIZE;
        const last = Math.ceil(rows.length / size);
        const page = state.page = Math.min(Math.max(state.page, 1), last);
        const start = (page - 1) * size;
        const pageRows = state.shown = rows.slice(start, start + size);

        el.body.innerHTML = `
            <table class="opd-drill-table">
                <thead><tr><th>#</th>${cols.map(([k, t]) => {
                    if (!t) return '<th></th>';   // คอลัมน์ปุ่ม (ไม่มีหัว ไม่เรียง)
                    const on = state.sort?.k === k ? state.sort.dir : 0;
                    return `<th${on ? ` aria-sort="${on > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" class="opd-drill-sort" data-sort="${esc(k)}"`
                        + ` title="เรียงตาม${esc(t)}">${esc(t)}<i class="fa-solid ${on > 0 ? 'fa-sort-up' : on < 0 ? 'fa-sort-down' : 'fa-sort'}" aria-hidden="true"></i></button></th>`;
                }).join('')}</tr></thead>
                <tbody>${pageRows.map((r, i) => {
                    const href = state.opts.rowLink && state.opts.rowLink(r);
                    return `<tr${href ? ` class="is-link" data-href="${esc(href)}"` : ''}><td>${start + i + 1}</td>${cols.map(([k, , o = {}]) => `<td${o.nowrap || o.max ? ' class="nw"' : ''}>${cellHtml(r, k, o)}</td>`).join('')}</tr>`;
                }).join('')}</tbody>
            </table>`;
        if (state.opts.note) el.body.prepend(el.note);   // เลื่อนไปพร้อมตาราง และคงสถานะกาง/พับไว้ตอนเรียงหรือเปลี่ยนหน้า
        el.body.scrollTop = 0;

        const btn = (p, label, aria, disabled, current) =>
            `<button type="button" data-page="${p}" aria-label="${aria}"${disabled ? ' disabled' : ''}${current ? ' aria-current="page" class="is-current"' : ''}>${label}</button>`;
        el.pager.innerHTML = `
            <span class="opd-drill-range">แสดง ${fmt(start + 1)}–${fmt(start + pageRows.length)} จาก ${fmt(rows.length)} รายการ</span>
            ${last > 1 ? `<div class="opd-drill-pages">
                ${btn(page - 1, '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i>', 'หน้าก่อน', page === 1)}
                ${pageList(page, last).map(p => p === '…' ? '<span class="gap">…</span>' : btn(p, p, 'หน้า ' + p, false, p === page)).join('')}
                ${btn(page + 1, '<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>', 'หน้าถัดไป', page === last)}
            </div>` : ''}`;
    }

    function exportCsv() {
        const rows = filtered();
        const cols = state.opts.exportCols || state.opts.cols;
        const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
        const lines = [cols.map(([, t]) => cell(t)).join(',')].concat(rows.map(r => cols.map(([k]) => cell(r[k])).join(',')));
        const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = state.opts.file || 'รายชื่อ.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    // การ์ด/ตัวเลขที่มี [data-drill] ภายใน root: เป็นปุ่มสำหรับคีย์บอร์ดด้วย แล้วเรียก onOpen(type)
    function bind(root, onOpen) {
        root.querySelectorAll('[data-drill]').forEach(n => {
            n.setAttribute('role', 'button');
            n.setAttribute('tabindex', '0');
            n.title = n.title ? n.title + ' · คลิกเพื่อดูรายชื่อ' : 'คลิกเพื่อดูรายชื่อ';   // คงคำอธิบายเดิมของการ์ดไว้
        });
        const trigger = e => {
            const n = e.target.closest('[data-drill]');
            if (!n || !root.contains(n)) return;
            if (e.type === 'keydown') {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
            }
            onOpen(n.dataset.drill, n);
        };
        root.addEventListener('click', trigger);
        root.addEventListener('keydown', trigger);
    }

    // root = ทางกลับไปโฟลเดอร์หลัก (หน้าแรก = '' · หน้าใน pages/ = '../') ให้ไฟล์รายชื่อกลาง er/opd/ipd_list.js ใช้ได้ทุกหน้า
    const root = /\/pages\//.test(location.pathname) ? '../' : '';
    return { open, bind, esc, root };
})();
