/* RALLYGES · Mapa del tramo (beta): track, puntos con sus iconos y tu posición */
(() => {
  const $ = id => document.getElementById(id);
  let mapa = null, capas = {}, capaTramo = null, yo = null, marcas = new Map(), dibujado = '', elegido = null, elegidoT = 0, seguir = false, fondo = 'calle', reloj = null;
  try { fondo = localStorage.getItem('rallyges_fondo') || 'calle'; } catch (e) {}

  // Mapa orientado a la marcha: se gira la caja entera y los iconos se contragiran
  let rumbo = false, giro = 0, flecha = 0;
  // Flecha suave: desliza de la posición pintada a la última lectura, en lo que tarda en llegar la siguiente
  let vista = null, desde = null, hasta = null, t0 = 0, dura = 2000, cambio = 0, mirado = 0, cuadro = 0, zoomando = false;
  try { rumbo = localStorage.getItem('rallyges_rumbo') === '1'; } catch (e) {}

  const estilo = document.createElement('style');
  estilo.textContent = `
    #mapaTramo{position:fixed;inset:0;z-index:40;background:var(--navy,#141c36);display:none;flex-direction:column}
    #mapaTramo.show{display:flex}
    #mapaTramo button{font:inherit;color:#fff;background:#1a2340;border:1px solid #3b4779;border-radius:10px;padding:10px 14px}
    .m-cab{display:flex;gap:12px;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 12px 10px}
    .m-cab b{flex:1;min-width:0;font-family:'Barlow Condensed',sans-serif;font-size:20px;text-transform:uppercase}
    .m-caja{position:relative;flex:1;min-height:0;overflow:hidden}
    #mLienzo.girado{transition:transform .8s linear}
    #mLienzo.girado .m-punto{transform:rotate(var(--giro));transition:transform .8s linear}
    #mLienzo.girado .leaflet-control-attribution{display:none}
    .m-fuera{flex:none;display:none;align-items:center;gap:10px;margin:0 8px 6px;background:var(--sos,#d62839);color:#fff;border-radius:10px;padding:4px 10px}
    .m-fuera.show{display:flex}.m-fuera div:nth-child(2){flex:1;min-width:0;font:800 18px 'Barlow Condensed',sans-serif;text-transform:uppercase;line-height:1.1}
    .m-fuera small{display:block;font:600 12px 'Barlow',sans-serif;text-transform:none}
    .m-fuera strong{font:800 24px 'Barlow Condensed',sans-serif;white-space:nowrap}
    #mapaTramo .m-fuera .g-brujula{width:32px;height:32px;min-width:0;margin:0;border-width:2px}
    #mapaTramo .m-fuera svg{display:block;width:100%;height:100%}
    #mapaTramo .m-fuera .g-callar{flex:none;width:auto;margin:0;padding:6px 10px;font-size:20px}
    .m-odo{display:none;gap:6px;padding:0 8px 6px;flex:none}
    .m-odo.show{display:flex}
    .m-odo div{flex:1;min-width:0;background:#1a2340;border-radius:10px;padding:2px 4px;text-align:center;color:#fff}
    .m-odo small{display:block;font-size:11px;opacity:.75}
    .m-odo div.ch{background:#2563eb}
    .m-odo b{font:800 26px 'Barlow Condensed',sans-serif;font-variant-numeric:tabular-nums}
    #mAtrib{position:absolute;right:0;bottom:0;z-index:1000;display:none;background:#fffc;color:#333;font-size:10px;padding:1px 5px}
    #mLienzo{position:absolute;inset:0;background:#2b3452}
    #mFondo{position:absolute;top:10px;right:10px;z-index:1000;font:700 14px inherit;font-family:inherit;color:#fff;background:#1a2340;border:1px solid #3b4779;border-radius:10px;padding:9px 10px}
    .m-claro{filter:grayscale(1) brightness(1.08) contrast(.85)}
    .m-oscuro{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)}
    #mapaTramo .m-bot button.on{background:var(--orange,#f2873a);border-color:var(--orange,#f2873a)}
    .m-bot{position:absolute;right:10px;bottom:100px;z-index:1000;display:flex;flex-direction:column;gap:8px}
    #mapaTramo .m-bot button{font-size:12px;width:76px;padding:8px 4px}
    .m-ficha{position:absolute;left:10px;right:10px;bottom:22px;z-index:1000;background:#1a2340;border-radius:14px;padding:10px 14px;display:none;align-items:center;gap:12px;color:#fff}
    .m-ficha.show{display:flex}.m-ficha img{width:44px;height:44px;object-fit:contain}.m-ficha div{flex:1;min-width:0}
    .m-ficha small{display:block;color:#aab4cf;font-size:12px}.m-ficha b{color:#ffee00;font-size:18px}.m-ficha strong{font-size:26px;white-space:nowrap}
    .m-aviso{position:absolute;left:10px;right:10px;top:58px;z-index:1000;background:#1a2340;color:#fff;border-radius:10px;padding:10px;font-size:13px;display:none}
    .m-emer{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px 10px 0}
    #mapaTramo .m-emer button{font-family:'Barlow Condensed',sans-serif;font-weight:800;font-size:24px;letter-spacing:1px;border:0;border-radius:14px;padding:14px 8px}
    #mapaTramo .m-emer [data-m=sos]{background:var(--sos,#d62839)}
    #mapaTramo .m-emer [data-m=averia]{background:var(--warn,#ffc83d);color:#231a00}
    #mapaTramo .m-emer [data-m=mensaje]{grid-column:1/-1;font-size:19px;padding:10px;background:#1a2340;border:2px solid var(--orange,#f2873a);color:var(--orange,#f2873a)}
    .m-pie{padding:9px 12px calc(9px + env(safe-area-inset-bottom));text-align:center;font-size:14px;color:var(--ok,#5fd98a)}
    .m-punto{background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 5px #0008;font-size:18px}
    .m-punto img{width:30px;height:30px;object-fit:contain}
    .m-yo svg{width:54px;height:54px;transition:transform .8s linear;filter:drop-shadow(0 1px 3px #000a)}
    #gMapaBtn{width:100%}`;
  document.head.appendChild(estilo);

  const caja = document.createElement('div');
  caja.id = 'mapaTramo';
  caja.innerHTML = `<div class="m-cab"><button data-m="volver">← Volver</button><b id="mTitulo"></b></div>
    <div class="m-fuera" id="mFuera" role="alert"><div></div><div>⚠️ Fuera del tramo<small></small></div><strong></strong><button class="g-callar" data-accion="callar" aria-label="Silenciar aviso">🔕</button></div>
    <div class="m-odo" id="mOdo"><div><small>Recorrido</small><b></b></div><div><small></small><b></b></div></div>
    <div class="m-caja"><div id="mLienzo"></div>
      <select id="mFondo" aria-label="Tipo de mapa"><option value="calle">Callejero</option><option value="claro">Claro</option><option value="oscuro">Oscuro</option><option value="relieve">Relieve</option><option value="satelite">Satélite</option></select>
      <div class="m-aviso" id="mAviso"></div>
      <div id="mAtrib"></div>
      <div class="m-bot"><button data-m="rumbo">🧭<br>Rumbo</button><button data-m="seguir">📍<br>Seguirme</button><button data-m="todo">⛶<br>Todo</button></div>
      <div class="m-ficha" id="mFicha"></div></div>
    <div class="m-emer"><button data-m="sos">🆘 SOS</button><button data-m="averia">⚠️ AVERÍA</button><button data-m="mensaje">✉️ Mensaje a Dirección</button></div>
    <div class="m-pie" id="mPie"></div>`;
  document.body.appendChild(caja);

  function cargarLeaflet() {
    if (window.L) return Promise.resolve();
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet.css'; document.head.appendChild(css);
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'vendor/leaflet.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  }

  const aviso = txt => { const a = $('mAviso'); a.textContent = txt; a.style.display = txt ? 'block' : 'none'; };

  function ponerFondo(cual) {
    if (!capas[cual]) cual = 'calle';
    fondo = cual;
    try { localStorage.setItem('rallyges_fondo', cual); } catch (e) {}
    $('mFondo').value = cual;
    Object.values(capas).forEach(c => mapa.removeLayer(c));
    capas[cual].addTo(mapa);
  }

  const verTodo = d => mapa.fitBounds(L.latLngBounds(d.tramo.track), { padding: [40, 40] });
  const ponerSeguir = v => { seguir = v; caja.querySelector('[data-m=seguir]').classList.toggle('on', v); };

  // Con rumbo activo la caja es un cuadrado que sobra por todos lados (para que al girar no queden huecos)
  // y el coche queda algo por debajo del centro, para ver más por delante
  function colocar() {
    const el = $('mLienzo'), c = el.parentElement;
    let css = ['', '', '', '', '', ''];
    if (rumbo) {
      const x = c.clientWidth / 2, y = c.clientHeight * 0.65, lado = Math.ceil(2 * Math.hypot(x, y));
      css = [`${x - lado / 2}px`, `${y - lado / 2}px`, `${lado}px`, `${lado}px`, 'auto', 'auto'];
    }
    const [l, t, w, h, r, b] = css;
    if (el.style.width !== w || el.style.height !== h) {
      Object.assign(el.style, { left: l, top: t, width: w, height: h, right: r, bottom: b });
      mapa.invalidateSize({ pan: false });
      const d = window.GUIADO.datos();
      if (rumbo && d?.pos) mapa.setView(d.pos, mapa.getZoom(), { animate: false });
    }
  }
  function ponerRumbo(v) {
    rumbo = v;
    try { localStorage.setItem('rallyges_rumbo', v ? '1' : '0'); } catch (e) {}
    caja.querySelector('[data-m=rumbo]').classList.toggle('on', v);
    const el = $('mLienzo');
    el.classList.toggle('girado', v);
    if (!v) { giro = 0; el.style.transform = ''; el.style.removeProperty('--giro'); }
    // girado no se puede arrastrar (iría torcido) y el zoom va siempre sobre tu posición
    mapa.dragging[v ? 'disable' : 'enable']();
    mapa.options.touchZoom = mapa.options.doubleClickZoom = v ? 'center' : true;
    $('mAtrib').style.display = v ? 'block' : 'none';
    colocar();
  }
  function girar(marcha) {
    if (marcha === null) return;                      // parado se mantiene el último rumbo
    flecha += ((marcha - flecha) % 360 + 540) % 360 - 180; // por el camino corto (359° → 1° son 2°)
    if (!rumbo) return;
    giro = flecha;
    const el = $('mLienzo');
    el.style.transform = `rotate(${-giro}deg)`;
    el.style.setProperty('--giro', `${giro}deg`);
  }

  function colocarYo(p) {
    vista = p;
    if (yo) yo.setLatLng(p);
    if (seguir && !zoomando) mapa.setView(p, mapa.getZoom(), { animate: false });
  }
  function animar(ahora) {
    cuadro = requestAnimationFrame(animar);
    if (!mapa || !yo) return;
    if (ahora - mirado > 150) {
      mirado = ahora;
      const p = window.GUIADO.datos()?.pos;
      if (p && (!hasta || p[0] !== hasta[0] || p[1] !== hasta[1])) {
        dura = Math.min(3000, Math.max(500, cambio ? ahora - cambio : 2000));
        cambio = ahora; hasta = [p[0], p[1]]; t0 = ahora;
        // primera lectura o salto grande (más de 200 m): se coloca directamente
        desde = vista && mapa.distance(vista, hasta) < 200 ? vista : null;
        if (!desde) { colocarYo(hasta); t0 = 0; }
      }
    }
    if (!desde || !t0) return;
    const k = Math.min(1, (ahora - t0) / dura);
    colocarYo([desde[0] + (hasta[0] - desde[0]) * k, desde[1] + (hasta[1] - desde[1]) * k]);
    if (k === 1) t0 = 0;
  }

  function ficha(d) {
    // Sin nada pulsado se muestra el siguiente punto; un punto pulsado se queda 15 s y vuelve al siguiente
    if (elegido && Date.now() - elegidoT > 15000) elegido = null;
    const id = elegido || d.siguiente;
    const z = d.zonas.find(x => x.id === id), f = $('mFicha');
    f.classList.toggle('show', !!z);
    if (!z) return;
    const src = d.icono(z), dist = d.distancia(z);
    f.innerHTML = '';
    if (src) { const i = document.createElement('img'); i.src = src; f.appendChild(i); }
    const t = document.createElement('div'); t.innerHTML = '<small></small><b></b>';
    t.firstChild.textContent = [id === d.siguiente ? 'Siguiente' : '', dist ? dist.como : ''].filter(Boolean).join(' · '); t.lastChild.textContent = z.nombre;
    const n = document.createElement('strong'); n.textContent = dist ? dist.txt : '—';
    f.append(t, n);
  }

  // Divide el track en [puntos, ¿cronometrado?] según el tipo de sector
  function partes(t) {
    if (t.tipo === 'TRAMO ENLACE') return [[t.track, false]];
    if (t.tipo !== 'TRAMO ESTÁNDAR') return [[t.track, true]];   // sin tipo: como siempre
    const en = s => {
      let i = 1; while (i < t.track.length - 1 && t.acum[i] < s) i++;
      const a = t.track[i - 1], b = t.track[i], u = Math.min(1, Math.max(0, (s - t.acum[i - 1]) / (t.acum[i] - t.acum[i - 1] || 1)));
      return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])];
    };
    const trozo = (x, y) => [en(x), ...t.track.filter((_, i) => t.acum[i] > x && t.acum[i] < y), en(y)];
    return [[0, t.ini, false], [t.ini, t.fin, true], [t.fin, t.total, false]]
      .filter(([x, y]) => y - x > 1).map(([x, y, crono]) => [trozo(x, y), crono]);
  }

  function pintar() {
    if (!caja.classList.contains('show') || !mapa) return;
    const d = window.GUIADO.datos();
    if (!d) return cerrar();
    $('mTitulo').textContent = d.tramo.nombre;
    colocar(); girar(d.marcha);
    $('mAtrib').textContent = fondo === 'satelite' ? 'PNOA © IGN España' : fondo === 'relieve' ? '© OpenStreetMap · © OpenTopoMap (CC-BY-SA)' : '© OpenStreetMap';
    // track y puntos solo se redibujan si cambia el tramo o lo que se quiere ver
    const firma = d.tramo.id + '|' + d.zonas.map(z => z.id).join();
    if (firma !== dibujado) {
      const nuevoTramo = dibujado.split('|')[0] !== d.tramo.id;
      dibujado = firma;
      capaTramo.clearLayers(); marcas.clear();
      L.polyline(d.tramo.track, { color: '#fff', weight: 9, opacity: .85 }).addTo(capaTramo);
      // rojo solo lo cronometrado (salida → meta); enlaces y resto, azul discontinuo
      for (const [linea, crono] of partes(d.tramo))
        L.polyline(linea, crono ? { color: '#e10600', weight: 5 } : { color: '#2563eb', weight: 5, dashArray: '10 9', lineCap: 'butt' }).addTo(capaTramo);
      for (const z of d.zonas) {
        const src = d.icono(z), el = document.createElement('div');
        el.style.cssText = 'width:36px;height:36px'; el.className = 'm-punto';
        if (src) { const i = document.createElement('img'); i.src = src; i.onerror = () => i.replaceWith('📍'); el.appendChild(i); } else el.textContent = '📍';
        const m = L.marker([z.lat, z.lng], { icon: L.divIcon({ html: el, className: '', iconSize: [36, 36] }), zIndexOffset: z.tipos.some(t => t === 'SALIDA' || t === 'LLEGADA') ? 500 : 0 });
        m.on('click', () => { elegido = z.id; elegidoT = Date.now(); pintar(); }).addTo(capaTramo);
        marcas.set(z.id, m);
      }
      if (nuevoTramo) { elegido = null; if (!rumbo || !d.pos) verTodo(d); }
    }
    if (d.pos) {
      if (!yo) yo = L.marker(d.pos, { zIndexOffset: 1000, interactive: false, icon: L.divIcon({ className: 'm-yo', iconSize: [54, 54],
        html: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11" fill="#1e88ff" stroke="#fff" stroke-width="3"/><path id="mPunta" d="M20 5 L30 31 L20 25 L10 31Z" fill="#1e88ff" stroke="#fff" stroke-width="2.5"/></svg>' }) }).addTo(mapa);
      if (!vista) { vista = d.pos; yo.setLatLng(d.pos); }
      const svg = yo.getElement().querySelector('svg'), punta = svg.querySelector('path'), punto = svg.querySelector('circle');
      punta.style.display = d.marcha === null ? 'none' : ''; punto.style.display = d.marcha === null ? '' : 'none';
      svg.style.transform = d.marcha === null ? '' : `rotate(${flecha}deg)`;
    }
    const od = $('mOdo');
    od.classList.toggle('show', !!d.odo);
    if (d.odo) {
      const [a, b] = od.children;
      a.lastChild.textContent = d.odo.hecho; b.firstChild.textContent = d.odo.etiqueta; b.lastChild.textContent = d.odo.falta; b.classList.toggle('ch', !!d.odo.ch);
    }
    const fu = $('mFuera');
    fu.classList.toggle('show', !!d.fuera);
    if (d.fuera) {
      if (fu.firstChild.innerHTML !== d.fuera.flecha) fu.firstChild.innerHTML = d.fuera.flecha;
      fu.querySelector('small').textContent = d.fuera.lado ? 'Recorrido: ' + d.fuera.lado.toLowerCase() : '';
      fu.querySelector('strong').textContent = d.fuera.dist;
    }
    ficha(d);
    const estado = $('statusText')?.textContent.trim() || 'Tracking activo', ultimo = $('dispLast')?.textContent.trim();
    const bien = $('statusBox')?.classList.contains('ok') ?? true;
    $('mPie').textContent = `● ${estado}${ultimo && ultimo !== '—' ? ' · último envío ' + ultimo : ''}`;
    $('mPie').style.color = bien ? '' : '#f5c85a';
  }

  function cerrar() { caja.classList.remove('show'); clearInterval(reloj); cancelAnimationFrame(cuadro); }

  async function abrir() {
    const d = window.GUIADO.datos();
    if (!d) return;
    caja.classList.add('show');
    try {
      await cargarLeaflet();
      if (!mapa) {
        mapa = L.map('mLienzo', { zoomControl: false });
        capas.calle = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
        // Ortofoto PNOA del IGN: libre y sin clave (detalle completo solo en España)
        capas.satelite = L.tileLayer('https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
          { maxZoom: 20, maxNativeZoom: 19, attribution: 'PNOA © IGN España' });
        // Claro y oscuro son el mismo callejero con un filtro (sin otro proveedor ni claves)
        const calle = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        capas.claro = L.tileLayer(calle, { maxZoom: 19, className: 'm-claro', attribution: '© OpenStreetMap' });
        capas.oscuro = L.tileLayer(calle, { maxZoom: 19, className: 'm-oscuro', attribution: '© OpenStreetMap' });
        capas.relieve = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 19, maxNativeZoom: 17, attribution: '© OpenStreetMap · © OpenTopoMap (CC-BY-SA)' });
        capaTramo = L.layerGroup().addTo(mapa);
        new ResizeObserver(() => mapa.invalidateSize()).observe($('mLienzo'));
        mapa.on('dragstart', () => ponerSeguir(false));
        mapa.on('zoomstart', () => { zoomando = true; });
        mapa.on('zoomend', () => { zoomando = false; });
        mapa.on('click', () => { elegido = null; pintar(); });
        mapa.setView(d.tramo.track[0], 13);
        ponerFondo(fondo);
      }
      vista = hasta = desde = null; cambio = t0 = 0;
      dibujado = ''; ponerRumbo(rumbo); ponerSeguir(rumbo);
      mapa.invalidateSize();
      if (rumbo && d.pos) mapa.setView(d.pos, Math.max(mapa.getZoom(), 16), { animate: false });
      pintar();
      clearInterval(reloj); reloj = setInterval(pintar, 1000);
      cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(animar);
    } catch (e) { console.error('mapa', e); aviso('No se pudo abrir el mapa. Revisa la cobertura y vuelve a probar.'); }
  }

  $('mFondo').addEventListener('change', e => { if (mapa) ponerFondo(e.target.value); });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-m], #gMapaBtn');
    if (!b) return;
    if (b.id === 'gMapaBtn') return void abrir();
    const a = b.dataset.m;
    if (a === 'volver') cerrar();
    else if (a === 'sos') window.reportarIncidente('SOS');          // las mismas funciones (y confirmación) que la pantalla principal
    else if (a === 'averia') window.reportarIncidente('AVERIA');
    else if (a === 'mensaje') window.abrirMensaje();
    else if (a === 'rumbo') {
      ponerRumbo(!rumbo); ponerSeguir(rumbo);
      const d = window.GUIADO.datos(); if (rumbo && d?.pos) mapa.setView(d.pos, Math.max(mapa.getZoom(), 16), { animate: false });
      pintar();
    }
    else if (a === 'seguir') { if (rumbo) return; ponerSeguir(!seguir); const d = window.GUIADO.datos(); if (seguir && d?.pos) mapa.setView(d.pos, Math.max(mapa.getZoom(), 16)); }
    else if (a === 'todo') { ponerRumbo(false); ponerSeguir(false); const d = window.GUIADO.datos(); if (d) verTodo(d); }
  });
})();
