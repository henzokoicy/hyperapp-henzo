import re, glob, os, sys
ROOT = '/home/user/hyperapp-henzo'
fonds = re.compile(r'(?<![\w-])background(?:-color)?\s*:\s*(?:linear-gradient\([^;{}]*?)?(?:var\(--(?:accent|accent-2|light|pri-bg|lime|green)\b[^)]*\)|#(?:b6f23a|b6d86a|a8e63a|bef264|b5f23a|9bd23a|8a9a5b|5f6e3a|7cc94a|84cc16|a3e635)\b)', re.I)
blanc = re.compile(r'(?<![\w-])color\s*:\s*(?:#fff\b|#ffffff\b|white\b|#f[0-9a-f]{5}\b)', re.I)
ok_var = re.compile(r'(?<![\w-])color\s*:\s*var\(--(?:on-accent|pri-fg)', re.I)
res = []
for f in sorted(glob.glob(ROOT + '/*.html') + glob.glob(ROOT + '/*.js') + glob.glob(ROOT + '/*.css')):
    if f.endswith('.min.js') or 'tesseract' in f: continue
    s = open(f, encoding='utf-8', errors='ignore').read()
    for m in re.finditer(r'\{([^{}]{8,900})\}', s):
        b = m.group(1)
        if fonds.search(b) and blanc.search(b) and not ok_var.search(b):
            ln = s.count('\n', 0, m.start()) + 1
            # nom de la regle : ce qui precede l'accolade
            pre = s[max(0, m.start() - 70):m.start()].replace('\n', ' ')
            res.append((os.path.basename(f), ln, pre.strip()[-60:], b.strip()[:130].replace('\n', ' ')))
for r in res: print('%s:%d | %s { %s }' % r)
print('\nTOTAL', len(res))
