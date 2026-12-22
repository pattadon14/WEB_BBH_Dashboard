/* หน้าต่างรายชื่อผู้ป่วยใน — ที่เดียว ใช้ทั้งหน้า IPD (ipd_detail.js) และหน้าแรก (home_drill.js) หน้าตาและข้อมูลจึงเหมือนกันเสมอ
 *   ipdList.open({ type, key?, label?, d1?, d2?, right? })  type = ชนิดของ api/ipd_visit_list.php (ต้อง login)
 *   right = uc | mo | ot กรองกลุ่มสิทธิของการ์ดเตียงหน้าแรก (right_grp = api/bed_summary.php) */
window.ipdList = (function () {
    'use strict';

    const esc = bbhDrill.esc;
    const fmtN = n => Number(n || 0).toLocaleString('th-TH');
    const thaiDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const shortDate = iso => { const [y, m, d] = String(iso || '').split('-').map(Number); return y ? `${d}/${m}/${String(y + 543).slice(2)}` : ''; };

    const LIST_TITLES = {
        current: 'ผู้ป่วยในตอนนี้', ward_current: 'ผู้ป่วยในตอนนี้', admit: 'รับใหม่', dch: 'จำหน่าย', death: 'เสียชีวิต',
        dchtype: 'จำหน่าย', readmit: 'Readmission ภายใน 1 เดือน (โรคเดิม)', pdx: 'การวินิจฉัยหลัก'
    };

    function open({ type, key, label, d1, d2, right }) {
        const now = type === 'current' || type === 'ward_current';
        const wardUrl = type === 'ward_current' ? bbhDrill.root + 'pages/ipd_ward_detail.php?ward=' + encodeURIComponent(key) : null;
        const qs = new URLSearchParams({ type });
        if (key) qs.set('key', key);
        if (!now) { qs.set('d1', d1); qs.set('d2', d2); }

        const date = { nowrap: true, display: shortDate };
        const cols = [
            ['an', 'AN', { nowrap: true }], ['hn', 'HN', { nowrap: true }], ['name', 'ชื่อ-สกุล', { nowrap: true }],
            ['age', 'อายุ'], ['sex', 'เพศ'], ['ward', 'หอผู้ป่วย', { max: '10em' }],
            ['regdate', 'วันที่ Admit', date],
            ...(now ? [] : [['dchdate', 'วันที่จำหน่าย', date]]),
            ...(type === 'readmit' ? [['prev_dch', 'จำหน่ายครั้งก่อน', date]] : []),
            ['los', now ? 'นอนมาแล้ว (วัน)' : 'วันนอน'],
            ['pdx', 'การวินิจฉัยหลัก', { max: '16em' }],
            ...(now ? [] : [['dchtype', 'สถานะจำหน่าย']]),
            ['pttype', 'สิทธิ์', { short: true, max: '12em' }]
        ];
        const head = type === 'dchtype' || type === 'pdx' ? `${LIST_TITLES[type]}: ${label}` : LIST_TITLES[type] + (label ? `: ${label}` : '');

        bbhDrill.open({
            title: head,
            tone: 'ipd',
            sub: wardUrl ? 'ผู้ป่วยที่ยังไม่จำหน่าย ณ ตอนนี้ · คลิกแถวเปิดหน้าหอผู้ป่วย'
                : now ? 'ผู้ป่วยที่ยังไม่จำหน่าย ณ ตอนนี้ (ไม่นับ LR, Observe ER, Home Ward)' : `${thaiDate(d1)} – ${thaiDate(d2)}`,
            url: bbhDrill.root + 'api/ipd_visit_list.php?' + qs,
            placeholder: 'ค้นหา AN / HN / ชื่อ / หอผู้ป่วย / โรค',
            cols,
            exportCols: cols.map(c => (c[0] === 'pdx' ? ['pdx_text', 'การวินิจฉัยหลัก'] : c)),
            filters: [['ward', 'หอผู้ป่วย'], ...(now ? [] : [['dchtype', 'สถานะจำหน่าย']]), ['pttype', 'สิทธิ์']],
            mapRows: data => data.rows.filter(r => !right || r.right_grp === right).map(r => ({ ...r, pdx_text: r.pdx ? `${r.pdx} ${r.diag_th || r.diag_en || ''}`.trim() : '' })),
            cell: (r, k) => (k === 'pdx' && r.pdx ? `<b>${esc(r.pdx)}</b> ${esc(r.diag_th || r.diag_en || '')}` : undefined),
            searchKeys: ['an', 'hn', 'name', 'ward', 'pdx_text', 'pttype'],
            rowLink: wardUrl ? () => wardUrl : null,
            unit: 'ราย',
            file: `IPD_${type}${key || right ? '_' + (key || right) : ''}${now ? '' : '_' + d1 + '_' + d2}.csv`,
            summary: rows => `${fmtN(rows.length)} ราย (${fmtN(new Set(rows.map(r => r.hn)).size)} คน)`
        });
    }

    return { open };
})();
