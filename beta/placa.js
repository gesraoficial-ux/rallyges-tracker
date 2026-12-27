// Placa del evento en la entrada, el tracking y la pantalla de evento cerrado.
// Si no hay placa (o el Worker aún no tiene /placa), todo se queda como estaba.
(() => {
  const q = new URLSearchParams(location.search), evento = q.get('evento');
  if (!evento || q.has('demo')) return;
  const probar = ([src, ...resto]) => {
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      document.querySelectorAll('img.placa').forEach(i => { i.src = src; i.hidden = false; });
      document.body.classList.add('con-placa');
    };
    img.onerror = () => probar(resto);
    img.src = src;
  };
  fetch(`https://rallyges-guiado.avacac.workers.dev/placa?evento=${encodeURIComponent(evento)}`)
    .then(r => r.ok ? r.json() : null)
    .then(d => {
      if (!d) return;
      // Se guarda para poder llamar aunque luego no haya cobertura de datos
      try { if (d.telefono !== undefined) localStorage.setItem(`rallyges_tel_${evento}`, d.telefono); } catch (e) {}
      probar([d.placa, d.reserva].filter(Boolean));
    })
    .catch(() => {});
})();
