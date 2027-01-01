// ── GUIADO A TRAMO (BETA) ──
// Módulo aparte: solo LEE la posición. No toca el envío; si algo falla aquí, el tracking sigue.
(function () {
  'use strict';
  const URL_GUIADO = 'https://rallyges-guiado.avacac.workers.dev';
  const EN_SALIDA_M = 80, FUERA_M = 100, VUELTA_M = 70, GIRO_M = 50, CERRAR_TRAS_META_M = 200, DESPERTAR_M = 200;
  const DEMO = new URLSearchParams(location.search).has('demo') && window.GUIADO_DEMO;
  // Icono por tipo de zona (copia de la tabla ICONOS POR TIPO DE ZONA de Airtable)
  const ICONOS = {"TRACKING PARTICIPANTES": "tracking_participantes", "HELICÓPTERO": "helicoptero", "FINAL VELOCIDAD LIMITADA": "final_velocidad_limitada", "SUBJEFE DE TRAMO O SECTOR": "subjefe_de_tramo_o_sector", "PARKING VIP/PRENSA": "parking_vip_prensa", "PARQUE CERRADO": "parque_cerrado", "JEFES DE TRAMO O SECTOR": "jefes_de_tramo_o_sector", "RADIO LLEGADA": "radio_llegada", "CUBO BASURA": "cubo_basura", "PASO CARRETERA": "paso_carretera", "ADJUNTO DE SEGURIDAD": "adjunto_de_seguridad", "COMISARIO O PC": "comisario_o_pc", "COMISARIOS DE RUTA": "comisarios_de_ruta", "REAGRUPAMIENTO": "reagrupamiento", "OTROS OFICIALES": "otros_oficiales", "REFUELLING": "refuelling", "DESACELERACIÓN": "desaceleracion", "PARKING OFICIALES": "parking_oficiales", "ZONA DE PRENSA": "zona_de_prensa", "STREAMING RFEDA": "streaming_rfeda", "SIN SALIDA": "sin_salida", "JEFES DE PARQUES": "jefes_de_parques", "RADIO INTERMEDIO": "radio_intermedio", "ENTREGA DE DOCUMENTACIÓN": "entrega_de_documentacion", "ZONA PROHIBIDO PÚBLICO": "zona_prohibido_publico", "ENTREGA DE TROFEOS": "entrega_de_trofeos", "ZONA DE TELEVISIÓN": "zona_de_television", "ZONA VERIFICACIONES TÉCNICAS": "zona_verificaciones_tecnicas", "PANTALLA TIEMPOS": "pantalla_tiempos", "BOMBEROS": "bomberos", "FAN ZONE": "fan_zone", "BÁSCULA": "bascula", "RADIO SALIDA": "radio_salida", "GRÚA": "grua", "GIRO VEHÍCULOS": "giro_vehiculos", "SEGURIDAD": "seguridad", "MONTAJE DE TRAMOS": "montaje_de_tramos", "ZONA VIP": "zona_vip", "INICIO VELOCIDAD LIMITADA": "inicio_velocidad_limitada", "WC": "wc", "ORGANIZACIÓN": "organizacion", "DIRECTORES DE CARRERA": "directores_de_carrera", "LOGÍSTICA": "logistica", "ZONA DE PÚBLICO": "zona_de_publico", "CARAVANA DE SEGURIDAD": "caravana_de_seguridad", "CONTROL STOP": "control_stop", "CRONOMETRADORES": "cronometradores", "CORTE CARRETERA": "corte_carretera", "INICIO TRANSFER": "inicio_transfer", "PUNTO INTERMEDIO": "punto_intermedio", "LLEGADA": "llegada", "RELACIONES CON EQUIPOS": "relaciones_con_equipos", "CONTROL HORARIO": "control_horario", "SECRETARÍA": "secretaria", "ZONA VERIFICACIONES ADMINISTRATIVAS": "zona_verificaciones_administrativas", "AVITUALLAMIENTO": "avituallamiento", "FINAL TRANSFER": "final_transfer", "PUNTO SANITARIO": "punto_sanitario", "TRACKING STAFF": "tracking_staff", "EQUIPO MÉDICO": "equipo_medico", "COMISARIOS DEPORTIVOS": "comisarios_deportivos", "TT RESCATE": "tt_rescate", "RUTA EVACUACIÓN": "ruta_evacuacion", "MEDIOAMBIENTE": "medioambiente", "COMISARIOS TÉCNICOS": "comisarios_tecnicos", "SALIDA": "salida", "PARKING PÚBLICO": "parking_publico", "BOX RECICLAGE": "box_reciclage", "ZONA TÉCNICA": "zona_tecnica", "PARQUE DE TRABAJO": "parque_de_trabajo", "CONTROL ACCESO": "control_acceso"};

  const G = window.GUIADO = { activo: false };
  let tramo = null, watch = null, pos = null, prog = null, dentro = false, enMeta = false, avisados = new Set(), pasados = new Set();
  let carretera = null, carreteraT = 0, carreteraP = null, eligiendo = 0;
  let ocultos = new Set(lee('rallyges_beta_ocultos', []));
  let despertar = lee('rallyges_beta_despertar', false);

  function lee(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (_) { return d; } }
  function guarda(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── geometría ── */
  function metros(a, b) {
    const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
    return Math.hypot(x, y) * 6371000;
  }
  function proyectar(p, t, acum, desde, hasta) {
    const k = Math.cos(p[0] * Math.PI / 180), M = 111195;
    let mejor = { off: Infinity, along: 0 };
    for (let i = 1; i < t.length; i++) {
      if (acum[i] < desde || acum[i - 1] > hasta) continue;
      const ax = (t[i - 1][1] - p[1]) * M * k, ay = (t[i - 1][0] - p[0]) * M;
      const dx = (t[i][1] - t[i - 1][1]) * M * k, dy = (t[i][0] - t[i - 1][0]) * M;
      const u = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const off = Math.hypot(ax + u * dx, ay + u * dy);
      if (off < mejor.off) mejor = { off, along: acum[i - 1] + u * (acum[i] - acum[i - 1]) };
    }
    return mejor;
  }
  // Rumbo en grados (0 = norte) de a hacia b
  function rumboEntre(a, b) {
    const x = (b[1] - a[1]) * Math.cos((a[0] + b[0]) / 2 * Math.PI / 180), y = b[0] - a[0];
    return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
  }
  function puntoEn(t, acum, along) {
    let i = 1;
    while (i < t.length - 1 && acum[i] < along) i++;
    const u = Math.max(0, Math.min(1, (along - acum[i - 1]) / (acum[i] - acum[i - 1] || 1)));
    return [t[i - 1][0] + u * (t[i][0] - t[i - 1][0]), t[i - 1][1] + u * (t[i][1] - t[i - 1][1])];
  }
  // Rumbo de marcha: se calcula con el desplazamiento (la brújula del móvil no es fiable dentro del coche)
  let marcha = null, marchaRef = null, marchaT = 0;
  function actualizarMarcha(p) {
    if (!marchaRef) { marchaRef = p; return; }
    if (metros(marchaRef, p) < 12) return;
    marcha = rumboEntre(marchaRef, p); marchaRef = p; marchaT = Date.now();
  }
  function brujula(destino = tramo.reenganche, mini = false) {
    const enMarcha = marcha !== null && Date.now() - marchaT < 15000;
    const giro = (destino - (enMarcha ? marcha : 0) + 360) % 360;
    const lado = giro < 30 || giro > 330 ? 'De frente' : giro >= 150 && giro <= 210 ? 'Detrás de ti' : giro < 180 ? 'A tu derecha' : 'A tu izquierda';
    const cardinal = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(destino / 45) % 8];
    if (mini) return `<div class="g-brujula g-mini"><svg viewBox="0 0 100 100" style="transform:rotate(${Math.round(giro)}deg)"><path d="M50 6 L80 82 L50 66 L20 82 Z" fill="#fff"/></svg></div>`;
    return `<div class="g-brujula">${enMarcha ? '' : '<span>N</span>'}<svg viewBox="0 0 100 100" style="transform:rotate(${Math.round(giro)}deg)"><path d="M50 6 L80 82 L50 66 L20 82 Z" fill="#fff"/></svg></div>` +
      `<p class="g-lado">${enMarcha ? lado : 'Hacia el ' + cardinal}</p>` + (enMarcha ? '' : '<p>Avanza unos metros para orientar la flecha</p>');
  }
  function preparar(d) {
    const t = d.track, acum = [0];
    for (let i = 1; i < t.length; i++) acum.push(acum[i - 1] + metros(t[i - 1], t[i]));
    const total = acum[acum.length - 1];
    const zonas = d.zonas.map(z => ({ ...z, ...proyectar([z.lat, z.lng], t, acum, 0, total) }))
      .sort((a, b) => a.along - b.along);
    const punto = tipo => zonas.filter(z => z.tipos.includes(tipo)).sort((a, b) => a.off - b.off)[0];
    const s = punto('SALIDA'), l = punto('LLEGADA');
    const ini = s ? s.along : 0, fin = l && l.along > ini ? l.along : total;
    return { ...d, acum, total, zonas, ini, fin, sentido: 1, porMeta: false, haciaMeta: false, extremo: null, nGiro: 0, nFuera: 0, fuera: false, callado: false, off: 0,
      salida: s ? [s.lat, s.lng] : t[0], meta: l ? [l.lat, l.lng] : t[t.length - 1] };
  }

  /* ── distancias ── */
  const fmt = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  const tiposDe = z => z.tipos.length ? z.tipos : ['SIN TIPO'];
  const visible = z => tiposDe(z).some(t => !ocultos.has(t));
  const iconoSrc = z => { const t = z.tipos.find(x => ICONOS[x]); return t ? `iconos/tipo/${ICONOS[t]}.png` : z.icono; };
  function icono(z) {
    const src = iconoSrc(z);
    return src ? `<img src="${esc(src)}" alt="" onerror="this.replaceWith('📍')">` : '<i>📍</i>';
  }

  /* ── datos ── */
  async function api(ruta) {
    if (DEMO) return ruta.startsWith('/tramos') ? DEMO.tramos && { tramos: DEMO.tramos } : DEMO.detalle;
    const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
    try {
      // El PIN de tramos viaja en una cabecera y solo se recuerda en este móvil
      const pin = lee(clavePin(), '');
      const res = await fetch(URL_GUIADO + ruta, { signal: c.signal, headers: pin ? { 'X-Pin': pin } : {} });
      const data = await res.json();
      if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
      return data;
    } finally { clearTimeout(t); }
  }

  /* ── PIN de tramos ── */
  const clavePin = () => `rallyges_pin_${eventoId}`;
  let trasPin = null;
  function pedirPin(mensaje, seguirCon) {
    trasPin = seguirCon;
    abrirHoja(`<h2>🔒 PIN de tramos</h2><p>${esc(mensaje)}. Pídelo a la organización.</p>
      <input id="gPin" type="tel" inputmode="numeric" autocomplete="off" maxlength="12" aria-label="PIN de tramos"
        style="width:100%;font-size:30px;text-align:center;letter-spacing:6px;padding:12px;border-radius:12px;border:2px solid #888">
      <button class="btn btn-primary" data-accion="pin">Entrar</button>`);
  }
  function enviarPin() {
    const v = ($('gPin')?.value || '').trim();
    if (!v) return;
    guarda(clavePin(), v);
    if (trasPin) trasPin();
  }
  // Devuelve true si el error era del PIN y ya se ha atendido
  function errorDePin(e, seguirCon) {
    if (e.status === 401) { guarda(clavePin(), ''); pedirPin(e.message, seguirCon); return true; }
    if (e.status === 429) { guarda(clavePin(), ''); abrirHoja(`<h2>Acceso bloqueado</h2><p>${esc(e.message)}</p>`); return true; }
    return false;
  }

  /* ── pantallas ── */
  const APARTADO_M = 50;   // puntos a más distancia del track llevan aviso
  const aviso = z => z.off > APARTADO_M ? `<small class="g-apart">a ${fmt(z.off)} del recorrido</small>` : '';
  const panel = () => $('guiado');
  // Símbolo según el tipo de sector y hora de salida (si el Worker las envía)
  const SIMBOLOS = { 'TRAMO ESTÁNDAR': ['crono', '⏱', 'Cronometrado'], 'TRAMO ENLACE': ['enlace', '➜', 'Enlace'],
    'PARQUE DE TRABAJO': ['parada', '🔧', 'Asistencia'], 'PARQUE CERRADO': ['parada', 'P', 'Parque cerrado'], 'REAGRUPAMIENTO': ['parada', '⏸', 'Reagrupamiento'] };
  const enMadrid = (iso, o) => new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', ...o }).format(new Date(iso));
  // Minutos antes de la función elegida al entrar (null si no es de la caravana)
  function misMinutos() {
    const llave = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
    try {
      const yo = (JSON.parse(localStorage.getItem('rallyges_funciones')) || []).find(f => llave(f.nombre) === llave(puesto));
      return yo && yo.antes !== null ? Number(yo.antes) : null;
    } catch (e) { return null; }
  }
  function botonTramo(t, todos) {
    const dia = x => x.salida ? enMadrid(x.salida, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
    const varios = new Set(todos.filter(x => x.salida).map(dia)).size > 1;   // rally de más de un día
    const s = SIMBOLOS[t.tipo];
    // Con función de caravana se muestra su hora (minutos antes del primer participante)
    const antes = misMinutos();
    const reloj = ms => enMadrid(ms, { hour: '2-digit', minute: '2-digit' });
    const ms = t.salida ? new Date(t.salida).getTime() : null;
    const linea = [varios && ms ? dia(t) : '', ms && antes === null ? reloj(ms) : '', s ? s[2] : ''].filter(Boolean).join(' · ');
    const mia = ms && antes !== null ? `<span class="g-mia"><b>${esc(reloj(ms - antes * 60000))}</b><small>1º part. ${esc(reloj(ms))}</small></span>` : '';
    const [abre, cierra] = t.sinMapa ? ['<div class="g-info">', '</div>'] : [`<button class="g-tramo" data-id="${esc(t.id)}">`, '</button>'];
    return `${abre}${s ? `<span class="g-tipo g-${s[0]}">${s[1]}</span>` : ''}` +
      `<span class="g-nom"><b>${esc(t.nombre)}</b>${linea ? `<small>${esc(linea)}</small>` : ''}</span>${mia}${cierra}`;
  }

  G.abrir = async function () {
    const n = ++eligiendo;
    abrirHoja('<h2>¿A qué tramo vas?</h2><p>Cargando tramos…</p>');
    try {
      const { tramos } = await api(`/tramos?evento=${encodeURIComponent(eventoId)}`);
      if (n !== eligiendo) return;
      abrirHoja('<h2>¿A qué tramo vas?</h2>' + (tramos.length ? tramos.map(t =>
        botonTramo(t, tramos)).join('') : '<p>No hay tramos con recorrido cargado.</p>') +
        (tramo ? '<button class="btn btn-ghost" data-accion="quitar">Solo enviar posición</button>' : ''));
    } catch (e) {
      if (n === eligiendo && !errorDePin(e, G.abrir)) abrirHoja(`<h2>Sin conexión con el guiado</h2><p>${esc(e.message)}. El envío de tu posición no se ve afectado.</p>`);
    }
  };

  function abrirHoja(html) {
    $('gHojaCuerpo').innerHTML = html + '<button class="btn btn-ghost" data-accion="cerrarHoja">Cerrar</button>';
    $('gHoja').classList.add('show');
  }
  const cerrarHoja = () => { eligiendo++; $('gHoja').classList.remove('show'); };

  async function elegir(id) {
    abrirHoja('<h2>Cargando tramo…</h2>');
    const n = ++eligiendo;
    try {
      const d = await api(`/tramo?id=${encodeURIComponent(id)}`);
      if (n !== eligiendo) return;
      tramo = preparar(d); pasados = new Set(); marcha = marchaRef = null; prog = null; dentro = false; enMeta = false; carretera = null; carreteraP = null; avisados = new Set();
      G.activo = true;
      cerrarHoja(); hideSaver(); clearTimeout(saverIdle);
      $('btnGuiado').classList.add('hidden');
      panel().classList.remove('hidden');
      pintar(); escuchar();
    } catch (e) {
      if (n === eligiendo && !errorDePin(e, () => elegir(id))) abrirHoja(`<h2>No se ha podido cargar</h2><p>${esc(e.message)}</p>`);
    }
  }

  G.quitar = function (motivo) {
    if (watch !== null) { clearInterval(watch); watch = null; }
    const habia = G.activo;
    tramo = null; G.activo = false; cerrarHoja();
    panel()?.classList.add('hidden');
    $('btnGuiado')?.classList.remove('hidden');
    if (habia) { resetSaverIdle(); if (motivo) { toast(motivo); logEvent('info', motivo); } }
  };

  /* ── posición ── */
  function escuchar() {
    if (watch !== null) return;
    if (DEMO) return simular();
    // Lecturas sueltas cada 2 s. NO usar watchPosition: en las pruebas dejaba el envío en «Timeout GPS»
    let leyendo = false;
    const leer = () => {
      if (leyendo || document.visibilityState !== 'visible') return;
      leyendo = true;
      navigator.geolocation.getCurrentPosition(
        p => { leyendo = false; seguro(() => nueva([p.coords.latitude, p.coords.longitude])); },
        () => { leyendo = false; }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 });
    };
    watch = setInterval(leer, 2000); leer();
  }
  function seguro(fn) { try { fn(); } catch (e) { console.error('guiado', e); } }

  // Demo: 1,5 km de aproximación, parada en la salida, recorrido y 300 m más allá de meta
  function simular() {
    let s = tramo.ini - 1500, espera = 4;
    const paso = () => seguro(() => {
      const t = tramo.track;
      let p;
      if (s <= 0) p = [t[0][0] + s / 111195, t[0][1]];
      else if (s <= tramo.total) { let i = 1; while (i < t.length - 1 && tramo.acum[i] < s) i++;
        const u = (s - tramo.acum[i - 1]) / (tramo.acum[i] - tramo.acum[i - 1] || 1);
        p = [t[i - 1][0] + u * (t[i][0] - t[i - 1][0]), t[i - 1][1] + u * (t[i][1] - t[i - 1][1])]; }
      else p = [t[t.length - 1][0] + (s - tramo.total) / 111195, t[t.length - 1][1]];
      nueva(p);
      if (s === tramo.ini && espera-- > 0) return;
      s = s < tramo.ini ? Math.min(tramo.ini, s + 150) : s + 80;
    });
    watch = setInterval(paso, 1000); paso();
  }

  function nueva(p) {
    if (!tramo) return;
    pos = p;
    actualizarMarcha(p);
    const t = tramo.track, a = tramo.acum;
    // se busca cerca de donde iba (bucles y cruces); si no, en todo el tramo
    let pr = prog === null ? null : proyectar(p, t, a, prog - 800, prog + 800);
    if (!pr || pr.off > FUERA_M) pr = proyectar(p, t, a, 0, tramo.total);
    const aSalida = metros(p, tramo.salida), aMeta = metros(p, tramo.meta);
    tramo.aSalida = aSalida; tramo.off = pr.off;
    tramo.reenganche = rumboEntre(p, puntoEn(t, a, pr.along));

    if (!dentro) {
      // ¿viene por la llegada?
      if (aSalida < EN_SALIDA_M) tramo.porMeta = false;
      else if (aMeta < 150) tramo.porMeta = true;
      if (pr.off < 60 && pr.along > tramo.ini + 60 && pr.along < tramo.fin - 30) {
        dentro = true; prog = tramo.extremo = pr.along;
        if (tramo.porMeta && pr.along > tramo.fin - 400) tramo.sentido = -1;   // inverso desde el primer momento
      }
    } else if (enMeta) {
      // el recorrido sigue tras la meta (hasta el CH): no se cierra sin haber llegado a su final
      const finTrack = t[t.length - 1];
      if (metros(p, finTrack) < 100 || prog >= tramo.total - 60) tramo.alFinal = true;
      // tras la meta: si vuelve por el recorrido sigue el tramo; si se aleja, se cierra
      if (pr.off <= 40 && pr.along < tramo.fin - 100) { enMeta = false; prog = pr.along; }
      else if (tramo.alFinal && metros(p, finTrack) > CERRAR_TRAS_META_M && !pendientesMeta().length) { G.quitar(`${tramo.tipo ? 'Sector' : 'Tramo'} ${tramo.nombre} terminado`); return void G.abrir(); }   // ofrece el siguiente tramo
      else if (tramo.tipo && !tramo.alFinal && pr.off > FUERA_M) {   // mismo margen en todo el sector
        if (!tramo.fuera && ++tramo.nFuera >= 2) { tramo.fuera = true; alarma(); }
      }
      else if (pr.off <= (tramo.fuera ? VUELTA_M : FUERA_M)) { tramo.fuera = false; tramo.nFuera = 0; prog = pr.along; }
    } else if (tramo.sentido < 0 && pr.along <= tramo.ini + 60 && (aSalida < EN_SALIDA_M || pr.off <= FUERA_M)) {
      volverASalida();                                        // ha llegado a la salida en inverso
    } else if (tramo.fuera ? pr.off > VUELTA_M : pr.off > FUERA_M) {
      if (!tramo.fuera && ++tramo.nFuera >= 2) { tramo.fuera = true; alarma(); }   // 2 lecturas seguidas
    } else {
      if (tramo.fuera) tramo.extremo = pr.along;              // ha retomado el recorrido
      tramo.fuera = false; tramo.nFuera = 0; prog = pr.along;
      sentido(pr.along);
    }
    if (!tramo.fuera) tramo.callado = false;   // de vuelta en el recorrido: el próximo desvío avisa otra vez
    if (dentro && !tramo.fuera && tramo.sentido > 0 && prog >= tramo.fin - 60) enMeta = true;
    tramo.aMeta = aMeta;
    if (!dentro) marcarPrevios(p);
    if (enMeta) marcarPosteriores(p);
    if (!dentro) pedirCarretera(p, tramo.haciaMeta ? aMeta : aSalida);
    pintar();
  }

  // Cambia de sentido al retroceder GIRO_M en dos lecturas seguidas
  function sentido(along) {
    const s = tramo.sentido;
    if ((along - tramo.extremo) * s >= 0) { tramo.extremo = along; tramo.nGiro = 0; return; }
    if ((tramo.extremo - along) * s < GIRO_M || ++tramo.nGiro < 2) return;
    tramo.sentido = -s; tramo.extremo = along; tramo.nGiro = 0; avisados = new Set();
  }
  function volverASalida() {
    dentro = false; prog = null; avisados = new Set();
    Object.assign(tramo, { sentido: 1, porMeta: false, extremo: null, nGiro: 0, nFuera: 0, fuera: false, callado: false });
  }

  /* ── pitido al salirse del recorrido ── */
  let audio = null;
  // 'ambient' = los sonidos de la app se mezclan con la música del móvil/coche en vez de cortarla (iPhone)
  const mezclarAudio = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (_) {} };
  mezclarAudio();
  function prepararAudio() {                                  // solo se puede desde un toque del usuario
    mezclarAudio();
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (_) {}
  }
  function alarma() {
    if ($('saver').classList.contains('show')) hideSaver();
    logEvent('warn', 'Has salido del recorrido del tramo');
    seguro(() => {
      if (!audio) return;
      audio.resume();
      for (let i = 0; i < 3; i++) {
        const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + i * 0.45;
        o.type = 'square'; o.frequency.value = 1200; g.gain.value = 0.35;
        o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + 0.3);
      }
    });
  }

  const destino = () => tramo.haciaMeta ? tramo.meta : tramo.salida;

  // Ruta por carretera: se pide una vez y el móvil va descontando lo recorrido sobre su trazado
  const SALIDO_RUTA_M = 80;   // a más distancia del trazado, se pide una ruta nueva
  function descifrar(txt) {
    const pts = []; let i = 0, lat = 0, lng = 0;
    const leer = () => { let r = 0, d = 0, c; do { c = txt.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < txt.length) { lat += leer(); lng += leer(); pts.push([lat / 1e5, lng / 1e5]); }
    return pts;
  }
  function prepararRuta(r) {
    const ruta = { metros: r.metros, segundos: r.segundos, total: r.metros, tiempo: r.segundos };
    if (!r.linea) return ruta;   // Worker antiguo: solo la cifra
    const pts = descifrar(r.linea), acum = [0];
    for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + metros(pts[i - 1], pts[i]));
    if (acum[pts.length - 1] > 0) Object.assign(ruta, { pts, acum, i: 1 });
    return ruta;
  }
  // Actualiza lo que queda según la posición. Devuelve false si se ha salido de la ruta
  function avanzar(r, p) {
    const k = Math.cos(p[0] * Math.PI / 180) * 111320;
    let mejor = Infinity, along = 0, seg = r.i;
    // primero desde donde iba (ida y vuelta por la misma calle); si ahí no está, toda la ruta
    for (const desde of [Math.max(1, r.i - 3), 1]) {
      for (let i = desde; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i];
        const ax = (a[1] - p[1]) * k, ay = (a[0] - p[0]) * 111320, dx = (b[1] - a[1]) * k, dy = (b[0] - a[0]) * 111320;
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < mejor - 5) { mejor = d; seg = i; along = r.acum[i - 1] + t * (r.acum[i] - r.acum[i - 1]); }
      }
      if (mejor <= SALIDO_RUTA_M) break;
    }
    if (mejor > SALIDO_RUTA_M) return false;
    const queda = 1 - along / r.acum[r.acum.length - 1];
    r.i = seg; r.metros = r.total * queda; r.segundos = r.tiempo * queda;
    return true;
  }

  async function pedirCarretera(p, recta) {
    if (DEMO || recta < EN_SALIDA_M) return;
    if (carretera && carretera.campo && recta <= carretera.campo + SALIDO_RUTA_M) return;   // ya en el tramo de campo: no hay ruta que pedir
    const conLinea = carretera && carretera.pts;
    if (conLinea) {
      if (avanzar(carretera, p)) return;
      if (Date.now() - carreteraT < 20000) return;   // fuera de la ruta: como mucho cada 20 s
    } else if (carreteraP && Date.now() - carreteraT < 60000 && metros(p, carreteraP) < 500) return;
    carreteraT = Date.now(); carreteraP = p;
    const de = tramo, haciaMeta = tramo.haciaMeta, d = haciaMeta ? tramo.meta : tramo.salida;
    try {
      const r = await api(`/ruta?de=${p[1].toFixed(5)},${p[0].toFixed(5)}&a=${d[1].toFixed(5)},${d[0].toFixed(5)}`);
      if (tramo === de && de.haciaMeta === haciaMeta) {
        carretera = prepararRuta(r);
        const pts = r.linea && descifrar(r.linea), hueco = pts && pts.length ? metros(pts[pts.length - 1], d) : 0;
        if (hueco > CAMPO_M) carretera.campo = hueco;   // la carretera no llega hasta allí
        pintar();
      }
    } catch (_) { if (tramo === de && !(carretera && carretera.pts)) carretera = null; }   // sin cobertura se conserva la ruta
  }

  // Distancia a la salida (o llegada) y cómo se ha medido
  const CAMPO_M = 200;
  function aDestino(recta) {
    if (!carretera) return { m: recta, como: 'en línea recta' };
    if (!carretera.campo) return { m: carretera.metros, como: 'por carretera', min: Math.round(carretera.segundos / 60) };
    if (recta <= carretera.campo + SALIDO_RUTA_M) return { m: recta, como: 'en línea recta · campo a través' };
    return { m: carretera.metros + carretera.campo, como: `${fmt(carretera.metros)} por carretera + ${fmt(carretera.campo)} campo a través` };
  }

  // Lo que necesita el mapa del tramo (mapa.js)
  G.datos = () => tramo && {
    tramo, pos, zonas: tramo.zonas.filter(visible), icono: iconoSrc,
    odo: odometros(),
    siguiente: siguiente(),
    // fuera del recorrido: el mismo aviso que la página de puntos, para pintarlo en el mapa
    fuera: tramo.fuera && !tramo.callado ? { dist: fmt(tramo.off), flecha: brujula(undefined, true), lado: (brujula().match(/g-lado">([^<]*)/) || [])[1] || '' } : null,
    marcha: marcha !== null && Date.now() - marchaT < 15000 ? marcha : null,
    distancia: z => {
      if (!pos) return null;
      if (dentro && !tramo.fuera && distA(z) > 0) return { txt: fmt(distA(z)), como: 'Por el recorrido' };
      return { txt: fmt(metros(pos, [z.lat, z.lng])), como: 'En línea recta' };
    }
  };

  const esEnlace = () => tramo.tipo === 'TRAMO ENLACE';
  // cronometrado cuyo recorrido sigue tras la meta hasta el CH
  const conCola = () => tramo.tipo === 'TRAMO ESTÁNDAR' && tramo.total - tramo.fin > 50;

  /* ── pintado ── */
  const distA = z => {
    // tras la meta, los puntos que siguen sobre el recorrido hasta el CH se miden por él
    if (dentro && !tramo.fuera && enMeta && conCola() && z.along > tramo.fin + 1 && z.off <= APARTADO_M && z.along >= prog - 30) return z.along - prog;
    if (!dentro || tramo.fuera || (enMeta && esPosterior(z))) return metros(pos, [z.lat, z.lng]);
    // si el track acaba en la llegada, a lo que hay después se le suma el tramo desde ella
    if (tramo.sentido > 0 && esPosterior(z) && z.along <= tramo.fin + 1) return tramo.fin - prog + metros(tramo.meta, [z.lat, z.lng]);
    return (z.along - prog) * tramo.sentido;
  };
  const km = m => `${(Math.max(0, m) / 1000).toFixed(2).replace('.', ',')} km`;
  // Un punto claramente apartado, tan cerca de la salida (o llegada) como de cualquier parte del track, es «de fuera»:
  // en recorridos con curvas su punto más cercano del track puede caer a mitad del tramo
  const juntoA = (z, extremo) => { const d = metros(extremo, [z.lat, z.lng]); return z.off > APARTADO_M && d <= 800 && d <= z.off * 1.15 + 20; };
  const esExtremo = z => z.tipos.includes('SALIDA') || z.tipos.includes('LLEGADA');
  // Puntos anteriores a la salida, en el orden en que se llega a ellos
  function previosA(zonas) {
    const orden = z => z.along < tramo.ini - 1 ? z.along : tramo.ini - metros(tramo.salida, [z.lat, z.lng]);
    return zonas.filter(z => !esExtremo(z) && (z.along <= tramo.ini || juntoA(z, tramo.salida))).sort((a, b) => orden(a) - orden(b));
  }
  // Un punto previo se da por pasado a menos de PASADO_M; los anteriores a él, también
  const PASADO_M = 60;
  function marcarPrevios(p) {
    const previos = previosA(tramo.zonas.filter(visible));
    previos.forEach((z, i) => { if (metros(p, [z.lat, z.lng]) < PASADO_M) previos.slice(0, i + 1).forEach(x => pasados.add(x.id)); });
  }

  // Puntos posteriores a la llegada (control stop…), en el orden en que se llega a ellos
  const esPosterior = z => !esExtremo(z) && (z.along >= tramo.fin - 1 || juntoA(z, tramo.meta));   // -1: margen por redondeo
  function posteriores(zonas) {
    const orden = z => z.along > tramo.fin + 1 ? z.along : tramo.fin + metros(tramo.meta, [z.lat, z.lng]);
    return zonas.filter(esPosterior).sort((a, b) => orden(a) - orden(b));
  }
  const pendientesMeta = () => posteriores(tramo.zonas.filter(visible)).filter(z => !pasados.has(z.id));
  function marcarPosteriores(p) {
    const lista = posteriores(tramo.zonas.filter(visible));
    lista.forEach((z, i) => { if (metros(p, [z.lat, z.lng]) < PASADO_M) lista.slice(0, i + 1).forEach(x => pasados.add(x.id)); });
  }

  // El siguiente punto, con el mismo criterio que la página de puntos (para la tira fija del mapa)
  function siguiente() {
    if (!pos || tramo.fuera) return null;
    const zonas = tramo.zonas.filter(visible);
    let z;
    if (!dentro) {
      const meta = tramo.haciaMeta;
      z = (!meta && previosA(zonas).find(x => !pasados.has(x.id))) || zonas.find(x => x.tipos.includes(meta ? 'LLEGADA' : 'SALIDA'));
    } else if (enMeta && pendientesMeta().length) z = pendientesMeta()[0];
    else {
      const delante = zonas.filter(x => distA(x) >= -30 && !(enMeta && pasados.has(x.id)));   // tras la meta, lo ya pasado no vuelve
      if (tramo.sentido < 0) delante.reverse(); else delante.sort((a, b) => distA(a) - distA(b));
      z = delante[0];
    }
    return z ? z.id : null;
  }

  // Odómetros: solo mientras vas por el recorrido; fuera de él se ocultan
  function odometros() {
    if (!dentro || tramo.fuera || (enMeta && !conCola() && pendientesMeta().length)) return null;
    const inv = tramo.sentido < 0;
    // en enlaces, y tras la meta, lo que falta es hasta el CH (final del recorrido); el recorrido no se reinicia
    if (!inv && (esEnlace() || (enMeta && conCola())))
      return { hecho: km(prog - tramo.ini), etiqueta: 'A CH', falta: km(tramo.total - prog), ch: true };
    const largo = tramo.fin - tramo.ini, avance = Math.min(largo, Math.max(0, prog - tramo.ini));
    const hecho = inv ? largo - avance : avance;   // en inverso se cuenta desde la llegada
    return { hecho: km(hecho), etiqueta: inv ? (esEnlace() ? 'Hasta el inicio' : 'Hasta la salida') : 'Hasta la meta', falta: km(inv ? avance : largo - hecho) };
  }
  const htmlOdo = o => o ? `<div class="g-odo"><div><small>Recorrido</small><b>${o.hecho}</b></div><div${o.ch ? ' class="g-ch"' : ''}><small>${o.etiqueta}</small><b>${o.falta}</b></div></div>` : '';

  function pintar() {
    if (!tramo) return;
    const zonas = tramo.zonas.filter(visible);
    let cab = '', lista = zonas, sinAviso = new Set(), ruta = false;
    if (!pos) cab = '<div class="g-num">…</div><p>Buscando GPS</p>';
    else if (!dentro) {
      const meta = tramo.haciaMeta, nombre = meta ? 'llegada' : 'salida';
      const recta = meta ? tramo.aMeta : tramo.aSalida, enExtremo = recta < EN_SALIDA_M;
      const dest = aDestino(recta), d = dest.m;
      const [estas, a] = esEnlace() ? (meta ? ['Estás en el CH', 'Al CH'] : ['Estás en el inicio', 'Al inicio']) : ['Estás en la ' + nombre, 'A la ' + nombre];
      cab = `<p>${enExtremo ? estas : a}</p><div class="g-num">${enExtremo ? '0 m' : fmt(d)}</div>` +
        (enExtremo ? '' : `<p>${dest.como}${dest.min != null ? ` · ${dest.min} min` : ''}</p>`) +
        (enExtremo ? '' : brujula(rumboEntre(pos, meta ? tramo.meta : tramo.salida)));
      ruta = !!carretera && !enExtremo;
      lista = !enExtremo ? [] : meta ? [...zonas].reverse() : zonas;
      const idsPrevios = new Set(meta ? [] : previosA(zonas).map(z => z.id));
      if (!meta) { lista = lista.filter(z => !pasados.has(z.id)); sinAviso = idsPrevios; }
      // Camino de la salida: primero los puntos que hay antes de ella (control de acceso, preparrilla…)
      const previos = meta || enExtremo ? [] : previosA(zonas).filter(z => !pasados.has(z.id));
      if (previos.length) {
        const sig = previos[0], p = [sig.lat, sig.lng], dSig = metros(pos, p);
        cab = `<div class="g-odo"><div style="grid-column:1/-1;flex:1"><small>${a} · ${dest.como}</small><b>${fmt(d)}</b></div></div>` +
          `<div class="g-sig">${icono(sig)}<div><small>Siguiente</small><b>${esc(sig.nombre)}</b><div class="g-fila"><div class="g-num">${fmt(dSig)}</div>${dSig > 30 ? brujula(rumboEntre(pos, p), true) : ''}</div><small>en línea recta</small></div></div>` +
          `<button class="btn btn-ghost" data-accion="saltar" data-id="${esc(sig.id)}">Saltar ⏭</button>`;
        ruta = !!carretera;
        lista = [...previos.slice(1), ...zonas.filter(z => z.tipos.includes('SALIDA'))];
      }
    } else if (tramo.fuera) {
      cab = `<div class="g-fuera"><b>⚠️ Fuera del tramo</b><p>Para retomar el recorrido</p><div class="g-num">${fmt(tramo.off)}</div><p>en línea recta</p>${brujula()}<button class="g-callar" data-accion="callar">🔕 Silenciar aviso</button></div>`;
      if (tramo.callado) cab = `<div class="g-callado">🔕 Aviso silenciado · a ${fmt(tramo.off)} del recorrido${brujula(undefined, true)}</div>`;
      lista = [];
    } else if (enMeta && pendientesMeta().length) {
      const pend = pendientesMeta(), sig = pend[0], p = [sig.lat, sig.lng], dSig = metros(pos, p);
      cab = (conCola() ? htmlOdo(odometros()) : `<div class="g-odo"><div style="grid-column:1/-1;flex:1"><small>${esEnlace() ? 'Fin del enlace' : 'Llegada superada'}</small><b>🏁</b></div></div>`) +
        `<div class="g-sig">${icono(sig)}<div><small>Siguiente</small><b>${esc(sig.nombre)}</b><div class="g-fila"><div class="g-num">${fmt(dSig)}</div>${dSig > 30 ? brujula(rumboEntre(pos, p), true) : ''}</div></div></div>` +
        `<button class="btn btn-ghost" data-accion="saltar" data-id="${esc(sig.id)}">Saltar ⏭</button>`;
      lista = pend.slice(1);
      sinAviso = new Set(pend.map(z => z.id));
    } else {
      const inv = tramo.sentido < 0;
      const delante = zonas.filter(z => distA(z) >= -30 && !(enMeta && pasados.has(z.id)));
      if (inv) delante.reverse(); else delante.sort((a, b) => distA(a) - distA(b));
      const sig = delante[0];
      cab = (inv ? '<div class="g-inv">⇦ Sentido inverso</div>' : '') + htmlOdo(odometros());
      if (sig) cab += `<div class="g-sig">${icono(sig)}<div><small>Siguiente</small><b>${esc(sig.nombre)}</b>${aviso(sig)}<div class="g-fila"><div class="g-num">${fmt(Math.max(0, distA(sig)))}</div>${distA(sig) > 30 ? brujula(rumboEntre(pos, [sig.lat, sig.lng]), true) : ''}</div></div></div>`;
      else cab += '<p>No quedan puntos por delante</p>';
      lista = delante.slice(1);
      sinAviso = new Set(delante.filter(esPosterior).map(z => z.id));   // tras la llegada es normal estar fuera del recorrido
    }
    const filas = lista.map(z => {
      let d = '—';
      if (pos && dentro) d = fmt(Math.max(0, distA(z)));
      else if (pos && !tramo.haciaMeta && tramo.aSalida < EN_SALIDA_M && z.along >= tramo.ini && !sinAviso.has(z.id)) d = fmt(z.along - tramo.ini);
      else if (pos && tramo.haciaMeta && tramo.aMeta < EN_SALIDA_M && z.along <= tramo.fin) d = fmt(tramo.fin - z.along);
      else if (pos && carretera && !tramo.haciaMeta && z.tipos.includes('SALIDA')) d = fmt(aDestino(tramo.aSalida).m);   // la misma cifra que arriba
      else if (pos) d = fmt(distA(z));
      return `<li>${icono(z)}<span>${esc(z.nombre)}${sinAviso.has(z.id) ? '' : aviso(z)}</span><b>${d}</b></li>`;
    }).join('');
    // Camino de la salida: se avisa de cómo están medidas las cifras de la lista
    const nota = pos && !dentro && filas && tramo.aSalida >= EN_SALIDA_M && !tramo.haciaMeta
      ? `<li style="border:0;font-size:12px;opacity:.65;justify-content:flex-end">En línea recta${carretera ? ' (la salida, como arriba)' : ''}</li>` : '';
    $('gTitulo').textContent = tramo.nombre;
    $('gCab').innerHTML = cab;
    $('gRutaBtn').hidden = !ruta;
    $('gLista').innerHTML = nota + filas;
    avisar(zonas);
  }

  // Opción: despertar la pantalla negra a 200 m de un punto (una vez por punto)
  function avisar(zonas) {
    if (!pos || tramo.fuera) return;
    for (const z of zonas) {
      const d = distA(z);
      if (d >= 0 && d <= DESPERTAR_M && !avisados.has(z.id)) {
        avisados.add(z.id);
        if (despertar && $('saver').classList.contains('show')) hideSaver();
      }
    }
  }

  function filtro() {
    const tipos = [...new Set(tramo.zonas.flatMap(tiposDe))].sort();
    abrirHoja('<h2>Qué quiero ver</h2>' + tipos.map(t =>
      `<label class="g-check"><input type="checkbox" data-tipo="${esc(t)}" ${ocultos.has(t) ? '' : 'checked'}> ${esc(t)}</label>`).join('') +
      `<label class="g-check g-sep"><input type="checkbox" data-despertar ${despertar ? 'checked' : ''}> En pantalla negra, encender a 200 m de un punto</label>`);
  }

  document.addEventListener('click', e => seguro(() => {
    const b = e.target.closest('[data-accion], .g-tramo');
    if (!b) return;
    if (b.classList.contains('g-tramo')) { prepararAudio(); return void elegir(b.dataset.id); }
    const a = b.dataset.accion;
    if (a === 'cerrarHoja') cerrarHoja();
    else if (a === 'pin') { prepararAudio(); enviarPin(); }
    else if (a === 'quitar') G.quitar();
    else if (a === 'filtro') filtro();
    else if (a === 'callar') { tramo.callado = true; pintar(); }
    else if (a === 'saltar') { pasados.add(b.dataset.id); pintar(); }   // solo puntos previos
    else if (a === 'mapa' && pos) abrirHoja(`<h2>Ruta a la ${tramo.haciaMeta ? 'llegada' : 'salida'}</h2><img class="g-mapa" alt="Mapa de la ruta" src="${URL_GUIADO}/mapa?de=${pos[1].toFixed(5)},${pos[0].toFixed(5)}&a=${destino()[1].toFixed(5)},${destino()[0].toFixed(5)}">`);
  }));
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'gPin') seguro(enviarPin); });
  document.addEventListener('change', e => seguro(() => {
    const c = e.target;
    if (c.dataset.tipo) { c.checked ? ocultos.delete(c.dataset.tipo) : ocultos.add(c.dataset.tipo); guarda('rallyges_beta_ocultos', [...ocultos]); pintar(); }
    if (c.hasAttribute('data-despertar')) { despertar = c.checked; guarda('rallyges_beta_despertar', despertar); }
  }));
})();
