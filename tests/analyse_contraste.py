import sys, json, re
from collections import Counter
from PIL import Image

def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
def lum(rgb): return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
def ratio(a, b):
    la, lb = lum(a), lum(b)
    if la < lb: la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)

data = json.load(open(sys.argv[1]))
mauvais = []
for c in data:
    m = re.findall(r'[\d.]+', c['color'])
    if len(m) < 3: continue
    k = 255.0 if c['color'].startswith('color(') else 1.0
    txt = tuple(int(float(x) * k) for x in m[:3]); a = float(m[3]) if len(m) > 3 else 1.0
    fonds = c.get('fonds') or []
    if fonds:
        # fond declare : on prend la PIRE couleur (un degrade doit rester lisible a ses deux bouts)
        pire = None
        for f in fonds:
            if any(v is None for v in f[:3]): continue
            bgc = tuple(int(round(x)) for x in f[:3])
            tcol = tuple(round(txt[i] * a + bgc[i] * (1 - a)) for i in range(3))
            rr = ratio(tcol, bgc)
            if pire is None or rr < pire[0]: pire = (rr, tcol, bgc)
        if pire is None: continue
        r, t, bg = pire
        seuil = 3.0 if (c['size'] >= 18 or (c['bold'] and c['size'] >= 14)) else 4.5
        if r < seuil: mauvais.append((r, c, t, bg))
        continue
    try: im = Image.open(c['f']).convert('RGB')
    except Exception: continue
    w, h = im.size
    if w * h < 60: continue
    px = list(im.get_flattened_data()) if hasattr(im, 'get_flattened_data') else list(im.getdata())
    # fond = couleur la plus frequente (quantifiee) ; le texte est minoritaire
    q = Counter((p[0] // 12, p[1] // 12, p[2] // 12) for p in px)
    (qr, qg, qb), _ = q.most_common(1)[0]
    cand = [p for p in px if (p[0] // 12, p[1] // 12, p[2] // 12) == (qr, qg, qb)]
    bg = tuple(sum(p[i] for p in cand) // len(cand) for i in range(3))
    # texte avec transparence : on le melange avec le fond
    t = tuple(round(txt[i] * a + bg[i] * (1 - a)) for i in range(3))
    r = ratio(t, bg)
    seuil = 3.0 if (c['size'] >= 18 or (c['bold'] and c['size'] >= 14)) else 4.5
    if r < seuil:
        mauvais.append((r, c, t, bg))
mauvais.sort(key=lambda x: x[0])
print('elements mesures : %d | illisibles (contraste insuffisant) : %d' % (len(data), len(mauvais)))
for r, c, t, bg in mauvais[:25]:
    print('  %.1f:1  <%s class="%s"> "%s"  texte rgb%s sur fond rgb%s' % (r, c['tag'].lower(), c['cls'], c['txt'], t, bg))
