"""Builds www/data from the upstream sources. Usage: build_data.py <sources-dir> <www-dir> <quran-meta.json>"""
import json, re, sys, hashlib
src, www, metaf = sys.argv[1:4]
def load(p, enc='utf-8'): return json.load(open(p, encoding=enc))
def dump(n, o): json.dump(o, open(f'{www}/data/{n}', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
MARKS = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D0-\u08FF\u0640]')
ALLAH = re.compile('^(ءا|ا)?[وف]?(ا|با|تا|ل|ابا|ها)?لله(م)?$')
def bare(w): return MARKS.sub('', w).replace('ٱ', 'ا').replace('أ', 'ا').replace('آ', 'ا').strip()

k = load(f'{src}/quran-data-kfgqpc/hafs/data/hafsData_v18.json', 'utf-8-sig')
meta = load(metaf)
ayahs = [[a['sora'], a['aya_no'], a['page'], a['jozz'], a['aya_text'].replace('\xa0', ' '), a['aya_text_emlaey']] for a in k]
assert len(ayahs) == 6236
pages, matched = [], set()
for p in range(1, 605):
    lines = []
    for l in load(f'{src}/mushaf-layout/mushaf/QPC2/page-{p:03d}.json')['lines']:
        if l['type'] == 'surah-header': lines.append(['h', int(l['surah'])])
        elif l['type'] == 'basmala': lines.append(['b', l['qpcV2']])
        else:
            words = []
            for w in l['words']:
                s, a, _ = map(int, w['location'].split(':'))
                text, glyph, mark = w['word'], w['qpcV2'], ''
                if re.search('[٠-٩]$', text):
                    if ' ' in glyph: glyph, mark = glyph.rsplit(' ', 1)
                    else: glyph, mark = '', glyph
                first = bare(text.split(' ')[0])
                red = 1 if ALLAH.match(first) else 0
                if red: matched.add(first)
                words.append([s, a, glyph, mark, red])
            lines.append(['t', words])
    pages.append(lines)

def ayah_index(s, a): return next(i for i, x in enumerate(ayahs) if x[0] == s and x[1] == a)
tafsir = [None] * 6236
index = {(x[0], x[1]): i for i, x in enumerate(ayahs)}
for s in range(1, 115):
    j = load(f'{src}/tafsir_api/tafsir/ar-tafsir-muyassar/{s}.json')
    for x in (j if isinstance(j, list) else j['ayahs']):
        if (s, x['ayah']) in index: tafsir[index[(s, x['ayah'])]] = x['text'].strip()
assert all(tafsir)
dump('pages.json', pages); dump('ayahs.json', ayahs); dump('tafsir.json', tafsir); dump('meta.json', meta)
h = {n: hashlib.sha256(open(f'{www}/data/{n}', 'rb').read()).hexdigest() for n in ['pages.json', 'ayahs.json', 'tafsir.json', 'meta.json']}
open(f'{www}/../tools/data.sha256', 'w').write(''.join(f'{v}  www/data/{n}\n' for n, v in h.items()))
print(sorted(matched))
