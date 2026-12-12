"""ตัดขอบเขตตำบล อ.บ้านบึง (2002) + ตำบลที่ติดกัน จาก KML ของ prasertcbs/thailand_gis แล้วลดจุดเป็น GeoJSON เล็ก
ต้นทาง: https://github.com/prasertcbs/thailand_gis  tambon/kml/Chon Buri.kml (แปลงจาก HDX cod-ab-tha, RTSD 2564)
usage: py -3 -I geo_cut_banbueng.py "<Chon Buri.kml>" <assets/geo/banbueng_tambon.geojson>"""
import json, sys, math
import xml.etree.ElementTree as ET

src, out = sys.argv[1], sys.argv[2]
NS = {'k': 'http://www.opengis.net/kml/2.2'}
AMP = '2002'

feats = []
for pm in ET.parse(src).getroot().iterfind('.//k:Placemark', NS):
    d = {s.get('name'): (s.text or '') for s in pm.iterfind('.//k:SimpleData', NS)}
    polys = []
    for pg in pm.iterfind('.//k:Polygon', NS):
        rings = []
        for tag in ('k:outerBoundaryIs', 'k:innerBoundaryIs'):
            for lr in pg.iterfind(f'{tag}/k:LinearRing/k:coordinates', NS):
                rings.append([[float(v) for v in c.split(',')[:2]] for c in lr.text.split()])
        polys.append(rings)
    feats.append({'code': d['ADM3_PCODE'][2:], 'name': d['ADM3_TH'], 'amp': d['ADM2_TH'], 'polys': polys})

def pts(f):
    return (p for poly in f['polys'] for r in poly for p in r)

# ตำบลข้างเคียง = มีจุดยอดร่วมกับตำบลใน อ.บ้านบึง (ปัดทศนิยม 4 ตำแหน่ง ~10 ม.)
key = lambda p: (round(p[0], 4), round(p[1], 4))
core = [f for f in feats if f['code'][:4] == AMP]
corepts = {key(p) for f in core for p in pts(f)}
nb = [f for f in feats if f['code'][:4] != AMP and any(key(p) in corepts for p in pts(f))]
print('core', len(core), 'neighbours', len(nb), [f['name'] for f in nb])

def rdp(p, eps):
    if len(p) < 3:
        return p
    (x1, y1), (x2, y2) = p[0], p[-1]
    dx, dy = x2 - x1, y2 - y1
    n = math.hypot(dx, dy) or 1e-12
    dmax, idx = 0, 0
    for i in range(1, len(p) - 1):
        dd = abs(dy * p[i][0] - dx * p[i][1] + x2 * y1 - y2 * x1) / n
        if dd > dmax:
            dmax, idx = dd, i
    if dmax > eps:
        return rdp(p[:idx + 1], eps)[:-1] + rdp(p[idx:], eps)
    return [p[0], p[-1]]

EPS = 0.00008   # ~9 ม. ละเอียดพอที่ขนาดแผนที่ระดับอำเภอ ไฟล์ยังเล็ก

def simp_ring(r):
    r = [[round(x, 5), round(y, 5)] for x, y in r]
    # วงปิด (จุดแรก = จุดสุดท้าย) เส้นฐานยาว 0 ทำให้ RDP ไม่ลดจุด → แบ่งครึ่งที่จุดไกลสุดจากจุดแรกก่อน
    m = max(range(len(r)), key=lambda i: (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2)
    s = rdp(r[:m + 1], EPS)[:-1] + rdp(r[m:], EPS)
    return s if len(s) >= 4 else r

outf = []
for f, inamp in [(f, True) for f in core] + [(f, False) for f in nb]:
    polys = [[simp_ring(r) for r in poly] for poly in f['polys']]
    geom = {'type': 'Polygon', 'coordinates': polys[0]} if len(polys) == 1 else {'type': 'MultiPolygon', 'coordinates': polys}
    outf.append({'type': 'Feature', 'properties': {'code': f['code'], 'name': f['name'], 'amp': f['amp'], 'core': inamp}, 'geometry': geom})
res = {'type': 'FeatureCollection',
       'attribution': 'ขอบเขตตำบล: github.com/prasertcbs/thailand_gis (ข้อมูลต้นทาง HDX cod-ab-tha)',
       'features': outf}
s = json.dumps(res, ensure_ascii=False, separators=(',', ':'))
open(out, 'w', encoding='utf-8', newline='').write(s)
print('wrote', out, len(s.encode('utf-8')), 'bytes', len(outf), 'features', sum(len(r) for f in outf for r in (f['geometry']['coordinates'] if f['geometry']['type'] == 'Polygon' else [r for p in f['geometry']['coordinates'] for r in p])), 'pts')
