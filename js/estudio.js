// Estudio de beats: batería por pasos, bajo y melodía, patrones y orden de la canción.
// Los sonidos sintetizados se generan aquí mismo; los instrumentos reales son grabaciones
// (carpeta sonidos/) que se descargan la primera vez que se eligen y quedan guardadas.
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const C = () => window.Compositor;
  const PASOS = 16;
  const NOTAS = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  const ESCALAS = {
    menor: { n: 'Menor', i: [0, 2, 3, 5, 7, 8, 10] },
    mayor: { n: 'Mayor', i: [0, 2, 4, 5, 7, 9, 11] },
    penta: { n: 'Pentatónica menor', i: [0, 3, 5, 7, 10] },
    armonica: { n: 'Menor armónica', i: [0, 2, 3, 5, 7, 8, 11] },
    dorica: { n: 'Dórica', i: [0, 2, 3, 5, 7, 9, 10] }
  };
  const BATERIA = [
    { id: 'bombo', n: 'Bombo' }, { id: 'caja', n: 'Caja' }, { id: 'palmas', n: 'Palmas' },
    { id: 'hat', n: 'Hi-hat' }, { id: 'hatAb', n: 'Hat abierto' }, { id: 'rim', n: 'Rim' }, { id: 'tom', n: 'Tom' }
  ];
  const SONIDOS = {
    bajo: { '808': '808', sub: 'Sub', synth: 'Bajo sintetizado' },
    melodia: { piano: 'Piano eléctrico', pluck: 'Pluck', pad: 'Pad', campana: 'Campana' }
  };
  // Instrumentos reales: id -> [nombre, segundos que tarda en apagarse al soltar la nota]
  const REALES = {
    bajo: { 'r-bajo-electrico': ['Bajo eléctrico', 0.12], 'r-contrabajo': ['Contrabajo', 0.15] },
    melodia: {
      'r-piano': ['Piano de cola', 0.4], 'r-guitarra-acustica': ['Guitarra acústica', 0.35],
      'r-guitarra-nylon': ['Guitarra española', 0.35], 'r-guitarra-electrica': ['Guitarra eléctrica', 0.3],
      'r-arpa': ['Arpa', 0.6], 'r-violin': ['Violín', 0.2], 'r-chelo': ['Chelo', 0.2], 'r-flauta': ['Flauta', 0.12],
      'r-saxofon': ['Saxofón', 0.12], 'r-trompeta': ['Trompeta', 0.1], 'r-xilofono': ['Xilófono', 0.5], 'r-organo': ['Órgano', 0.08]
    }
  };
  const esReal = id => typeof id === 'string' && id.startsWith('r-');
  const nombreSonido = (inst, id) => (REALES[inst][id] ? REALES[inst][id][0] : SONIDOS[inst][id] || id);
  const DURACIONES = { 1: '1 paso', 2: '2 pasos', 4: '4 pasos', 8: '8 pasos', 16: 'Compás entero' };
  const PLANTILLAS = {
    boombap: { n: 'Boom bap', bpm: 90, swing: 0.35, b: { bombo: 'x......x..x.....', caja: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' } },
    trap: { n: 'Trap', bpm: 140, swing: 0, b: { bombo: 'x......x..x.....', caja: '........x.......', hat: 'xxxxxxxxxxxxxxxx', hatAb: '..............x.' } },
    dembow: { n: 'Reggaetón (dembow)', bpm: 95, swing: 0, b: { bombo: 'x...x...x...x...', caja: '...x..x....x..x.', hat: 'x.x.x.x.x.x.x.x.' } },
    lofi: { n: 'Lo-fi', bpm: 80, swing: 0.45, b: { bombo: 'x.....x...x.....', caja: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', rim: '..........x.....' } },
    drill: { n: 'Drill', bpm: 142, swing: 0, b: { bombo: 'x.........x.....', caja: '......x.......x.', hat: 'x..x..x.x..x.x..', palmas: '......x.......x.' } }
  };

  // ---------- Modelo ----------
  const vacio = () => Array(PASOS).fill(0);
  const desdeTexto = s => [...(s || '').padEnd(PASOS, '.')].slice(0, PASOS).map(c => (c === 'x' ? 1 : 0));
  function nuevoPatron(nombre) {
    const bat = {};
    BATERIA.forEach(r => { bat[r.id] = vacio(); });
    return { nombre, bateria: bat, bajo: [], melodia: [] };
  }
  function beatInicial() {
    const p = nuevoPatron('A'), pl = PLANTILLAS.boombap;
    BATERIA.forEach(r => { p.bateria[r.id] = desdeTexto(pl.b[r.id]); });
    p.bajo = [{ p: 0, g: 0, d: 6 }, { p: 7, g: 0, d: 3 }, { p: 10, g: 4, d: 6 }];
    p.melodia = [{ p: 0, g: 9, d: 2 }, { p: 3, g: 7, d: 2 }, { p: 6, g: 8, d: 4 }, { p: 12, g: 6, d: 4 }];
    return {
      bpm: pl.bpm, swing: pl.swing, tono: 9, escala: 'menor', sonidoBajo: '808', sonidoMel: 'r-piano',
      vol: { bateria: 0.9, bajo: 0.8, melodia: 0.55 }, mute: {}, patrones: [p], cancion: [0], repetir: 8, actual: 0
    };
  }
  const B = () => C().P.beat;
  const escala = b => (ESCALAS[b.escala] || ESCALAS.menor).i;
  function midiDe(b, g, base) {
    const e = escala(b), L = e.length;
    return base + b.tono + 12 * Math.floor(g / L) + e[((g % L) + L) % L];
  }
  const midiBajo = (b, g) => midiDe(b, g, 36);
  const midiMel = (b, g) => midiDe(b, g, 60);
  const nombreNota = m => NOTAS[m % 12] + (Math.floor(m / 12) - 1);
  const frec = m => 440 * Math.pow(2, (m - 69) / 12);
  const letra = i => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');

  // ---------- Instrumentos reales (grabaciones) ----------
  // En el APK la app vive en otra dirección, así que las grabaciones se piden a la página pública.
  const URL_APP = location.hostname === 'appassets.androidplatform.net' ? 'https://felipeechavarria.github.io/compositor/' : '';
  const URL_SONIDOS = URL_APP + 'sonidos/';
  const CACHE_SONIDOS = 'compositor-sonidos-1';
  const MUESTRAS = { lista: null, buf: {}, cargando: {} };
  const traer = (ruta, primeroRed) => traerUrl(URL_SONIDOS + ruta, primeroRed);
  // Pide un archivo y lo guarda para usarlo luego sin internet
  async function traerUrl(url, primeroRed) {
    let cache = null;
    try { cache = await caches.open(CACHE_SONIDOS); } catch (e) { }
    if (cache && !primeroRed) { const r = await cache.match(url); if (r) return r; }
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) throw new Error('error ' + r.status);
      if (cache) await cache.put(url, r.clone());
      return r;
    } catch (e) {
      const r = cache && await cache.match(url);
      if (r) return r;
      throw e;
    }
  }
  let ctxDecodificar = null;
  function decodificarMuestra(ab) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!ctxDecodificar) ctxDecodificar = new OAC(1, 1, 44100);
    return new Promise((ok, mal) => ctxDecodificar.decodeAudioData(ab, ok, mal));
  }
  // Descarga (o saca de lo guardado) todas las notas de un instrumento real
  function cargarInstrumento(id, progreso) {
    if (!esReal(id) || MUESTRAS.buf[id]) return Promise.resolve();
    if (MUESTRAS.cargando[id]) return MUESTRAS.cargando[id];
    const carpeta = id.slice(2);
    MUESTRAS.cargando[id] = (async () => {
      if (!MUESTRAS.lista) MUESTRAS.lista = await (await traer('lista.json', true)).json();
      const notas = MUESTRAS.lista[carpeta];
      if (!notas) throw new Error('instrumento desconocido');
      let listas = 0;
      const set = await Promise.all(notas.map(async m => {
        const b = await decodificarMuestra(await (await traer(carpeta + '/' + m + '.mp3')).arrayBuffer());
        if (progreso) progreso(++listas / notas.length);
        return { m, b };
      }));
      MUESTRAS.buf[id] = set;
    })().finally(() => { delete MUESTRAS.cargando[id]; });
    return MUESTRAS.cargando[id];
  }
  // Al elegir un instrumento: muestra el avance y avisa si no hay internet
  async function prepararSonido(inst, id, alTerminar) {
    if (!esReal(id) || MUESTRAS.buf[id]) { if (alTerminar) alTerminar(); return; }
    const nombre = nombreSonido(inst, id);
    C().toast('Descargando ' + nombre + '…');
    try {
      await cargarInstrumento(id, f => { if (f < 1) C().toast('Descargando ' + nombre + '… ' + Math.round(f * 100) + '%'); });
      C().toast(nombre + ' listo 🎶');
      if (alTerminar) alTerminar();
    } catch (e) {
      console.error(e);
      C().toast('No se pudo descargar ' + nombre + '. Revisa el internet (mientras tanto suena uno sintetizado).');
    }
  }

  // ---------- Motor de sonido (sirve para tocar en vivo y para crear el archivo) ----------
  function crearMotor(ctx, salida) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    const maestro = ctx.createGain();
    maestro.gain.value = 0.75;
    comp.connect(maestro); maestro.connect(salida);
    const pistas = {};
    ['bateria', 'bajo', 'melodia'].forEach(k => { const g = ctx.createGain(); g.connect(comp); pistas[k] = g; });
    const sr = ctx.sampleRate, rb = ctx.createBuffer(1, sr, sr), rd = rb.getChannelData(0);
    for (let i = 0; i < sr; i++) rd[i] = Math.random() * 2 - 1;
    const curva = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) curva[i] = Math.tanh((i / 512 - 1) * 2.5);
    let hatAbierto = null;
    // al terminar un sonido se desconecta, para que no se acumulen y todo vaya lento
    const soltar = (fuente, salidaNota) => { fuente.onended = () => { try { salidaNota.disconnect(); } catch (e) { } }; };

    function golpe(g, t, pico, caida) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(pico, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.002 + caida);
    }
    function ruido(t, tipo, f, q, pico, caida) {
      const s = ctx.createBufferSource(); s.buffer = rb;
      const fl = ctx.createBiquadFilter(); fl.type = tipo; fl.frequency.value = f; if (q) fl.Q.value = q;
      const g = ctx.createGain(); golpe(g, t, pico, caida);
      s.connect(fl); fl.connect(g); g.connect(pistas.bateria);
      s.start(t, Math.random() * 0.5); s.stop(t + caida + 0.05);
      soltar(s, g);
      return g;
    }
    function tono(t, tipo, f0, f1, tf, pico, caida) {
      const o = ctx.createOscillator(); o.type = tipo;
      o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + tf);
      const g = ctx.createGain(); golpe(g, t, pico, caida);
      o.connect(g); g.connect(pistas.bateria);
      o.start(t); o.stop(t + caida + 0.05);
      soltar(o, g);
    }
    const bateria = {
      bombo(t) { tono(t, 'sine', 160, 42, 0.11, 1, 0.45); tono(t, 'triangle', 900, 200, 0.01, 0.25, 0.015); },
      caja(t) { ruido(t, 'highpass', 1400, 0, 0.55, 0.17); tono(t, 'triangle', 200, 150, 0.05, 0.4, 0.1); },
      palmas(t) {
        [0, 0.011, 0.022].forEach(o => ruido(t + o, 'bandpass', 1300, 1.2, 0.6, 0.02));
        ruido(t + 0.03, 'bandpass', 1200, 1, 0.5, 0.16);
      },
      hat(t) {
        if (hatAbierto) { // el hi-hat cerrado corta al abierto
          try { hatAbierto.gain.cancelScheduledValues(t); hatAbierto.gain.setTargetAtTime(0.0001, t, 0.005); } catch (e) { }
          hatAbierto = null;
        }
        ruido(t, 'highpass', 7500, 0, 0.28, 0.045);
      },
      hatAb(t) { hatAbierto = ruido(t, 'highpass', 7000, 0, 0.25, 0.32); },
      rim(t) { tono(t, 'triangle', 1700, 1500, 0.02, 0.35, 0.035); ruido(t, 'bandpass', 2500, 2, 0.25, 0.025); },
      tom(t) { tono(t, 'sine', 210, 120, 0.25, 0.7, 0.32); }
    };
    // envolvente ataque-caída-sostén-relevo; devuelve cuándo termina
    function adsr(g, t, dur, a, d, s, r, pico) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(pico, t + a);
      g.gain.setTargetAtTime(pico * s, t + a, d / 3);
      const fin = t + Math.max(dur, a);
      g.gain.setTargetAtTime(0, fin, r / 3);
      return fin + r;
    }
    function osc(tipo, f, det) {
      const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = f; if (det) o.detune.value = det;
      return o;
    }
    // nota con una grabación real: usa la más cercana y la afina
    function muestra(t, midi, dur, set, suelta, pista, pico) {
      let s = set[0];
      for (const x of set) if (Math.abs(x.m - midi) < Math.abs(s.m - midi)) s = x;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = s.b;
      src.playbackRate.value = Math.pow(2, (midi - s.m) / 12);
      g.gain.setValueAtTime(pico, t);
      const fin = t + Math.max(dur, 0.05);
      g.gain.setTargetAtTime(0, fin, suelta / 3);
      src.connect(g); g.connect(pistas[pista]);
      src.start(t); src.stop(fin + suelta + 0.05);
      soltar(src, g);
    }
    function bajo(t, midi, dur, tipo) {
      if (esReal(tipo)) {
        if (MUESTRAS.buf[tipo]) return muestra(t, midi, dur, MUESTRAS.buf[tipo], REALES.bajo[tipo][1], 'bajo', 0.9);
        tipo = 'synth'; // aún no se ha descargado
      }
      const f = frec(midi), g = ctx.createGain(), o = ctx.createOscillator();
      let fin;
      g.connect(pistas.bajo);
      if (tipo === 'synth') {
        o.type = 'sawtooth'; o.frequency.value = f;
        const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 6;
        fl.frequency.setValueAtTime(1400, t); fl.frequency.exponentialRampToValueAtTime(180, t + 0.25);
        o.connect(fl); fl.connect(g);
        fin = adsr(g, t, dur, 0.004, 0.2, 0.6, 0.05, 0.6);
      } else if (tipo === 'sub') {
        o.type = 'sine'; o.frequency.value = f; o.connect(g);
        fin = adsr(g, t, dur, 0.005, 0.1, 0.9, 0.06, 0.9);
      } else { // 808 con golpe de afinación y algo de saturación
        o.type = 'sine';
        o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
        const ws = ctx.createWaveShaper(); ws.curve = curva;
        o.connect(ws); ws.connect(g);
        fin = adsr(g, t, dur, 0.004, 0.6, 0.55, 0.08, 0.8);
      }
      o.start(t); o.stop(fin + 0.05);
      soltar(o, g);
    }
    function melodia(t, midi, dur, tipo) {
      if (esReal(tipo)) {
        if (MUESTRAS.buf[tipo]) return muestra(t, midi, dur, MUESTRAS.buf[tipo], REALES.melodia[tipo][1], 'melodia', 0.7);
        tipo = 'piano'; // aún no se ha descargado
      }
      const f = frec(midi), g = ctx.createGain(), os = [];
      g.connect(pistas.melodia);
      let fin;
      if (tipo === 'pluck') {
        const o = osc('sawtooth', f), fl = ctx.createBiquadFilter();
        fl.type = 'lowpass'; fl.Q.value = 2;
        fl.frequency.setValueAtTime(4000, t); fl.frequency.exponentialRampToValueAtTime(300, t + 0.2);
        o.connect(fl); fl.connect(g); os.push(o);
        fin = adsr(g, t, dur, 0.002, 0.15, 0.05, 0.1, 0.5);
      } else if (tipo === 'pad') {
        const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1500; fl.connect(g);
        [-8, 8].forEach(dt => { const o = osc('sawtooth', f, dt); o.connect(fl); os.push(o); });
        fin = adsr(g, t, dur, 0.12, 0.3, 0.8, 0.5, 0.3);
      } else if (tipo === 'campana') {
        const a = osc('sine', f), b = osc('sine', f * 2.76), gb = ctx.createGain();
        gb.gain.value = 0.3; a.connect(g); b.connect(gb); gb.connect(g); os.push(a, b);
        fin = adsr(g, t, dur, 0.002, 1.0, 0.1, 0.6, 0.5);
      } else { // piano eléctrico
        const a = osc('triangle', f), b = osc('sine', f * 2), gb = ctx.createGain();
        gb.gain.value = 0.35; a.connect(g); b.connect(gb); gb.connect(g); os.push(a, b);
        fin = adsr(g, t, dur, 0.004, 0.5, 0.25, 0.3, 0.6);
      }
      os.forEach(o => { o.start(t); o.stop(fin + 0.05); });
      soltar(os[os.length - 1], g);
    }
    return { bateria, bajo, melodia, pistas };
  }
  function aplicarVolumenes(m, b) {
    ['bateria', 'bajo', 'melodia'].forEach(k => { m.pistas[k].gain.value = b.mute[k] ? 0 : b.vol[k]; });
  }
  function tocarPaso(m, b, pat, paso, t, sd) {
    BATERIA.forEach(r => { if (!b.mute[r.id] && pat.bateria[r.id] && pat.bateria[r.id][paso]) m.bateria[r.id](t); });
    pat.bajo.forEach(n => { if (n.p === paso) m.bajo(t, midiBajo(b, n.g), n.d * sd, b.sonidoBajo); });
    pat.melodia.forEach(n => { if (n.p === paso) m.melodia(t, midiMel(b, n.g), n.d * sd * 0.95, b.sonidoMel); });
  }
  const conSwing = (b, paso, t, sd) => t + (paso % 2 ? b.swing * sd * 0.5 : 0);

  // ---------- Reproducción en vivo ----------
  const R = { ctx: null, m: null, timer: 0, raf: 0, sig: 0, paso: 0, idx: 0, modo: null, cola: [], vis: { paso: -1, idx: -1 } };
  function asegurarAudio() {
    if (!R.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      R.ctx = new AC({ latencyHint: 'interactive' });
      R.m = crearMotor(R.ctx, R.ctx.destination);
    }
    if (R.ctx.state === 'suspended') R.ctx.resume();
    aplicarVolumenes(R.m, B());
  }
  function patronSonando() {
    const b = B();
    return R.modo === 'cancion' ? b.patrones[b.cancion[R.idx]] : b.patrones[b.actual];
  }
  function programar() {
    const b = B(), sd = 60 / b.bpm / 4;
    while (R.sig < R.ctx.currentTime + 0.12) {
      const pat = patronSonando();
      if (pat) tocarPaso(R.m, b, pat, R.paso, conSwing(b, R.paso, R.sig, sd), sd);
      R.cola.push({ t: R.sig, paso: R.paso, idx: R.idx });
      R.paso++;
      if (R.paso >= PASOS) {
        R.paso = 0;
        if (R.modo === 'cancion') R.idx = (R.idx + 1) % b.cancion.length;
      }
      R.sig += sd;
    }
    if (R.cola.length > 64) R.cola.splice(0, R.cola.length - 64);
  }
  function play(modo) {
    const b = B();
    if (R.modo === modo) return stop();
    stop();
    if (modo === 'cancion' && !b.cancion.length) return C().toast('Agrega patrones al orden de la canción');
    asegurarAudio();
    C().pausar();
    R.modo = modo; R.paso = 0; R.idx = 0; R.cola = [];
    R.sig = R.ctx.currentTime + 0.08;
    programar();
    R.timer = setInterval(programar, 25);
    R.raf = requestAnimationFrame(cabezal);
    actualizarTransporte();
  }
  function stop() {
    clearInterval(R.timer); cancelAnimationFrame(R.raf);
    R.timer = 0; R.modo = null; R.cola = [];
    marcarCabezal(-1, -1);
    actualizarTransporte();
  }
  function cabezal() {
    if (!R.modo) return;
    const ahora = R.ctx.currentTime;
    let e = null;
    for (const c of R.cola) { if (c.t <= ahora) e = c; else break; }
    if (e) marcarCabezal(e.paso, R.modo === 'cancion' ? e.idx : -1);
    R.raf = requestAnimationFrame(cabezal);
  }
  function marcarCabezal(paso, idx) {
    const b = C().P && C().P.beat;
    const visible = b && (R.modo !== 'cancion' || b.cancion[idx] === b.actual);
    const p = visible ? paso : -1;
    if (p !== R.vis.paso) {
      $$('#rejilla .cabezal').forEach(x => x.classList.remove('cabezal'));
      if (p >= 0) $$('#rejilla [data-p="' + p + '"]').forEach(x => x.classList.add('cabezal'));
      R.vis.paso = p;
    }
    if (idx !== R.vis.idx) {
      $$('#ordenCancion .chip-orden').forEach((x, i) => x.classList.toggle('sonando', i === idx));
      R.vis.idx = idx;
    }
  }
  function previa(fn) {
    if (R.modo) return; // mientras suena ya se escucha
    asegurarAudio();
    fn(R.m, R.ctx.currentTime + 0.01);
  }

  // ---------- Interfaz ----------
  const E = { inst: 'bateria', dur: 2 };
  function cambio() { C().cambio(); }
  function render() {
    const b = B();
    $('#bpmValor').textContent = b.bpm;
    $('#swing').value = b.swing;
    $('#swingValor').textContent = Math.round(b.swing * 100) + '%';
    renderPatrones();
    renderOpciones();
    renderRejilla();
    renderMezcla();
    renderOrden();
    actualizarTransporte();
  }
  function actualizarTransporte() {
    $('#btnPlayPatron').classList.toggle('on', R.modo === 'patron');
    $('#btnPlayCancion').classList.toggle('on', R.modo === 'cancion');
    $('#btnPlayPatron').textContent = R.modo === 'patron' ? '■ Patrón' : '▶ Patrón';
    $('#btnPlayCancion').textContent = R.modo === 'cancion' ? '■ Canción' : '▶ Canción';
  }
  function renderPatrones() {
    const b = B();
    $('#listaPatrones').innerHTML = b.patrones.map((p, i) =>
      '<button class="chip-patron' + (i === b.actual ? ' activa' : '') + '" data-i="' + i + '">' + p.nombre + '</button>').join('');
    $('#btnAgregarOrden').textContent = '+ Agregar ' + b.patrones[b.actual].nombre;
  }
  function opcionesSelect(obj, val) {
    return Object.keys(obj).map(k => '<option value="' + k + '"' + (String(k) === String(val) ? ' selected' : '') + '>' + obj[k] + '</option>').join('');
  }
  function opcionesSonido(inst, val) {
    const reales = {};
    Object.keys(REALES[inst]).forEach(k => { reales[k] = REALES[inst][k][0]; });
    return '<optgroup label="Instrumentos reales">' + opcionesSelect(reales, val) + '</optgroup>' +
      '<optgroup label="Sintetizados">' + opcionesSelect(SONIDOS[inst], val) + '</optgroup>';
  }
  function renderOpciones() {
    const b = B(), el = $('#opcionesInst');
    $$('.tab-inst').forEach(x => x.classList.toggle('activa', x.dataset.inst === E.inst));
    if (E.inst === 'bateria') {
      el.innerHTML = '<label>Plantilla <select id="selPlantilla"><option value="">Elegir…</option>' +
        Object.keys(PLANTILLAS).map(k => '<option value="' + k + '">' + PLANTILLAS[k].n + ' · ' + PLANTILLAS[k].bpm + ' BPM</option>').join('') +
        '</select></label><button class="btn chico" data-o="limpiar">Limpiar batería</button>';
    } else {
      const tonos = {};
      NOTAS.forEach((n, i) => { tonos[i] = n; });
      const esc = {};
      Object.keys(ESCALAS).forEach(k => { esc[k] = ESCALAS[k].n; });
      el.innerHTML =
        '<label>Sonido <select id="selSonido">' + opcionesSonido(E.inst, E.inst === 'bajo' ? b.sonidoBajo : b.sonidoMel) + '</select></label>' +
        '<label>Tono <select id="selTono">' + opcionesSelect(tonos, b.tono) + '</select></label>' +
        '<label>Escala <select id="selEscala">' + opcionesSelect(esc, b.escala) + '</select></label>' +
        '<label>Duración <select id="selDur">' + opcionesSelect(DURACIONES, E.dur) + '</select></label>' +
        '<button class="btn chico" data-o="limpiar">Limpiar ' + (E.inst === 'bajo' ? 'bajo' : 'melodía') + '</button>';
    }
  }
  function filasNotas() {
    const b = B(), L = escala(b).length, total = E.inst === 'bajo' ? L + 1 : 2 * L + 1, filas = [];
    for (let g = total - 1; g >= 0; g--) {
      const m = E.inst === 'bajo' ? midiBajo(b, g) : midiMel(b, g);
      filas.push({ g, nombre: nombreNota(m), raiz: g % L === 0 });
    }
    return filas;
  }
  function renderRejilla() {
    const b = B(), pat = b.patrones[b.actual], el = $('#rejilla');
    let h = '';
    if (E.inst === 'bateria') {
      el.className = 'rejilla bateria';
      BATERIA.forEach(r => {
        h += '<button class="etq' + (b.mute[r.id] ? ' silencio' : '') + '" data-f="' + r.id + '" title="Tocar para silenciar">' + r.n + '</button>';
        for (let p = 0; p < PASOS; p++) h += '<div class="celda' + (pat.bateria[r.id][p] ? ' on' : '') + (p % 4 === 0 ? ' tiempo' : '') + '" data-f="' + r.id + '" data-p="' + p + '"></div>';
      });
    } else {
      el.className = 'rejilla notas ' + E.inst;
      const notas = pat[E.inst], ocup = {};
      notas.forEach(n => { for (let k = 0; k < n.d; k++) ocup[n.g + ':' + (n.p + k)] = k === 0 ? 'ini' : 'sig'; });
      filasNotas().forEach(f => {
        h += '<button class="etq' + (f.raiz ? ' raiz' : '') + '" data-g="' + f.g + '">' + f.nombre + '</button>';
        for (let p = 0; p < PASOS; p++) {
          const o = ocup[f.g + ':' + p];
          h += '<div class="celda' + (o ? ' nota ' + o : '') + (p % 4 === 0 ? ' tiempo' : '') + (f.raiz ? ' fila-raiz' : '') + '" data-g="' + f.g + '" data-p="' + p + '"></div>';
        }
      });
    }
    el.innerHTML = h;
    R.vis.paso = -1;
  }
  function renderMezcla() {
    const b = B();
    $$('#mezclaBeat [data-vol]').forEach(x => { x.value = b.vol[x.dataset.vol]; });
    $$('#mezclaBeat [data-mute]').forEach(x => {
      x.classList.toggle('silencio', !!b.mute[x.dataset.mute]);
      x.textContent = b.mute[x.dataset.mute] ? '🔇' : '🔊';
    });
  }
  function renderOrden() {
    const b = B();
    $('#ordenCancion').innerHTML = b.cancion.length
      ? b.cancion.map((ix, i) => '<button class="chip-orden" data-i="' + i + '" title="Tocar para quitar">' + (b.patrones[ix] ? b.patrones[ix].nombre : '?') + '</button>').join('')
      : '<span class="vacio">Vacío: agrega patrones en el orden en que deben sonar.</span>';
    $('#repetir').value = b.repetir;
    const seg = b.cancion.length * PASOS * b.repetir * 60 / b.bpm / 4;
    $('#duracionBeat').textContent = '≈ ' + Math.floor(seg / 60) + ':' + String(Math.round(seg % 60)).padStart(2, '0');
    R.vis.idx = -1;
  }

  function tocarCelda(el) {
    const b = B(), pat = b.patrones[b.actual], p = +el.dataset.p;
    if (E.inst === 'bateria') {
      const f = el.dataset.f;
      pat.bateria[f][p] = pat.bateria[f][p] ? 0 : 1;
      el.classList.toggle('on', !!pat.bateria[f][p]);
      if (pat.bateria[f][p]) previa((m, t) => m.bateria[f](t));
    } else {
      const g = +el.dataset.g, lista = pat[E.inst];
      const existe = lista.find(n => n.g === g && p >= n.p && p < n.p + n.d);
      if (existe) {
        lista.splice(lista.indexOf(existe), 1);
      } else {
        const d = Math.min(E.dur, PASOS - p), mono = E.inst === 'bajo';
        // el bajo suena de a una nota; la melodía puede hacer acordes
        for (let i = lista.length - 1; i >= 0; i--) {
          const n = lista[i];
          if (mono || n.g === g) {
            if (n.p >= p && n.p < p + d) lista.splice(i, 1);
            else if (n.p < p && n.p + n.d > p) n.d = p - n.p;
          }
        }
        lista.push({ p, g, d });
        const sd = 60 / b.bpm / 4;
        previa((m, t) => (mono ? m.bajo(t, midiBajo(b, g), d * sd, b.sonidoBajo) : m.melodia(t, midiMel(b, g), d * sd, b.sonidoMel)));
      }
      renderRejilla();
    }
    cambio();
  }

  function aplicarPlantilla(k) {
    const b = B(), pat = b.patrones[b.actual], pl = PLANTILLAS[k];
    if (!pl) return;
    const tiene = BATERIA.some(r => pat.bateria[r.id].some(Boolean));
    if (tiene && !confirm('¿Reemplazar la batería del patrón ' + pat.nombre + ' con «' + pl.n + '»?')) return renderOpciones();
    BATERIA.forEach(r => { pat.bateria[r.id] = desdeTexto(pl.b[r.id]); });
    b.bpm = pl.bpm; b.swing = pl.swing;
    render(); cambio();
    C().toast(pl.n + ' · ' + pl.bpm + ' BPM');
  }

  // ---------- Crear el archivo del beat ----------
  function wavMono(buf) {
    const sr = buf.sampleRate, n = buf.length, chs = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
    const ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    let max = 0;
    for (const c of chs) for (let i = 0; i < n; i++) { const a = Math.abs(c[i]); if (a > max) max = a; }
    const k = max > 0.95 ? 0.95 / max : 1; // si se pasa del máximo, se baja todo un poco
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (const c of chs) s += c[i];
      s = Math.max(-1, Math.min(1, s * k / chs.length));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([ab], { type: 'audio/wav' });
  }
  async function crearArchivo(progreso) {
    const b = B();
    if (!b.cancion.length) throw new Error('El orden de la canción está vacío');
    for (const [inst, id] of [['bajo', b.sonidoBajo], ['melodia', b.sonidoMel]]) {
      try { await cargarInstrumento(id); } catch (e) {
        throw new Error('falta descargar ' + nombreSonido(inst, id) + '; conéctate a internet una vez');
      }
    }
    const sd = 60 / b.bpm / 4, total = b.cancion.length * PASOS * b.repetir, sr = 44100;
    const dur = total * sd + 1.5;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new OAC(1, Math.ceil(dur * sr), sr);
    const m = crearMotor(off, off.destination);
    aplicarVolumenes(m, b);
    // Las notas se preparan por tramos mientras se crea el audio: con todas de una vez
    // el navegador se vuelve muy lento en canciones largas.
    let paso = 0;
    const programarHasta = lim => {
      while (paso < total && paso * sd < lim) {
        const p = paso % PASOS, pat = b.patrones[b.cancion[Math.floor(paso / PASOS) % b.cancion.length]];
        if (pat) tocarPaso(m, b, pat, p, conSwing(b, p, paso * sd, sd), sd);
        paso++;
      }
    };
    const TRAMO = 2, cuanto = 128 / sr;
    programarHasta(2 * TRAMO); // siempre se va un tramo adelantado
    if (off.suspend) {
      for (let s = TRAMO; s < dur; s += TRAMO) {
        const ts = Math.round(s / cuanto) * cuanto, lim = s + 2 * TRAMO;
        off.suspend(ts).then(() => { programarHasta(lim); if (progreso) progreso(s / dur); off.resume(); });
      }
    } else programarHasta(Infinity);
    return wavMono(await off.startRendering());
  }
  const nombreBeat = b => 'Beat ' + b.bpm + ' BPM - ' + NOTAS[b.tono] + ' ' + (ESCALAS[b.escala] || ESCALAS.menor).n.toLowerCase() + '.wav';
  // Guarda el beat como archivo en el celular (sin tocar la pista de la canción)
  async function exportar() {
    const b = B();
    if (!b.cancion.length) return C().toast('Agrega patrones al orden de la canción');
    stop();
    const btn = $('#btnExportarBeat'), texto = btn.textContent;
    btn.disabled = true;
    C().toast('Creando el beat…');
    try {
      const wav = await crearArchivo(f => { btn.textContent = 'Creando el beat… ' + Math.round(f * 100) + '%'; });
      const titulo = (C().P.titulo || '').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 40);
      C().descargarBlob((titulo ? titulo + ' - ' : '') + nombreBeat(b), wav, 'Beat exportado');
    } catch (e) {
      console.error(e);
      C().toast('No se pudo crear el beat: ' + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = texto;
    }
  }
  async function usarComoPista() {
    const b = B(), P = C().P;
    if (!b.cancion.length) return C().toast('Agrega patrones al orden de la canción');
    if (P.audio && !/^Beat /.test(P.audioNombre || '') &&
      !confirm('Esto reemplaza la pista actual («' + (P.audioNombre || 'pista') + '») por tu beat. ¿Seguir?')) return;
    stop();
    const btn = $('#btnUsarBeat');
    btn.disabled = true;
    btn.textContent = 'Creando el beat…';
    try {
      const wav = await crearArchivo(f => { btn.textContent = 'Creando el beat… ' + Math.round(f * 100) + '%'; });
      C().cambiarPista(new File([wav], nombreBeat(b), { type: 'audio/wav' }));
      cerrar();
      C().toast('¡Beat listo! Ya es la pista de tu canción');
    } catch (e) {
      console.error(e);
      C().toast('No se pudo crear el beat: ' + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '✅ Usar como pista de la canción';
    }
  }

  // ---------- Abrir / cerrar ----------
  function abrir() {
    const P = C().P;
    if (!P.beat) { P.beat = beatInicial(); cambio(); }
    C().pausar();
    document.body.classList.add('vista-estudio');
    $('#estudio').hidden = false;
    window.scrollTo(0, 0);
    render();
    [['bajo', P.beat.sonidoBajo], ['melodia', P.beat.sonidoMel]].forEach(([inst, id]) => {
      if (esReal(id) && !MUESTRAS.buf[id]) prepararSonido(inst, id);
    });
  }
  function cerrar() {
    stop();
    document.body.classList.remove('vista-estudio');
    $('#estudio').hidden = true;
  }

  function eventos() {
    $('#btnEstudio').addEventListener('click', abrir);
    $('#btnCerrarEstudio').addEventListener('click', cerrar);
    $('#btnPlayPatron').addEventListener('click', () => play('patron'));
    $('#btnPlayCancion').addEventListener('click', () => play('cancion'));
    $$('[data-bpm]').forEach(x => x.addEventListener('click', () => {
      const b = B();
      b.bpm = Math.max(50, Math.min(200, b.bpm + +x.dataset.bpm));
      $('#bpmValor').textContent = b.bpm; renderOrden(); cambio();
    }));
    $('#bpmValor').addEventListener('click', () => {
      const v = parseInt(prompt('Tempo (BPM, entre 50 y 200)', B().bpm), 10);
      if (v >= 50 && v <= 200) { B().bpm = v; $('#bpmValor').textContent = v; renderOrden(); cambio(); }
    });
    $('#swing').addEventListener('input', e => {
      B().swing = +e.target.value;
      $('#swingValor').textContent = Math.round(B().swing * 100) + '%'; cambio();
    });
    $('#listaPatrones').addEventListener('click', e => {
      const x = e.target.closest('[data-i]');
      if (!x) return;
      B().actual = +x.dataset.i; renderPatrones(); renderRejilla(); cambio();
    });
    $('#accionesPatron').addEventListener('click', e => {
      const x = e.target.closest('[data-pa]');
      if (!x) return;
      const b = B(), a = x.dataset.pa;
      if (a === 'nuevo' || a === 'duplicar') {
        if (b.patrones.length >= 26) return C().toast('Máximo 26 patrones');
        const p = a === 'nuevo' ? nuevoPatron('') : JSON.parse(JSON.stringify(b.patrones[b.actual]));
        p.nombre = letra(b.patrones.length);
        b.patrones.push(p); b.actual = b.patrones.length - 1;
        C().toast(a === 'nuevo' ? 'Patrón ' + p.nombre + ' vacío' : 'Copia en el patrón ' + p.nombre);
      } else if (a === 'borrar') {
        if (b.patrones.length === 1) return C().toast('Debe quedar al menos un patrón');
        const i = b.actual;
        if (!confirm('¿Borrar el patrón ' + b.patrones[i].nombre + '?')) return;
        b.patrones.splice(i, 1);
        b.cancion = b.cancion.filter(x => x !== i).map(x => (x > i ? x - 1 : x));
        b.patrones.forEach((p, k) => { p.nombre = letra(k); });
        b.actual = Math.max(0, i - 1);
      }
      render(); cambio();
    });
    $$('.tab-inst').forEach(x => x.addEventListener('click', () => { E.inst = x.dataset.inst; renderOpciones(); renderRejilla(); }));
    $('#opcionesInst').addEventListener('change', e => {
      const b = B(), id = e.target.id, v = e.target.value;
      if (id === 'selPlantilla') return aplicarPlantilla(v);
      if (id === 'selSonido') {
        const inst = E.inst;
        if (inst === 'bajo') b.sonidoBajo = v; else b.sonidoMel = v;
        prepararSonido(inst, v, () => previa((m, t) => (inst === 'bajo' ? m.bajo(t, midiBajo(b, 0), 0.6, v) : m.melodia(t, midiMel(b, 0), 0.8, v))));
      }
      else if (id === 'selTono') b.tono = +v;
      else if (id === 'selEscala') b.escala = v;
      else if (id === 'selDur') { E.dur = +v; return; }
      renderRejilla(); cambio();
    });
    $('#opcionesInst').addEventListener('click', e => {
      if (!e.target.closest('[data-o="limpiar"]')) return;
      const b = B(), pat = b.patrones[b.actual];
      if (!confirm('¿Borrar ' + (E.inst === 'bateria' ? 'la batería' : E.inst === 'bajo' ? 'el bajo' : 'la melodía') + ' del patrón ' + pat.nombre + '?')) return;
      if (E.inst === 'bateria') BATERIA.forEach(r => { pat.bateria[r.id] = vacio(); });
      else pat[E.inst] = [];
      renderRejilla(); cambio();
    });
    $('#rejilla').addEventListener('click', e => {
      const celda = e.target.closest('.celda');
      if (celda) return tocarCelda(celda);
      const etq = e.target.closest('.etq');
      if (!etq) return;
      const b = B();
      if (etq.dataset.f) { // silenciar una pieza de la batería
        b.mute[etq.dataset.f] = !b.mute[etq.dataset.f];
        etq.classList.toggle('silencio', !!b.mute[etq.dataset.f]); cambio();
      } else {
        const g = +etq.dataset.g;
        previa((m, t) => (E.inst === 'bajo' ? m.bajo(t, midiBajo(b, g), 0.4, b.sonidoBajo) : m.melodia(t, midiMel(b, g), 0.4, b.sonidoMel)));
      }
    });
    $('#mezclaBeat').addEventListener('input', e => {
      const k = e.target.dataset.vol;
      if (!k) return;
      B().vol[k] = +e.target.value;
      if (R.m) aplicarVolumenes(R.m, B());
      cambio();
    });
    $('#mezclaBeat').addEventListener('click', e => {
      const x = e.target.closest('[data-mute]');
      if (!x) return;
      const b = B(), k = x.dataset.mute;
      b.mute[k] = !b.mute[k];
      if (R.m) aplicarVolumenes(R.m, b);
      renderMezcla(); cambio();
    });
    $('#btnAgregarOrden').addEventListener('click', () => {
      const b = B();
      if (b.cancion.length >= 64) return C().toast('Máximo 64 partes');
      b.cancion.push(b.actual); renderOrden(); cambio();
    });
    $('#ordenCancion').addEventListener('click', e => {
      const x = e.target.closest('[data-i]');
      if (!x) return;
      B().cancion.splice(+x.dataset.i, 1); renderOrden(); cambio();
    });
    $('#repetir').addEventListener('change', e => {
      B().repetir = Math.max(1, Math.min(64, parseInt(e.target.value, 10) || 1)); renderOrden(); cambio();
    });
    $('#btnUsarBeat').addEventListener('click', usarComoPista);
    $('#btnExportarBeat').addEventListener('click', exportar);
    document.addEventListener('keydown', e => {
      if (!document.body.classList.contains('vista-estudio') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); play(R.modo || 'patron'); }
      if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  }

  window.Estudio = {
    abrir, cerrar, exportar, abierto: () => document.body.classList.contains('vista-estudio'),
    // piezas internas que usa js/copiar.js
    _int: {
      B, PASOS, NOTAS, ESCALAS, REALES, URL_APP, traerUrl, nuevoPatron, letra, midiDe, render, stop,
      cargarInstrumento, prepararSonido, nombreSonido, opcionesSonido
    },
    crearArchivo, cargarInstrumento // para pruebas
  };
  eventos();
})();
