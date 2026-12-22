/* หน้าต่างรายละเอียดขั้นเวลารอ OPD (สถิติ + แถบสี + ตารางรายจุดบริการ) — ที่เดียว ใช้ทั้งแท็บเวลารอหน้า OPD (opd_quality.js) และหน้าแรก (home_drill.js)
 *   opdStep.open({ data, group, key, scope, period, list })
 *   data = คำตอบของ api/opd_service_kpi.php · group = gen|proc|lab|pre · scope/period = ข้อความหัวเรื่อง
 *   list = true เมื่อเป็นข้อมูลวันนี้ของ OPD ทั้งหมด กลุ่มทั่วไป (ชุดที่ api/opd_wait_list.php มี) → มีปุ่มดูรายชื่อ (ต้อง login) */
window.opdStep = (function () {
    'use strict';

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = v => v === null || v === undefined ? '–' : Number(v).toLocaleString('th-TH');
    const dur = m => m === null || m === undefined ? '–' : (m >= 60 ? `${Math.floor(m / 60)} ชม.` + (m % 60 ? ` ${m % 60} นาที` : '') : `${m} นาที`);
    const band = b => `<span class="oq-band" aria-hidden="true">${[['ok', b.ok_pct], ['mid', b.mid_pct], ['bad', b.bad_pct]]
        .filter(([, v]) => v).map(([c, v]) => `<i class="b-${c}" style="width:${v}%"></i>`).join('')}</span>`;
    // ข้อความแทนแถบสี (ไม่สื่อด้วยสีอย่างเดียว) · t = เป้า (นาที)
    const bandText = (b, t) => t === null ? 'ยังไม่กำหนดเป้า' : b.ok_pct === null ? 'ไม่มีข้อมูล'
        : `ไม่เกิน ${dur(t)} ${b.ok_pct}% · ถึง ${dur(t * 2)} ${b.mid_pct}% · เกิน ${dur(t * 2)} ${b.bad_pct}%`;

    // Popup รายละเอียดขั้น: สถิติ + แถบสี + ตารางรายจุดบริการ (ไม่มีข้อมูลรายคน) — ใช้กรอบ .opd-drill เดียวกับหน้าต่างรายชื่อ
    let pop = null;
    function open({ data, group, key, scope, period, list: canList }) {
        const PASS = (data.targets || {}).pass ?? 80;
        const s = data.sla[group].find(x => x.key === key);
        const g = data.groups.find(x => x.key === group);
        const list = (data.stations[group] || {})[key] || [];
        const isBad = s.target !== null && s.ok_pct !== null && s.n >= 5 && s.ok_pct < PASS;   // น้อยกว่า 5 รายไม่ตัดสิน
        if (!pop) {
            pop = document.createElement('dialog');
            pop.className = 'opd-drill';
            pop.dataset.tone = 'opd';
            pop.setAttribute('aria-labelledby', 'oq-pop-title');
            (document.querySelector('.content-wrapper') || document.body).appendChild(pop);
            pop.addEventListener('click', e => { if (e.target.closest('[data-step-list]')) opdList.openWait(e.target.closest('[data-step-list]').dataset.stepList); });
            pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('.opd-drill-close')) pop.close(); });
        }
        const cell = (label, v, bad) => `<div${bad ? ' class="is-bad"' : ''}><small>${label}</small><b>${v}</b></div>`;
        // ตารางจุดบริการ: คลิกหัวคอลัมน์เพื่อเรียง (คลิกซ้ำสลับมาก↔น้อย) · ค่าตั้งต้น = ราย มากไปน้อย
        const COLS = [['name', 'จุดบริการ'], ['n', 'ราย'], ['p50', 'Median'], ['avg', 'Mean'], ['max', 'Max'], ['ok_pct', 'ทันเป้า'], ['over2', 'เกิน 2 ชม.']];
        let sortKey = 'n', sortDesc = true;
        const head = () => '<tr>' + COLS.map(([k, t]) => {
            const on = k === sortKey, ico = on ? (sortDesc ? 'fa-arrow-down-wide-short' : 'fa-arrow-up-short-wide') : 'fa-sort';
            return `<th class="${k === 'name' ? '' : 'num'}"${on ? ` aria-sort="${sortDesc ? 'descending' : 'ascending'}"` : ''}>`
                + `<button type="button" class="oq-sort${on ? ' is-on' : ''}" data-sort="${k}">${t} <i class="fa-solid ${ico}" aria-hidden="true"></i></button></th>`;
        }).join('') + '</tr>';
        const sorted = () => [...list].sort((a, b) => {
            const x = a[sortKey], y = b[sortKey];
            const c = sortKey === 'name' ? String(x).localeCompare(String(y), 'th') : (x ?? -1) - (y ?? -1);
            return sortDesc ? -c : c;
        });
        const row = r => `<tr><td>${esc(r.name)}</td><td class="num">${fmt(r.n)}</td><td class="num">${fmt(r.p50)}</td>`
            + `<td class="num">${fmt(r.avg)}</td><td class="num">${fmt(r.max)}</td>`
            + `<td class="num${s.target !== null && r.ok_pct !== null && r.ok_pct < PASS ? ' oq-bad' : ''}">${r.ok_pct ?? '–'}%</td><td class="num">${fmt(r.over2)}</td></tr>`;
        pop.innerHTML = `<header class="opd-drill-head"><div><h3 id="oq-pop-title">${esc(s.label)} — ${esc(g.name)} · ${esc(scope)}</h3>`
            + `<p>${esc(s.desc)} · ${esc(period)}</p></div>`
            + '<button type="button" class="opd-drill-close" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></header>'
            + '<div class="opd-drill-body"><div class="oq-pop-stats">'
            + cell('เป้า ไม่เกิน', s.target === null ? 'ยังไม่กำหนด' : `${s.target} นาที`) + cell('Median', `${fmt(s.p50)} นาที`)
            + cell('Mean', `${fmt(s.avg)} นาที`) + cell('Max', `${fmt(s.max)} นาที`)
            + cell(`ทันเป้า (ผ่าน ≥ ${PASS}%)`, `${s.ok_pct ?? '–'}%`, isBad) + cell('จำนวน', `${fmt(s.n)} ราย`) + '</div>'
            + `<div class="oq-pop-band">${band(s)}<p>${bandText(s, s.target)}</p></div>`
            + (s.late ? `<p class="oq-late">ไม่นับ ${fmt(s.late)} รายที่การเงินปิดคิวเกิน ${s.late_min} นาที (ผู้ป่วยกลับแล้ว ปิดคิวภายหลัง)</p>` : '')
            + (canList && s.n ? `<p class="oq-pop-list"><button type="button" class="opd-drill-export" data-step-list="${esc(key)}"><i class="fa-solid fa-users" aria-hidden="true"></i> ดูรายชื่อผู้ป่วย ${fmt(s.n)} ราย</button></p>` : '')
            + `<h4 class="er-h3">แยกตามจุดบริการที่ผู้ป่วยรอ (${fmt(list.length)} จุด)</h4>`
            + (list.length ? `<table class="opd-drill-table oq-pop-table"><thead>${head()}</thead><tbody>${sorted().map(row).join('')}</tbody></table>`
                : '<p class="opd-drill-msg">ไม่มีข้อมูล</p>')
            + '<p class="oq-pop-note">หน่วยเป็นนาที · Mean สีแดง = เกินเป้า · คลิกหัวคอลัมน์เพื่อเรียงข้อมูล</p></div>';
        const table = pop.querySelector('.oq-pop-table');
        if (table) table.tHead.addEventListener('click', e => {
            const b = e.target.closest('[data-sort]');
            if (!b) return;
            sortDesc = b.dataset.sort === sortKey ? !sortDesc : b.dataset.sort !== 'name';
            sortKey = b.dataset.sort;
            table.tHead.innerHTML = head();
            table.tBodies[0].innerHTML = sorted().map(row).join('');
            table.tHead.querySelector(`[data-sort="${sortKey}"]`).focus();
        });
        if (!pop.open) pop.showModal();
    }

    return { open, dur, band, bandText };
})();
