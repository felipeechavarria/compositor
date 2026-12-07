'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const audio = new Audio();
  audio.preload = 'auto';
  try { audio.preservesPitch = true; audio.mozPreservesPitch = true; audio.webkitPreservesPitch = true; } catch (e) { }

  const ZOOMS = [0, 20, 6]; // 0 = toda la pista; si no, segundos visibles
  const COLORES = ['#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#f87171', '#2dd4bf', '#fb923c'];
  const voz = new Audio(); // canal de voz, aparte del beat
  voz.preload = 'auto';
  const AJ = Object.assign({ sinalefa: true, eco: false, desfase: 0 }, JSON.parse(localStorage.getItem('compositor.ajustes') || '{}'));
  const E = { sel: 0, modo: 'escribir', zoom: 0, deshacer: [], filtro: 'todas', res: null, actual: -1, elegida: null, arrastrando: false, verTodo: false, grabando: false, grab: null };
  let P = null, urlAudio = null, urlVoz = null, raf = 0, tGuardar = 0, tColores = 0;

  const filas = () => $('#lineas').children;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esSeccion = t => /^\s*[\[(].*[\])]\s*$/.test(t);
  const fmt = t => {
    if (t == null || !isFinite(t)) return '—:—';
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  };
  const fmtLrc = t => { const m = Math.floor(t / 60), s = t - m * 60; return String(m).padStart(2, '0') + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
  const hayAudio = () => !!(P && P.audio && audio.src);
  const duracion = () => (isFinite(audio.duration) && audio.duration) || (P && P.duracion) || 0;

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('ver');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('ver'), 2000);
  }

  // ---------- Proyectos ----------
  function nuevoProyecto() {
    return {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo: '',
      lineas: [{ t: null, texto: '' }], audio: null, audioNombre: '', picos: null, duracion: 0,
      bucle: { a: null, b: null, on: false }, creado: Date.now(), actualizado: Date.now()
    };
  }
  function cambio() {
    $('#estadoGuardado').textContent = '•';
    clearTimeout(tGuardar);
    tGuardar = setTimeout(guardar, 600);
  }
  async function guardar() {
    clearTimeout(tGuardar);
    if (!P) return;
    P.titulo = $('#titulo').value.trim();
    P.actualizado = Date.now();
    try { await DB.guardar(P); $('#estadoGuardado').textContent = '✓'; }
    catch (e) { console.error(e); $('#estadoGuardado').textContent = '⚠'; }
  }
  function abrirProyecto(p) {
    detenerGrabacion();
    audio.pause();
    P = p;
    if (!P.tomas) P.tomas = [];
    if (!P.bucle) P.bucle = { a: null, b: null, on: false };
    if (!P.lineas || !P.lineas.length) P.lineas = [{ t: null, texto: '' }];
    localStorage.setItem('compositor.ultimo', P.id);
    $('#titulo').value = P.titulo || '';
    E.sel = 0; E.deshacer = []; E.actual = -1;
    if (P.audio) ponerAudio(P.audio, false); else quitarAudioUI();
    renderLineas();
    actualizarBucleUI();
    ponerVoz();
    Rimas.agregarTexto(P.lineas.map(l => l.texto).join(' '));
    $('#estadoGuardado').textContent = '✓';
  }

  // ---------- Audio ----------
  function ponerAudio(blob, analizar) {
    if (urlAudio) URL.revokeObjectURL(urlAudio);
    urlAudio = URL.createObjectURL(blob);
    audio.src = urlAudio;
    audio.playbackRate = +$('#velocidad').value;
    $('#sinAudio').hidden = true;
    $('#conAudio').hidden = false;
    $('#nombrePista').textContent = P.audioNombre || 'pista';
    $('#tTotal').textContent = fmt(P.duracion).replace(/\.\d$/, '');
    requestAnimationFrame(() => { medirFijo(); dibujarOnda(); });
    if (analizar || !P.picos) analizarPicos(blob);
  }
  // Pone un archivo (cargado o creado en el estudio de beats) como pista de la canción
  function cambiarPista(f) {
    audio.pause();
    P.audio = f; P.audioNombre = f.name; P.picos = null; P.duracion = 0;
    P.bucle = { a: null, b: null, on: false };
    if (!P.titulo && !/^Beat /.test(f.name)) { P.titulo = f.name.replace(/\.[^.]+$/, ''); $('#titulo').value = P.titulo; }
    ponerAudio(f, true); actualizarBucleUI(); cambio();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  }
  function quitarAudioUI() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (urlAudio) { URL.revokeObjectURL(urlAudio); urlAudio = null; }
    $('#sinAudio').hidden = false;
    $('#conAudio').hidden = true;
    requestAnimationFrame(medirFijo);
  }
  async function decodificar(blob) {
    const buf = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    try {
      return await new Promise((res, rej) => {
        const pr = ctx.decodeAudioData(buf, res, rej);
        if (pr && pr.then) pr.then(res, rej);
      });
    } finally { if (ctx.close) ctx.close(); }
  }
  function picosDe(ab) {
    const n = Math.max(20, Math.min(Math.ceil(ab.duration * 50), 40000));
    const c0 = ab.getChannelData(0), c1 = ab.numberOfChannels > 1 ? ab.getChannelData(1) : null;
    const bloque = c0.length / n, picos = new Array(n);
    let max = 0;
    for (let k = 0; k < n; k++) {
      const ini = Math.floor(k * bloque), fin = Math.floor((k + 1) * bloque);
      const paso = Math.max(1, Math.floor((fin - ini) / 160));
      let m = 0;
      for (let j = ini; j < fin; j += paso) {
        const v = Math.abs(c0[j]); if (v > m) m = v;
        if (c1) { const w = Math.abs(c1[j]); if (w > m) m = w; }
      }
      picos[k] = m; if (m > max) max = m;
    }
    return picos.map(v => Math.round(v / (max || 1) * 100) / 100);
  }
  async function analizarPicos(blob) {
    const idProyecto = P.id;
    $('#nombrePista').textContent = 'Analizando onda…';
    try {
      const ab = await decodificar(blob);
      if (!P || P.id !== idProyecto) return;
      P.picos = picosDe(ab);
      P.duracion = ab.duration;
      $('#tTotal').textContent = fmt(P.duracion).replace(/\.\d$/, '');
      cambio();
    } catch (e) {
      console.warn('No se pudo analizar la onda', e);
      toast('No se pudo dibujar la onda, pero la pista suena igual');
    }
    if (P && P.id === idProyecto) $('#nombrePista').textContent = P.audioNombre || 'pista';
    dibujarOnda();
  }
  function togglePlay() {
    if (!hayAudio()) return toast('Primero carga una pista');
    if (audio.paused) audio.play().catch(e => toast('No se pudo reproducir: ' + e.message));
    else audio.pause();
  }
  function saltar(d) {
    if (!hayAudio()) return;
    audio.currentTime = Math.max(0, Math.min(duracion() - 0.05, audio.currentTime + d));
    actualizarTiempo();
  }
  function revisarBucle() {
    const b = P.bucle;
    if (!E.grabando && b.on && b.a != null && b.b != null && audio.currentTime >= b.b) audio.currentTime = b.a;
  }
  function tick() {
    raf = 0;
    revisarBucle();
    actualizarTiempo();
    sincronizarVoz();
    if (!audio.paused) raf = requestAnimationFrame(tick);
  }

  // ---------- Voz (tomas en un canal aparte) ----------
  const vozActiva = () => (P && P.tomas || []).find(t => t.id === P.tomaActiva) || null;
  const inicioToma = t => t.inicio + (t.desfase || 0);
  function ponerVoz() {
    voz.pause();
    if (urlVoz) { URL.revokeObjectURL(urlVoz); urlVoz = null; }
    const t = vozActiva();
    if (t) { urlVoz = URL.createObjectURL(t.blob); voz.src = urlVoz; }
    else { voz.removeAttribute('src'); voz.load(); }
    aplicarVolumen();
    renderTomas();
    dibujarOnda();
  }
  function aplicarVolumen() {
    audio.volume = P.volPista != null ? P.volPista : 1;
    voz.volume = P.vozMute ? 0 : (P.volVoz != null ? P.volVoz : 1);
  }
  // Mantiene la voz alineada con el beat (el beat manda)
  function sincronizarVoz() {
    const t = vozActiva();
    if (!t || !urlVoz || E.grabando) { if (!voz.paused) voz.pause(); return; }
    const rel = audio.currentTime - inicioToma(t), dur = t.duracion || voz.duration || 0;
    if (audio.paused || rel < 0 || rel >= dur) { if (!voz.paused) voz.pause(); return; }
    if (voz.playbackRate !== audio.playbackRate) voz.playbackRate = audio.playbackRate;
    if (Math.abs(voz.currentTime - rel) > 0.06) voz.currentTime = rel;
    if (voz.paused) voz.play().catch(() => { });
  }
  function renderTomas() {
    const sel = $('#selToma'), tomas = P.tomas || [];
    sel.innerHTML = '<option value="">' + (tomas.length ? 'Sin voz' : 'Sin tomas') + '</option>' +
      tomas.map(t => '<option value="' + esc(t.id) + '">🎤 ' + esc(t.nombre) + ' · ' + fmt(t.duracion).replace(/\.\d$/, '') + '</option>').join('');
    sel.value = P.tomaActiva || '';
    $('#btnVozMute').classList.toggle('apagado', !!P.vozMute);
    $('#btnVozMute').textContent = P.vozMute ? '🔇' : '🎤';
    const t = vozActiva();
    $('#tomaInfo').hidden = !t;
    $('#sinToma').hidden = !!t;
    if (t) {
      $('#tomaNombre').textContent = t.nombre;
      $('#tomaDatos').textContent = 'Empieza en ' + fmt(inicioToma(t)) + ' · dura ' + fmt(t.duracion);
      $('#tomaDesfase').textContent = ((t.desfase || 0) * 1000 > 0 ? '+' : '') + Math.round((t.desfase || 0) * 1000) + ' ms';
    }
    $('#volPista').value = P.volPista != null ? P.volPista : 1;
    $('#volVoz').value = P.volVoz != null ? P.volVoz : 1;
    $('#chkEco').checked = !!AJ.eco;
  }
  async function grabar() {
    if (E.grabando) return detenerGrabacion();
    if (!hayAudio()) return toast('Primero carga la pista');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder)
      return toast('Este dispositivo no permite grabar aquí');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: !!AJ.eco, noiseSuppression: !!AJ.eco, autoGainControl: false, channelCount: 1 }
      });
    } catch (e) {
      return toast('Sin permiso para usar el micrófono');
    }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
      .find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    let rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : undefined); }
    catch (e) { stream.getTracks().forEach(t => t.stop()); return toast('No se pudo iniciar la grabación'); }
    if (audio.playbackRate !== 1) { audio.playbackRate = 1; $('#velocidad').value = '1'; toast('Velocidad en 1x para grabar'); }
    voz.pause();
    const g = E.grab = { rec, stream, trozos: [], inicio: null, t0: 0, mime };
    rec.ondataavailable = e => { if (e.data && e.data.size) g.trozos.push(e.data); };
    rec.onstart = () => { g.inicio = audio.currentTime; g.t0 = performance.now(); };
    rec.onstop = () => finalizarToma(g);
    try { await audio.play(); } catch (e) { stream.getTracks().forEach(t => t.stop()); E.grab = null; return toast('No se pudo reproducir la pista'); }
    rec.start(1000);
    E.grabando = true;
    document.body.classList.add('grabando');
    const btn = $('#btnGrabar');
    E.relojGrab = setInterval(() => { btn.textContent = '■ ' + fmt(g.t0 ? (performance.now() - g.t0) / 1000 : 0).replace(/\.\d$/, ''); }, 250);
    btn.textContent = '■ 0:00';
  }
  function detenerGrabacion() {
    if (!E.grabando) return;
    E.grabando = false;
    clearInterval(E.relojGrab);
    document.body.classList.remove('grabando');
    $('#btnGrabar').textContent = '● Grabar';
    const g = E.grab;
    try { if (g.rec.state !== 'inactive') g.rec.stop(); } catch (e) { }
    g.stream.getTracks().forEach(t => t.stop());
    if (!audio.paused) audio.pause();
  }
  async function finalizarToma(g) {
    E.grab = null;
    const blob = new Blob(g.trozos, { type: (g.rec && g.rec.mimeType) || g.mime || 'audio/webm' });
    if (!blob.size || g.inicio == null) return toast('La grabación quedó vacía');
    P.tomas = P.tomas || [];
    const num = P.tomas.reduce((m, t) => Math.max(m, +(t.nombre.match(/\d+/) || [0])[0]), 0) + 1;
    const toma = {
      id: Date.now().toString(36), nombre: 'Toma ' + num, blob, mime: blob.type,
      inicio: +g.inicio.toFixed(3), desfase: AJ.desfase || 0,
      duracion: (performance.now() - g.t0) / 1000, picos: null
    };
    P.tomas.push(toma);
    P.tomaActiva = toma.id;
    ponerVoz();
    cambio();
    toast(toma.nombre + ' guardada');
    try {
      const ab = await decodificar(blob);
      toma.picos = picosDe(ab);
      toma.duracion = ab.duration;
      renderTomas(); dibujarOnda(); cambio();
    } catch (e) { console.warn('No se pudo analizar la voz', e); }
  }
  function ajustarDesfase(ms) {
    const t = vozActiva();
    if (!t) return;
    t.desfase = +(((t.desfase || 0) + ms / 1000)).toFixed(3);
    AJ.desfase = t.desfase; // las próximas tomas usan la misma calibración
    localStorage.setItem('compositor.ajustes', JSON.stringify(AJ));
    renderTomas(); dibujarOnda(); cambio();
    if (!audio.paused) { voz.currentTime = Math.max(0, audio.currentTime - inicioToma(t)); }
  }
  // WAV mono 16 bits que empieza en el segundo 0 del beat y dura lo mismo que el beat
  async function exportarVoz() {
    const t = vozActiva();
    if (!t) return toast('No hay toma seleccionada');
    toast('Preparando la voz en WAV…');
    try {
      const ab = await decodificar(t.blob), sr = ab.sampleRate;
      const canales = [];
      for (let c = 0; c < ab.numberOfChannels; c++) canales.push(ab.getChannelData(c));
      const off = Math.round(inicioToma(t) * sr), desde = off < 0 ? -off : 0, dest = Math.max(0, off);
      const largoVoz = Math.max(0, ab.length - desde);
      const total = Math.max(dest + largoVoz, Math.round(duracion() * sr));
      const buf = new ArrayBuffer(44 + total * 2), v = new DataView(buf);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
      v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, total * 2, true);
      for (let i = 0; i < largoVoz; i++) {
        let s = 0;
        for (const c of canales) s += c[desde + i];
        s = Math.max(-1, Math.min(1, s / canales.length));
        v.setInt16(44 + (dest + i) * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      }
      const base = (P.titulo || 'cancion').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 50) || 'cancion';
      descargarBlob(base + ' - voz ' + t.nombre.toLowerCase() + '.wav', new Blob([buf], { type: 'audio/wav' }), 'Voz exportada');
    } catch (e) {
      console.error(e);
      toast('No se pudo exportar la voz');
    }
  }
  // WAV de 16 bits a partir de canales de audio; si algo se pasa del máximo, baja todo un poco
  function wavDe(canales, sr) {
    const n = canales[0].length, nc = canales.length;
    let max = 0;
    for (const c of canales) for (let i = 0; i < n; i++) { const a = Math.abs(c[i]); if (a > max) max = a; }
    const k = max > 0.98 ? 0.98 / max : 1;
    const buf = new ArrayBuffer(44 + n * nc * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * nc * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * nc * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
      const s = Math.max(-1, Math.min(1, canales[c][i] * k));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
    }
    return new Blob([buf], { type: 'audio/wav' });
  }
  // Canción completa: la pista y la voz de la toma elegida mezcladas con los volúmenes de 🎚
  async function exportarCancion() {
    if (!P.audio) return toast('Primero carga la pista o crea un beat');
    toast('Mezclando la canción…');
    try {
      const pista = await decodificar(P.audio), sr = pista.sampleRate;
      const t = P.vozMute ? null : vozActiva();
      const vp = P.volPista != null ? P.volPista : 1, vv = P.volVoz != null ? P.volVoz : 1;
      let vozBuf = null, off = 0;
      if (t) { vozBuf = await decodificar(t.blob); off = Math.round(inicioToma(t) * sr); }
      const finVoz = vozBuf ? off + vozBuf.length : 0;
      const n = Math.max(pista.length, finVoz), nc = Math.min(2, pista.numberOfChannels);
      const canales = [];
      for (let c = 0; c < nc; c++) {
        const sal = new Float32Array(n), src = pista.getChannelData(c);
        for (let i = 0; i < src.length; i++) sal[i] = src[i] * vp;
        canales.push(sal);
      }
      if (vozBuf) {
        const vc = [];
        for (let c = 0; c < vozBuf.numberOfChannels; c++) vc.push(vozBuf.getChannelData(c));
        for (let i = Math.max(0, -off); i < vozBuf.length; i++) {
          let s = 0;
          for (const c of vc) s += c[i];
          s = s / vc.length * vv;
          for (const sal of canales) sal[off + i] += s; // la voz va al centro
        }
      }
      const base = (P.titulo || 'cancion').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 50) || 'cancion';
      descargarBlob(base + (t ? '' : ' - sin voz') + '.wav', wavDe(canales, sr), 'Canción exportada');
      if (!t) toast('No hay toma de voz elegida: se exportó solo la pista');
    } catch (e) {
      console.error(e);
      toast('No se pudo exportar la canción');
    }
  }
  function actualizarTiempo() {
    $('#tActual').textContent = fmt(audio.currentTime);
    resaltarActual();
    dibujarOnda();
  }

  // ---------- Onda ----------
  function ventana() {
    const d = duracion(), z = ZOOMS[E.zoom];
    if (!z || z >= d) return [0, d];
    const a = Math.max(0, Math.min(d - z, audio.currentTime - z / 2));
    return [a, a + z];
  }
  function dibujarOnda() {
    const cv = $('#onda');
    if (!P || $('#conAudio').hidden) return;
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const d = duracion();
    if (!d) return;
    const [v0, v1] = ventana(), esc = W / (v1 - v0), X = t => (t - v0) * esc, cur = audio.currentTime;
    const b = P.bucle;
    if (b.a != null) {
      const xa = X(b.a), xb = X(b.b != null ? b.b : d);
      ctx.fillStyle = b.on ? 'rgba(255,213,74,.18)' : 'rgba(255,255,255,.06)';
      ctx.fillRect(xa, 0, xb - xa, H);
    }
    // carril del beat arriba y, si hay toma, carril de la voz abajo
    const tv = vozActiva(), hV = tv ? Math.round(H * 0.34) : 0, HB = H - hV;
    const picos = P.picos, ancho = 3, mid = HB / 2;
    for (let x = 0; x < W; x += ancho) {
      const t0 = v0 + x / esc, t1 = v0 + (x + ancho) / esc;
      let m = 0.03;
      if (picos) {
        const n = picos.length, i0 = Math.floor(t0 / d * n), i1 = Math.max(i0 + 1, Math.ceil(t1 / d * n));
        for (let i = i0; i < i1 && i < n; i++) if (picos[i] > m) m = picos[i];
      }
      const h = Math.max(2, m * HB * 0.82);
      ctx.fillStyle = t0 < cur ? '#8b5cf6' : '#3a3a55';
      ctx.fillRect(x, mid - h / 2, ancho - 1, h);
    }
    if (tv) {
      const ini = inicioToma(tv), dv = tv.duracion || 0, pv = tv.picos, midV = HB + hV / 2;
      ctx.fillStyle = 'rgba(244,114,182,.08)';
      ctx.fillRect(Math.max(0, X(ini)), HB, Math.min(W, X(ini + dv)) - Math.max(0, X(ini)), hV);
      for (let x = 0; x < W; x += ancho) {
        const t0 = v0 + x / esc - ini, t1 = t0 + ancho / esc;
        if (t1 < 0 || t0 > dv) continue;
        let m = 0.05;
        if (pv && dv) {
          const n = pv.length, i0 = Math.max(0, Math.floor(t0 / dv * n)), i1 = Math.max(i0 + 1, Math.ceil(t1 / dv * n));
          for (let i = i0; i < i1 && i < n; i++) if (pv[i] > m) m = pv[i];
        }
        const h = Math.max(2, m * hV * 0.85);
        ctx.fillStyle = P.vozMute ? '#4a3a48' : (t0 + ini < cur ? '#f472b6' : '#7a4a68');
        ctx.fillRect(x, midV - h / 2, ancho - 1, h);
      }
    }
    ctx.font = '600 10px system-ui,sans-serif';
    P.lineas.forEach((l, i) => {
      if (l.t == null || l.t < v0 || l.t > v1) return;
      const x = X(l.t), sel = i === E.sel;
      ctx.fillStyle = sel ? '#ffd54a' : 'rgba(34,211,238,.85)';
      ctx.fillRect(x - (sel ? 1 : 0.5), 0, sel ? 2 : 1, H);
      if (ZOOMS[E.zoom] || sel) ctx.fillText(String(i + 1), x + 3, 11);
    });
    ctx.fillStyle = '#fff';
    ctx.fillRect(X(cur) - 1, 0, 2, H);
  }
  function buscarEnOnda(e) {
    const cv = $('#onda'), r = cv.getBoundingClientRect(), [v0, v1] = ventana();
    const t = v0 + (e.clientX - r.left) / r.width * (v1 - v0);
    audio.currentTime = Math.max(0, Math.min(duracion() - 0.05, t));
    actualizarTiempo();
  }

  // ---------- Letra ----------
  function crearFila(l, i) {
    const d = document.createElement('div');
    d.className = 'linea';
    d.dataset.i = i;
    d.innerHTML = '<button class="marca" type="button" tabindex="-1"></button><textarea rows="1" class="texto" spellcheck="true" autocapitalize="sentences"></textarea><span class="silabas"></span>';
    const ta = d.querySelector('textarea');
    ta.value = l.texto;
    ta.readOnly = E.modo === 'sincronizar';
    if (i === 0) ta.placeholder = 'Escribe tu primer verso…';
    return d;
  }
  function renderLineas() {
    const cont = $('#lineas');
    cont.innerHTML = '';
    const frag = document.createDocumentFragment();
    P.lineas.forEach((l, i) => frag.appendChild(crearFila(l, i)));
    cont.appendChild(frag);
    [...cont.querySelectorAll('textarea')].forEach(autoAltura);
    actualizarMeta();
    calcularColores();
    E.sel = Math.min(E.sel, P.lineas.length - 1);
    seleccionar(E.sel);
    E.actual = -1;
    resaltarActual();
    dibujarOnda();
  }
  function autoAltura(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
  function actualizarMeta() {
    const fs = filas();
    let ultimo = -1;
    P.lineas.forEach((l, i) => {
      const f = fs[i];
      if (!f) return;
      const m = f.querySelector('.marca');
      m.textContent = fmt(l.t);
      m.classList.toggle('tiene', l.t != null);
      f.classList.toggle('desorden', l.t != null && l.t < ultimo);
      if (l.t != null) ultimo = Math.max(ultimo, l.t);
      actualizarSilabas(i);
    });
  }
  function actualizarSilabas(i) {
    const f = filas()[i], l = P.lineas[i];
    if (!f) return;
    const sec = esSeccion(l.texto);
    f.classList.toggle('seccion', sec);
    const n = sec ? 0 : Rimas.silabasVerso(l.texto, AJ.sinalefa);
    f.querySelector('.silabas').textContent = n || '';
  }
  function programarColores() { clearTimeout(tColores); tColores = setTimeout(calcularColores, 350); }
  function calcularColores() {
    const claves = P.lineas.map(l => (esSeccion(l.texto) || !l.texto.trim()) ? null : Rimas.claveVerso(l.texto));
    const cuenta = {};
    claves.forEach(k => { if (k) cuenta[k] = (cuenta[k] || 0) + 1; });
    const color = {};
    let c = 0;
    const fs = filas();
    claves.forEach((k, i) => {
      const f = fs[i];
      if (!f) return;
      if (k && cuenta[k] > 1) {
        if (!color[k]) color[k] = COLORES[c++ % COLORES.length];
        f.style.setProperty('--rima', color[k]);
        f.title = 'Rima en ' + k.split('').join('-');
      } else { f.style.removeProperty('--rima'); f.title = ''; }
    });
  }
  function seleccionar(i) {
    i = Math.max(0, Math.min(P.lineas.length - 1, i));
    const fs = filas();
    if (fs[E.sel]) fs[E.sel].classList.remove('sel');
    E.sel = i;
    if (fs[i]) fs[i].classList.add('sel');
    $('#numVerso').textContent = 'Verso ' + (i + 1);
    $('#hojaVerso').textContent = i + 1;
    dibujarOnda();
  }
  function enfocar(i, pos) {
    const f = filas()[i];
    if (!f) return;
    const ta = f.querySelector('textarea');
    ta.focus();
    const p = pos === 'fin' ? ta.value.length : pos;
    try { ta.setSelectionRange(p, p); } catch (e) { }
    seleccionar(i);
  }
  function indiceActual(t) {
    let best = -1, bt = -Infinity;
    P.lineas.forEach((l, i) => { if (l.t != null && l.t <= t + 0.02 && l.t >= bt) { bt = l.t; best = i; } });
    return best;
  }
  function resaltarActual() {
    const i = hayAudio() ? indiceActual(audio.currentTime) : -1;
    if (i === E.actual) return;
    const fs = filas();
    if (E.actual >= 0 && fs[E.actual]) fs[E.actual].classList.remove('actual');
    E.actual = i;
    if (i < 0 || !fs[i]) return;
    fs[i].classList.add('actual');
    const escribiendo = document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    if (!audio.paused && E.modo === 'escribir' && !escribiendo) centrar(fs[i]);
  }
  function centrar(el) {
    const r = el.getBoundingClientRect(), alto = $('#fijo').offsetHeight;
    const libre = window.innerHeight - alto - ($('#barraSync').hidden ? 0 : 90);
    if (r.top < alto + 10 || r.bottom > alto + libre - 10)
      window.scrollBy({ top: r.top - alto - libre / 2 + r.height / 2, behavior: 'smooth' });
  }
  function tiempoDeLinea(i) { return P.lineas[i] ? P.lineas[i].t : null; }

  function marcarLinea(i) {
    const l = P.lineas[i];
    E.deshacer.push({ i, t: l.t });
    l.t = +Math.max(0, audio.currentTime).toFixed(2);
    actualizarMeta();
    const f = filas()[i];
    if (f) { f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); }
    if (E.modo === 'sincronizar') {
      let j = i + 1;
      while (j < P.lineas.length && (!P.lineas[j].texto.trim() || esSeccion(P.lineas[j].texto))) j++;
      if (j < P.lineas.length) { seleccionar(j); centrar(filas()[j]); }
      else toast('¡Listo! Marcaste el último verso');
    }
    E.actual = -1;
    resaltarActual();
    dibujarOnda();
    cambio();
  }
  function deshacerSync() {
    const u = E.deshacer.pop();
    if (!u) return toast('Nada que deshacer');
    if (P.lineas[u.i]) P.lineas[u.i].t = u.t;
    actualizarMeta();
    seleccionar(u.i);
    centrar(filas()[u.i]);
    E.actual = -1; resaltarActual();
    cambio();
  }
  function ajustar(d) {
    const l = P.lineas[E.sel];
    if (l.t == null) return toast('Este verso aún no tiene marca');
    l.t = +Math.max(0, l.t + d).toFixed(2);
    actualizarMeta();
    if (hayAudio() && audio.paused) { audio.currentTime = l.t; actualizarTiempo(); }
    else dibujarOnda();
    cambio();
  }

  const acciones = {
    marcar() { if (!hayAudio()) return toast('Primero carga una pista'); marcarLinea(E.sel); },
    menos() { ajustar(-0.1); },
    mas() { ajustar(0.1); },
    desde() {
      const t = tiempoDeLinea(E.sel);
      if (t == null) return toast('Este verso no tiene marca');
      if (!hayAudio()) return;
      audio.currentTime = t; audio.play();
    },
    bucle() {
      const a = tiempoDeLinea(E.sel);
      if (a == null) return toast('Primero marca este verso');
      if (!hayAudio()) return;
      let b = duracion();
      P.lineas.forEach(l => { if (l.t != null && l.t > a + 0.05 && l.t < b) b = l.t; });
      P.bucle = { a, b, on: true };
      actualizarBucleUI();
      audio.currentTime = a; audio.play();
      toast('Repitiendo el verso ' + (E.sel + 1) + ' (🔁 para salir)');
      cambio();
    },
    quitar() {
      const l = P.lineas[E.sel];
      if (l.t == null) return;
      E.deshacer.push({ i: E.sel, t: l.t });
      l.t = null; actualizarMeta(); E.actual = -1; resaltarActual(); dibujarOnda(); cambio();
    },
    rimas() {
      const w = Rimas.ultimaPalabra(P.lineas[E.sel].texto);
      if (!w) return toast('El verso está vacío');
      irARimas(w);
    },
    borrar() {
      const l = P.lineas[E.sel];
      if (l.texto.trim() && !confirm('¿Borrar el verso ' + (E.sel + 1) + '?')) return;
      if (P.lineas.length === 1) P.lineas[0] = { t: null, texto: '' };
      else P.lineas.splice(E.sel, 1);
      renderLineas(); cambio();
    }
  };

  // ---------- Bucle A-B ----------
  function actualizarBucleUI() {
    const b = P.bucle;
    $('#btnA').classList.toggle('puesto', b.a != null);
    $('#btnB').classList.toggle('puesto', b.b != null);
    $('#btnBucle').classList.toggle('on', !!b.on);
    dibujarOnda();
  }

  // ---------- Rimas ----------
  function cambiarTab(n) {
    document.body.dataset.tab = n;
    $$('.pestanas button').forEach(b => b.classList.toggle('activa', b.dataset.tab === n));
    $('#panelLetra').classList.toggle('activo', n === 'letra');
    $('#panelRimas').classList.toggle('activo', n === 'rimas');
    if (n === 'rimas') cerrarHoja();
  }
  function irARimas(w) {
    $('#buscarRima').value = w;
    buscar(w);
    cambiarTab('rimas');
    if (window.innerWidth < 900) window.scrollTo({ top: 0 });
  }
  function buscar(texto) {
    const w = Rimas.ultimaPalabra(texto);
    const info = w && Rimas.analizar(w);
    const inf = $('#infoPalabra');
    E.verTodo = false;
    if (!info) {
      inf.innerHTML = '';
      E.res = null;
      $('#resultados').innerHTML = '<p class="vacio">Escribe una palabra para ver con qué rima.</p>';
      return;
    }
    E.res = Rimas.buscar(w);
    inf.innerHTML = '<b>' + esc(info.palabra) + '</b> · ' + info.silabas + ' sílaba' + (info.silabas > 1 ? 's' : '') + ' · ' + info.tipo +
      '<div class="claves"><span>Consonante: <b>-' + esc(info.terminacion) + '</b></span><span>Asonante: <b>' + info.asonante.split('').join('-') + '</b></span></div>' +
      (Rimas.existe(w) ? '' : '<button id="btnGuardarPalabra" class="btn chico">+ Guardar «' + esc(info.palabra) + '» en mi diccionario</button>');
    renderResultados();
  }
  function renderResultados() {
    const r = E.res, cont = $('#resultados');
    if (!r) return;
    const f = E.filtro;
    const pasa = x => f === 'todas' || (f === '5' ? x.s >= 5 : x.s === +f);
    const grupo = (titulo, desc, lista, clase) => {
      const l = lista.filter(pasa);
      let h = '<h3>' + titulo + '<small>' + l.length + '</small></h3><p class="desc">' + desc + '</p>';
      if (!l.length) return h + '<p class="vacio">Sin resultados' + (f !== 'todas' ? ' con ese número de sílabas' : '') + '.</p>';
      const max = E.verTodo ? l.length : 240;
      h += '<div class="chips-res ' + clase + '">' + l.slice(0, max).map(x => '<button data-w="' + esc(x.p) + '">' + esc(x.p) + '<i>' + x.s + '</i></button>').join('') + '</div>';
      if (l.length > max) h += '<button class="btn chico ver-mas">Ver las ' + l.length + '</button>';
      return h;
    };
    cont.innerHTML = grupo('Rima consonante', 'Suenan igual desde la vocal acentuada', r.consonantes, 'cons') +
      grupo('Rima asonante', 'Coinciden solo las vocales', r.asonantes, 'ason');
  }
  function abrirHoja(w) {
    E.elegida = w;
    $('#hojaPalabra').textContent = w;
    $('#hojaVerso').textContent = E.sel + 1;
    $('#hoja').hidden = false;
  }
  function cerrarHoja() { $('#hoja').hidden = true; E.elegida = null; }
  function insertarPalabra(w) {
    const i = E.sel, l = P.lineas[i];
    l.texto = l.texto.trim() ? l.texto.replace(/\s*$/, ' ') + w : w;
    const f = filas()[i];
    if (f) { const ta = f.querySelector('textarea'); ta.value = l.texto; autoAltura(ta); }
    actualizarSilabas(i); calcularColores(); cambio();
    toast('«' + w + '» → verso ' + (i + 1));
  }
  function guardarMisPalabras(w) {
    const lista = JSON.parse(localStorage.getItem('compositor.misPalabras') || '[]');
    if (!lista.includes(w)) lista.push(w);
    localStorage.setItem('compositor.misPalabras', JSON.stringify(lista));
  }

  // ---------- Importar / exportar ----------
  function parsearLrc(txt) {
    const lineas = [];
    let titulo = '';
    const tagRe = /\[(\d{1,3}):(\d{1,2}(?:[.,:]\d{1,3})?)\]/g;
    txt.replace(/^﻿/, '').split(/\r?\n/).forEach(raw => {
      const meta = raw.match(/^\s*\[(ti|ar|al|by|offset|length|re|ve|au):(.*)\]\s*$/i);
      if (meta) { if (meta[1].toLowerCase() === 'ti') titulo = meta[2].trim(); return; }
      const tiempos = [];
      let m;
      tagRe.lastIndex = 0;
      while ((m = tagRe.exec(raw))) tiempos.push(+m[1] * 60 + parseFloat(m[2].replace(/[,:]/, '.')));
      const texto = raw.replace(tagRe, '').trim();
      if (!tiempos.length) lineas.push({ t: null, texto });
      else tiempos.forEach(t => lineas.push({ t: +t.toFixed(2), texto }));
    });
    while (lineas.length && !lineas[lineas.length - 1].texto && lineas[lineas.length - 1].t == null) lineas.pop();
    return { lineas, titulo };
  }
  const ANDROID = window.AndroidApp || null; // puente cuando corre dentro del APK
  async function copiarTexto(t) {
    if (ANDROID) { ANDROID.copiar(t); return; }
    await navigator.clipboard.writeText(t);
  }
  async function descargarBlob(nombre, blob, aviso) {
    if (ANDROID && ANDROID.binarioInicio) {
      // se manda por partes en base64 para no saturar el puente con archivos grandes
      const bytes = new Uint8Array(await blob.arrayBuffer()), TROZO = 393216;
      ANDROID.binarioInicio();
      for (let i = 0; i < bytes.length; i += TROZO) {
        const parte = bytes.subarray(i, i + TROZO);
        let s = '';
        for (let j = 0; j < parte.length; j += 8192) s += String.fromCharCode.apply(null, parte.subarray(j, j + 8192));
        ANDROID.binarioParte(btoa(s));
      }
      ANDROID.binarioFin(nombre, blob.type || 'application/octet-stream');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast(aviso || 'Archivo listo');
  }
  function descargar(nombre, texto) {
    if (ANDROID) { ANDROID.guardarArchivo(nombre, texto); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
    a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  const nombreArchivo = ext => ((P.titulo || 'letra').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'letra') + '.' + ext;
  const textoPlano = () => P.lineas.map(l => l.texto).join('\n');
  const textoLrc = () => (P.titulo ? '[ti:' + P.titulo + ']\n' : '') + '[by:Compositor]\n' +
    P.lineas.map(l => (l.t != null ? '[' + fmtLrc(l.t) + ']' : '') + l.texto).join('\n');

  async function mostrarProyectos() {
    await guardar();
    const lista = (await DB.listar().catch(() => [])).sort((a, b) => b.actualizado - a.actualizado);
    $('#listaProyectos').innerHTML = lista.map(p =>
      '<li data-id="' + esc(p.id) + '" class="' + (p.id === P.id ? 'actual' : '') + '"><button class="abrir"><b>' + esc(p.titulo || 'Sin título') +
      '</b><small>' + p.lineas.filter(l => l.texto.trim()).length + ' versos · ' + (p.audio ? '🎵 ' + esc(p.audioNombre || 'pista') : 'sin pista') +
      ' · ' + new Date(p.actualizado).toLocaleDateString('es') + '</small></button><button class="borrar" title="Borrar">🗑</button></li>').join('') ||
      '<li><p class="vacio">Aún no hay canciones guardadas.</p></li>';
    $('#dlgProyectos').showModal();
  }

  function cambiarModo(m) {
    E.modo = m;
    document.body.classList.toggle('modo-sync', m === 'sincronizar');
    $$('.modo button').forEach(b => b.classList.toggle('activa', b.dataset.modo === m));
    $$('#lineas textarea').forEach(t => { t.readOnly = m === 'sincronizar'; });
    $('#barraSync').hidden = m !== 'sincronizar';
    $('#ayudaSync').hidden = m !== 'sincronizar';
    if (m === 'sincronizar') {
      if (document.activeElement) document.activeElement.blur();
      document.body.classList.remove('escribiendo');
      if (!hayAudio()) toast('Carga una pista para sincronizar');
    }
  }

  function medirFijo() { document.documentElement.style.setProperty('--alto-fijo', $('#fijo').offsetHeight + 'px'); }

  // ---------- Eventos ----------
  function eventos() {
    const cont = $('#lineas');
    cont.addEventListener('input', e => {
      const ta = e.target;
      if (!ta.matches('textarea')) return;
      const i = +ta.closest('.linea').dataset.i;
      if (/\r?\n/.test(ta.value)) {
        const partes = ta.value.split(/\r?\n/);
        P.lineas[i].texto = partes[0];
        P.lineas.splice(i + 1, 0, ...partes.slice(1).map(t => ({ t: null, texto: t })));
        renderLineas();
        enfocar(i + partes.length - 1, partes.length === 2 ? 0 : 'fin');
        cambio();
        return;
      }
      P.lineas[i].texto = ta.value;
      autoAltura(ta);
      actualizarSilabas(i);
      programarColores();
      cambio();
    });
    cont.addEventListener('keydown', e => {
      const ta = e.target;
      if (!ta.matches('textarea') || ta.readOnly) return;
      const i = +ta.closest('.linea').dataset.i;
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); acciones.marcar(); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        const antes = ta.value.slice(0, ta.selectionStart), desp = ta.value.slice(ta.selectionEnd);
        P.lineas[i].texto = antes;
        P.lineas.splice(i + 1, 0, { t: null, texto: desp });
        renderLineas(); enfocar(i + 1, 0); cambio();
      } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0 && i > 0) {
        e.preventDefault();
        const prev = P.lineas[i - 1], largo = prev.texto.length;
        prev.texto += P.lineas[i].texto;
        if (prev.t == null) prev.t = P.lineas[i].t;
        P.lineas.splice(i, 1);
        renderLineas(); enfocar(i - 1, largo); cambio();
      } else if (e.key === 'ArrowUp' && ta.selectionStart === 0 && i > 0) {
        e.preventDefault(); enfocar(i - 1, 'fin');
      } else if (e.key === 'ArrowDown' && ta.selectionEnd === ta.value.length && i < P.lineas.length - 1) {
        e.preventDefault(); enfocar(i + 1, 'fin');
      }
    });
    cont.addEventListener('focusin', e => {
      if (!e.target.matches('textarea')) return;
      seleccionar(+e.target.closest('.linea').dataset.i);
      if (E.modo === 'escribir') document.body.classList.add('escribiendo');
    });
    cont.addEventListener('focusout', () => setTimeout(() => {
      if (!document.activeElement || document.activeElement.tagName !== 'TEXTAREA') document.body.classList.remove('escribiendo');
    }, 50));
    cont.addEventListener('click', e => {
      const fila = e.target.closest('.linea');
      if (!fila) return;
      const i = +fila.dataset.i;
      if (e.target.closest('.marca')) {
        seleccionar(i);
        const t = tiempoDeLinea(i);
        if (t != null && hayAudio()) { audio.currentTime = t; actualizarTiempo(); }
        else if (t == null) toast('Sin marca. Usa ⏱ Marcar');
        return;
      }
      if (E.modo === 'sincronizar') seleccionar(i);
    });
    $('#btnAgregarLinea').addEventListener('click', () => {
      P.lineas.push({ t: null, texto: '' });
      renderLineas(); enfocar(P.lineas.length - 1, 0); cambio();
    });

    const herr = $('#herramientas');
    herr.addEventListener('mousedown', e => e.preventDefault()); // no cerrar el teclado
    herr.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]');
      if (b) acciones[b.dataset.a]();
    });

    $('#titulo').addEventListener('input', cambio);
    $('#archivoAudio').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      cambiarPista(f);
      e.target.value = '';
    });

    audio.addEventListener('loadedmetadata', () => {
      if (!P.duracion) P.duracion = audio.duration;
      $('#tTotal').textContent = fmt(audio.duration).replace(/\.\d$/, '');
      dibujarOnda();
    });
    audio.addEventListener('play', () => { $('#btnPlay').textContent = '❚❚'; if (!raf) raf = requestAnimationFrame(tick); });
    audio.addEventListener('pause', () => {
      $('#btnPlay').textContent = '▶';
      if (E.grabando) detenerGrabacion(); // pausar = terminar la toma
      voz.pause();
      actualizarTiempo();
    });
    audio.addEventListener('ended', () => { if (E.grabando) detenerGrabacion(); });
    audio.addEventListener('seeked', () => { actualizarTiempo(); sincronizarVoz(); });
    audio.addEventListener('seeking', () => { if (E.grabando) { detenerGrabacion(); toast('Grabación detenida: moviste la pista'); } });

    // Voz
    $('#btnGrabar').addEventListener('click', grabar);
    $('#selToma').addEventListener('change', e => { P.tomaActiva = e.target.value || null; ponerVoz(); sincronizarVoz(); cambio(); });
    $('#btnVozMute').addEventListener('click', () => {
      P.vozMute = !P.vozMute; aplicarVolumen(); renderTomas(); dibujarOnda(); cambio();
      toast(P.vozMute ? 'Voz silenciada' : 'Voz activada');
    });
    $('#btnMezcla').addEventListener('click', () => { renderTomas(); $('#dlgMezcla').showModal(); });
    $('#volPista').addEventListener('input', e => { P.volPista = +e.target.value; aplicarVolumen(); cambio(); });
    $('#volVoz').addEventListener('input', e => { P.volVoz = +e.target.value; aplicarVolumen(); cambio(); });
    $('#chkEco').addEventListener('change', e => { AJ.eco = e.target.checked; localStorage.setItem('compositor.ajustes', JSON.stringify(AJ)); });
    $('#dlgMezcla').addEventListener('click', async e => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      const a = b.dataset.v, t = vozActiva();
      if (a === 'exportar') exportarVoz();
      else if (a === 'renombrar' && t) {
        const n = prompt('Nombre de la toma', t.nombre);
        if (n && n.trim()) { t.nombre = n.trim().slice(0, 40); renderTomas(); cambio(); }
      } else if (a === 'borrar' && t) {
        if (!confirm('¿Borrar «' + t.nombre + '»? No se puede deshacer.')) return;
        P.tomas = P.tomas.filter(x => x !== t);
        P.tomaActiva = P.tomas.length ? P.tomas[P.tomas.length - 1].id : null;
        ponerVoz(); cambio();
      } else if (a === 'escuchar' && t) {
        audio.currentTime = Math.max(0, inicioToma(t)); audio.play();
      } else if (a.startsWith('d')) ajustarDesfase(+a.slice(1));
    });
    // Respaldo cuando requestAnimationFrame está pausado (pestaña oculta o pantalla bloqueada)
    audio.addEventListener('timeupdate', () => {
      revisarBucle();
      if (document.hidden || !raf) { actualizarTiempo(); sincronizarVoz(); }
    });
    audio.addEventListener('error', () => { if (audio.src) toast('Este formato de audio no es compatible con tu navegador'); });

    $('#btnPlay').addEventListener('click', togglePlay);
    $('#btnAtras').addEventListener('click', () => saltar(-5));
    $('#btnAdelante').addEventListener('click', () => saltar(5));
    $('#btnZoom').addEventListener('click', () => {
      E.zoom = (E.zoom + 1) % ZOOMS.length;
      $('#btnZoom').textContent = ZOOMS[E.zoom] ? ZOOMS[E.zoom] + 's' : 'Todo';
      dibujarOnda();
    });
    $('#velocidad').addEventListener('change', e => { audio.playbackRate = +e.target.value; });
    $('#btnA').addEventListener('click', () => {
      if (!hayAudio()) return;
      P.bucle.a = +audio.currentTime.toFixed(2);
      if (P.bucle.b != null && P.bucle.b <= P.bucle.a) { P.bucle.b = null; P.bucle.on = false; }
      actualizarBucleUI(); cambio(); toast('Inicio del bucle: ' + fmt(P.bucle.a));
    });
    $('#btnB').addEventListener('click', () => {
      if (!hayAudio()) return;
      const t = +audio.currentTime.toFixed(2);
      if (P.bucle.a == null || t <= P.bucle.a) return toast('Primero marca A antes de este punto');
      P.bucle.b = t; P.bucle.on = true;
      actualizarBucleUI(); cambio(); toast('Bucle activado ' + fmt(P.bucle.a) + ' → ' + fmt(t));
    });
    $('#btnBucle').addEventListener('click', () => {
      const b = P.bucle;
      if (b.a == null || b.b == null) return toast('Marca A y B, o usa «🔁 Verso»');
      b.on = !b.on;
      actualizarBucleUI(); cambio();
      toast(b.on ? 'Bucle activado' : 'Bucle desactivado');
    });

    const cv = $('#onda');
    cv.addEventListener('pointerdown', e => {
      if (!hayAudio()) return;
      E.arrastrando = true;
      try { cv.setPointerCapture(e.pointerId); } catch (_) { }
      buscarEnOnda(e);
    });
    cv.addEventListener('pointermove', e => { if (E.arrastrando && !ZOOMS[E.zoom]) buscarEnOnda(e); });
    const soltar = () => { E.arrastrando = false; };
    cv.addEventListener('pointerup', soltar);
    cv.addEventListener('pointercancel', soltar);
    if (window.ResizeObserver) new ResizeObserver(() => { dibujarOnda(); medirFijo(); }).observe($('#fijo'));
    window.addEventListener('resize', () => { dibujarOnda(); medirFijo(); });

    $$('.pestanas button').forEach(b => b.addEventListener('click', () => cambiarTab(b.dataset.tab)));
    $$('.modo button').forEach(b => b.addEventListener('click', () => cambiarModo(b.dataset.modo)));
    $('#btnMarcar').addEventListener('click', () => acciones.marcar());
    $('#btnDeshacerSync').addEventListener('click', deshacerSync);

    $('#formRima').addEventListener('submit', e => { e.preventDefault(); $('#buscarRima').blur(); buscar($('#buscarRima').value); });
    $('#filtroSilabas').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      E.filtro = b.dataset.f;
      $$('#filtroSilabas button').forEach(x => x.classList.toggle('activa', x === b));
      renderResultados();
    });
    $('#resultados').addEventListener('click', e => {
      if (e.target.closest('.ver-mas')) { E.verTodo = true; renderResultados(); return; }
      const b = e.target.closest('button[data-w]');
      if (b) abrirHoja(b.dataset.w);
    });
    $('#infoPalabra').addEventListener('click', e => {
      if (e.target.id !== 'btnGuardarPalabra') return;
      const w = Rimas.limpiar(Rimas.ultimaPalabra($('#buscarRima').value));
      Rimas.agregar(w); guardarMisPalabras(w);
      toast('«' + w + '» guardada en tu diccionario');
      buscar(w);
    });
    $('#hoja').addEventListener('click', async e => {
      const b = e.target.closest('button[data-h]');
      if (!b) return;
      const w = E.elegida, h = b.dataset.h;
      if (h === 'insertar') insertarPalabra(w);
      else if (h === 'copiar') { try { await copiarTexto(w); toast('Copiada'); } catch (_) { toast('No se pudo copiar'); } }
      else if (h === 'rimas') { $('#buscarRima').value = w; buscar(w); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      cerrarHoja();
    });

    // Menú
    $('#btnMenu').addEventListener('click', () => { $('#estSinalefa').textContent = AJ.sinalefa ? 'sí' : 'no'; $('#dlgMenu').showModal(); });
    $('#dlgMenu').addEventListener('click', async e => {
      if (e.target === e.currentTarget) return e.currentTarget.close();
      const b = e.target.closest('button[data-m]');
      if (!b) return;
      const m = b.dataset.m;
      if (m !== 'sinalefa') $('#dlgMenu').close();
      if (m === 'nuevo') { await guardar(); abrirProyecto(nuevoProyecto()); cambiarModo('escribir'); $('#titulo').focus(); }
      else if (m === 'proyectos') mostrarProyectos();
      else if (m === 'pista') $('#archivoAudio').click();
      else if (m === 'quitarPista') {
        if (!P.audio) return toast('No hay pista cargada');
        if (!confirm('¿Quitar la pista de esta canción? La letra y las marcas se conservan.')) return;
        P.audio = null; P.audioNombre = ''; P.picos = null; quitarAudioUI(); cambio();
      }
      else if (m === 'importar') $('#archivoLetra').click();
      else if (m === 'lrc') { descargar(nombreArchivo('lrc'), textoLrc()); if (!ANDROID) toast('Archivo .lrc listo'); }
      else if (m === 'voz') exportarVoz();
      else if (m === 'cancion') exportarCancion();
      else if (m === 'beat') {
        if (!P.beat || !P.beat.cancion.length) return toast('Primero crea un beat en 🥁 Beats');
        window.Estudio.exportar();
      }
      else if (m === 'txt') { descargar(nombreArchivo('txt'), textoPlano()); if (!ANDROID) toast('Archivo .txt listo'); }
      else if (m === 'copiar') { try { await copiarTexto(textoPlano()); toast('Letra copiada'); } catch (_) { toast('No se pudo copiar'); } }
      else if (m === 'sinalefa') {
        AJ.sinalefa = !AJ.sinalefa;
        localStorage.setItem('compositor.ajustes', JSON.stringify(AJ));
        $('#estSinalefa').textContent = AJ.sinalefa ? 'sí' : 'no';
        actualizarMeta();
      }
      else if (m === 'ayuda') $('#dlgAyuda').showModal();
    });
    $$('[data-cerrar]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
    $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
    $('#listaProyectos').addEventListener('click', async e => {
      const li = e.target.closest('li[data-id]');
      if (!li) return;
      const id = li.dataset.id;
      if (e.target.closest('.borrar')) {
        const p = await DB.obtener(id);
        if (!confirm('¿Borrar «' + (p.titulo || 'Sin título') + '» para siempre?')) return;
        await DB.borrar(id);
        if (id === P.id) {
          const resto = (await DB.listar()).sort((a, b) => b.actualizado - a.actualizado);
          abrirProyecto(resto[0] || nuevoProyecto());
        }
        $('#dlgProyectos').close(); mostrarProyectos();
        return;
      }
      const p = await DB.obtener(id);
      $('#dlgProyectos').close();
      if (p) { abrirProyecto(p); cambiarModo('escribir'); }
    });
    $('#archivoLetra').addEventListener('change', async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const r = parsearLrc(await f.text());
      const hay = P.lineas.some(l => l.texto.trim());
      if (hay && !confirm('¿Reemplazar la letra actual por la del archivo?')) return;
      P.lineas = r.lineas.length ? r.lineas : [{ t: null, texto: '' }];
      if (r.titulo && !$('#titulo').value) $('#titulo').value = r.titulo;
      E.sel = 0; renderLineas(); cambio();
      Rimas.agregarTexto(textoPlano());
      toast('Letra importada: ' + P.lineas.length + ' líneas');
    });

    // Teclado
    document.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('dialog')) return;
      if (document.body.classList.contains('vista-estudio')) return; // el estudio maneja su teclado
      const t = e.target, enCampo = /INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.readOnly;
      if (e.key === 'Escape' && !$('#hoja').hidden) { cerrarHoja(); return; }
      if (e.key === 'Escape') { e.preventDefault(); togglePlay(); return; }
      if (enCampo) return;
      if (E.modo === 'sincronizar') {
        if (e.key === 'Enter' || e.key === 'm' || e.key === 'M') { e.preventDefault(); acciones.marcar(); return; }
        if (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); deshacerSync(); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); seleccionar(E.sel - 1); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); seleccionar(E.sel + 1); return; }
      }
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowLeft') saltar(-2);
      else if (e.key === 'ArrowRight') saltar(2);
    });
    // Que los botones no se queden con el foco (Espacio/Enter los volvería a pulsar)
    document.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && !b.closest('dialog')) b.blur();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && $('#estadoGuardado').textContent === '•') guardar(); });
    window.addEventListener('pagehide', () => { if ($('#estadoGuardado').textContent === '•') guardar(); });
  }

  // Lo que el estudio de beats necesita de la app
  window.Compositor = {
    get P() { return P; },
    cambio, toast, cambiarPista, descargarBlob,
    pausar: () => { if (!audio.paused) audio.pause(); }
  };

  async function iniciar() {
    eventos();
    let p = null;
    try {
      await DB.abrir();
      const id = localStorage.getItem('compositor.ultimo');
      if (id) p = await DB.obtener(id).catch(() => null);
      if (!p) p = (await DB.listar()).sort((a, b) => b.actualizado - a.actualizado)[0] || null;
    } catch (e) {
      console.error(e);
      toast('Este navegador no permite guardar: tu trabajo no se conservará');
    }
    abrirProyecto(p || nuevoProyecto());
    medirFijo();
    const prep = () => {
      Rimas.preparar();
      JSON.parse(localStorage.getItem('compositor.misPalabras') || '[]').forEach(w => Rimas.agregar(w));
    };
    (window.requestIdleCallback || (f => setTimeout(f, 300)))(prep);
    // Botón Atrás de Android: cierra lo que esté abierto; devuelve false para salir de la app
    window.atrasAndroid = () => {
      const d = $$('dialog').find(x => x.open);
      if (d) { d.close(); return true; }
      if (window.Estudio && Estudio.abierto()) { Estudio.cerrar(); return true; }
      if (!$('#hoja').hidden) { cerrarHoja(); return true; }
      if (document.body.dataset.tab === 'rimas' && window.innerWidth < 900) { cambiarTab('letra'); return true; }
      if (E.modo === 'sincronizar') { cambiarModo('escribir'); return true; }
      if (!audio.paused) audio.pause();
      return false;
    };
    // Avisos de actualización (los manda la parte Android cuando descarga algo nuevo)
    const mostrarAviso = (texto, boton, accion) => {
      $('#avisoTexto').textContent = texto;
      $('#avisoBoton').textContent = boton;
      $('#avisoBoton').onclick = accion;
      $('#aviso').hidden = false;
    };
    $('#avisoCerrar').addEventListener('click', () => { $('#aviso').hidden = true; });
    window.avisoActualizacion = info => {
      if (!info || !ANDROID) return;
      if (info.web) mostrarAviso('🎉 Hay mejoras nuevas listas.', 'Actualizar ahora', async () => { await guardar(); ANDROID.recargar(); });
      else if (info.apk) mostrarAviso('📲 Hay una versión nueva de la app (' + info.apk.versionName + ').', 'Descargar', () => ANDROID.abrirDescarga(info.apk.url));
    };
    if (ANDROID && ANDROID.estadoActualizacion) { try { window.avisoActualizacion(JSON.parse(ANDROID.estadoActualizacion())); } catch (e) { } }
    if (ANDROID && ANDROID.version) $('#versionApp').textContent = 'Versión: ' + ANDROID.version();
    else fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(v => { $('#versionApp').textContent = 'Versión web ' + v.web; }).catch(() => { });
    window.guardarAndroid = () => { if ($('#estadoGuardado').textContent === '•') guardar(); };
    if (!ANDROID && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  iniciar();
})();
