/* ผู้มารับบริการตามพื้นที่ตำบล — การ์ดแผนที่หน้าแรก (index.php #hx-area)
 * ข้อมูล api/home_area.php (ต้อง login) · ขอบเขตตำบล assets/geo/banbueng_tambon.geojson (ตัดด้วย tools/geo_cut_banbueng.py)
 * วาดเป็น SVG เอง (22 ตำบล ไม่ต้องใช้ไลบรารีแผนที่) · สีระดับ a-l0..a-l5 อยู่ใน home.css (โหมดมืดกำหนดเอง) */
(function () {
    const root = document.getElementById('hx-area');
    if (!root) return;
    const $ = id => document.getElementById(id);
    const fmt = n => Number(n).toLocaleString('th-TH');
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pct = (a, b) => b ? (a * 100 / b).toFixed(1) : '0.0';
    // "ต.บ้านบึง อ.บ้านบึง จ.ชลบุรี" → ['บ้านบึง', 'อ.บ้านบึง จ.ชลบุรี']
    const split = full => { const i = full.indexOf(' อ.'); return i < 0 ? [full.replace(/^ต\./, ''), ''] : [full.slice(0, i).replace(/^ต\./, ''), full.slice(i + 1)]; };
    const LEVELS = 6;
    let geo = null, period = '30d', req = 0, shown = false, last = null;

    // ระดับสี: รากที่สองของจำนวนคน — สเกลเส้นตรงเห็นแค่ ต.บ้านบึง (หลายพันคน), สเกล log ทำให้ 8 ตำบลในอำเภอเข้มเท่ากันหมด
    const levelOf = (n, max) => n <= 0 ? 0 : Math.max(1, Math.min(LEVELS - 1, Math.ceil(Math.sqrt(n / max) * (LEVELS - 1))));

    function project(features) {
        const pts = features.flatMap(f => rings(f.geometry).flat());
        const lons = pts.map(p => p[0]), lats = pts.map(p => p[1]);
        const minX = Math.min(...lons), maxX = Math.max(...lons), minY = Math.min(...lats), maxY = Math.max(...lats);
        const kx = Math.cos((minY + maxY) / 2 * Math.PI / 180);   // ย่อแนวนอนตามละติจูด ไม่ให้แผนที่ยืด
        const W = 600, s = W / ((maxX - minX) * kx), H = Math.round((maxY - minY) * s);
        return { W, H, xy: ([lon, lat]) => [((lon - minX) * kx * s).toFixed(1), ((maxY - lat) * s).toFixed(1)] };
    }
    function rings(g) { return g.type === 'Polygon' ? g.coordinates : g.coordinates.flat(); }
    // จุดวางชื่อ = จุดศูนย์ถ่วงของวงที่ใหญ่ที่สุด
    function centroid(g, xy) {
        let best = null, bestA = 0;
        for (const r of rings(g)) {
            const p = r.map(xy).map(([x, y]) => [+x, +y]);
            let a = 0, cx = 0, cy = 0;
            for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
                const f = p[j][0] * p[i][1] - p[i][0] * p[j][1];
                a += f; cx += (p[j][0] + p[i][0]) * f; cy += (p[j][1] + p[i][1]) * f;
            }
            if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = [cx / (3 * a), cy / (3 * a), Math.abs(a) / 2]; }
        }
        return best;   // [x, y, พื้นที่]
    }

    function render(d) {
        const by = Object.fromEntries(d.rows.map(r => [r.code, r]));
        const feats = geo.features;
        const max = Math.max(1, ...feats.map(f => (by[f.properties.code] || {}).persons || 0));
        const { W, H, xy } = project(feats);
        const path = g => rings(g).map(r => 'M' + r.map(xy).map(p => p.join(',')).join('L') + 'Z').join('');
        const tot = d.total.persons;

        const shapes = feats.map(f => {
            const p = f.properties, r = by[p.code] || { persons: 0, visits: 0 };
            const lv = levelOf(r.persons, max);
            const label = `ต.${p.name} อ.${p.amp}: ${fmt(r.persons)} คน ${fmt(r.visits)} ครั้ง (${pct(r.persons, tot)}% ของผู้มารับบริการ)`;
            return `<path class="a-l${lv}${p.core ? ' is-core' : ''}" d="${path(f.geometry)}" data-code="${p.code}" tabindex="0" role="button" aria-label="${esc(label)} คลิกดูรายชื่อ"><title>${esc(label)}</title></path>`;
        }).join('');
        // ชื่อเฉพาะตำบลใน อ.บ้านบึง (ตำบลข้างเคียงชื่อซ้อนกันที่ขอบ ดูใน tooltip)
        const labels = feats.filter(f => f.properties.core).map(f => {
            const c = centroid(f.geometry, xy), r = by[f.properties.code] || { persons: 0 };
            const dark = levelOf(r.persons, max) >= 4 ? ' is-on-dark' : '';
            return c ? `<text class="a-name${dark}" data-n="${r.persons}" x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}">${esc(f.properties.name)}</text>` : '';
        }).join('');
        // ชื่ออำเภอ = จุดศูนย์ถ่วง (ถ่วงพื้นที่) ของตำบลในอำเภอนั้นที่อยู่บนแผนที่ · อ.บ้านบึงสำคัญสุด อำเภอข้างเคียงซ่อนก่อนถ้าทับชื่อตำบล
        const amps = {};
        feats.forEach(f => {
            const c = centroid(f.geometry, xy), a = amps[f.properties.amp] ||= { x: 0, y: 0, w: 0, core: f.properties.core };
            if (c) { a.x += c[0] * c[2]; a.y += c[1] * c[2]; a.w += c[2]; }
        });
        const ampLabels = Object.entries(amps).filter(([, a]) => a.w).map(([name, a]) =>
            `<text class="a-amp${a.core ? ' is-core' : ''}" data-n="${a.core ? 1e9 : -1}" x="${(a.x / a.w).toFixed(1)}" y="${(a.y / a.w).toFixed(1)}">อ.${esc(name)}</text>`).join('');
        $('hx-area-map').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="แผนที่ตำบล อ.บ้านบึง และตำบลข้างเคียง สีเข้ม = ผู้มารับบริการมาก">${shapes}<g aria-hidden="true">${labels}${ampLabels}</g></svg>`;
        fitText();

        // สรุป + 10 ตำบลสูงสุด (รวมนอกแผนที่)
        const outP = tot - d.home.persons;
        $('hx-area-sum').innerHTML =
            `<div title="${fmt(tot)} คน ${fmt(d.total.visits)} ครั้ง"><b>${fmt(tot)}</b><span>คน</span></div>`
            + `<div><b>${pct(d.home.persons, tot)}%</b><span>อยู่ใน อ.บ้านบึง</span></div>`
            + `<div title="นอกอำเภอ ${fmt(outP)} คน"><b>${pct(outP, tot)}%</b><span>นอกอำเภอ</span></div>`;
        const top = d.rows.slice(0, 10), topMax = Math.max(1, ...top.map(r => r.persons));
        $('hx-area-top').innerHTML = top.map((r, i) => {
            const [t, rest] = split(r.name);
            const amp = rest.replace(/\s*จ\.\S+$/, '');   // "อ.บ้านบึง จ.ชลบุรี" → "อ.บ้านบึง"
            // ข้อความน้อยที่สุด: ชื่อตำบล + จำนวนคน · บอกอำเภอเฉพาะตำบลนอก อ.บ้านบึง · ครั้ง/% อยู่ใน tooltip
            const away = r.code.slice(0, 4) !== d.home_amp;
            const info = `ต.${t} ${amp}: ${fmt(r.persons)} คน (${pct(r.persons, tot)}%) ${fmt(r.visits)} ครั้ง`;
            return `<li data-code="${r.code}" tabindex="0" role="button" title="${esc(info)}" aria-label="${esc(info)} คลิกดูรายชื่อ">`
                + `<span class="a-rank">${i + 1}</span><span class="a-nm"><b>${esc(t)}</b>${away ? `<small>${esc(amp)}</small>` : ''}</span>`
                + `<span class="a-num">${fmt(r.persons)}</span>`
                + `<span class="a-bar" aria-hidden="true"><i style="width:${(r.persons * 100 / topMax).toFixed(1)}%"></i></span></li>`;
        }).join('');
        // บรรทัดเดียวสั้น ๆ · เงื่อนไขเต็มอยู่ใน tooltip
        $('hx-area-note').textContent = `${thRange(d.d1, d.d2)} · ตามที่อยู่ปัจจุบัน`;
        $('hx-area-note').title = 'นับเฉพาะผู้ที่ยังมีชีวิต ตามที่อยู่ปัจจุบันในทะเบียนผู้ป่วย'
            + (d.other.persons ? ` · พื้นที่นอกแผนที่ที่มีน้อยกว่า ${d.small_n} คน และที่อยู่ไม่ระบุ รวม ${fmt(d.other.persons)} คน ไม่แสดงรายตำบล` : '');
    }

    // ชื่อตำบลอยู่ในหน่วยของ viewBox (กว้าง 600) จึงย่อ/ขยายตามแผนที่ — ปรับให้บนจอได้ 13px (จอแคบ 12px)
    // แล้วซ่อนชื่อที่ทับกัน (เก็บตำบลที่ผู้ป่วยมากไว้ก่อน) — ชื่อครบอยู่ในรายการ 10 อันดับและ tooltip
    function fitText() {
        const svg = $('hx-area-map')?.querySelector('svg');   // guest: การ์ดถูกแทนด้วยข้อความ login
        if (!svg || !svg.clientWidth) return;
        svg.style.fontSize = ((svg.clientWidth < 480 ? 12 : 13) * 600 / svg.clientWidth).toFixed(1) + 'px';
        const kept = [];
        [...svg.querySelectorAll('.a-name, .a-amp')].sort((a, b) => b.dataset.n - a.dataset.n).forEach(t => {
            t.style.display = '';
            const r = t.getBBox();
            const hit = kept.some(k => r.x < k.x + k.width && k.x < r.x + r.width && r.y < k.y + k.height && k.y < r.y + r.height);
            if (hit) t.style.display = 'none'; else kept.push(r);
        });
    }
    new ResizeObserver(fitText).observe($('hx-area-map'));

    function thRange(a, b) {
        const f = (s, y) => new Date(s + 'T00:00:00').toLocaleDateString('th-TH', y ? { day: 'numeric', month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
        return `${f(a, a.slice(0, 4) !== b.slice(0, 4))} – ${f(b, true)}`;
    }

    // ชี้/โฟกัสตำบลบนแผนที่ ↔ แถวในรายการ
    function mark(code) {
        root.querySelectorAll('[data-code].is-hl').forEach(e => e.classList.remove('is-hl'));
        if (code) root.querySelectorAll(`[data-code="${code}"]`).forEach(e => e.classList.add('is-hl'));
        renderAge(code);
    }

    // กลุ่มอายุ: ทุกพื้นที่ (ค่าเริ่มต้น) หรือตำบลที่ชี้อยู่ · ช่วงอายุเดียวกับการ์ดกลุ่มอายุหน้า OPD
    const AGE_GROUPS = ['เด็กเล็ก 0–5 ปี', 'เด็ก 6–14 ปี', 'วัยทำงาน 15–59 ปี', 'ผู้สูงอายุ 60 ปีขึ้นไป', 'ไม่ระบุอายุ'];
    let ageShown;
    function renderAge(code) {
        if (!last) return;
        const r = code && last.rows.find(x => x.code === code);
        const key = r ? code : '';
        if (key === ageShown) return;
        ageShown = key;
        const src = r || last.total, n = src.persons;
        $('hx-area-age-h').innerHTML = `กลุ่มอายุ <small>${r ? 'ต.' + esc(split(r.name)[0]) : 'ทุกพื้นที่'} · ${fmt(n)} คน</small>`;
        $('hx-area-age').innerHTML = src.ages.map((v, i) => i === 4 && !v ? '' :
            `<div class="age-row" title="${AGE_GROUPS[i]}: ${fmt(v)} คน (${pct(v, n)}%)"><span class="age-lbl">${AGE_GROUPS[i]}</span>`
            + `<span class="age-bar" aria-hidden="true"><i style="width:${n ? (v * 100 / n).toFixed(1) : 0}%"></i></span>`
            + `<span class="age-val">${pct(v, n)}%<span class="sr-only"> ${fmt(v)} คน</span></span></div>`).join('');
    }
    root.addEventListener('pointerover', e => mark(e.target.closest('[data-code]')?.dataset.code));
    root.addEventListener('pointerleave', () => mark(null));
    root.addEventListener('focusin', e => mark(e.target.closest('[data-code]')?.dataset.code));

    // คลิก/Enter ที่ตำบล (แผนที่หรือรายการ 10 อันดับ) → รายชื่อผู้มารับบริการ หน้าละ 50 คน (api/home_area_list.php ต้อง login)
    const PERIOD_NAMES = { '30d': '30 วันล่าสุด', month: 'เดือนนี้', fy: 'ปีงบประมาณนี้' };
    const fmtD = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '';
    function openList(code) {
        const r = last && last.rows.find(x => x.code === code);
        if (!r || !window.bbhDrill) return;
        const [t, rest] = split(r.name);
        bbhDrill.open({
            title: `ผู้มารับบริการ ต.${t}`,
            sub: `${rest} · ${PERIOD_NAMES[last.period]} ${thRange(last.d1, last.d2)} · ตามที่อยู่ปัจจุบันในทะเบียน`,
            url: `api/home_area_list.php?tmb=${encodeURIComponent(code)}&p=${encodeURIComponent(last.period)}`,
            pageSize: 50,
            placeholder: 'ค้นหา HN / ชื่อ / หมู่ / สิทธิ',
            cols: [['hn', 'HN', { nowrap: true }], ['name', 'ชื่อ-สกุล', { nowrap: true }], ['sex', 'เพศ', { nowrap: true }],
                ['age', 'อายุ (ปี)', { nowrap: true }], ['moo', 'หมู่ที่', { nowrap: true, sort: x => Number(x.moo) || null }],
                ['visits', 'จำนวนครั้ง', { nowrap: true }], ['pttype', 'สิทธิการรักษา (ครั้งล่าสุด)', { short: true, max: '14em' }],
                ['first_visit', 'มาครั้งแรกในช่วง', { nowrap: true, display: fmtD }], ['last_visit', 'มาล่าสุด', { nowrap: true, display: fmtD }]],
            filters: [['moo', 'หมู่ที่'], ['sex', 'เพศ'], ['pttype', 'สิทธิการรักษา']],
            searchKeys: ['hn', 'name', 'moo', 'pttype'],
            unit: 'คน',
            file: `area_${code}_${last.d1}_${last.d2}.csv`,
            summary: rows => `${fmt(rows.length)} คน · ${fmt(rows.reduce((s, x) => s + x.visits, 0))} ครั้ง`
        });
    }
    root.addEventListener('click', e => { const c = e.target.closest('[data-code]'); if (c) openList(c.dataset.code); });
    root.addEventListener('keydown', e => {
        const c = e.target.closest('[data-code]');
        if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openList(c.dataset.code); }
    });

    async function load() {
        const my = ++req, box = $('hx-area-body');
        try {
            if (!geo) geo = await (await fetch(root.dataset.geo)).json();
            const res = await fetch('api/home_area.php?p=' + period);
            if (my !== req) return;
            if (res.status === 401) {
                box.innerHTML = '<p class="fin-msg"><i class="fa-solid fa-lock" aria-hidden="true"></i> เข้าสู่ระบบ Provider ID เพื่อดูผู้มารับบริการตามพื้นที่</p>';
                return;
            }
            const d = await res.json();
            if (my !== req) return;
            if (!res.ok || d.error) throw new Error(d.error || res.status);
            $('hx-area-tools').hidden = false;
            render(d);
            last = d;
            (window.BBH_HOME ||= {}).area = d;   // ตัวอย่างการคำนวณในปุ่ม (i) — home_info.js
            ageShown = undefined;
            renderAge(null);
            shown = true;
        } catch (e) {
            console.error('home_area:', e);
            if (my === req && !shown) $('hx-area-map').innerHTML = '<p class="fin-msg">โหลดข้อมูลพื้นที่ไม่สำเร็จ</p>';
        }
    }
    $('hx-area-tools').addEventListener('click', e => {
        const b = e.target.closest('button[data-p]');
        if (!b || b.dataset.p === period) return;
        period = b.dataset.p;
        $('hx-area-tools').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
        load();
    });
    load();
})();
