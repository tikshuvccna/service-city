"""Regenerate the tables in art/ASSETS.md from art/_raw/manifest/*.json:  python art/blender/assets_md.py"""
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.abspath(os.path.join(HERE, '..'))
MAN = os.path.join(ART, '_raw', 'manifest')
OUT = os.path.join(ART, 'ASSETS.md')
HEAD = os.path.join(HERE, 'assets_head.md')

groups = {}
for p in sorted(glob.glob(os.path.join(MAN, '*.json'))):
    d = json.load(open(p, encoding='utf8'))
    d['id'] = os.path.splitext(os.path.basename(p))[0]
    groups.setdefault(d.get('group', 'misc'), []).append(d)

order = [('crew', 'Crew couriers (budget 3000 tris)'), ('rulers', 'Rulers (budget 6000 tris)'),
         ('items', 'Items (budget 600 tris)'), ('stations', 'Stations (budget 3500 tris)'),
         ('env', 'Environment (budget 6000 tris)')]
lines = [open(HEAD, encoding='utf8').read().rstrip(), '']
total = 0
for g, title in order:
    rows = groups.get(g, [])
    lines.append('## ' + title)
    lines.append('')
    lines.append('| id | size x / y(up) / z (m) | tris | KB | recolour | nodes | materials | notes |')
    lines.append('|---|---|---|---|---|---|---|---|')
    for d in rows:
        total += d.get('bytes', 0)
        mats = d.get('mats', [])
        rec = ' + '.join(m for m in ('Paint', 'Paint2') if m in mats) or 'none'
        others = ', '.join(m for m in mats if m not in ('Paint', 'Paint2'))
        nodes = d.get('nodes', [])
        nodes_s = 'skeleton' if set(['Body', 'Head', 'ArmL', 'ArmR', 'LegL', 'LegR']) <= set(nodes) else ', '.join(nodes)
        note = d.get('he') or ''
        if d.get('note'):
            note = (note + ' | ' if note else '') + d['note']
        sz = ' x '.join('%.2f' % v for v in d['size'])
        lines.append('| `%s` | %s | %d | %d | %s | %s | %s | %s |' % (d['id'], sz, d['tris'], d.get('bytes', 0) // 1024, rec,
                                                                     nodes_s, others, note))
    lines.append('')
lines.append('Total GLB size: %.2f MB (%d files).' % (total / 1e6, sum(len(v) for v in groups.values())))
lines.append('')
open(OUT, 'w', encoding='utf8').write('\n'.join(lines))
print('wrote', OUT, total / 1e6, 'MB')
