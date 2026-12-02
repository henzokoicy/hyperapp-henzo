import re, glob, os
ROOT = '/home/user/hyperapp-henzo'
fonds = re.compile(r'background(?:-color)?\s*:\s*(?:linear-gradient\([^;"\']*?)?(?:var\(--(?:accent|accent-2|light|pri-bg|green)\b[^)]*\)|#(?:b6f23a|b6d86a|a8e63a|bef264|b5f23a|9bd23a|8a9a5b|7cc94a|84cc16|a3e635|6fe0c7|34c759|2ecc71)\b)', re.I)
blanc = re.compile(r'(?<![\w-])color\s*:\s*(?:#fff\b|#ffffff\b|white\b)', re.I)
ok_var = re.compile(r'(?<![\w-])color\s*:\s*var\(--(?:on-accent|pri-fg|on-green)', re.I)
n = 0
for f in sorted(glob.glob(ROOT + '/*.html') + glob.glob(ROOT + '/*.js')):
    if f.endswith('.min.js') or 'tesseract' in f or 'mammoth' in f or 'fflate' in f: continue
    s = open(f, encoding='utf-8', errors='ignore').read()
    for m in re.finditer(r'style\s*=\s*(\\?["\'])(.{8,500}?)\1', s):
        b = m.group(2)
        if fonds.search(b) and blanc.search(b) and not ok_var.search(b):
            ln = s.count('\n', 0, m.start()) + 1; n += 1
            print('%s:%d | style="%s"' % (os.path.basename(f), ln, b[:170].replace('\n', ' ')))
    for m in re.finditer(r'\.style\.cssText\s*=\s*([`\'"])(.{8,400}?)\1', s):
        b = m.group(2)
        if fonds.search(b) and blanc.search(b) and not ok_var.search(b):
            ln = s.count('\n', 0, m.start()) + 1; n += 1
            print('%s:%d | cssText="%s"' % (os.path.basename(f), ln, b[:170].replace('\n', ' ')))
print('TOTAL inline', n)
