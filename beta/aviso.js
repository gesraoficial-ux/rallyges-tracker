/* RALLYGES · Aviso de incidente enviado por Dirección de Carrera (beta) */
(() => {
  const URL_GUIADO = 'https://rallyges-guiado.avacac.workers.dev';
  if (new URLSearchParams(location.search).has('demo')) return;
  const $ = id => document.getElementById(id);
  const CADA = 30000, TEXTO = 'Acude solo si Dirección de Carrera te lo indica';
  let avisos = [], vistos = new Set(), abierto = null, pos = null, rumbo = null, ancla = null, ruta = null, pidiendo = 0;
  let relojPos = null, mapa = null, capa = null, encuadrado = false, audio = null, fondo = 'calle', teselas = null;

  const estilo = document.createElement('style');
  estilo.textContent = `
    #avFranjas{position:fixed;left:8px;right:8px;top:calc(6px + env(safe-area-inset-top));z-index:45;display:flex;flex-direction:column;gap:6px;max-height:40dvh;overflow-y:auto}
    #avFranjas button{flex:none;background:var(--sos,#d62839);color:#fff;border:2px solid #fff;border-radius:12px;padding:9px 12px;font:800 18px 'Barlow Condensed',sans-serif;text-transform:uppercase}
    #avLista small{display:block;font:600 14px 'Barlow',sans-serif;text-transform:none}
    #avFranjas small{display:block;font:600 13px 'Barlow',sans-serif;text-transform:none}
    #avLista{display:flex;flex-direction:column;gap:10px;max-height:45dvh;overflow-y:auto}
    #avAlerta{position:fixed;inset:0;z-index:120;background:#000c;display:none;align-items:center;justify-content:center;padding:14px}
    #avAlerta>div{width:100%;max-width:380px;background:var(--sos,#d62839);color:#fff;border:3px solid #fff;border-radius:18px;padding:22px 16px;text-align:center;display:flex;flex-direction:column;gap:14px}
    #avAlerta h2{font:800 34px 'Barlow Condensed',sans-serif;text-transform:uppercase}
    #avAlerta b{font-size:20px}
    #avAlerta button,#avPantalla button{font:800 20px 'Barlow Condensed',sans-serif;text-transform:uppercase;border-radius:14px;padding:15px;border:2px solid #fff;background:transparent;color:#fff}
    #avAlerta [data-a=ir]{background:#fff;color:#d62839}
    #avPantalla{position:fixed;inset:0;z-index:46;background:var(--navy,#16223f);color:#fff;display:none;flex-direction:column;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 10px calc(8px + env(safe-area-inset-bottom));text-align:center}
    #avPantalla .av-cab{display:flex;gap:10px;align-items:center;text-align:left}
    #avPantalla .av-cab button{font-size:14px;padding:8px 12px;border-width:1px;border-color:#3b4779}
    #avTipo{background:var(--sos,#d62839);border-radius:12px;padding:9px;font:800 20px 'Barlow Condensed',sans-serif;text-transform:uppercase}
    #avComo{color:#aab4cf;font-size:13px;text-transform:uppercase}
    #avDist{display:flex;gap:14px;justify-content:center;align-items:center;font:800 54px/1 'Barlow Condensed',sans-serif}
    #avFlecha{width:46px;height:46px;border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center}
    #avCaja{position:relative;flex:1;min-height:120px;border-radius:12px;overflow:hidden;background:#2b3452}
    #avMapa{position:absolute;inset:0}
    #avPantalla #avFondo{position:absolute;top:8px;right:8px;z-index:1000;font-size:13px;padding:7px 10px;background:#1a2340;border-width:1px}
    #avPantalla [data-a=maps]{background:var(--orange,#f2873a);border-color:var(--orange,#f2873a);color:#1a1209}
    #avPantalla p{font-size:13px;color:var(--warn,#ffc83d)}
    .av-emer{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    #avPantalla .av-emer [data-a=sos]{background:var(--sos,#d62839);border:0}
    .av-x{background:var(--sos,#d62839);color:#fff;border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px}`;
  estilo.textContent += `
    #msAlerta{position:fixed;inset:0;z-index:130;background:#000c;display:none;align-items:center;justify-content:center;padding:14px}
    #msAlerta>div{width:100%;max-width:380px;background:var(--navy,#16223f);color:#fff;border:3px solid #2f7de1;border-radius:18px;padding:20px 16px;text-align:center;display:flex;flex-direction:column;gap:12px}
    #msAlerta h2{font:800 26px 'Barlow Condensed',sans-serif;text-transform:uppercase;color:#7ab8ff}
    #msTexto{font:600 22px/1.3 'Barlow',sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;max-height:45dvh;overflow-y:auto}
    #msAlerta small{color:#aab4cf;font-size:13px}
    #msAlerta button{font:800 24px 'Barlow Condensed',sans-serif;text-transform:uppercase;border-radius:14px;padding:17px;border:0;background:#2f7de1;color:#fff}`;
  document.head.appendChild(estilo);
  document.body.insertAdjacentHTML('beforeend', `
    <div id="avFranjas"></div>
    <div id="msAlerta"><div><h2 id="msTit"></h2><div id="msTexto"></div><small id="msPie"></small><button data-a="enterado">Enterado</button></div></div>
    <div id="avAlerta"><div><h2 id="avTit"></h2><b id="avLugar"></b><span>${TEXTO}</span><div id="avLista"></div><button data-a="cerrar">Cerrar</button></div></div>
    <div id="avPantalla">
      <div class="av-cab"><button data-a="volver">← Volver</button><b id="avSitio"></b></div>
      <div id="avTipo"></div>
      <div><div id="avComo"></div><div id="avDist"><span id="avKm">…</span><span id="avFlecha"><svg width="30" height="30" viewBox="0 0 24 24" fill="#fff"><path d="M12 2l7 19-7-5-7 5z"/></svg></span></div></div>
      <div id="avCaja"><div id="avMapa"></div><button id="avFondo" data-a="fondo">Satélite</button></div>
      <button data-a="maps">🧭 Abrir en Maps</button>
      <p>${TEXTO}</p>
      <div class="av-emer"><button data-a="sos">🆘 SOS</button><button data-a="mensaje">✉️ Mensaje</button></div>
    </div>`);

  /* ── utilidades ── */
  const R = Math.PI / 180;
  const metros = (a, b) => Math.hypot((b[1] - a[1]) * Math.cos((a[0] + b[0]) / 2 * R), b[0] - a[0]) * R * 6371000;
  const rumboEntre = (a, b) => Math.atan2((b[1] - a[1]) * Math.cos(a[0] * R), b[0] - a[0]) / R;
  const fmt = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  const punto = a => [a.lat, a.lng];
  function descifrar(txt) {
    const pts = []; let i = 0, lat = 0, lng = 0;
    const leer = () => { let r = 0, d = 0, c; do { c = txt.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < txt.length) { lat += leer(); lng += leer(); pts.push([lat / 1e5, lng / 1e5]); }
    return pts;
  }
  function sonar() {
    try { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); } catch (_) {}
    try {
      if (!audio) return;
      audio.resume();
      for (let i = 0; i < 6; i++) {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.28;
        o.type = 'square'; o.frequency.value = i % 2 ? 660 : 990; g.gain.value = 0.25;
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.22);
      }
    } catch (_) {}
  }
  // El sonido solo se puede preparar desde un toque; ambient = no corta la música del coche
  document.addEventListener('click', () => {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
    } catch (_) {}
  }, true);

  /* ── consulta de avisos ── */
  async function consultar() {
    if ($('tracker').classList.contains('hidden')) {            // ha salido: se limpia todo
      if (abierto) cerrar();
      avisos = []; vistos.clear(); $('avAlerta').style.display = 'none'; franja();
      mensajes = []; sonados.clear(); $('msAlerta').style.display = 'none';
      return;
    }
    if (!zonaControlId) return;
    try {
      const res = await fetch(`${URL_GUIADO}/avisos?yo=${zonaControlId}`);
      if (!res.ok) return;                                   // sin respuesta buena se mantiene lo que había
      const datos = await res.json();
      recibir(datos.avisos || []);
      recibirMensajes(datos.mensajes || []);
      confirmar();
    } catch (_) {}
  }
  /* ── mensajes de Dirección ── */
  let mensajes = [], sonados = new Set();
  // Lo confirmado se recuerda en el móvil; si no hay cobertura se reintenta en la siguiente consulta
  const guardado = clave => { try { return JSON.parse(localStorage.getItem(clave)) || []; } catch (_) { return []; } };
  const guardar = (clave, v) => { try { localStorage.setItem(clave, JSON.stringify(v.slice(-200))); } catch (_) {} };
  let leidos = guardado('rallyges_leidos'), pendientes = guardado('rallyges_leidos_pend'), confirmando = false;
  function recibirMensajes(lista) {
    mensajes = lista.filter(m => !leidos.includes(m.id));
    const hayNuevo = mensajes.some(m => !sonados.has(m.id));
    mensajes.forEach(m => sonados.add(m.id));
    pintarMensaje();
    if (mensajes.length) {
      if (hayNuevo && $('saver').classList.contains('show')) $('saver').click();
      sonar();                                               // insiste en cada consulta hasta "Enterado"
    }
  }
  function pintarMensaje() {
    const m = mensajes[0];
    $('msAlerta').style.display = m ? 'flex' : 'none';
    if (!m) return;
    $('msTit').textContent = m.tipo === 'VISTO' ? '✓ Mensaje visto' : m.tipo === 'RESPUESTA' ? '↩ Respuesta de Dirección' : '✉️ Mensaje de Dirección';
    $('msTexto').textContent = m.texto;
    const hora = new Date(m.fecha);
    $('msPie').textContent = [isNaN(hora) ? '' : hora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), mensajes.length > 1 ? (mensajes.length === 2 ? 'queda 1 más' : `quedan ${mensajes.length - 1} más`) : ''].filter(Boolean).join(' · ');
  }
  function enterado() {
    const m = mensajes.shift();
    if (!m) return;
    leidos.push(m.id); guardar('rallyges_leidos', leidos);
    pendientes.push({ id: m.id, yo: zonaControlId }); guardar('rallyges_leidos_pend', pendientes);
    pintarMensaje(); confirmar();
  }
  async function confirmar() {
    if (confirmando) return;
    confirmando = true;
    for (const p of [...pendientes]) {
      try {
        const res = await fetch(`${URL_GUIADO}/leido?yo=${p.yo}&id=${p.id}`, { method: 'POST' });
        if (!res.ok && res.status !== 403 && res.status !== 404) break;
      } catch (_) { break; }
      pendientes = pendientes.filter(x => x.id !== p.id); guardar('rallyges_leidos_pend', pendientes);
    }
    confirmando = false;
  }
  const distancia = a => pos ? `a ${fmt(metros(pos, punto(a)))} en línea recta` : '';
  const nombre = a => `⚠️ ${a.tipo}${a.lugar ? ' · ' + a.lugar : ''}`;
  function recibir(lista) {
    avisos = lista;
    const nuevos = lista.filter(a => !vistos.has(a.id));
    lista.forEach(a => vistos.add(a.id));
    [...vistos].forEach(id => { if (!lista.some(a => a.id === id)) vistos.delete(id); });   // si se vuelve a marcar, avisa otra vez
    if (nuevos.length) { $('avAlerta').style.display = 'flex'; sonar(); }
    if (!lista.length) $('avAlerta').style.display = 'none';
    if (abierto) {
      const a = lista.find(x => x.id === abierto.id);
      if (!a) { cerrar(); alert('Dirección de Carrera ha retirado el aviso.'); }
      else if (metros(punto(a), punto(abierto)) > 20) { abierto = a; ruta = null; encuadrado = false; pintar(); }
    }
    alerta(); franja();
    if (lista.length) navigator.geolocation.getCurrentPosition(p => {   // para mostrar la distancia de cada uno
      pos = [p.coords.latitude, p.coords.longitude];
      alerta(); franja();
    }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 });
  }
  function boton(a, texto, detalle) {
    const b = document.createElement('button'); b.dataset.a = 'ir'; b.dataset.id = a.id; b.textContent = texto;
    if (detalle) { const d = document.createElement('small'); d.textContent = detalle; b.appendChild(d); }
    return b;
  }
  function alerta() {
    if ($('avAlerta').style.display !== 'flex' || !avisos.length) return;
    const uno = avisos.length === 1;
    $('avTit').textContent = uno ? `⚠️ ${avisos[0].tipo}` : `⚠️ ${avisos.length} avisos`;
    $('avLugar').textContent = uno ? [avisos[0].lugar, distancia(avisos[0])].filter(Boolean).join(' — ') : '';
    $('avLista').replaceChildren(...avisos.map(a => uno ? boton(a, 'Ir al incidente') : boton(a, nombre(a), distancia(a))));
  }
  // Una franja por cada aviso activo; se deja hueco arriba para no tapar la pantalla
  function franja() {
    const caja = $('avFranjas');
    caja.replaceChildren(...(abierto ? [] : avisos.map(a => boton(a, nombre(a), [distancia(a), 'ver'].filter(Boolean).join(' · ')))));
    const alto = caja.offsetHeight;
    for (const id of ['tracker', 'mapaTramo']) if ($(id)) $(id).style.paddingTop = alto ? `${alto + 14}px` : '';
  }

  /* ── pantalla del incidente ── */
  function abrir(id) {
    const a = avisos.find(x => x.id === id);
    if (!a) return;
    abierto = a; ruta = null; encuadrado = false; pidiendo = 0;
    $('avAlerta').style.display = 'none';
    if ($('saver').classList.contains('show')) $('saver').click();
    $('avPantalla').style.display = 'flex';
    $('avSitio').textContent = a.lugar;
    $('avTipo').textContent = `⚠️ ${a.tipo}`;
    franja(); pintar(); cargarMapa(); posicion();
    clearInterval(relojPos); relojPos = setInterval(posicion, 3000);
  }
  function cerrar() {
    abierto = null; clearInterval(relojPos);
    $('avPantalla').style.display = 'none';
    franja();
  }
  function posicion() {
    navigator.geolocation.getCurrentPosition(p => {
      pos = [p.coords.latitude, p.coords.longitude];
      if (!ancla) ancla = pos;
      else if (metros(ancla, pos) > 15) { rumbo = rumboEntre(ancla, pos); ancla = pos; }
      pedirRuta(); pintar();
    }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  }
  const fueraDeRuta = () => !ruta || !ruta.pts.length || Math.min(...ruta.pts.map(p => metros(pos, p))) > 80;
  async function pedirRuta() {
    if (!abierto || !pos || !fueraDeRuta() || Date.now() - pidiendo < 20000) return;
    pidiendo = Date.now();
    const de = abierto;
    try {
      const res = await fetch(`${URL_GUIADO}/ruta?de=${pos[1].toFixed(5)},${pos[0].toFixed(5)}&a=${de.lng.toFixed(5)},${de.lat.toFixed(5)}`);
      const r = await res.json();
      if (!res.ok || !r.linea || abierto !== de) return;
      const pts = descifrar(r.linea), hueco = pts.length ? metros(pts[pts.length - 1], punto(de)) : 0;
      ruta = { pts, campo: hueco > 60 ? hueco : 0 };
      pintar();
    } catch (_) {}
  }
  // Lo que queda: desde el punto más cercano de la ruta hasta su final, más el tramo sin carretera
  function restante() {
    const recta = metros(pos, punto(abierto));
    if (!ruta || !ruta.pts.length || recta < 150) return { m: recta, como: 'en línea recta' };
    let i = 0;
    ruta.pts.forEach((p, k) => { if (metros(pos, p) < metros(pos, ruta.pts[i])) i = k; });
    let m = metros(pos, ruta.pts[i]);
    for (let k = i + 1; k < ruta.pts.length; k++) m += metros(ruta.pts[k - 1], ruta.pts[k]);
    return ruta.campo ? { m: m + ruta.campo, como: `${fmt(m)} por carretera + ${fmt(ruta.campo)} campo a través` } : { m, como: 'por carretera' };
  }
  function pintar() {
    if (!abierto) return;
    if (!pos) { $('avKm').textContent = '…'; $('avComo').textContent = 'Buscando GPS'; return; }
    const d = restante();
    $('avKm').textContent = fmt(d.m);
    $('avComo').textContent = d.como + (rumbo === null ? ' · flecha referida al norte' : '');
    $('avFlecha').style.transform = `rotate(${rumboEntre(pos, punto(abierto)) - (rumbo || 0)}deg)`;
    dibujar();
  }

  /* ── mapa ── */
  function leaflet() {
    if (window.L) return Promise.resolve();
    if (!document.querySelector('link[href="vendor/leaflet.css"]')) { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'vendor/leaflet.css'; document.head.appendChild(c); }
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'vendor/leaflet.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  }
  function ponerFondo() {
    if (teselas) teselas.remove();
    teselas = fondo === 'calle'
      ? L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' })
      : L.tileLayer('https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', { maxZoom: 20, maxNativeZoom: 19, attribution: 'PNOA © IGN España' });
    teselas.addTo(mapa);
    $('avFondo').textContent = fondo === 'calle' ? 'Satélite' : 'Callejero';
  }
  async function cargarMapa() {
    try { await leaflet(); } catch (_) { return; }
    if (!mapa) { mapa = L.map('avMapa', { zoomControl: false }).setView(punto(abierto), 14); capa = L.layerGroup().addTo(mapa); ponerFondo(); }
    mapa.invalidateSize();
    dibujar();
  }
  function dibujar() {
    if (!mapa || !abierto) return;
    capa.clearLayers();
    const fin = punto(abierto);
    if (ruta && ruta.pts.length) {
      L.polyline(ruta.pts, { color: '#2f7de1', weight: 6 }).addTo(capa);
      if (ruta.campo) L.polyline([ruta.pts[ruta.pts.length - 1], fin], { color: '#2f7de1', weight: 5, dashArray: '8 8' }).addTo(capa);
    }
    L.marker(fin, { icon: L.divIcon({ className: 'av-x', html: '!', iconSize: [34, 34] }) }).addTo(capa);
    if (pos) L.circleMarker(pos, { radius: 9, color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1 }).addTo(capa);
    if (!encuadrado) {
      if (pos) { mapa.fitBounds(L.latLngBounds([pos, fin, ...(ruta ? ruta.pts : [])]), { padding: [30, 30] }); encuadrado = !!ruta; }
      else mapa.setView(fin, 14);
    }
  }

  /* ── botones ── */
  document.addEventListener('click', e => {
    const b = e.target.closest('#avFranjas [data-a], #avAlerta [data-a], #avPantalla [data-a], #msAlerta [data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'enterado') enterado();
    else if (a === 'ir') abrir(b.dataset.id);
    else if (a === 'cerrar') $('avAlerta').style.display = 'none';
    else if (a === 'volver') cerrar();
    else if (a === 'fondo') { fondo = fondo === 'calle' ? 'satelite' : 'calle'; if (mapa) ponerFondo(); }
    else if (a === 'sos') reportarIncidente('SOS');
    else if (a === 'mensaje') abrirMensaje();
    else if (a === 'maps' && abierto) {
      if (!confirm('Mientras estés en Maps, esta app puede dejar de enviar tu posición. Vuelve a ella en cuanto puedas. ¿Abrir Maps?')) return;
      const d = `${abierto.lat},${abierto.lng}`;
      window.open(/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${d}&dirflg=d` : `https://www.google.com/maps/dir/?api=1&destination=${d}`, '_blank');
    }
  });

  setInterval(consultar, CADA);
  // Primera consulta en cuanto haya posición registrada
  const arranque = setInterval(() => { if (zonaControlId) { clearInterval(arranque); consultar(); } }, 2000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) consultar(); });
})();
