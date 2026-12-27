/* ── COBERTURA: cola de SOS/avería/mensajes y aviso de "no estás transmitiendo" (BETA) ── */
(() => {
  const AVISO_SEG = 180;   // segundos fallando antes de avisar
  const REINTENTO_SEG = 10;
  const REPITE_SEG = 60;   // cada cuánto se repite el pitido
  const CADUCA_H = 12;     // lo pendiente de más de 12 h se descarta

  const clave = () => `rallyges_cola_${eventoId}`;
  const leer = () => { try { return JSON.parse(localStorage.getItem(clave())) || []; } catch (e) { return []; } };
  let cola = leer().filter((i) => Date.now() - i.pulsado < CADUCA_H * 3600e3);
  const guardar = () => { try { localStorage.setItem(clave(), JSON.stringify(cola)); } catch (e) {} };

  let falloDesde = 0, motivo = '', silenciado = false, ultimoPitido = 0, enviando = false, audio = null;
  const hora = (t) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const nombre = (t) => t === 'SOS-TRACKING' ? 'SOS' : t === 'AVERIA-TRACKING' ? 'Avería' : 'Mensaje';

  const css = document.createElement('style');
  css.textContent = `
    #covBar{position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top));z-index:95;border-radius:12px;padding:10px 12px;color:#fff;text-align:center;font-weight:600;background:#dc2626;display:none;cursor:pointer}
    #covBar small{display:block;font-weight:400;font-size:13px}
    #covBar.bien{background:#15803d}
    #covSos{position:fixed;inset:0;z-index:97;background:#101830;color:#fff;display:none;flex-direction:column;justify-content:center;gap:14px;padding:24px;text-align:center}
    #covSos h2{color:#ff5a5a;margin:0;font-size:26px}
    #covSos p{margin:0;color:#aab6d6}
    #covSos button{border:0;border-radius:12px;padding:15px;font-size:17px;font-weight:700;background:#f28739;color:#161616}
    #covTel{border-radius:12px;padding:15px;font-size:17px;font-weight:700;background:#dc2626;color:#fff;text-decoration:none}
    #covTel[hidden]{display:none}
    #covSos button.sec{background:transparent;color:#fff;border:1px solid #46578a}
    #saver.sin .sv-main,#saver.sin .sv-sub{color:#ff5a5a}`;
  document.head.appendChild(css);

  const bar = document.createElement('div'); bar.id = 'covBar'; bar.setAttribute('role', 'alert');
  const sos = document.createElement('div'); sos.id = 'covSos';
  sos.innerHTML = `<h2>SOS PENDIENTE DE ENVIAR</h2><p><b>Aún no lo ha recibido nadie.</b><br>Si puedes, llama por teléfono.</p>
    <p id="covSosInfo"></p>
    <a id="covTel" hidden>📞 Llamar a dirección</a>
    <button id="covYa">Reintentar ahora</button><button id="covCerrar" class="sec">Cerrar (sigue reintentando)</button>
    <button id="covNo" class="sec">Cancelar SOS</button>`;
  document.body.append(bar, sos);
  let bienHasta = 0, bienTexto = '';

  function pintar() {
    const seg = falloDesde ? (Date.now() - falloDesde) / 1000 : 0;
    const alerta = seg >= AVISO_SEG;
    let html = '';
    if (alerta) html = `⚠ NO ESTÁS TRANSMITIENDO<small>${Math.floor(seg / 60)} min sin poder enviar · ${motivo}${silenciado ? '' : ' · toca para silenciar'}</small>`;
    if (cola.length) html += (html ? '' : '⏳ PENDIENTE DE ENVIAR') + `<small>${cola.map((i) => `${nombre(i.tipo)} de las ${hora(i.pulsado)}`).join(', ')}</small>`;
    const bien = !html && Date.now() < bienHasta;
    if (bien) html = bienTexto;
    bar.classList.toggle('bien', bien);
    bar.style.display = html ? 'block' : 'none';
    if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }

    const s = cola.find((i) => i.tipo === 'SOS-TRACKING');
    const tel = localStorage.getItem(`rallyges_tel_${eventoId}`), a = document.getElementById('covTel');
    a.hidden = !tel; if (tel) a.href = `tel:${tel}`;
    if (s) document.getElementById('covSosInfo').textContent = `Pulsado a las ${hora(s.pulsado)}. Reintento cada ${REINTENTO_SEG} s (intentos: ${s.intentos}).`;
    else sos.style.display = 'none';

    const saver = document.getElementById('saver');
    saver.classList.toggle('sin', alerta || cola.length > 0);
    const main = saver.querySelector('.sv-main');
    main.textContent = alerta ? '⚠ Sin transmisión' : cola.length ? '⏳ Envío pendiente' : '● Tracking activo';

    if (alerta && !silenciado && Date.now() - ultimoPitido >= REPITE_SEG * 1000) { ultimoPitido = Date.now(); pitar(); }
  }

  // El audio solo se puede activar tras un toque del usuario
  function prepararAudio() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch (e) {}
  }
  document.addEventListener('click', prepararAudio, true);

  function pitar() {
    try { navigator.vibrate?.([400, 200, 400, 200, 400]); } catch (e) {}
    if (!audio) return;
    [0, 0.35, 0.7].forEach((t) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; g.gain.value = 0.3;
      o.connect(g); g.connect(audio.destination);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.22);
    });
  }

  // 'ok' enviado · 'red' sin conexión o fallo pasajero (se reintenta) · 'error' rechazado
  async function mandar(item) {
    if (DEMO) return 'ok';
    const zona = item.zonaControlId || (item.usuario === username ? zonaControlId : null);
    if (!zona) return 'red';
    const corte = new AbortController(), t = setTimeout(() => corte.abort(), 15000);
    try {
      const res = await fetch(`${WORKER_URL}/incidente`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: corte.signal,
        body: JSON.stringify({ tipo: item.tipo, zonaControlId: zona, usuario: item.usuario, detalles: item.detalles + item.extra() })
      });
      const data = await res.json().catch(() => ({}));
      if (data.id) return 'ok';
      if (res.status >= 500 || res.status === 429 || res.ok) return 'red';
      logEvent('err', `Error ${item.tipo}: ${JSON.stringify(data.error || data)}`);
      return 'error';
    } catch (e) { return 'red'; }
    finally { clearTimeout(t); }
  }

  const conExtra = (i) => Object.assign(i, {
    extra: () => i.intentos > 1 ? `\n\n⏳ Sin cobertura: pulsado a las ${hora(i.pulsado)}, enviado a las ${hora(Date.now())}.${i.coords ? `\n📍 Posición al pulsar: ${i.coords}` : ''}` : ''
  });
  cola.forEach(conExtra);

  async function vaciar() {
    if (enviando || !cola.length) return;
    enviando = true;
    for (const item of [...cola]) {
      if (!cola.includes(item)) continue;          // cancelado mientras tanto
      item.intentos++;
      const r = await mandar(item);
      if (r === 'red') { guardar(); break; }
      cola = cola.filter((i) => i !== item); guardar();
      if (r === 'ok') {
        const txt = `${nombre(item.tipo)} enviado a las ${hora(Date.now())}`;
        bienTexto = `✓ ${txt}<small>Pulsado a las ${hora(item.pulsado)}</small>`; bienHasta = Date.now() + 15000;
        logEvent('ok', `✓ ${txt} (estaba pendiente)`);
      } else toast(`El servidor ha rechazado el envío: ${nombre(item.tipo)}`, true);
    }
    enviando = false; pintar();
  }

  async function enviar(tipo, detalles) {
    const lat = document.getElementById('dispLat').textContent, lng = document.getElementById('dispLng').textContent;
    const item = conExtra({ tipo, detalles, usuario: username, zonaControlId, pulsado: Date.now(), intentos: 1,
      coords: /\d/.test(lat) ? `${lat},${lng}` : '' });
    const r = await mandar(item);
    if (r !== 'red') return r;
    cola.push(item); guardar();
    if (tipo === 'SOS-TRACKING') sos.style.display = 'flex';
    logEvent('warn', `${nombre(tipo)} sin cobertura: queda pendiente`);
    pintar();
    return 'cola';
  }

  bar.onclick = () => {
    silenciado = true;
    if (cola.some((i) => i.tipo === 'SOS-TRACKING')) sos.style.display = 'flex';
    pintar();
  };
  sos.querySelector('#covYa').onclick = vaciar;
  sos.querySelector('#covCerrar').onclick = () => { sos.style.display = 'none'; };
  sos.querySelector('#covNo').onclick = () => {
    if (!confirm('¿Cancelar el SOS pendiente? No se enviará.')) return;
    cola = cola.filter((i) => i.tipo !== 'SOS-TRACKING'); guardar();
    logEvent('warn', 'SOS pendiente cancelado'); pintar();
  };

  window.COLA = {
    enviar,
    envioOk() {
      if (falloDesde && Date.now() - falloDesde >= AVISO_SEG * 1000) { bienTexto = '✓ Transmitiendo de nuevo'; bienHasta = Date.now() + 10000; }
      falloDesde = 0; silenciado = false; ultimoPitido = 0; pintar(); vaciar();
    },
    envioFallo(txt) { falloDesde = falloDesde || Date.now(); motivo = txt === 'GPS' ? 'sin GPS' : 'sin conexión'; pintar(); },
    parar() { falloDesde = 0; silenciado = false; pintar(); }
  };

  window.addEventListener('online', vaciar);
  setInterval(vaciar, REINTENTO_SEG * 1000);
  setInterval(pintar, 1000);
})();
