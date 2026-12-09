// «Copiar notas de un audio»: escucha un pedazo de una canción o instrumental, saca el tempo,
// el tono y las notas (con Basic Pitch, de Spotify) y las pone en patrones nuevos del estudio.
// El detector (vendor/detector) se descarga solo la primera vez que se usa.
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const C = () => window.Compositor;
  const I = () => window.Estudio._int;
  const SR = 22050;           // el detector trabaja a esta frecuencia
  const HOP = 128, FPS = SR / HOP; // resolución para encontrar los golpes (tempo)
  const SENS = { pocas: [0.6, 0.4, 11], normal: [0.5, 0.3, 8], muchas: [0.35, 0.25, 5] };
  const S = { blob: null, nombre: '', url: null, mono: null, env: null, dur: 0, inicio: 0, bpm: 90, fin: 0, clicks: [], ctx: null };
  const rep = new Audio();
  rep.preload = 'auto';

  const fmt = t => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); };
  const fmtFino = t => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0'); };
  const estado = txt => { $('#copiarEstado').textContent = txt || ''; };
  const audioCtx = () => {
    if (!S.ctx) { const AC = window.AudioContext || window.webkitAudioContext; S.ctx = new AC(); }
    if (S.ctx.state === 'suspended') S.ctx.resume();
    return S.ctx;
  };

  // ---------- Cargar el audio ----------
  async function cargarFuente(blob, nombre) {
    detener();
    estado('Leyendo el audio…');
    $('#copiarPaso2').hidden = true;
    try {
      const ab = await new Promise((ok, mal) => {
        blob.arrayBuffer().then(buf => {
          const pr = audioCtx().decodeAudioData(buf, ok, mal);
          if (pr && pr.then) pr.then(ok, mal);
        }, mal);
      });
      // copia en mono a 22050 Hz: la usan el detector de notas y el de tempo
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const off = new OAC(1, Math.ceil(ab.duration * SR), SR);
      const src = off.createBufferSource();
      src.buffer = ab; src.connect(off.destination); src.start();
      S.mono = (await off.startRendering()).getChannelData(0);
      S.env = envolvente(S.mono);
      S.dur = ab.duration;
      S.blob = blob; S.nombre = nombre;
      if (S.url) URL.revokeObjectURL(S.url);
      S.url = URL.createObjectURL(blob);
      rep.src = S.url;
      $('#copiarNombre').textContent = '🎵 ' + nombre;
      $('#copiarPos').max = S.dur;
      const primero = primerGolpe();
      ponerInicio(primero, true);
      $('#copiarPaso2').hidden = false;
      estado('');
    } catch (e) {
      console.error(e);
      estado('No se pudo leer ese audio. Prueba con un MP3 o WAV.');
    }
  }

  // ---------- Golpes y tempo ----------
  // Qué tan fuerte "arranca" un sonido en cada instante (sube cuando entra un golpe o una nota)
  function envolvente(x) {
    const n = Math.floor(x.length / HOP), env = new Float32Array(n);
    let prevA = 0, prevB = 0, ant = 0;
    for (let f = 0; f < n; f++) {
      let a = 0, b = 0;
      for (let i = f * HOP, fin = i + HOP; i < fin; i++) {
        const v = x[i], d = v - ant; ant = v;
        a += v * v; b += d * d; // b resalta lo agudo (platillos, cuerdas)
      }
      const la = Math.log(1e-6 + a), lb = Math.log(1e-6 + b);
      env[f] = (f ? Math.max(0, la - prevA) + Math.max(0, lb - prevB) : 0);
      prevA = la; prevB = lb;
    }
    // suaviza un poco
    const s = new Float32Array(n);
    for (let f = 0; f < n; f++) s[f] = (env[f] * 2 + (env[f - 1] || 0) + (env[f + 1] || 0)) / 4;
    return s;
  }
  function primerGolpe() {
    const e = S.env, lim = Math.min(e.length, Math.round(20 * FPS));
    let max = 0;
    for (let f = 0; f < lim; f++) if (e[f] > max) max = e[f];
    for (let f = 0; f < lim; f++) if (e[f] > max * 0.35) return f / FPS;
    return 0;
  }
  // tempo del pedazo que empieza en t0 (mira hasta 20 s)
  function detectarTempo(t0) {
    const a = Math.round(t0 * FPS), b = Math.min(S.env.length, a + Math.round(20 * FPS));
    const n = b - a;
    if (n < FPS * 3) return null;
    const x = new Float32Array(n);
    let media = 0;
    for (let i = 0; i < n; i++) media += S.env[a + i];
    media /= n;
    for (let i = 0; i < n; i++) x[i] = S.env[a + i] - media;
    const ac = l => { let s = 0; for (let i = 0; i + l < n; i++) s += x[i] * x[i + l]; return s / (n - l); };
    const lmin = Math.floor(FPS * 60 / 190), lmax = Math.ceil(FPS * 60 / 60);
    const vals = [];
    for (let l = lmin; l <= lmax * 2 && l < n / 2; l++) vals[l] = ac(l);
    let mejor = 0, mejorL = 0;
    for (let l = lmin; l <= lmax; l++) {
      const bpm = 60 * FPS / l;
      const peso = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 105) / 0.8, 2)); // prefiere tempos comunes
      const v = (vals[l] + 0.5 * (vals[2 * l] || 0)) * peso;
      if (v > mejor) { mejor = v; mejorL = l; }
    }
    if (!mejorL) return null;
    // afinar entre dos valores vecinos
    const y0 = vals[mejorL - 1] || 0, y1 = vals[mejorL], y2 = vals[mejorL + 1] || 0;
    const den = y0 - 2 * y1 + y2;
    const l = mejorL + (den ? 0.5 * (y0 - y2) / den : 0);
    return Math.round(60 * FPS / l);
  }
  // acerca la marca al golpe más cercano (la gente suele tocar un pelín tarde)
  function ajustarAGolpe(t) {
    const c = Math.round(t * FPS), a = Math.max(0, c - Math.round(0.15 * FPS)), b = Math.min(S.env.length - 1, c + Math.round(0.06 * FPS));
    let max = 0, fmax = c, suma = 0;
    for (let f = a; f <= b; f++) { suma += S.env[f]; if (S.env[f] > max) { max = S.env[f]; fmax = f; } }
    return max > 2.5 * (suma / (b - a + 1)) ? fmax / FPS : t;
  }

  function ponerInicio(t, detectar) {
    S.inicio = Math.max(0, Math.min(S.dur - 0.5, t));
    $('#copiarInicio').textContent = fmtFino(S.inicio);
    if (detectar) {
      const bpm = detectarTempo(S.inicio);
      S.bpmDetectado = bpm;
      if (bpm) S.bpm = bpm;
    }
    mostrarTempo();
  }
  function mostrarTempo() {
    S.bpm = Math.max(50, Math.min(200, S.bpm));
    $('#copiarBpm').textContent = S.bpm;
    const comp = +$('#copiarCompases').value, largo = comp * 4 * 60 / S.bpm;
    $('#copiarTempoInfo').textContent = (S.bpmDetectado ? 'Tempo detectado: ' + S.bpmDetectado + ' BPM. ' : '') +
      'El pedazo va de ' + fmtFino(S.inicio) + ' a ' + fmtFino(S.inicio + largo) + '. Si al escucharlo el clic no va con la música, prueba ÷2 o ×2.';
  }

  // ---------- Reproductor ----------
  function detener() {
    rep.pause();
    clearTimeout(S.fin);
    S.clicks.forEach(o => { try { o.stop(); } catch (e) { } });
    S.clicks = [];
    $('#copiarPlay').textContent = '▶';
  }
  function tocar() {
    if (!rep.paused) return detener();
    rep.play().then(() => { $('#copiarPlay').textContent = '❚❚'; }).catch(() => { });
  }
  async function escucharPedazo() {
    detener();
    const ctx = audioCtx(), beat = 60 / S.bpm, comp = +$('#copiarCompases').value, n = comp * 4;
    rep.currentTime = S.inicio;
    try { await rep.play(); } catch (e) { return; }
    $('#copiarPlay').textContent = '❚❚';
    const t0 = ctx.currentTime + 0.02;
    for (let k = 0; k < n; k++) { // clic en cada tiempo, más fuerte al inicio de cada compás
      const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + k * beat;
      o.frequency.value = k % 4 ? 1000 : 1600;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k % 4 ? 0.25 : 0.5, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.06);
      S.clicks.push(o);
    }
    S.fin = setTimeout(detener, n * beat * 1000 + 150);
  }
  rep.addEventListener('timeupdate', () => {
    $('#copiarTiempo').textContent = fmt(rep.currentTime);
    $('#copiarPos').value = rep.currentTime;
  });
  rep.addEventListener('ended', detener);

  // ---------- Detector de notas ----------
  const VERSION_DETECTOR = 2; // súbelo si cambia vendor/detector/detector.js (lo guardado se renueva)
  let detector = null;
  async function cargarDetector() {
    if (detector) return detector;
    const base = I().URL_APP + 'vendor/detector/';
    if (!window.DetectorNotas) {
      const codigo = await (await I().traerUrl(base + 'detector.js?v=' + VERSION_DETECTOR)).text();
      const url = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
      await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
      URL.revokeObjectURL(url);
    }
    const D = window.DetectorNotas;
    try { await D.tf.setBackend('webgl'); } catch (e) { await D.tf.setBackend('cpu'); }
    await D.tf.ready();
    // el modelo también pasa por lo guardado, para que funcione sin internet después
    const m = await D.cargarModelo(base + 'model.json', url => I().traerUrl(String(url)));
    detector = new D.BasicPitch(m);
    return detector;
  }

  async function detectarNotas(x, sens, progreso) {
    const D = window.DetectorNotas, bp = await cargarDetector();
    const frames = [], onsets = [], contornos = [];
    await bp.evaluateModel(x, (f, o, c) => { frames.push(...f); onsets.push(...o); contornos.push(...c); }, progreso);
    const [on, fr, minLen] = SENS[sens] || SENS.normal;
    return D.noteFramesToTime(D.addPitchBendsToNoteEvents(contornos, D.outputToNotesPoly(frames, onsets, on, fr, minLen)));
  }

  // Quita lo que no es el instrumento (golpes de batería, ecos) y une notas largas que un golpe partió en dos
  const FILTRO = { pocas: 0.7, normal: 0.6, muchas: 0.4 };
  function limpiar(notas, sens, sd) {
    const max = notas.reduce((m, n) => Math.max(m, n.amplitude || 0), 0), k = FILTRO[sens] || FILTRO.normal;
    const buenas = notas.filter(n => n.amplitude >= k * max || (n.amplitude >= k * 0.8 * max && n.durationSeconds >= 1.5 * sd))
      .sort((a, b) => a.t - b.t);
    const fuera = new Set();
    buenas.forEach((n, i) => {
      if (fuera.has(n)) return;
      for (let j = i + 1; j < buenas.length; j++) {
        const m = buenas[j];
        if (m.t > n.t + n.durationSeconds + 0.3 * sd) break;
        if (fuera.has(m) || m.pitchMidi !== n.pitchMidi) continue;
        if (m.t >= n.t + n.durationSeconds - 0.3 * sd && m.amplitude < 0.92 * n.amplitude) {
          n.durationSeconds = m.t + m.durationSeconds - n.t; // es la misma nota que sigue sonando
          fuera.add(m);
        }
      }
    });
    // ecos de una nota más grave que suena al mismo tiempo (una o dos octavas arriba, o su quinta)
    const ecos = new Set([12, 19, 24, 28, 31]);
    buenas.forEach(n => {
      if (fuera.has(n)) return;
      if (buenas.some(m => m !== n && !fuera.has(m) && ecos.has(n.pitchMidi - m.pitchMidi) &&
        Math.abs(m.t - n.t) < 0.5 * sd && m.amplitude >= n.amplitude)) fuera.add(n);
    });
    return buenas.filter(n => !fuera.has(n));
  }

  // ---------- Tono ----------
  const MAYOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MENOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function detectarTono(notas) {
    const h = new Array(12).fill(0);
    notas.forEach(n => { h[n.pitchMidi % 12] += n.durationSeconds * (n.amplitude || 1); });
    const corr = (p, r) => {
      const mh = h.reduce((a, b) => a + b) / 12, mp = p.reduce((a, b) => a + b) / 12;
      let s = 0, sh = 0, sp = 0;
      for (let i = 0; i < 12; i++) { const a = h[(i + r) % 12] - mh, b = p[i] - mp; s += a * b; sh += a * a; sp += b * b; }
      return s / Math.sqrt(sh * sp || 1);
    };
    let mejor = { v: -2, tono: 9, escala: 'menor' };
    for (let r = 0; r < 12; r++) {
      const a = corr(MAYOR, r), b = corr(MENOR, r);
      if (a > mejor.v) mejor = { v: a, tono: r, escala: 'mayor' };
      if (b > mejor.v) mejor = { v: b, tono: r, escala: 'menor' };
    }
    return mejor;
  }

  // ---------- De notas a la cuadrícula ----------
  function gradoDe(b, midi, base) {
    const e = (I().ESCALAS[b.escala] || I().ESCALAS.menor).i, L = e.length;
    const rel = midi - base - b.tono, oct = Math.floor(rel / 12), pc = ((rel % 12) + 12) % 12;
    let mejor = 0, dist = 99;
    for (let k = 0; k <= L; k++) { const d = Math.abs((k < L ? e[k] : 12) - pc); if (d < dist) { dist = d; mejor = k; } }
    return oct * L + mejor;
  }
  // mueve todo de a octavas para que quepa en las filas de la cuadrícula
  // (las notas fuertes pesan más, para que las débiles no decidan la octava)
  function acomodar(gs, L, max, pesos) {
    let mejorK = 0, mejorN = -1;
    for (let k = -4; k <= 4; k++) {
      const n = gs.reduce((s, g, i) => s + (g + k * L >= 0 && g + k * L <= max ? pesos[i] : 0), 0);
      if (n > mejorN || (n === mejorN && Math.abs(k) < Math.abs(mejorK))) { mejorN = n; mejorK = k; }
    }
    return gs.map(g => { g += mejorK * L; while (g < 0) g += L; while (g > max) g -= L; return g; });
  }
  function aCuadricula(b, notas, inst, compases, sd) {
    const L = (I().ESCALAS[b.escala] || I().ESCALAS.menor).i.length, PASOS = I().PASOS;
    const base = inst === 'bajo' ? 36 : 60, max = inst === 'bajo' ? L : 2 * L;
    const total = compases * PASOS, crudas = [];
    notas.forEach(n => {
      const paso = Math.round(n.t / sd);
      if (paso < 0 || paso >= total) return;
      crudas.push({ paso, d: Math.max(1, Math.round(n.durationSeconds / sd)), g: gradoDe(b, n.pitchMidi, base), amp: n.amplitude || 0, midi: n.pitchMidi });
    });
    const gs = acomodar(crudas.map(c => c.g), L, max, crudas.map(c => c.amp * c.amp));
    crudas.forEach((c, i) => { c.g = gs[i]; });
    const pats = [];
    for (let k = 0; k < compases; k++) pats.push([]);
    // agrupar por paso
    const porPaso = {};
    crudas.forEach(c => { (porPaso[c.paso] = porPaso[c.paso] || []).push(c); });
    Object.keys(porPaso).forEach(p => {
      let grupo = porPaso[p];
      if (inst === 'bajo') grupo = [grupo.reduce((a, c) => (c.midi < a.midi ? c : a))]; // el bajo toca una a la vez: la más grave
      else grupo = grupo.sort((a, c) => c.amp - a.amp).slice(0, 4); // máximo 4 notas juntas
      const vistos = {};
      grupo.forEach(c => {
        if (vistos[c.g]) return;
        vistos[c.g] = 1;
        const k = Math.floor(c.paso / PASOS), pl = c.paso % PASOS;
        pats[k].push({ p: pl, g: c.g, d: Math.min(c.d, PASOS - pl) });
      });
    });
    // que no se monten: el bajo de a una nota, la melodía por fila
    pats.forEach(lista => {
      lista.sort((a, c) => a.p - c.p);
      for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
        const a = lista[i], c = lista[j];
        if ((inst === 'bajo' || a.g === c.g) && c.p > a.p && a.p + a.d > c.p) a.d = c.p - a.p;
      }
    });
    return pats;
  }

  // ---------- Copiar ----------
  async function copiar() {
    const b = I().B(), comp = +$('#copiarCompases').value, destino = $('#copiarDestino').value;
    if (b.patrones.length + comp > 26) return estado('No caben ' + comp + ' patrones nuevos (máximo 26). Borra alguno o elige menos compases.');
    detener();
    const btn = $('#copiarBoton');
    btn.disabled = true;
    try {
      const sd = 60 / S.bpm / 4, pad = 0.15, largo = comp * 16 * sd;
      const a = Math.max(0, Math.round((S.inicio - pad) * SR)), z = Math.min(S.mono.length, Math.round((S.inicio + largo + 0.3) * SR));
      const desde = a / SR - S.inicio; // cuánto antes del inicio arranca el trozo
      estado(window.DetectorNotas ? 'Preparando…' : 'Descargando el detector de notas (solo la primera vez)…');
      await cargarDetector();
      estado('Escuchando las notas… 0%');
      const notas = await detectarNotas(S.mono.slice(a, z), $('#copiarSens').value, p => estado('Escuchando las notas… ' + Math.round(p * 100) + '%'));
      notas.forEach(n => { n.t = n.startTimeSeconds + desde; });
      const dentro = limpiar(notas.filter(n => n.t > -sd / 2 && n.t < largo), $('#copiarSens').value, sd);
      if (!dentro.length) { estado('No se encontraron notas en ese pedazo. Prueba con «Muchas» o con otro pedazo.'); return; }
      // tono y tempo de la canción
      const tono = detectarTono(dentro);
      b.tono = tono.tono; b.escala = tono.escala; b.bpm = S.bpm;
      let pm = null, pb = null;
      if (destino === 'ambos') {
        pm = aCuadricula(b, dentro.filter(n => n.pitchMidi >= 50), 'melodia', comp, sd);
        pb = aCuadricula(b, dentro.filter(n => n.pitchMidi < 50), 'bajo', comp, sd);
      } else if (destino === 'bajo') pb = aCuadricula(b, dentro, 'bajo', comp, sd);
      else pm = aCuadricula(b, dentro, 'melodia', comp, sd);
      const primero = b.patrones.length;
      for (let k = 0; k < comp; k++) {
        const p = I().nuevoPatron(I().letra(b.patrones.length));
        if (pm) p.melodia = pm[k];
        if (pb) p.bajo = pb[k];
        b.patrones.push(p);
        b.cancion.push(b.patrones.length - 1);
      }
      b.actual = primero;
      const inst = $('#copiarInst').value;
      if (destino === 'bajo') b.sonidoBajo = inst; else b.sonidoMel = inst;
      const total = (pm || []).concat(pb || []).reduce((s, l) => s + l.length, 0);
      const nombres = I().letra(primero) + (comp > 1 ? '–' + I().letra(primero + comp - 1) : '');
      $('#dlgCopiar').close();
      I().render();
      const pest = document.querySelector('.tab-inst[data-inst="' + (destino === 'bajo' ? 'bajo' : 'melodia') + '"]');
      if (pest) pest.click();
      C().cambio();
      I().prepararSonido(destino === 'bajo' ? 'bajo' : 'melodia', inst);
      C().toast('Listo: ' + total + ' notas en ' + (comp > 1 ? 'los patrones ' : 'el patrón ') + nombres + ' · ' +
        I().NOTAS[tono.tono] + ' ' + tono.escala + ' · ' + S.bpm + ' BPM');
    } catch (e) {
      console.error(e);
      estado('No se pudo copiar: ' + (e && e.message ? e.message : e) + '. Revisa el internet la primera vez.');
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- Ventana ----------
  function llenarInstrumentos() {
    const destino = $('#copiarDestino').value, inst = destino === 'bajo' ? 'bajo' : 'melodia', b = I().B();
    const actual = $('#copiarInst').value;
    const val = actual && I().REALES[inst][actual] ? actual : (inst === 'bajo' ? 'r-bajo-electrico' : 'r-guitarra-nylon');
    $('#copiarInst').innerHTML = I().opcionesSonido(inst, val || (inst === 'bajo' ? b.sonidoBajo : b.sonidoMel));
  }
  function abrir() {
    I().stop();
    C().pausar();
    const P = C().P;
    $('[data-c="pista"]').disabled = !P.audio;
    $('[data-c="pista"]').title = P.audio ? '' : 'Esta canción no tiene pista cargada';
    llenarInstrumentos();
    estado('');
    $('#dlgCopiar').showModal();
  }
  function eventos() {
    $('#btnCopiarAudio').addEventListener('click', abrir);
    $('#archivoCopiar').addEventListener('change', e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) cargarFuente(f, f.name);
    });
    $('#copiarDestino').addEventListener('change', llenarInstrumentos);
    $('#copiarCompases').addEventListener('change', mostrarTempo);
    $('#copiarPos').addEventListener('input', e => { rep.currentTime = +e.target.value; $('#copiarTiempo').textContent = fmt(rep.currentTime); });
    $('#dlgCopiar').addEventListener('close', detener);
    $('#dlgCopiar').addEventListener('click', e => {
      const x = e.target.closest('[data-c]');
      if (!x) return;
      const c = x.dataset.c;
      if (c === 'cerrar') $('#dlgCopiar').close();
      else if (c === 'pista') { const P = C().P; if (P.audio) cargarFuente(P.audio, P.audioNombre || 'Pista de la canción'); }
      else if (c === 'archivo') $('#archivoCopiar').click();
      else if (c === 'play') tocar();
      else if (c === 'marcar') ponerInicio(rep.paused ? rep.currentTime : ajustarAGolpe(rep.currentTime - 0.03), true);
      else if (c === 'menos') ponerInicio(S.inicio - 0.05, false);
      else if (c === 'mas') ponerInicio(S.inicio + 0.05, false);
      else if (c === 'bpm-') { S.bpm--; mostrarTempo(); }
      else if (c === 'bpm+') { S.bpm++; mostrarTempo(); }
      else if (c === 'mitad') { S.bpm = Math.round(S.bpm / 2); mostrarTempo(); }
      else if (c === 'doble') { S.bpm = S.bpm * 2; mostrarTempo(); }
      else if (c === 'escuchar') escucharPedazo();
      else if (c === 'copiar') copiar();
    });
  }
  window.CopiarAudio = { abrir, _S: S, detectarTempo }; // _S y detectarTempo: para pruebas
  eventos();
})();
