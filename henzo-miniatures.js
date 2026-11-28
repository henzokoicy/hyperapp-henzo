// Miniatures de Henzo Cloud : fabrique une petite image (JPEG, 240 px) pour chaque fichier.
// - photo : l'image réduite
// - vidéo : une image prise à 1,5 seconde
// - PDF : la 1re page (avec pdf.js, chargé seulement si besoin)
// - musique MP3 : la pochette (si elle est dans le fichier)
// - RAW (CR2, CR3, NEF, ARW, DNG...), PSD, InDesign : l'aperçu JPEG que le fichier contient déjà
// - texte, code, XMP, presets texte : les premières lignes ; Word (.docx) : le début du texte ; Excel (.xlsx) : le tableau
// - polices : un échantillon « Aa » ; ZIP : la liste de son contenu ; Illustrator (.ai) : la 1re page (PDF intégré)
// Le même fichier sert au site Henzo Cloud et à la Super App (henzo-miniatures.js).
(function (root) {
  const MAX = 240;
  const QUALITY = 0.72;

  const ext = (name) => String(name || '').split('.').pop().toLowerCase();
  function kind(name, mime) {
    const m = String(mime || '');
    const e = ext(name);
    if (m.startsWith('image/') || /^(jpe?g|png|gif|webp|bmp|avif|heic|heif|tiff?|svg)$/.test(e)) return 'image';
    if (m.startsWith('video/') || /^(mp4|mov|m4v|webm|mkv|avi|3gp)$/.test(e)) return 'video';
    if (m === 'application/pdf' || e === 'pdf') return 'pdf';
    if (m.startsWith('audio/') || /^(mp3|m4a|wav|flac|aac|ogg|opus)$/.test(e)) return 'audio';
    if (/^(zip|rar|7z)$/.test(e)) return 'archive';
    if (/^(docx?|odt|rtf|txt|pages)$/.test(e)) return 'doc';
    if (/^(xlsx?|ods|csv|numbers)$/.test(e)) return 'sheet';
    return 'file';
  }

  function fit(w, h) {
    const s = Math.min(1, MAX / Math.max(w || 1, h || 1));
    return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
  }
  function draw(src, w, h) {
    const [cw, ch] = fit(w, h);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(src, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', QUALITY);
  }
  const isBlob = (x) => typeof Blob !== 'undefined' && x instanceof Blob;

  async function fromImage(src) {
    if (isBlob(src) && 'createImageBitmap' in root) {
      try {
        const bmp = await createImageBitmap(src);
        const d = draw(bmp, bmp.width, bmp.height);
        if (bmp.close) bmp.close();
        return d;
      } catch (e) { /* on essaie autrement */ }
    }
    const url = isBlob(src) ? URL.createObjectURL(src) : src;
    try {
      const img = await new Promise((ok, ko) => {
        const i = new Image();
        if (!isBlob(src)) i.crossOrigin = 'anonymous';
        i.onload = () => ok(i);
        i.onerror = ko;
        i.src = url;
      });
      return draw(img, img.naturalWidth, img.naturalHeight);
    } finally {
      if (isBlob(src)) URL.revokeObjectURL(url);
    }
  }

  function fromVideo(src) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'metadata';
      if (!isBlob(src)) v.crossOrigin = 'anonymous';
      const url = isBlob(src) ? URL.createObjectURL(src) : src;
      let done = false;
      const end = (d) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        v.removeAttribute('src'); v.load();
        if (isBlob(src)) URL.revokeObjectURL(url);
        resolve(d);
      };
      const timer = setTimeout(() => end(null), 25000);
      v.onloadedmetadata = () => {
        const d = isFinite(v.duration) ? v.duration : 0;
        v.currentTime = d ? Math.min(1.5, d * 0.1) : 0.1;
      };
      v.onseeked = () => {
        try { end(v.videoWidth ? draw(v, v.videoWidth, v.videoHeight) : null); } catch (e) { end(null); }
      };
      v.onerror = () => end(null);
      v.src = url;
    });
  }

  let pdfjsLoading = null;
  function pdfjs() {
    if (root.pdfjsLib) return Promise.resolve(root.pdfjsLib);
    if (!pdfjsLoading) {
      pdfjsLoading = new Promise((ok, ko) => {
        const s = document.createElement('script');
        s.src = api.pdfjsUrl;
        s.onload = () => {
          const L = root.pdfjsLib;
          if (!L) return ko(new Error('pdf.js absent'));
          L.GlobalWorkerOptions.workerSrc = api.pdfWorkerUrl;
          ok(L);
        };
        s.onerror = () => { pdfjsLoading = null; ko(new Error('pdf.js introuvable')); };
        document.head.appendChild(s);
      });
    }
    return pdfjsLoading;
  }
  async function fromPdf(src) {
    const L = await pdfjs();
    const doc = await L.getDocument(isBlob(src) ? { data: new Uint8Array(await src.arrayBuffer()) } : { url: src }).promise;
    try {
      const page = await doc.getPage(1);
      const v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: MAX / Math.max(v1.width, v1.height) });
      const c = document.createElement('canvas');
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      return c.toDataURL('image/jpeg', QUALITY);
    } finally {
      doc.destroy();
    }
  }

  // Pochette d'un MP3 (étiquette ID3v2, image "APIC") : on ne lit que le début du fichier.
  const syncsafe = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  async function fromAudio(src) {
    let buf;
    if (isBlob(src)) buf = await src.slice(0, 2 * 1024 * 1024).arrayBuffer();
    else buf = await (await fetch(src, { headers: { Range: 'bytes=0-2097151' } })).arrayBuffer();
    const b = new Uint8Array(buf);
    if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null; // pas d'étiquette "ID3"
    const ver = b[3];
    const end = Math.min(syncsafe(b, 6) + 10, b.length);
    let i = 10;
    while (i + 10 < end) {
      const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
      const size = ver === 4 ? syncsafe(b, i + 4) : ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]) >>> 0;
      if (!/^[A-Z0-9]{4}$/.test(id) || size <= 0) break;
      if (id === 'APIC') {
        const d = b.subarray(i + 10, i + 10 + size);
        const enc = d[0];
        let j = 1;
        while (j < d.length && d[j] !== 0) j++;
        const mime = new TextDecoder().decode(d.subarray(1, j)) || 'image/jpeg';
        j += 2; // fin du type d'image + catégorie de l'image
        if (enc === 1 || enc === 2) { while (j + 1 < d.length && !(d[j] === 0 && d[j + 1] === 0)) j += 2; j += 2; }
        else { while (j < d.length && d[j] !== 0) j++; j++; }
        return fromImage(new Blob([d.subarray(j)], { type: mime.includes('/') ? mime : 'image/' + mime.toLowerCase() }));
      }
      i += 10 + size;
    }
    return null;
  }

  // ---------- Autres types : texte, Word, Excel, polices, ZIP, RAW/PSD ----------
  const EXT = {
    embedded: 'cr2 cr3 crw nef nrw arw srf sr2 dng raf orf rw2 pef srw 3fr x3f erf kdc mrw mef mos dcr iiq rwl psd psb indd',
    text: 'txt md markdown csv tsv log json xml html htm css js mjs ts jsx tsx py java kt c h cpp cs go rs php sh bat ps1 yml yaml toml ini cfg conf env sql srt vtt xmp lrtemplate lrsmcol cube 3dl tex',
    font: 'ttf otf woff woff2',
  };
  const SETS = {};
  for (const [k, v] of Object.entries(EXT)) SETS[k] = new Set(v.split(' '));
  /** Quelle méthode de miniature pour ce fichier ? (null = aucune image possible) */
  function thumbKind(name, mime) {
    const e = ext(name);
    const k = kind(name, mime);
    if (k === 'image' || k === 'video' || k === 'pdf' || k === 'audio') return k;
    if (e === 'ai') return 'pdf';
    if (SETS.embedded.has(e)) return 'embedded';
    if (e === 'docx') return 'docx';
    if (e === 'xlsx' || e === 'xlsm') return 'xlsx';
    if (SETS.font.has(e)) return 'font';
    if (e === 'zip') return 'zip';
    if (SETS.text.has(e) || String(mime || '').startsWith('text/')) return 'text';
    return null;
  }
  const MAX_BYTES = { image: 40e6, pdf: 60e6, embedded: 90e6, docx: 25e6, xlsx: 25e6, font: 8e6 };
  /** Taille maximale qu'on accepte de relire pour fabriquer cette miniature. */
  const maxBytes = (name, mime) => MAX_BYTES[thumbKind(name, mime)] || Infinity;

  async function head(src, n) {
    if (isBlob(src)) return new Uint8Array(await src.slice(0, n).arrayBuffer());
    return new Uint8Array(await (await fetch(src, { headers: { Range: `bytes=0-${n - 1}` } })).arrayBuffer()).subarray(0, n);
  }
  async function whole(src) {
    if (isBlob(src)) return new Uint8Array(await src.arrayBuffer());
    const r = await fetch(src);
    if (!r.ok) throw new Error('lecture impossible');
    return new Uint8Array(await r.arrayBuffer());
  }

  const PW = 240, PH = 180;
  // Une « feuille de papier » : fond clair, texte sombre, petit badge avec le type en bas à droite.
  function paper(label, drawFn) {
    const c = document.createElement('canvas');
    c.width = PW; c.height = PH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fbfbfa';
    ctx.fillRect(0, 0, PW, PH);
    drawFn(ctx);
    if (label) {
      ctx.font = '700 10px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(30,60,56,.85)';
      ctx.fillRect(PW - w - 6, PH - 20, w, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, PW - w, PH - 9.5);
    }
    return c.toDataURL('image/jpeg', QUALITY);
  }
  function drawLines(ctx, lines, { font = '10.5px ui-monospace, Menlo, Consolas, monospace', color = '#2b2b2b', x = 10, y = 18, step = 13, max = 11, cut = 36 } = {}) {
    ctx.font = font;
    ctx.fillStyle = color;
    lines.slice(0, max).forEach((l, i) => ctx.fillText(l.length > cut ? l.slice(0, cut - 1) + '…' : l, x, y + i * step));
  }

  async function fromText(src, name) {
    const b = await head(src, 6000);
    let nul = 0;
    for (const v of b) if (v === 0) nul++;
    if (!b.length || nul > b.length / 50) return null; // pas du texte
    const text = new TextDecoder('utf-8').decode(b).replace(/\r/g, '').replace(/\t/g, '  ');
    const lines = text.split('\n').filter((l, i, a) => l.trim() !== '' || (i > 0 && a[i - 1].trim() !== '')).slice(0, 12);
    return paper(ext(name).toUpperCase(), (ctx) => drawLines(ctx, lines));
  }

  async function fromDocx(src, name) {
    if (!root.HCOffice) return null;
    const box = document.createElement('div');
    await root.HCOffice.renderDocx(await (isBlob(src) ? src.arrayBuffer() : (await fetch(src)).arrayBuffer()), box);
    const lines = [...box.querySelectorAll('h1,h2,h3,h4,p,li')].map((n) => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!lines.length) return null;
    // Retour à la ligne entre les mots (et non au milieu d'un mot).
    const wrap = (t, n) => { const out = []; let cur = ''; for (const w of t.split(' ')) { if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out; };
    const wrapped = [];
    for (const l of lines) { wrapped.push(...wrap(l, 34)); wrapped.push(''); if (wrapped.length >= 14) break; }
    return paper('DOCX', (ctx) => drawLines(ctx, wrapped, { font: '11px Georgia, serif', color: '#222', step: 14, max: 12, cut: 40 }));
  }

  async function fromXlsx(src) {
    if (!root.HCOffice || !root.HCOffice.parseXlsx) return null;
    const sheets = await root.HCOffice.parseXlsx(await (isBlob(src) ? src.arrayBuffer() : (await fetch(src)).arrayBuffer()));
    const rows = (sheets[0].rows || []).slice(0, 8).map((r) => (Array.isArray(r) ? r : r.cells || []));
    return paper('XLSX', (ctx) => {
      const cols = 4, cw = (PW - 14) / cols, rh = 18;
      ctx.strokeStyle = '#cfd6d4'; ctx.lineWidth = 1;
      for (let i = 0; i <= Math.max(rows.length, 1); i++) { ctx.beginPath(); ctx.moveTo(7, 10 + i * rh); ctx.lineTo(PW - 7, 10 + i * rh); ctx.stroke(); }
      for (let j = 0; j <= cols; j++) { ctx.beginPath(); ctx.moveTo(7 + j * cw, 10); ctx.lineTo(7 + j * cw, 10 + Math.max(rows.length, 1) * rh); ctx.stroke(); }
      ctx.font = '10px system-ui, sans-serif';
      rows.forEach((r, i) => {
        for (let j = 0; j < cols; j++) {
          const c = r[j];
          if (!c || c.v === undefined) continue;
          ctx.fillStyle = i === 0 ? '#145c52' : '#2b2b2b';
          const t = String(c.v);
          ctx.fillText(t.length > 11 ? t.slice(0, 10) + '…' : t, 11 + j * cw, 23 + i * rh);
        }
      });
    });
  }

  async function fromFont(src, name) {
    const buf = await (isBlob(src) ? src.arrayBuffer() : (await fetch(src)).arrayBuffer());
    const face = new FontFace('hzt' + Math.random().toString(36).slice(2), buf);
    await face.load();
    document.fonts.add(face);
    try {
      return paper(ext(name).toUpperCase(), (ctx) => {
        ctx.fillStyle = '#1b1b1b';
        ctx.font = `64px "${face.family}"`; ctx.fillText('Aa', 14, 76);
        ctx.font = `20px "${face.family}"`; ctx.fillText('Abcdefghij', 14, 112);
        ctx.font = `15px "${face.family}"`; ctx.fillText('0123456789  !?&@', 14, 138);
      });
    } finally { document.fonts.delete(face); }
  }

  // ZIP : on lit seulement la fin du fichier (annuaire central) pour lister son contenu.
  async function fromZip(src, name) {
    let size, tailBytes;
    if (isBlob(src)) { size = src.size; tailBytes = new Uint8Array(await src.slice(Math.max(0, size - 66000)).arrayBuffer()); }
    else {
      const r = await fetch(src, { headers: { Range: 'bytes=-66000' } });
      tailBytes = new Uint8Array(await r.arrayBuffer());
      const cr = r.headers.get('content-range'); // « bytes a-b/total »
      size = cr ? Number(cr.split('/')[1]) : tailBytes.length;
    }
    let e = tailBytes.length - 22;
    while (e >= 0 && !(tailBytes[e] === 0x50 && tailBytes[e + 1] === 0x4b && tailBytes[e + 2] === 5 && tailBytes[e + 3] === 6)) e--;
    if (e < 0) return null;
    const dv = new DataView(tailBytes.buffer, tailBytes.byteOffset);
    const count = dv.getUint16(e + 10, true), cdSize = dv.getUint32(e + 12, true), cdOff = dv.getUint32(e + 16, true);
    if (cdOff === 0xffffffff || cdSize === 0 || cdSize > 4e6) return null;
    const take = Math.min(cdSize, 300000);
    const cd = isBlob(src) ? new Uint8Array(await src.slice(cdOff, cdOff + take).arrayBuffer())
      : new Uint8Array(await (await fetch(src, { headers: { Range: `bytes=${cdOff}-${cdOff + take - 1}` } })).arrayBuffer());
    const names = [];
    const cv = new DataView(cd.buffer, cd.byteOffset);
    for (let i = 0; i + 46 < cd.length && names.length < 12 && cv.getUint32(i, true) === 0x02014b50;) {
      const nl = cv.getUint16(i + 28, true), el = cv.getUint16(i + 30, true), cl = cv.getUint16(i + 32, true);
      names.push(new TextDecoder('utf-8').decode(cd.subarray(i + 46, i + 46 + nl)));
      i += 46 + nl + el + cl;
    }
    if (!names.length) return null;
    return paper('ZIP', (ctx) => {
      ctx.fillStyle = '#145c52'; ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(`${count} élément${count > 1 ? 's' : ''}`, 10, 16);
      drawLines(ctx, names.map((n) => (n.endsWith('/') ? '▸ ' + n : '  ' + n)), { y: 34, step: 12.5, max: 11, cut: 38, font: '10px system-ui, sans-serif' });
    });
  }

  // RAW, PSD, InDesign... : ils contiennent déjà un aperçu JPEG. On repère les JPEG cachés dans le fichier et on prend le meilleur.
  async function fromEmbedded(src) {
    const b = await whole(src);
    const starts = [];
    for (let i = 0; i < b.length - 4;) {
      const j = b.indexOf(0xff, i);
      if (j < 0 || j > b.length - 5) break;
      if (b[j + 1] === 0xd8 && b[j + 2] === 0xff && (b[j + 3] === 0xe0 || b[j + 3] === 0xe1 || b[j + 3] === 0xdb || b[j + 3] === 0xee)) starts.push(j);
      i = j + 1;
    }
    const segs = starts.map((st, k) => [st, k + 1 < starts.length ? starts[k + 1] : b.length]).filter(([a, z]) => z - a >= 8000).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
    for (const [a, z] of segs.slice(0, 4)) {
      try {
        const bmp = await createImageBitmap(new Blob([b.subarray(a, z)], { type: 'image/jpeg' }));
        if (bmp.width < 100 || bmp.height < 60) { bmp.close && bmp.close(); continue; }
        const d = draw(bmp, bmp.width, bmp.height);
        bmp.close && bmp.close();
        return d;
      } catch (e) { /* ce n'est pas un JPEG complet : on essaie le suivant */ }
    }
    return null;
  }

  /** Fabrique la miniature d'un fichier (File/Blob) ou d'une adresse de téléchargement. null si impossible. */
  async function make(src, name, mime) {
    try {
      switch (thumbKind(name, mime)) {
        case 'image': return await fromImage(src);
        case 'video': return await fromVideo(src);
        case 'pdf': return await fromPdf(src);
        case 'audio': return await fromAudio(src);
        case 'embedded': return await fromEmbedded(src);
        case 'text': return await fromText(src, name);
        case 'docx': return await fromDocx(src, name);
        case 'xlsx': return await fromXlsx(src);
        case 'font': return await fromFont(src, name);
        case 'zip': return await fromZip(src, name);
        default: return null;
      }
    } catch (e) {
      return null;
    }
  }

  // Icônes quand il n'y a pas d'image possible (dessin en traits, couleur du thème).
  const ICONS = {
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
    pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M9.5 13h5M9.5 16.5h5"/>',
    audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    archive: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v4M12 9v2M12 13v2"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M9.5 12h6M9.5 15h6M9.5 18h4"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  };
  function icon(k, size) {
    const s = size || 22;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ICONS.file}</svg>`;
  }

  const api = {
    make, kind, icon, pdfjs, thumbKind, maxBytes, canThumb: (name, mime) => thumbKind(name, mime) !== null,
    pdfjsUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    pdfWorkerUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  };
  root.HCThumbs = api;
})(window);
