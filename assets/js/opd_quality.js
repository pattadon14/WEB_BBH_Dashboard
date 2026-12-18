/* =========================================================
   OPD — เวลารอ & คุณภาพบริการ (แท็บที่ 3 ของ opd_detail)
   ข้อมูลจาก api/opd_service_kpi.php · โหลดเมื่อเปิดแท็บครั้งแรก
========================================================= */
(function () {
    const $ = id => document.getElementById(id);
    const d1 = $('oq-d1'), d2 = $('oq-d2');
    if (!d1) return;

    const iso = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    const today = iso(new Date());
    // วันที่ย้อนหลัง n วันจากวันนี้ (เมื่อวาน = 1)
    const dayBack = n => { const dt = new Date(); dt.setDate(dt.getDate() - n); return iso(dt); };
    d1.value = d2.value = today;
    d1.max = d2.max = today;

    // แสดงวันที่แบบ พ.ศ. ทับ input date (ซึ่งแสดงตาม locale เครื่อง มักเป็น ค.ศ.) และไฮไลต์ปุ่มลัดที่ตรงกับช่วงปัจจุบัน
    const thaiDate = v => v ? new Date(v + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
    function syncControls() {
        $('oq-d1-text').textContent = thaiDate(d1.value);
        $('oq-d2-text').textContent = thaiDate(d2.value);
        const days = Math.round((new Date(d2.value) - new Date(d1.value)) / 86400000) + 1;
        document.querySelectorAll('[data-oq-days]').forEach(b =>
            b.setAttribute('aria-pressed', String(d2.value === dayBack(Number(b.dataset.oqBack || 0)) && Number(b.dataset.oqDays) === days)));
    }
    [d1, d2].forEach(input => input.addEventListener('click', () => { try { input.showPicker(); } catch (e) { /* เบราว์เซอร์เก่า: ใช้ปฏิทินปกติ */ } }));
    syncControls();

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = v => v === null || v === undefined ? '–' : Number(v).toLocaleString('th-TH');

    // ลูกศรเทียบช่วงก่อน · lowerBetter = เวลารอ (ลดลง = ดี)
    function delta(v, lowerBetter) {
        if (v === null || v === undefined) return '<span class="oq-d">ไม่มีข้อมูลช่วงก่อน</span>';
        const good = lowerBetter ? v < 0 : v > 0;
        const cls = v === 0 ? '' : (good ? 'up' : 'down');
        const arrow = v > 0 ? '▲' : (v < 0 ? '▼' : '•');
        return `<span class="oq-d ${cls}">${arrow} ${Math.abs(v)}% เทียบช่วงก่อน</span>`;
    }

    // ปุ่ม (i) ของการ์ด → หน้าต่างที่มาของข้อมูล (assets/js/opd_info.js · er_info.js จับคลิกที่ document)
    const infoBtn = (key, label) => `<button type="button" class="er-info-btn" data-info="${key}" aria-label="ที่มาและนิยามของข้อมูล: ${esc(label)}" title="ที่มาและนิยามของข้อมูล"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button>`;

    // 6 การ์ดบน: 3 ชั้นเท่ากัน (หัว / ตัวเลข + ป้ายเป้าหรือรายละเอียดด้านขวา / บรรทัดล่าง) — CSS ใช้ subgrid ให้แต่ละชั้นตรงกันทั้งแถว
    // สถานะเทียบเป้า 3 ระดับ: ok = ทันเป้า · warn = ใกล้เกิน (ใช้ไป ≥ 90% ของเป้า หรือ % สำเร็จต่ำกว่าเป้า/0.9) · bad = เกินเป้า
    const NEAR = 0.9;
    const level = (v, t, atLeast) => v === null || v === undefined || t === null || t === undefined ? ''
        : atLeast ? (v < t ? 'bad' : v < t / NEAR ? 'warn' : 'ok') : (v > t ? 'bad' : v >= t * NEAR ? 'warn' : 'ok');
    // เวลารอ: ผ่านเมื่อผู้ป่วยทันเป้า ≥ PASS % (api/opd_service_kpi.php SK_PASS = 80) · ตัวเลขหลัก = Median
    let PASS = 80;
    // น้อยกว่า 5 ราย (เช่น เลือกคลินิกเล็ก) ไม่ตัดสินผ่าน/ไม่ผ่าน — แกว่งมาก (api SK_MIN_N)
    const lvPct = s => !s || s.target === null || s.ok_pct === null || s.ok_pct === undefined || s.n < 5 ? '' : level(s.ok_pct, PASS, true);
    const LV_ICON = { ok: 'fa-check', warn: 'fa-triangle-exclamation', bad: 'fa-xmark' };
    const LV_TEXT = { ok: 'ทันเป้า', warn: 'ใกล้เกินเป้า', bad: 'เกินเป้า' };
    function kpis(k, t, d2dTarget, groups) {
        const goal = (text, lv) => `<span class="oq-k-goal ${lv}" title="${LV_TEXT[lv]}"><i class="fa-solid ${LV_ICON[lv]}" aria-hidden="true"></i> ${text}<span class="sr-only"> ${LV_TEXT[lv]}</span></span>`;
        const side = (a, b) => `<span class="oq-k-side oq-k-note"><span>${a}</span><span>${b}</span></span>`;
        const card = (key, label, value, unit, aside, foot, state) =>
            `<div class="oq-kpi${state ? ' is-' + state : ''}"><div class="oq-k-head"><span>${label}</span>${infoBtn(key, label)}</div>`
            + `<div class="oq-k-row"><div class="oq-k-val"><b>${value}</b>${unit && value !== '–' ? `<span>${unit}</span>` : ''}</div>${aside}</div>`
            + `<div class="oq-k-foot">${foot}</div></div>`;
        const g = key => (groups.find(x => x.key === key) || {}).count;
        const apptPct = k.visits ? Math.round(k.appt * 100 / k.visits) : 0;
        const NC = '<span class="oq-d">วันนี้ยังไม่จบวัน ไม่เทียบ</span>';
        $('oq-kpis').innerHTML = [
            card('q_k_visits', 'ผู้ป่วยนอก', fmt(k.visits), 'ราย', side(`ทั่วไป ${fmt(g('gen'))}`, `หัตถการ ${fmt(g('proc'))}`),
                k.partial ? NC : delta(k.visits_delta, false)),
            card('q_k_walkin', 'Walk-in / นัด', `${fmt(k.walkin)} / ${fmt(k.appt)}`, 'ราย', '',
                `<span class="oq-k-mix oq-k-note"><span>Walk-in ${100 - apptPct}%</span><span class="oq-k-split" aria-hidden="true"><i style="width:${100 - apptPct}%"></i></span><span>นัด ${apptPct}%</span></span>`),
            card('q_k_d2d', 'Door-to-Doctor (Median)', fmt(k.d2d), 'นาที', k.d2d_ok === null ? '' : goal(`ทัน\u00a0${k.d2d_ok}% · เป้า\u00a0≤\u00a0${d2dTarget}`, level(k.d2d_ok, t.pass, true)),
                delta(k.d2d_delta, true), level(k.d2d_ok, t.pass, true)),
            card('q_k_total', 'เวลารวมต่อราย (Median ทุก\u2060กลุ่ม)', fmt(k.total), 'นาที', k.done === null ? '' : goal(`ทัน\u00a0${k.done}% · เป้า\u00a0≤\u00a0${t.total}`, level(k.done, t.pass, true)),
                k.partial ? NC : delta(k.total_delta, true), level(k.done, t.pass, true)),
            card('q_k_done', 'จบภายใน 2 ชม. (ทุก\u2060กลุ่ม)', k.done ?? '–', '%', k.done === null ? '' : goal(`เป้า ≥ ${t.done}%`, level(k.done, t.done, true)),
                k.partial ? NC : `<span class="oq-d">ช่วงก่อน ${k.done_prev ?? '–'}%</span>`, level(k.done, t.done, true)),
            card('q_k_noshow', 'อัตราผิดนัด', k.noshow ?? '–', '%', k.noshow === null ? '' : goal(`เป้า ≤ ${t.noshow}%`, level(k.noshow, t.noshow)),
                `<span class="oq-d">${k.noshow === null ? 'ยังไม่มีนัดที่ผ่านไปแล้ว' : 'ไม่รวมนัดวันนี้'}</span>`, level(k.noshow, t.noshow)),
        ].join('');
    }
    // ระยะเวลารอแต่ละขั้น (การ์ด) ตามกลุ่ม (ทั่วไป / มีหัตถการ / Lab-X-ray) — สลับกลุ่มไม่ต้องโหลดใหม่ · คลิกการ์ด = Popup รายจุดบริการ
    // ตัดบรรทัดได้เฉพาะระหว่าง ชม. กับ นาที (จอแคบ)
    const durNb = m => esc(dur(m)).replace(/(\d+) (ชม\.|นาที)/g, '$1&nbsp;$2');
    const dur = m => m === null || m === undefined ? '–' : (m >= 60 ? `${Math.floor(m / 60)} ชม.` + (m % 60 ? ` ${m % 60} นาที` : '') : `${m} นาที`);
    const durHtml = m => m === null ? '<b>–</b>' : (m >= 60 ? `<b>${Math.floor(m / 60)}</b> ชม.` + (m % 60 ? ` <b>${m % 60}</b> นาที` : '') : `<b>${m}</b> นาที`);
    const GROUP_ICON = { gen: 'fa-user', proc: 'fa-syringe', lab: 'fa-flask', pre: 'fa-vial' };
    const band = b => `<span class="oq-band" aria-hidden="true">${[['ok', b.ok_pct], ['mid', b.mid_pct], ['bad', b.bad_pct]]
        .filter(([, v]) => v).map(([c, v]) => `<i class="b-${c}" style="width:${v}%"></i>`).join('')}</span>`;
    // ข้อความแทนแถบสี (ไม่สื่อด้วยสีอย่างเดียว) · t = เป้า (นาที)
    // เทียบ Median กับช่วงก่อนหน้า (นาที) · เวลารอ ลดลง = ดี
    const cmp = (cur, prev) => {
        if (cur === null || cur === undefined || prev === null || prev === undefined) return '<span class="oq-sc-cmp">ไม่มีข้อมูลช่วงก่อน</span>';
        const d = cur - prev;
        if (!d) return `<span class="oq-sc-cmp">• เท่าช่วงก่อน (${dur(prev)})</span>`;
        return `<span class="oq-sc-cmp ${d < 0 ? 'up' : 'down'}">${d < 0 ? '▼' : '▲'} ${dur(Math.abs(d))} จากช่วงก่อน (${dur(prev)})</span>`;
    };
    const bandText = (b, t) => t === null ? 'ยังไม่กำหนดเป้า' : b.ok_pct === null ? 'ไม่มีข้อมูล'
        : `ไม่เกิน ${dur(t)} ${b.ok_pct}% · ถึง ${dur(t * 2)} ${b.mid_pct}% · เกิน ${dur(t * 2)} ${b.bad_pct}%`;
    // เส้นทางของแต่ละกลุ่ม: [ชื่อจุด, ไอคอน, ขั้นที่นำมาถึงจุดนี้ (ป้ายนาทีบนเส้น) หรือข้อความคงที่]
    const J_HEAD = [['ลงทะเบียน', 'fa-clipboard-list'], ['ซักประวัติ', 'fa-heart-pulse', 'wait_scr'], ['พบแพทย์', 'fa-stethoscope', 'wait_dr'], ['ตรวจเสร็จ', 'fa-file-signature', 'dr']];
    const J_TAIL = [['Exit/ใบนัด', 'fa-calendar-check', 'exit'], ['การเงิน', 'fa-money-bill-wave', 'cash'], ['รับยา/กลับบ้าน', 'fa-house', 'rx']];
    const JOURNEY = [...J_HEAD, ...J_TAIL];
    // สั่ง Lab หลังพบแพทย์: ตรวจ → สั่ง Lab → ผลออก → ส่งคิวกลับห้องตรวจ ประเมินผล → ใบนัด/การเงิน → รับยา
    const JOURNEY_LAB = [...J_HEAD.slice(0, 3), ['สั่ง Lab', 'fa-file-medical', 'dr_lab'], ['ผล Lab ออก', 'fa-flask', 'lab'], ['กลับพบแพทย์', 'fa-user-doctor', 'redr'], ...J_TAIL];
    // เจาะ Lab ก่อนพบแพทย์: ผลออก (นับจากสั่ง Lab) ก่อน/ระหว่างรอซักประวัติ แล้วพบแพทย์ครั้งเดียว
    const JOURNEY_PRE = [['ลงทะเบียน', 'fa-clipboard-list'], ['ผล Lab ออก', 'fa-vial', 'lab'], ...J_HEAD.slice(1), ...J_TAIL];
    // หัตถการ: ไปห้อง 078 ทำแผล/ฉีดยา หรือ 061 พ่นยา (บางรายก่อนการเงิน/รับยา) · Observe หลังฉีดยา 5–10 นาที ไม่มีบันทึกใน HOSxP (ปกติ = กลับบ้าน, ผิดปกติ = กลับพบแพทย์)
    const JOURNEY_PROC = [...J_HEAD, ['Exit/ใบนัด', 'fa-calendar-check', 'exit'], ['การเงิน', 'fa-money-bill-wave', 'cash'], ['รับยา', 'fa-pills', 'rx'],
        ['ทำหัตถการ (078/061)', 'fa-syringe', 'proc'], ['Observe/กลับบ้าน', 'fa-eye', { text: '5–10 นาที', title: 'Observe หลังฉีดยา 5–10 นาที (ไม่มีบันทึกเวลาใน HOSxP) อาการปกติกลับบ้าน ผิดปกติกลับพบแพทย์' }]];
    let slaData = null, slaGroup = 'gen';
    // การ์ด SLA แยกแผนก (ผู้ใช้สั่ง 15 ธ.ค. 2569): general = OPD ตรวจโรคทั่วไป, special = คลินิคพิเศษ ตาม main_dep (config/opd.php ชุดเดียวกับแท็บ)
    // ส่วนอื่นของแท็บยังเป็นภาพรวมทั้งหมด · slaAll = คำตอบรวมจาก load()
    // เปิดมาที่ภาพรวมทั้งหมด ตัวเลขตรงกับการ์ดเวลารอหน้าแรก (ผู้ใช้เลือก 18 ธ.ค. 2569)
    const BLD_NAME = { general: 'OPD ตรวจโรคทั่วไป', special: 'คลินิคพิเศษ', all: 'ภาพรวมทั้งหมด' };
    // คลินิก = main_dep (แผนกที่ลงทะเบียน) ภายในแผนกที่เลือก · รายการมาจากคำตอบของแผนกนั้นแบบไม่กรองคลินิก (clinics)
    let slaAll = null, bld = 'all', slaSeq = 0, clinic = '';
    const clinicSel = $('oq-clinic');
    async function loadSla() {
        const seq = ++slaSeq;
        let j = slaAll;
        if (bld !== 'all' || clinic) {
            $('oq-total').innerHTML = '<p class="oq-note">กำลังโหลดข้อมูล…</p>';
            try {
                const res = await fetch(`../api/opd_service_kpi.php?d1=${encodeURIComponent(slaAll.period.d1)}&d2=${encodeURIComponent(slaAll.period.d2)}&shift=${shift}${bld === 'all' ? '' : '&scope=' + bld}${clinic ? '&dep=' + clinic : ''}`);
                j = await res.json();
                if (!res.ok || j.error) throw new Error(j.error || res.status);
            } catch (e) {
                if (seq === slaSeq) $('oq-total').innerHTML = `<p class="oq-note">โหลดข้อมูล${BLD_NAME[bld]}ไม่สำเร็จ: ${esc(e.message)}</p>`;
                return;
            }
        }
        if (seq !== slaSeq) return;   // ผู้ใช้กดอาคาร/ช่วงอื่นระหว่างโหลด
        if (!clinic) clinicSel.innerHTML = `<option value="">ทุกคลินิก (${fmt(j.kpi.visits)})</option>`
            + (j.clinics || []).map(c => `<option value="${esc(c.code)}">${esc(c.name)} (${fmt(c.count)})</option>`).join('');
        slaData = j;
        sla();
    }
    $('oq-bld').addEventListener('click', e => {
        const b = e.target.closest('[data-oq-bld]');
        if (!b || !slaAll || b.dataset.oqBld === bld) return;
        bld = b.dataset.oqBld;
        clinic = '';   // รายการคลินิกเปลี่ยนตามแผนก
        $('oq-bld').querySelectorAll('[data-oq-bld]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        loadSla();
    });
    clinicSel.addEventListener('change', () => { if (slaAll) { clinic = clinicSel.value; loadSla(); } });
    function sla() {
        $('oq-groups').innerHTML = slaData.groups.map(g =>
            `<button type="button" data-oq-group="${esc(g.key)}" aria-pressed="${g.key === slaGroup}"><i class="fa-solid ${GROUP_ICON[g.key] || 'fa-users'}" aria-hidden="true"></i>${esc(g.name)} <small>${fmt(g.count)}</small></button>`).join('');
        const dup = slaData.groups.reduce((s, g) => s + (g.from_proc || 0), 0);
        $('oq-groups-note').textContent =
            'ทั่วไป = ไม่มีใบ Lab และไม่มีหัตถการ (X-ray/Ultrasound อย่างเดียวอยู่กลุ่มนี้) · หัตถการ = ส่งคิวห้อง 078 ทำแผล/ฉีดยา หรือ 061 พ่นยา'
            + ' · มีใบ Lab แยกตามเวลาสั่งเทียบแพทย์เข้าชื่อครั้งแรก: หลังพบแพทย์ (รอผลแล้วกลับพบแพทย์) / ก่อนพบแพทย์ (เจาะเลือดก่อน)'
            + (dup ? ` · ผู้ป่วยหัตถการที่มีใบ Lab ${fmt(dup)} ราย นับทั้งสองกลุ่ม` : '')
            + (slaData.wound_walkin ? ` · ไม่นับผู้มาห้องทำแผล/ฉีดยา 078 โดยไม่พบแพทย์ ${fmt(slaData.wound_walkin)} ราย (งานของห้องนั้น ไม่ใช่ OPD)` : '');
        const steps = slaData.sla[slaGroup];
        // เส้นทาง: ป้ายบนเส้นก่อนจุด = Median ของขั้นที่นำมาถึงจุดนั้น (สีตาม % ทันเป้า · ไม่มีเป้า = สีกลาง)
        $('oq-journey').innerHTML = ({ proc: JOURNEY_PROC, lab: JOURNEY_LAB, pre: JOURNEY_PRE }[slaGroup] || JOURNEY).map(([name, icon, key]) => {
            const s = typeof key === 'string' ? steps.find(x => x.key === key) : null;
            // ไม่มีผู้ป่วยผ่านขั้นนี้ในช่วงที่เลือก → จุดสีเทา (ผู้ป่วยข้ามไปจุดถัดไป)
            const skip = s && (!s.n || s.p50 === null);
            const goalTxt = x => x.target === null ? 'ยังไม่กำหนดเป้า' : `เป้า ≤ ${dur(x.target)}`;
            const lbl = skip ? `<em class="none" title="${esc(s.label)}: ไม่มีผู้ป่วยผ่านขั้นนี้">–<span class="sr-only"> ${esc(s.label)} ไม่มีผู้ป่วยผ่านขั้นนี้</span></em>`
                : s ? `<em class="${s.target === null ? 'none' : lvPct(s) || 'ok'}" title="${esc(s.label)}: Median ${dur(s.p50)} · ทันเป้า ${s.ok_pct ?? '–'}% (${goalTxt(s)})">`
                + `${esc(dur(s.p50))}<span class="sr-only"> ${esc(s.label)}</span></em>`
                : key ? `<em class="none" title="${esc(key.title)}">${esc(key.text)}<span class="sr-only"> ${esc(key.title)}</span></em>` : '';
            return `<li${skip ? ' class="is-skip"' : ''}>${lbl}<span aria-hidden="true"><i class="fa-solid ${icon}"></i></span>${esc(name)}</li>`;
        }).join('');
        const pill = lv => lv ? `<span class="oq-pill ${lv}"><i class="fa-solid ${LV_ICON[lv]}" aria-hidden="true"></i> ${LV_TEXT[lv]}</span>` : '';
        // การ์ดขั้น (กระชับ): หัว + สถานะ (% ทันเป้า ≥ PASS) / คำอธิบาย / Median ซ้าย · เฉลี่ย + เป้า ขวา / เทียบช่วงก่อน / แถบสี + % ทันเป้า
        const body = (x, cmpHtml, foot) => `<span class="oq-sc-mid"><span class="oq-sc-val">${durHtml(x.p50)} <small>Median</small></span>`
            + `<span class="oq-sc-meta"><span>เฉลี่ย <b>${dur(x.avg)}</b></span><span>${x.target === null ? 'ยังไม่กำหนดเป้า' : `เป้า ≤ <b>${dur(x.target)}</b>`}</span></span></span>`
            + cmpHtml + band(x) + `<span class="oq-sc-foot">${foot}</span>`;
        const card = s => {
            const lv = lvPct(s);
            const late = s.late ? `<span class="oq-late">ไม่นับ ${fmt(s.late)} รายที่ปิดคิวเกิน ${s.late_min} นาที (การเงินปิดคิวภายหลัง)</span>` : '';
            return `<div class="oq-sc${lv ? ' is-' + lv : ''}" data-oq-step="${esc(s.key)}" role="button" tabindex="0" aria-haspopup="dialog">`
                + `<span class="oq-sc-top"><span class="oq-sc-name">${esc(s.label)}${infoBtn('q_s_' + s.key, s.label)}</span>${pill(lv)}</span>`
                + `<span class="oq-sc-desc">${esc(s.desc)}</span>`
                + body(s, cmp(s.p50, s.p50_prev), s.target === null ? `<span>${fmt(s.n)} ราย · Max ${dur(s.max)}</span>` : `<span>ทันเป้า <b>${s.ok_pct ?? '–'}%</b> จาก ${fmt(s.n)} ราย</span>`)
                + late + '</div>';
        };
        // เวลารวมต่อราย = การ์ดใหญ่ใต้หัวข้อ (ผู้ใช้กำหนด 12 ธ.ค. 2569) ตามกลุ่มที่เลือก
        const t = slaData.totals[slaGroup];
        const total = `<div class="oq-sc oq-sc-total oq-sc-hero${lvPct(t) ? ' is-' + lvPct(t) : ''}"><span class="oq-sc-top"><span class="oq-sc-name">เวลารวมต่อราย${infoBtn('q_s_total', 'เวลารวมต่อราย')}</span>${pill(lvPct(t))}</span>`
            + `<span class="oq-sc-desc">ลงทะเบียน → จบบริการ · ${BLD_NAME[bld]}${clinic ? ' · ' + esc(clinicSel.selectedOptions[0].text.replace(/ \([\d,]+\)$/, '')) : ''} · ${esc((slaData.groups.find(g => g.key === slaGroup) || {}).name || '')}</span>`
            + body(t, slaData.kpi.partial ? '<span class="oq-sc-cmp">วันนี้ยังไม่จบวัน ไม่เทียบ</span>' : cmp(t.p50, t.p50_prev),
                // ใต้แถบ: เฉพาะส่วนที่เกินเป้า (% ทันเป้าอยู่เหนือแถบแล้ว)
                `<span>${t.ok_pct === null ? bandText(t, t.target) : `ถึง ${dur(t.target * 2)} ${t.mid_pct}% · เกิน ${dur(t.target * 2)} ${t.bad_pct}%`}</span>`)
            // % ผ่านเกณฑ์เหนือแถบสี: Median ไม่เกินเป้าก็ยังเกินเป้าได้ถ้าผู้ป่วยจบทันน้อยกว่า PASS %
            + (t.ok_pct === null ? '' : `<span class="oq-hero-pct">จบใน ${dur(t.target)} <b>${t.ok_pct}%</b></span>`) + '</div>';
        $('oq-total').innerHTML = total;
        $('oq-sla').innerHTML = steps.map(card).join('');
        $('oq-legend').innerHTML = '<li><i class="b-ok"></i>ทันเป้า (ไม่เกินเป้า)</li><li><i class="b-mid"></i>เกินเป้า ไม่ถึง 2 เท่า</li><li><i class="b-bad"></i>เกิน 2 เท่าของเป้า</li>'
            + `<li class="oq-rule">เกณฑ์ผ่าน: ผู้ป่วยทันเป้า ≥ ${PASS}% (${PASS}–${Math.ceil(PASS / NEAR) - 1}% = ผ่านแต่ใกล้เกินเป้า · ต่ำกว่า ${PASS}% = เกินเป้า)</li>`;
    }
    $('oq-groups').addEventListener('click', e => {
        const b = e.target.closest('[data-oq-group]');
        if (!b || !slaData) return;
        slaGroup = b.dataset.oqGroup;
        sla();
    });

    // Popup รายละเอียดขั้น: สถิติ + แถบสี + ตารางรายจุดบริการ (ไม่มีข้อมูลรายคน) — ใช้กรอบ .opd-drill เดียวกับหน้าต่างรายชื่อ
    let pop = null;
    function openStep(key) {
        const s = slaData.sla[slaGroup].find(x => x.key === key);
        const g = slaData.groups.find(x => x.key === slaGroup);
        const list = (slaData.stations[slaGroup] || {})[key] || [];
        if (!pop) {
            pop = document.createElement('dialog');
            pop.className = 'opd-drill';
            pop.setAttribute('aria-labelledby', 'oq-pop-title');
            (document.querySelector('.content-wrapper') || document.body).appendChild(pop);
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
        pop.innerHTML = `<header class="opd-drill-head"><div><h3 id="oq-pop-title">${esc(s.label)} — ${esc(g.name)} · ${BLD_NAME[bld]}${clinic ? ' · ' + esc(clinicSel.selectedOptions[0].text.replace(/ \([\d,]+\)$/, '')) : ''}</h3>`
            + `<p>${esc(s.desc)} · ${esc($('oq-period').textContent.split(' · ')[0])}</p></div>`
            + '<button type="button" class="opd-drill-close" aria-label="ปิด"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></header>'
            + '<div class="opd-drill-body"><div class="oq-pop-stats">'
            + cell('เป้า ไม่เกิน', s.target === null ? 'ยังไม่กำหนด' : `${s.target} นาที`) + cell('Median', `${fmt(s.p50)} นาที`)
            + cell('Mean', `${fmt(s.avg)} นาที`) + cell('Max', `${fmt(s.max)} นาที`)
            + cell(`ทันเป้า (ผ่าน ≥ ${PASS}%)`, `${s.ok_pct ?? '–'}%`, lvPct(s) === 'bad') + cell('จำนวน', `${fmt(s.n)} ราย`) + '</div>'
            + `<div class="oq-pop-band">${band(s)}<p>${bandText(s, s.target)}</p></div>`
            + (s.late ? `<p class="oq-late">ไม่นับ ${fmt(s.late)} รายที่การเงินปิดคิวเกิน ${s.late_min} นาที (ผู้ป่วยกลับแล้ว ปิดคิวภายหลัง)</p>` : '')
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
    $('oq-sla').addEventListener('click', e => {
        const b = e.target.closest('[data-oq-step]');
        if (b && slaData) openStep(b.dataset.oqStep);
    });
    $('oq-sla').addEventListener('keydown', e => {
        const b = e.target.closest('[data-oq-step]');
        if (!b || e.target !== b || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        openStep(b.dataset.oqStep);
    });

    // รอเกิน 2 ชม.: แท็บตามขั้น → จุดบริการที่ผู้ป่วยรออยู่ในขั้นนั้น (คอขวด) 8 อันดับ
    let overData = null, overKey = null;
    function over2(o) {
        overData = o;
        if (!o.steps.some(s => s.key === overKey)) overKey = o.steps.length ? o.steps[0].key : null;
        $('oq-over-total').innerHTML = o.visits
            ? `<b>${fmt(o.visits)}</b> ราย ใช้เวลาเกิน 2 ชม. ในขั้นที่บันทึกเสร็จแล้ว <span>(1 รายอาจเกินหลายขั้น)</span>`
            : '<b>0</b> ราย ไม่มีขั้นที่รอเกิน 2 ชม.';
        $('oq-over-tabs').innerHTML = o.steps.map(s =>
            `<button type="button" data-oq-over="${esc(s.key)}" aria-pressed="${s.key === overKey}">${esc(s.label)} <small>${fmt(s.n)}</small></button>`).join('');
        const rows = o.rows.filter(r => r.key === overKey);
        const top = rows.slice(0, 8), rest = rows.slice(8);
        $('oq-over').innerHTML = top.map(r => `<tr><td>${esc(r.name)}</td><td class="text-right">${fmt(r.n)}</td>`
            + `<td class="text-right text-nowrap">${durNb(r.max)}</td><td class="text-right text-nowrap">${durNb(r.p50)}</td></tr>`).join('')
            + (rest.length ? `<tr class="oq-over-more"><td colspan="4">อีก ${fmt(rest.length)} จุด รวม ${fmt(rest.reduce((a, r) => a + r.n, 0))} ราย</td></tr>` : '')
            || '<tr><td colspan="4" class="text-center text-muted">ไม่มี</td></tr>';
    }
    $('oq-over-tabs').addEventListener('click', e => {
        const b = e.target.closest('[data-oq-over]');
        if (!b || !overData) return;
        overKey = b.dataset.oqOver;
        over2(overData);
    });

    function funnel(rows) {
        $('oq-funnel').innerHTML = rows.map(r =>
            `<div class="oq-fn"><span>${esc(r.label)}</span><div class="oq-bar"><i style="width:${Math.min(r.pct, 100)}%"></i></div>`
            + `<b>${r.pct}%</b><small>${fmt(r.value)}</small></div>`).join('');
    }

    let chart = null;
    function hours(h, off) {
        const opts = {
            chart: { type: 'column', style: { fontFamily: 'BBH Sans Chart' } },
            title: { text: null }, credits: { enabled: false },
            xAxis: { categories: h.map(x => String(x.h).padStart(2, '0') + ':00') },
            yAxis: { title: { text: 'ราย' }, // ยอดบนแท่ง: ไม่แสดง 0 (ชั่วโมงว่างรกบนจอเล็ก) · ไม่ใส่ขอบตัวอักษร (เลขเล็กบนมือถือดูเลอะ)
                stackLabels: { enabled: true, formatter() { return this.total || ''; }, style: { textOutline: 'none', fontWeight: '600', color: 'currentColor' } } },   // สีตาม #oq-hours ใน CSS (โหมดมืดเปลี่ยนตาม)
            tooltip: { shared: true },
            plotOptions: { column: { stacking: 'normal', borderWidth: 0 } },
            series: [
                { name: 'Walk-in', data: h.map(x => x.walkin), color: '#5fb98a' },
                { name: 'นัด', data: h.map(x => x.appt), color: '#146c3c' },
            ],
        };
        if (chart) chart.destroy();
        chart = Highcharts.chart('oq-hours', opts);
        const peak = h.reduce((a, b) => (b.walkin + b.appt > a.walkin + a.appt ? b : a), h[0]);
        $('oq-hours-note').textContent = `ช่วงพีค ${String(peak.h).padStart(2, '0')}:00–${String(peak.h + 1).padStart(2, '0')}:00 น. (${fmt(peak.walkin + peak.appt)} ราย)`
            + (off ? ` · ลงทะเบียนนอกช่วง 06–21 น. ${fmt(off)} ราย` : '');
    }

    // แนวโน้มรายวัน: Door-to-Doctor และเวลารวมต่อราย (นาที แกนเดียวกัน) + เส้นเป้า · 1 วันไม่มีแนวโน้ม
    let trendChart = null;
    function trend(rows, tg) {
        const box = $('oq-trend');
        if (trendChart) { trendChart.destroy(); trendChart = null; }
        if (rows.length < 2) {
            box.hidden = true;
            $('oq-trend-note').textContent = 'เลือกช่วงตั้งแต่ 2 วันขึ้นไป (เช่น 7 วัน หรือ 30 วัน) เพื่อดูแนวโน้มรายวัน';
            return;
        }
        box.hidden = false;
        const day = v => new Date(v + 'T00:00:00').toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
        const goal = (v, text) => ({ value: v, color: '#9aa5b1', dashStyle: 'ShortDash', width: 1, zIndex: 3,
            label: { text, align: 'right', x: -4, y: -6, style: { color: '#4b5563', fontSize: '13px' } } });
        const narrow = innerWidth < 576;   // จอแคบ: ป้ายเป้าสั้นลง ไม่ล้นขอบขวา
        trendChart = Highcharts.chart('oq-trend', {
            chart: { type: 'line', style: { fontFamily: 'BBH Sans Chart' } },
            title: { text: null }, credits: { enabled: false },
            xAxis: { categories: rows.map(r => day(r.d)) },
            yAxis: { title: { text: 'นาที' }, min: 0, plotLines: [goal(tg.d2d, `${narrow ? 'เป้า D2D' : 'เป้า Door-to-Doctor'} ${tg.d2d}`), goal(tg.total, `เป้าเวลารวม ${tg.total}`)] },
            tooltip: { shared: true, useHTML: true, formatter() {
                const r = rows[this.points[0].point.index];
                return `<b>${day(r.d)}</b> (${fmt(r.count)} ราย)<br>` + this.points.map(p => `<span style="color:${p.color}">●</span> ${p.series.name}: <b>${p.y ?? '–'} นาที</b>`).join('<br>');
            } },
            plotOptions: { line: { lineWidth: 2, marker: { radius: 4 } } },
            series: [
                { name: 'Door-to-Doctor (Median)', data: rows.map(r => r.d2d), color: '#2563eb', marker: { symbol: 'circle' } },
                { name: 'เวลารวมต่อราย (Median)', data: rows.map(r => r.total), color: '#146c43', dashStyle: 'Dash', marker: { symbol: 'square' } },
            ],
        });
        const worst = rows.filter(r => r.d2d !== null).reduce((a, b) => (b.d2d > a.d2d ? b : a), { d2d: -1 });
        const over = rows.filter(r => r.d2d !== null && r.d2d > tg.d2d).length;
        $('oq-trend-note').textContent = `Median Door-to-Doctor เกินเป้า ${over} จาก ${rows.length} วัน`
            + (worst.d ? ` · นานสุด ${day(worst.d)} ${worst.d2d} นาที (${fmt(worst.count)} ราย)` : '')
            + ' · วันเสาร์-อาทิตย์ผู้ป่วยน้อย ค่าแกว่งได้มาก';
    }

    function alerts(rows) {
        const lv = { high: ['เร่งด่วน', 'oq-lv-high'], mid: ['เฝ้าระวัง', 'oq-lv-mid'], ok: ['ผ่าน', 'oq-lv-ok'] };
        // data-label = หัวคอลัมน์ ใช้เมื่อจอแคบแสดงแถวเป็นการ์ด (opd_quality.css .oq-table-stack)
        $('oq-alerts').innerHTML = rows.map(a => `<tr><td>${esc(a.issue)}</td><td class="text-right" data-label="ค่าจริง"><b>${esc(a.value)}</b></td>`
            + `<td class="text-right" data-label="เป้าหมาย">${esc(a.target)}</td><td class="text-center" data-label="ระดับ"><span class="oq-lv ${lv[a.level][1]}">${lv[a.level][0]}</span></td>`
            + (a.level === 'ok' ? '<td class="oq-td-empty"><span class="text-muted">–</span></td>' : `<td data-label="แนวทาง">${esc(a.action)}</td>`) + '</tr>').join('')
            || '<tr><td colspan="5" class="text-center text-muted">ไม่มีข้อมูล</td></tr>';
    }

    function deps(rows, d2dTarget) {
        $('oq-deps').innerHTML = rows.map(r => `<tr><td>${esc(r.name)}</td><td class="text-right">${fmt(r.count)}</td>`
            + `<td class="text-right">${fmt(r.seen)}</td>`
            + `<td class="text-right">${fmt(r.d2d)}</td>`
            + `<td class="text-right ${r.d2d_ok !== null && r.d2d_ok < PASS ? 'oq-bad' : ''}">${r.d2d_ok ?? '–'}${r.d2d_ok === null ? '' : '%'}</td>`
            + `<td class="text-right">${fmt(r.rx)}</td><td class="text-right">${fmt(r.total)}</td></tr>`).join('')
            || '<tr><td colspan="7" class="text-center text-muted">ไม่มีข้อมูล</td></tr>';
    }

    let loaded = false, busy = false, shift = '';
    async function load() {
        if (busy) return;
        busy = true;
        syncControls();
        $('oq-period').textContent = 'กำลังโหลดข้อมูล…';
        try {
            const res = await fetch(`../api/opd_service_kpi.php?d1=${encodeURIComponent(d1.value)}&d2=${encodeURIComponent(d2.value)}&shift=${shift}`);
            const j = await res.json();
            if (!res.ok || j.error) throw new Error(j.error || res.status);
            d1.value = j.period.d1;
            d2.value = j.period.d2;
            syncControls();
            $('oq-period').textContent = `${j.period.label} · ${j.period.days} วัน · ${j.period.shift_label} · ข้อมูล ณ ${j.generated} น.`;
            PASS = j.targets.pass ?? PASS;
            kpis(j.kpi, j.targets, j.targets.d2d, j.groups);
            slaAll = j;
            clinic = '';   // ช่วงวันใหม่ รายการคลินิกอาจเปลี่ยน
            loadSla();
            over2(j.over2);
            funnel(j.funnel);
            trend(j.trend, j.targets);
            hours(j.hours, j.off_hours);
            alerts(j.alerts);
            deps(j.deps, j.targets.d2d);
            loaded = true;
        } catch (e) {
            $('oq-period').textContent = 'โหลดข้อมูลไม่สำเร็จ: ' + e.message;
        } finally {
            busy = false;
        }
    }

    d1.addEventListener('change', () => { if (d1.value > d2.value) d2.value = d1.value; load(); });
    d2.addEventListener('change', () => { if (d2.value < d1.value) d1.value = d2.value; load(); });
    // ปุ่มลัด: data-oq-days = จำนวนวัน, data-oq-back = วันสุดท้ายย้อนจากวันนี้ (เมื่อวาน = 1)
    document.querySelectorAll('[data-oq-days]').forEach(b => b.addEventListener('click', () => {
        const back = Number(b.dataset.oqBack || 0);
        d2.value = dayBack(back);
        d1.value = dayBack(back + Number(b.dataset.oqDays) - 1);
        load();
    }));
    // ช่วงเวลาลงทะเบียน: ทุกช่วง / ในเวลาราชการ / นอกเวลา (กรองทั้งแท็บ)
    document.querySelectorAll('[data-oq-shift]').forEach(b => b.addEventListener('click', () => {
        shift = b.dataset.oqShift;
        document.querySelectorAll('[data-oq-shift]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        load();
    }));
    window.addEventListener('opdTabChanged', e => {
        if (e.detail.tab !== 'quality') return;
        if (!loaded) load();
        else { if (chart) chart.reflow(); if (trendChart) trendChart.reflow(); }
    });
})();
