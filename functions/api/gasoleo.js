// Cloudflare Pages Function: GET /api/gasoleo?provincias=30,03,46,02
// Average pump price of diesel (Gasóleo A, € per litre with taxes) in the given provinces, from the Ministry's public fuel price service
// (Ministerio para la Transición Ecológica, updated every hour). 30 Murcia, 03 Alicante, 46 Valencia, 02 Albacete.
// The data is public, so no sign-in is needed; only the panel's own addresses may ask for it (ORIGENES). The answer is kept 1 hour.

const SERVICIO = 'https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/FiltroProvincia/';
const PROVINCIAS_POR_DEFECTO = ['30', '03', '46', '02'];
const CACHE_SEGUNDOS = 3600;
const ORIGENES = ['https://landezdescanso.vercel.app', 'https://dormily-panel.vercel.app', 'https://landez-panel.pages.dev', 'http://localhost:8766'];

const json = (datos, estado = 200) =>
  new Response(JSON.stringify(datos), { status: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// The service writes prices with a decimal comma («1,459»); anything outside a plausible range is ignored.
export function preciosDeGasoleo(texto) {
  const datos = JSON.parse(String(texto).replace(/^﻿/, ''));
  const lista = Array.isArray(datos.ListaEESSPrecio) ? datos.ListaEESSPrecio : [];
  return lista.map((e) => parseFloat(String(e['Precio Gasoleo A'] || '').replace(',', '.'))).filter((x) => x > 0.5 && x < 4);
}

export async function mediaGasoleo(provincias, pedir = fetch) {
  const precios = [], usadas = [];
  for (const codigo of provincias) {
    const r = await pedir(SERVICIO + codigo, { headers: { accept: 'application/json', 'user-agent': 'panel-landez' } });
    if (!r.ok) continue;
    const p = preciosDeGasoleo(await r.text());
    if (p.length) { precios.push(...p); usadas.push(codigo); }
  }
  if (!precios.length) throw new Error('El servicio del Ministerio no ha respondido.');
  const media = precios.reduce((a, x) => a + x, 0) / precios.length;
  return { precio: Math.round(media * 1000) / 1000, estaciones: precios.length, provincias: usadas };
}

function conCors(request, respuesta) {
  const origen = request.headers.get('origin');
  if (!origen || !ORIGENES.includes(origen)) return respuesta;
  const r = new Response(respuesta.body, respuesta);
  r.headers.set('access-control-allow-origin', origen);
  r.headers.set('vary', 'origin');
  return r;
}
export function onRequestOptions({ request }) {
  const origen = request.headers.get('origin');
  if (!ORIGENES.includes(origen)) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: { 'access-control-allow-origin': origen, 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-max-age': '86400', vary: 'origin' } });
}

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const pedidas = (url.searchParams.get('provincias') || '').split(',').map((x) => x.trim()).filter((x) => /^\d{2}$/.test(x));
  const provincias = pedidas.length ? pedidas.slice(0, 6) : PROVINCIAS_POR_DEFECTO;
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const clave = new Request('https://cache.panel-landez.internal/gasoleo?p=' + provincias.join(','));
  try {
    if (cache) { const guardado = await cache.match(clave); if (guardado) return conCors(request, json(await guardado.json())); }
    const media = await mediaGasoleo(provincias);
    const respuesta = Object.assign({ fecha: new Date().toISOString(), fuente: 'Ministerio para la Transición Ecológica' }, media);
    if (cache && waitUntil) waitUntil(cache.put(clave, new Response(JSON.stringify(respuesta), { headers: { 'cache-control': 'max-age=' + CACHE_SEGUNDOS } })));
    return conCors(request, json(respuesta));
  } catch (e) {
    return conCors(request, json({ error: 'No se ha podido leer el precio del gasóleo ahora mismo. Escríbelo a mano o prueba más tarde.' }, 502));
  }
}
