"""Cut Ban Bueng (amp 2002) tambons + bordering tambons from subdistricts.geojson, simplify, write small GeoJSON.
usage: py -3 -I cut_geo.py <in.geojson> <out.geojson>"""
import json, sys, math

src, out = sys.argv[1], sys.argv[2]
fc = json.load(open(src, encoding='utf-8'))
feats = fc['features']
print('features', len(feats), 'props', list(feats[0]['properties'].keys()))

def rings(g):
    if g['type'] == 'Polygon':
        return g['coordinates']
    return [r for p in g['coordinates'] for r in p]

AMP = '2002'
core = [f for f in feats if f['properties'].get('amp_code') == AMP]
print('core', len(core), [f['properties']['tam_th'] for f in core])

# Neighbours = tambons sharing a (rounded) vertex with the core
key = lambda pt: (round(pt[0], 4), round(pt[1], 4))
corepts = {key(p) for f in core for r in rings(f['geometry']) for p in r}
coreids = {f['properties']['tam_code'] for f in core}
nb = [f for f in feats if f['properties']['tam_code'] not in coreids
      and any(key(p) in corepts for r in rings(f['geometry']) for p in r)]
print('neighbours', len(nb), [(f['properties']['tam_code'], f['properties']['tam_th']) for f in nb])

def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    n = math.hypot(dx, dy) or 1e-12
    dmax, idx = 0, 0
    for i in range(1, len(pts) - 1):
        x0, y0 = pts[i]
        d = abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / n
        if d > dmax:
            dmax, idx = d, i
    if dmax > eps:
        return rdp(pts[:idx + 1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]

def simp_ring(r, eps=0.0004):   # ~40 m: shared borders stay aligned closely enough at amphoe zoom
    s = rdp([[round(x, 5), round(y, 5)] for x, y in r], eps)
    if s[0] != s[-1]:
        s.append(s[0])
    return s if len(s) >= 4 else [[round(x, 5), round(y, 5)] for x, y in r]

def simp(g):
    if g['type'] == 'Polygon':
        return {'type': 'Polygon', 'coordinates': [simp_ring(r) for r in g['coordinates']]}
    return {'type': 'MultiPolygon', 'coordinates': [[simp_ring(r) for r in p] for p in g['coordinates']]}

outf = []
for f, inamp in [(f, True) for f in core] + [(f, False) for f in nb]:
    p = f['properties']
    outf.append({'type': 'Feature',
                 'properties': {'code': p['tam_code'], 'name': p['tam_th'], 'amp': p['amp_th'], 'core': inamp},
                 'geometry': simp(f['geometry'])})
res = {'type': 'FeatureCollection',
       'attribution': 'ขอบเขตตำบล: OpenGISData-Thailand (chingchai) CC BY 4.0 จาก thailand-geography-json (MIT)',
       'features': outf}
s = json.dumps(res, ensure_ascii=False, separators=(',', ':'))
open(out, 'w', encoding='utf-8', newline='').write(s)
print('wrote', out, len(s.encode('utf-8')), 'bytes', len(outf), 'features')
