/* ── FUNCIONES DEL STAFF: desplegable de la entrada y relojes de salida en el guiado (BETA) ── */
(() => {
  const URL_W = 'https://rallyges-guiado.avacac.workers.dev';
  const DEMO = new URLSearchParams(location.search).has('demo');
  const lee = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const llave = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const limpio = (s) => String(s).replace(/[<>&"]/g, '');
  const pide = async (ruta) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(URL_W + ruta, { signal: c.signal }); return r.ok ? await r.json() : null; }
    catch (e) { return null; } finally { clearTimeout(t); }
  };
  let funciones = lee('rallyges_funciones') || [];

  /* ── desplegable ── */
  const input = document.getElementById('username');
  const sel = document.createElement('select');
  sel.id = 'funcionSel'; sel.setAttribute('aria-label', 'Tu función');
  const OTRO = '__otro';
  function pintarLista() {
    if (!funciones.length) return;            // sin lista: texto libre, como siempre
    if (!sel.isConnected) input.before(sel);
    const actual = funciones.find((f) => llave(f.nombre) === llave(input.value));
    sel.innerHTML = '';
    const op = (v, t) => sel.add(new Option(t, v));
    op('', 'Elige tu función…');
    funciones.forEach((f) => op(f.nombre, f.nombre));
    op(OTRO, 'Otro (escribir)…');
    sel.value = actual ? actual.nombre : input.value ? OTRO : '';
    if (actual) input.value = actual.nombre;
    input.hidden = sel.value !== OTRO;
  }
  sel.onchange = () => {
    input.hidden = sel.value !== OTRO;
    input.value = sel.value === OTRO || !sel.value ? '' : sel.value;
    if (sel.value === OTRO) input.focus();
  };
  const css = document.createElement('style');
  css.textContent = `
    #funcionSel{width:100%;font:inherit;font-size:18px;padding:14px;border-radius:12px;background:#141c36;color:#fff;border:2px solid #3a4a7a;margin-bottom:8px}
    #username[hidden]{display:none}
    #gReloj{display:flex;flex-direction:column;gap:4px;margin:0 0 8px;flex-shrink:0}
    #gReloj:empty{display:none}
    #gReloj div{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#141c36;border:2px solid transparent;border-radius:10px;padding:5px 10px;color:#fff}
    #gReloj p{margin:0}
    #gReloj small{display:block;font-size:12px;opacity:.75;line-height:1.2}
    #gReloj b{display:block;font-size:17px;font-variant-numeric:tabular-nums}
    #gReloj span{font:700 28px 'Barlow Condensed',monospace;font-variant-numeric:tabular-nums}
    #gReloj .mia{border-color:#f28739}
    #gReloj .tarde span{color:#ff5a5a}
    #mReloj{display:flex;gap:6px;padding:0 8px 6px}
    #mReloj:empty{display:none}
    #mReloj div{flex:1;min-width:0;background:#1a2340;border:2px solid transparent;border-radius:10px;padding:4px 6px;text-align:center;color:#fff}
    #mReloj p{margin:0;display:flex;justify-content:center;align-items:baseline;gap:5px;text-align:center !important}
    #mReloj p:first-child{flex-direction:column;align-items:center;gap:0}
    #mReloj small{font-size:11px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
    #mReloj b{font-size:14px;font-variant-numeric:tabular-nums}
    #mReloj span{font:700 24px 'Barlow Condensed',monospace;font-variant-numeric:tabular-nums}
    #mReloj .mia{border-color:#f28739}
    #mReloj .tarde span{color:#ff5a5a}`;
  document.head.appendChild(css);

  pintarLista();
  if (!DEMO) pide('/funciones').then((d) => {
    if (!d?.funciones) return;
    funciones = d.funciones; guarda('rallyges_funciones', funciones);
    if (!document.getElementById('login').classList.contains('hidden')) pintarLista();
  });
  // index.html recupera el último alias al terminar de cargar: se vuelve a pintar después
  window.addEventListener('load', pintarLista);

  /* ── relojes ── */
  const caja = document.createElement('div'); caja.id = 'gReloj';
  const cajaMapa = document.createElement('div'); cajaMapa.id = 'mReloj';
  const poner = (h) => [caja, cajaMapa].forEach((c) => { if (c.innerHTML !== h) c.innerHTML = h; });
  let id = '', salida = null, pedida = 0;
  const hora = (t) => new Date(t).toLocaleTimeString('es-ES');
  const dos = (n) => String(n).padStart(2, '0');
  function cuenta(seg) {
    const s = Math.abs(seg), dias = Math.floor(s / 86400);
    return `${seg < 0 ? '+' : ''}${dias ? dias + ' d ' : ''}${dos(Math.floor(s / 3600) % 24)}:${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
  }
  const fila = (titulo, t, clase) => {
    const seg = Math.ceil((t - Date.now()) / 1000);
    return `<div class="${clase}${seg < 0 ? ' tarde' : ''}"><p><small>${titulo}</small><b>${hora(t)}</b></p><p style="text-align:right"><small>${seg < 0 ? 'hace' : 'faltan'}</small><span>${cuenta(seg)}</span></p></div>`;
  };
  async function pedirSalida(tramoId) {
    pedida = Date.now();
    const d = await pide(`/salida?id=${encodeURIComponent(tramoId)}`);
    if (!d || tramoId !== id) return;          // sin cobertura se mantiene la última conocida
    salida = d.salida; guarda(`rallyges_salida_${id}`, salida);
  }
  function tic() {
    const tramo = window.GUIADO?.activo && window.GUIADO.datos()?.tramo;
    if (!tramo) { poner(''); id = ''; return; }
    if (!caja.isConnected) document.getElementById('gCab').before(caja);
    if (!cajaMapa.isConnected) document.querySelector('#mapaTramo .m-caja')?.before(cajaMapa);
    if (tramo.id !== id) { id = tramo.id; salida = lee(`rallyges_salida_${id}`); pedida = 0; }
    if (!DEMO && Date.now() - pedida > 60000) pedirSalida(id);
    if (!salida) { poner(''); return; }
    const t = new Date(salida).getTime();
    const yo = funciones.find((f) => llave(f.nombre) === llave(username));
    let html = fila('Salida del tramo', t, '');
    if (yo && yo.antes !== null) html += fila(`Tu salida · ${limpio(yo.nombre)}`, t - yo.antes * 60000, 'mia');
    poner(html);
  }
  setInterval(tic, 500);
})();
