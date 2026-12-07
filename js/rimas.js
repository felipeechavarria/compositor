// Motor de rimas en español: sílabas, acento, rima consonante y asonante.
(function () {
  'use strict';
  const VOC = 'aeiouáéíóú';
  const FUERTE = 'aeoáéóíú';           // las débiles con tilde rompen diptongo
  const TILDE = 'áéíóú';
  const SIN = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
  const quitarTildes = s => s.replace(/[áéíóú]/g, c => SIN[c]);
  const limpiar = w => (w || '').toLowerCase().normalize('NFC').replace(/[^a-záéíóúüñ]/g, '');
  const esVocal = c => VOC.includes(c);

  // Representación fonética simplificada (seseo y yeísmo latinoamericano)
  function fonetica(w) {
    let s = w.replace(/ch/g, 'C');
    s = s.replace(/qu(?=[eiéí])/g, 'k').replace(/gu(?=[eiéí])/g, 'G').replace(/ü/g, 'u');
    s = s.replace(/c(?=[eiéí])/g, 's').replace(/z/g, 's').replace(/[cq]/g, 'k');
    s = s.replace(/g(?=[eiéí])/g, 'j').replace(/G/g, 'g');
    s = s.replace(/ll/g, 'Y').replace(/rr/g, 'R').replace(/^r/, 'R').replace(/v/g, 'b')
      .replace(/h/g, '').replace(/x/g, 'ks').replace(/w/g, 'u');
    s = s.replace(/y(?=[aeiouáéíóú])/g, 'Y').replace(/y/g, 'i');
    return s;
  }

  // Posiciones de vocales en la palabra original (mismas reglas que fonetica)
  function vocalesOriginal(w) {
    const r = [];
    for (let i = 0; i < w.length; i++) {
      const c = w[i], sig = w[i + 1] || '';
      if ('aeiouáéíóúü'.includes(c)) {
        if (c === 'u' && i > 0 && (w[i - 1] === 'q' || (w[i - 1] === 'g' && /[eiéí]/.test(sig)))) continue;
        r.push(i);
      } else if ((c === 'y' && !esVocal(sig)) || c === 'w') r.push(i);
    }
    return r;
  }

  function nucleos(s) {
    const res = [];
    let i = 0;
    while (i < s.length) {
      if (!esVocal(s[i])) { i++; continue; }
      let cur = { ini: i }, fuerte = FUERTE.includes(s[i]), j = i + 1;
      while (j < s.length && esVocal(s[j])) {
        const f = FUERTE.includes(s[j]);
        if (f && fuerte) { cur.fin = j; res.push(cur); cur = { ini: j }; }
        if (f) fuerte = true;
        j++;
      }
      cur.fin = j; res.push(cur); i = j;
    }
    return res;
  }

  const cache = new Map();
  function analizar(palabra) {
    const w = limpiar(palabra);
    if (!w) return null;
    if (cache.has(w)) return cache.get(w);
    const s = fonetica(w);
    const nu = nucleos(s);
    if (!nu.length) { cache.set(w, null); return null; }
    let t = -1;
    nu.forEach((n, k) => { for (let p = n.ini; p < n.fin; p++) if (TILDE.includes(s[p])) t = k; });
    if (t < 0) {
      const ult = w[w.length - 1];
      t = (/[aeiouns]/.test(ult) && nu.length > 1) ? nu.length - 2 : nu.length - 1;
    }
    const n = nu[t];
    let pos = -1;
    for (let p = n.ini; p < n.fin; p++) if (TILDE.includes(s[p])) pos = p;
    if (pos < 0) for (let p = n.ini; p < n.fin; p++) if ('aeo'.includes(s[p])) { pos = p; break; }
    if (pos < 0) pos = n.fin - 1;

    const consonante = quitarTildes(s.slice(pos));
    let asonante = quitarTildes(s[pos]);
    for (let k = t + 1; k < nu.length; k++) {
      const m = nu[k];
      let v = '';
      for (let p = m.ini; p < m.fin; p++) if (FUERTE.includes(s[p]) && !'íú'.includes(s[p])) { v = s[p]; break; }
      if (!v) v = s[m.fin - 1];
      v = quitarTildes(v);
      asonante += v === 'i' ? 'e' : v === 'u' ? 'o' : v;   // en átonas: i≈e, u≈o
    }
    // terminación legible a partir de la palabra original
    let k = 0;
    for (let p = 0; p < pos; p++) if (esVocal(s[p])) k++;
    const vo = vocalesOriginal(w);
    const terminacion = vo[k] != null ? w.slice(vo[k]) : consonante;
    const dist = nu.length - 1 - t;
    const tipo = dist === 0 ? 'aguda' : dist === 1 ? 'llana' : dist === 2 ? 'esdrújula' : 'sobresdrújula';
    const r = { palabra: w, silabas: nu.length, tipo, consonante, asonante, terminacion };
    cache.set(w, r);
    return r;
  }

  // ---------- Generación del diccionario ----------
  function plural(w) {
    if (/[aeiouáéóíú]$/.test(w)) return w + 's';
    if (/z$/.test(w)) return w.slice(0, -1) + 'ces';
    const m = w.match(/^(.*)([áéíóú])([ns])$/);
    if (m) { if (esVocal(m[1].slice(-1))) return null; return m[1] + SIN[m[2]] + m[3] + 'es'; }
    if (/[ldrjy]$/.test(w)) return w + 'es';
    return null;
  }
  function ortografia(r) { // raíz para "é" del pretérito y subjuntivo
    if (r.endsWith('c')) return r.slice(0, -1) + 'qu';
    if (r.endsWith('g')) return r + 'u';
    if (r.endsWith('z')) return r.slice(0, -1) + 'c';
    return r;
  }
  function conjugarAR(inf, cambio) {
    const r = inf.slice(0, -2), o = ortografia(r);
    const f = [inf, r + 'ando', r + 'ado', r + 'ada', r + 'ados', o + 'é', r + 'aste', r + 'ó', r + 'amos', r + 'aron',
      r + 'aba', r + 'abas', r + 'ábamos', r + 'aban', r + 'aré', r + 'arás', r + 'ará', r + 'aremos', r + 'arán',
      r + 'aría', r + 'arías', r + 'aríamos', r + 'arían', r + 'ara', r + 'aras', r + 'aran'];
    if (!cambio) f.push(r + 'o', r + 'as', r + 'a', r + 'an', o + 'e', o + 'es', o + 'en');
    return f;
  }
  function conjugarERIR(inf) {
    const r = inf.slice(0, -2), v = inf.slice(-2, -1); // 'e' o 'i'
    return [inf, r + 'iendo', r + 'ido', r + 'ida', r + 'idos', r + 'o', r + 'es', r + 'e', r + v + 'mos', r + 'en',
      r + 'í', r + 'iste', r + 'ió', r + 'ieron', r + 'ía', r + 'ías', r + 'íamos', r + 'ían',
      r + v + 'ré', r + v + 'rás', r + v + 'rá', r + v + 'remos', r + v + 'rán',
      r + v + 'ría', r + v + 'rías', r + v + 'ríamos', r + v + 'rían', r + 'a', r + 'as', r + 'an',
      r + 'iera', r + 'ieras', r + 'ieran'];
  }
  function irregular(inf) {
    if (['ser', 'ir', 'ver'].includes(inf)) return [inf];
    const r = inf.replace(/[aeií]r$/, '');
    if (inf.endsWith('ar')) return [inf, r + 'ando', r + 'ado', r + 'aba', r + 'abas', r + 'ábamos', r + 'aban'];
    return [inf, r + 'ía', r + 'ías', r + 'íamos', r + 'ían'];
  }

  const palabras = new Set();
  const idxC = new Map(), idxA = new Map();
  let listo = false;
  const lista = s => (s || '').split(/\s+/).map(limpiar).filter(Boolean);

  function indexar(w) {
    const a = analizar(w);
    if (!a) return;
    if (!idxC.has(a.consonante)) idxC.set(a.consonante, []);
    idxC.get(a.consonante).push(w);
    if (!idxA.has(a.asonante)) idxA.set(a.asonante, []);
    idxA.get(a.asonante).push(w);
  }
  function agregar(w) {
    w = limpiar(w);
    if (w.length < 1 || palabras.has(w)) return false;
    palabras.add(w);
    if (listo) indexar(w);
    return true;
  }

  function preparar() {
    if (listo) return;
    const D = window.PALABRAS || {};
    lista(D.sust).forEach(w => { agregar(w); const p = plural(w); if (p) agregar(p); });
    lista(D.otras).forEach(agregar);
    lista(D.ar).forEach(v => conjugarAR(v, false).forEach(agregar));
    lista(D.arCambio).forEach(v => conjugarAR(v, true).forEach(agregar));
    lista(D.er).concat(lista(D.ir)).forEach(v => conjugarERIR(v).forEach(agregar));
    lista(D.irreg).forEach(v => irregular(v).forEach(agregar));
    palabras.forEach(indexar);
    listo = true;
  }

  function buscar(palabra) {
    preparar();
    const a = analizar(palabra);
    if (!a) return null;
    const w = a.palabra;
    const fmt = x => ({ p: x, s: analizar(x).silabas });
    const orden = (x, y) => x.s - y.s || x.p.localeCompare(y.p, 'es');
    const cons = (idxC.get(a.consonante) || []).filter(x => x !== w);
    const setC = new Set(cons);
    const ason = (idxA.get(a.asonante) || []).filter(x => x !== w && !setC.has(x));
    return { info: a, consonantes: cons.map(fmt).sort(orden), asonantes: ason.map(fmt).sort(orden) };
  }

  const reLetras = /[a-záéíóúüñ]+/gi;
  function ultimaPalabra(texto) {
    const m = (texto || '').match(reLetras);
    return m ? m[m.length - 1] : '';
  }
  function silabasVerso(texto, sinalefa) {
    const ws = (texto || '').match(reLetras);
    if (!ws) return 0;
    let total = 0, prevVocal = false;
    ws.forEach((w, i) => {
      const a = analizar(w);
      if (!a) return;
      total += a.silabas;
      const f = fonetica(limpiar(w));
      if (sinalefa && i > 0 && prevVocal && esVocal(f[0])) total--;
      prevVocal = esVocal(f[f.length - 1]);
    });
    return total;
  }
  function claveVerso(texto) {
    const a = analizar(ultimaPalabra(texto));
    return a ? a.asonante : null;
  }

  window.Rimas = {
    analizar, buscar, preparar, agregar, ultimaPalabra, silabasVerso, claveVerso, limpiar,
    existe: w => { preparar(); return palabras.has(limpiar(w)); },
    agregarTexto: t => { const m = (t || '').match(reLetras); if (m) m.forEach(agregar); },
    total: () => palabras.size
  };
})();
