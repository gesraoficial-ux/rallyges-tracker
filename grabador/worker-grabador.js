// RALLYGES · Worker del grabador de recorridos (solo lectura)
// Secreto necesario: AIRTABLE_TOKEN (data.records:read sobre RALLYGES V3)
const BASE = 'app50kpYGu1IpxBNz';
const T_EVENTO = 'tblUrRrkald0rgwQN', T_TRAMO = 'tbllj7vt330dNN0DF';
const EV = { nombre: 'fldUh80SAEgFdPcva', activo: 'fldao43vB6REwYxKR' };
const TR = { tipo: 'fld57rwQo0gVSlzNS', salida: 'fldueu5g66VmbrObJ', nombre: 'fldnGVxMCZCUMi9CP', evId: 'fldlHlZElwmtzT02T' };
const TIPOS = ['TRAMO ESTÁNDAR', 'TRAMO ENLACE'];
const ORIGEN = 'https://gesraoficial-ux.github.io';
let copia = null, hasta = 0; // 60 s de caché para no gastar llamadas

export default {
  async fetch(req, env) {
    const h = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': ORIGEN };
    if (req.method !== 'GET' || new URL(req.url).pathname !== '/activos') return new Response('{"error":"No encontrado"}', { status: 404, headers: h });
    try {
      if (!copia || Date.now() > hasta) { copia = JSON.stringify(await activos(env)); hasta = Date.now() + 60000; }
      return new Response(copia, { headers: h });
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502, headers: h });
    }
  },
};

async function leer(env, tabla, campos, formula) {
  const out = [];
  let offset = '';
  do {
    const p = new URLSearchParams({ returnFieldsByFieldId: 'true', filterByFormula: formula, pageSize: '100' });
    campos.forEach((c) => p.append('fields[]', c));
    if (offset) p.set('offset', offset);
    const r = await fetch(`https://api.airtable.com/v0/${BASE}/${tabla}?${p}`, { headers: { authorization: 'Bearer ' + env.AIRTABLE_TOKEN } });
    if (!r.ok) throw new Error('Airtable respondió ' + r.status);
    const j = await r.json();
    out.push(...j.records);
    offset = j.offset || '';
  } while (offset);
  return out;
}

async function activos(env) {
  const eventos = await leer(env, T_EVENTO, [EV.nombre], '{ACTIVO}');
  if (!eventos.length) return { eventos: [] };
  const filtro = `OR(${eventos.map((e) => `FIND("${e.id}",ARRAYJOIN({EVENTO RECORDID (from EVENTO)}))`).join(',')})`;
  const tramos = await leer(env, T_TRAMO, Object.values(TR), filtro);
  return {
    eventos: eventos.map((e) => ({
      id: e.id,
      nombre: e.fields[EV.nombre] || '',
      sectores: tramos
        .filter((t) => (t.fields[TR.evId] || []).includes(e.id) && TIPOS.includes(t.fields[TR.tipo]))
        .sort((a, b) => String(a.fields[TR.salida] || '9').localeCompare(String(b.fields[TR.salida] || '9')))
        .map((t) => ({ id: t.id, nombre: t.fields[TR.nombre] || t.fields[TR.tipo] })),
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  };
}
