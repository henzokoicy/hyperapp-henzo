import re, glob, os, sys
ROOT = '/home/user/hyperapp-henzo'
fond_accent = re.compile(r'(?<![\w-])background(?:-color)?\s*:\s*(?:var\(--accent\b[^)]*\)|var\(--accent-2\b[^)]*\)|#(?:b6f23a|b6d86a|a8e63a|bef264))\s*(?:!important)?\s*(?:;|$)', re.I)
a_couleur = re.compile(r'(?<![\w-])color\s*:', re.I)
res = []
for f in sorted(glob.glob(ROOT + '/*.html') + glob.glob(ROOT + '/*.js') + glob.glob(ROOT + '/*.css')):
    if f.endswith('.min.js') or any(x in f for x in ('tesseract', 'mammoth', 'fflate', 'mp4-muxer', 'gifenc', 'qrcode')): continue
    s = open(f, encoding='utf-8', errors='ignore').read()
    for m in re.finditer(r'([^{}]{1,160})\{([^{}]{6,700})\}', s):
        sel, b = m.group(1).strip().split('\n')[-1].strip(), m.group(2)
        if fond_accent.search(b) and not a_couleur.search(b) and 'height:' in b.replace(' ', '') or (fond_accent.search(b) and not a_couleur.search(b)):
            # on ignore les barres de progression / pastilles sans texte (pas de texte dedans)
            if re.search(r'(bar|fill|dot|track|progress|bullet|line|thumb|knob|swatch|sw\b|::|:before|:after|marker|ring|halo|indicator)', sel, re.I) and not re.search(r'(btn|button|tab|pill|chip|tag|badge)', sel, re.I): continue
            ln = s.count('\n', 0, m.start(2)) + 1
            res.append((os.path.basename(f), ln, sel[-70:], b.strip()[:110].replace('\n', ' ')))
seen = set()
for r in res:
    k = (r[0], r[2])
    if k in seen: continue
    seen.add(k); print('%s:%d | %s { %s }' % r)
print('\nTOTAL', len(seen))
