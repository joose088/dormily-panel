// Portes y márgenes (Gestión → Portes): lo que cuesta el porte de la mercancía hasta la ciudad de entrega (gasóleo + alquiler del vehículo + otros gastos),
// repartido entre las unidades de un viaje, más el IVA y el recargo de equivalencia que se elijan.
// Con eso recalcula el PVP de toda la tarifa. Solo se visualiza: no cambia ningún precio del panel.
import { RECARGOS, conImpuestos, costeFactura, desglose, costeNeto, costeCompra, datosCalculo, escandalloDe, ESCANDALLO_BASE } from './escandallo.js';

const r2 = (n) => Math.round(n * 100) / 100;
// Typed numbers keep their decimals (a diesel price has three: 1,459).
const leer = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };

export const IVAS = [[21, '21 % (general)'], [10, '10 %'], [4, '4 % (superreducido)'], [0, '0 % (exento)']];
// Starting values for each kind of vehicle; they are examples, each one can be changed.
export const VEHICULOS = [
  { k: 'furgoneta', n: 'Furgoneta grande', consumo: 9, alquiler: 70 },
  { k: 'camion35', n: 'Camión pequeño (3,5 t)', consumo: 13, alquiler: 120 },
  { k: 'camion', n: 'Camión grande', consumo: 22, alquiler: 190 },
  { k: 'otro', n: 'Otro (lo escribo yo)', consumo: 0, alquiler: 0 }
];
export const PORTES_BASE = {
  km: 100, idaVuelta: true, vehiculo: 'furgoneta', consumo: 9, alquiler: 70, dias: 1, otros: 0, unidades: 30,
  gasoleo: 0, gasoleoFecha: '', gasoleoFuente: '', gasoleoEstaciones: 0, ivaGasoleo: true,
  iva: 21, recargo: false, dto: 0, seleccion: {}
};

// Space a unit takes (m³): the one in the catalogue, the one typed here, or an estimate from the size (width × length × a typical thickness).
const ESPESOR = { Colchones: 0.22, 'Canapés': 0.38, 'Bases y somieres': 0.16, Cabezales: 0.12, Almohadas: 0.12, Textil: 0.05, Accesorios: 0.05 };
export function volumenEstimado(p, v) {
  const m = String((v || p).medida || (v ? '' : p.medidas) || '').match(/(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)/);
  const e = ESPESOR[p.categoria] || 0.15;
  if (m) return r2(parseFloat(m[1].replace(',', '.')) * parseFloat(m[2].replace(',', '.')) / 10000 * e * 1000) / 1000;
  const a = String((v || p).medida || '').match(/(\d+)/);
  return a ? r2(parseFloat(a[1]) / 100 * 0.2 * e * 1000) / 1000 : r2(0.1 * 1000) / 1000;
}
export const volumenDe = (p, v, propio) => (Number(propio) > 0 ? Number(propio) : Number((v || p).volumen) > 0 ? Number((v || p).volumen) : volumenEstimado(p, v));
export const claveSel = (pid, vid) => pid + '~' + (vid || '_');
// Lines of the trip: [{ pid, vid, unidades, vol }] for what has units. seleccion = { [productId]: { [sizeId or '_']: { u, vol } } }.
export function lineasViaje(a) {
  const out = [];
  for (const [pid, vs] of Object.entries(a.seleccion || {})) for (const [vid, d] of Object.entries(vs || {})) {
    const u = Math.max(0, Math.floor(leer(d && d.u)));
    if (u > 0) out.push({ pid, vid, unidades: u, volPropio: Number(d.vol) || 0 });
  }
  return out;
}

// Cost of one trip. Fuel and rental are entered without VAT, or the pump price with VAT (taken off when it is recovered).
export function costeViaje(a) {
  const km = Math.max(0, leer(a.km)) * (a.idaVuelta ? 2 : 1);
  const litros = km * Math.max(0, leer(a.consumo)) / 100;
  const pvpLitro = Math.max(0, leer(a.gasoleo));
  const litroNeto = a.ivaGasoleo ? pvpLitro / 1.21 : pvpLitro;
  const gasoleo = litros * litroNeto;
  const alquiler = Math.max(0, leer(a.alquiler)) * Math.max(0, leer(a.dias));
  const otros = Math.max(0, leer(a.otros));
  const total = gasoleo + alquiler + otros;
  const lin = lineasViaje(a);
  const unidades = lin.length ? lin.reduce((t, l) => t + l.unidades, 0) : Math.max(0, Math.floor(leer(a.unidades)));
  return { km, litros: r2(litros), gasoleo: r2(gasoleo), alquiler: r2(alquiler), otros: r2(otros), total: r2(total), unidades, porUnidad: unidades ? r2(total / unidades) : 0, porVolumen: lin.length > 0 };
}
// With products chosen the trip cost is shared by the space each one takes: { 'productId~sizeId': carriage per unit }.
export function repartoPorVolumen(total, lineas, volDe) {
  const vols = lineas.map((l) => volDe(l));
  const suma = lineas.reduce((t, l, i) => t + l.unidades * vols[i], 0);
  const out = {};
  lineas.forEach((l, i) => { out[claveSel(l.pid, l.vid)] = suma > 0 ? r2(total * vols[i] / suma) : 0; });
  return out;
}

// The category escandallo with the carriage per unit and the chosen margin (the «Transporte…» line is replaced, or added).
export function escandalloConPortes(e, porUnidad, margen) {
  const lineas = (e.lineas || []).map((l) => Object.assign({}, l));
  const i = lineas.findIndex((l) => /^transporte/i.test(l.concepto || '') && l.tipo === 'fijo');
  if (i >= 0) lineas[i].valor = porUnidad; else lineas.unshift({ concepto: 'Transporte desde el proveedor', tipo: 'fijo', valor: porUnidad });
  return Object.assign({}, e, { lineas, margen: margen == null ? Number(e.margen) || 0 : Number(margen) || 0 });
}

// One row per size of each product: what it would sell for with this carriage, margin, VAT and surcharge.
// The supplier's minimum retail price (with 21 % VAT in the tariff) is kept as a minimum at the chosen VAT.
// Final price: the list price plus the carriage, minus the commercial discount; VAT and surcharge on top. And what is left of it after the costs.
function dtoFila(d, dto, rec, iva, porte) {
  const precioDto = r2((d.precio + porte) * (1 - dto / 100));
  const cobrado = r2(precioDto * (1 + iva / 100)); // the VAT charged is kept (recargo de equivalencia); a surcharge charged to the client is not counted
  const beneficioDto = r2(cobrado - d.costeTotal);
  return { dto, precioDto, totalDto: r2(precioDto * (1 + iva / 100) + precioDto * rec / 100), beneficioDto, cobrado, margenDto: cobrado ? r2(beneficioDto / cobrado * 100) : 0 };
}
export function calcularTarifa({ productos, plantillas, a, viaje, variantesDe, nombreVariante, actual, categorias, reparto }) {
  const rec = a.recargo ? RECARGOS[Number(a.iva)] || 0 : 0;
  const iva = Number(a.iva) || 0;
  const dto = Math.min(100, Math.max(0, leer(a.dto)));
  const filas = [];
  const unidadesDe = {};
  lineasViaje(a).forEach((l) => { unidadesDe[claveSel(l.pid, l.vid)] = l.unidades; });
  for (const p of productos) {
    if (p.activo === false || !categorias.includes(p.categoria)) continue;
    const propio = !!(p.escandallo && p.escandallo.propio);
    const vs = variantesDe(p);
    for (const v of (vs.length ? vs : [null])) {
      const x = v || p;
      const clave = claveSel(p.id, v && v.id);
      if (reparto && !(clave in reparto)) continue;
      const porte = reparto ? reparto[clave] : viaje.porUnidad;
      const unidades = unidadesDe[clave] || 0;
      const e = propio ? p.escandallo : escandalloConPortes(escandalloDe(p, plantillas), porte);
      const fila = { id: p.id, producto: p.nombre || '', ref: p.ref || '', categoria: p.categoria, porte, unidades, medida: v ? nombreVariante(v) : p.medidas || '', manual: Number(x.precio) > 0, propio, actual: actual(p, v) };
      const datos = datosCalculo(p, x);
      const coste = costeCompra(p, x);
      if (!(coste > 0)) { filas.push(Object.assign(fila, { motivo: 'Sin coste de compra' })); continue; }
      const C = costeNeto(coste, datos);
      const minimoNeto = datos.pvpMin ? datos.pvpMin / (1 + datos.iva / 100) : 0;
      // The price is the supplier's retail price (its minimum PVP, taken without VAT); the margin is only what is left of it. Without that price, the category's escandallo sets it.
      const base = minimoNeto > 0 ? 'azorin' : 'escandallo';
      const d = base === 'azorin' ? desglose(C, e, { iva, costeConIva: false }, r2(minimoNeto)) : desglose(C, e, { iva, costeConIva: false });
      if (d.valido) { // purchase as it is really paid, whatever VAT is chosen for the sale
        const pagado = conImpuestos(costeFactura(coste, datos), datos.iva);
        d.costeTotal = r2(d.costeTotal - d.coste + pagado); d.coste = pagado;
        d.beneficio = r2(d.conIva - d.costeTotal); d.margen = d.conIva ? r2(d.beneficio / d.conIva * 100) : 0;
      }
      if (!d.valido) { filas.push(Object.assign(fila, { motivo: d.motivo })); continue; }
      filas.push(Object.assign(fila, { coste: d.coste, otros: r2(d.costeTotal - d.coste), costeTotal: d.costeTotal, precio: d.precio, iva: r2(d.conIva - d.precio),
        recargo: r2(d.precio * rec / 100), total: r2(d.conIva + d.precio * rec / 100), beneficio: d.beneficio, margen: d.margen, base }, dtoFila(d, dto, rec, iva, porte)));
    }
  }
  return { filas, recargoPct: rec };
}

const fFecha = (iso) => { try { return new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
const coma = (n) => String(r2(n)).replace('.', ',');

export function crearPortes(x) {
  const { S, $, esc, euros, col, escribir, aviso, render, plantillas, variantesDe, nombreVariante, actualConIva, CATS, ESCANDALLO_BASE: BASE } = x;
  const F = () => S.portesF;

  // The form starts from what is saved, and follows it until somebody changes something.
  function preparar() {
    if (!S.portesF) S.portesF = { f: Object.assign({}, PORTES_BASE), cat: 'todas', buscar: '', cargando: false, intentado: false, error: '' };
  }
  const api = () => (/\.pages\.dev$|^localhost$/.test(location.hostname) ? '' : 'https://landez-panel.pages.dev');
  const antiguo = (iso) => !iso || Date.now() - new Date(iso).getTime() > 6 * 3600 * 1000;

  /* ---------- Gasóleo: precio medio de la zona, del Ministerio ---------- */
  async function actualizarGasoleo(silencioso) {
    const P = F(); if (P.cargando) return;
    P.cargando = true; P.error = ''; pintarGasoleo();
    try {
      const r = await fetch(api() + '/api/gasoleo?provincias=30,03,46,02');
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !(d.precio > 0)) throw new Error(d.error || 'sin respuesta');
      Object.assign(P.f, { gasoleo: d.precio, gasoleoFecha: d.fecha, gasoleoFuente: 'Media de Murcia, Alicante, Valencia y Albacete', gasoleoEstaciones: d.estaciones || 0 });
      if (!silencioso) aviso('Precio del gasóleo actualizado: ' + String(d.precio).replace('.', ',') + ' €/l');
    } catch (e) {
      P.error = 'No se ha podido leer el precio ahora mismo' + (P.f.gasoleo ? '; se usa el último precio leído.' : '. Escríbelo a mano.');
      if (!silencioso) aviso(P.error);
    }
    P.cargando = false;
    const campo = $('pt-gasoleo'); if (campo && document.activeElement !== campo) campo.value = P.f.gasoleo ? String(P.f.gasoleo).replace('.', ',') : '';
    pintarGasoleo(); pintar();
  }
  function textoGasoleo() {
    const P = F(), f = P.f;
    if (P.cargando) return 'Leyendo el precio…';
    if (!(f.gasoleo > 0)) return P.error || 'Aún no hay precio del gasóleo: pulsa «Actualizar» o escríbelo.';
    const quien = f.gasoleoFuente ? f.gasoleoFuente + (f.gasoleoEstaciones ? ' (' + f.gasoleoEstaciones + ' gasolineras)' : '') : 'Escrito a mano';
    return quien + (f.gasoleoFecha ? ' · ' + fFecha(f.gasoleoFecha) : '') + (P.error ? ' · ' + P.error : '') + (antiguo(f.gasoleoFecha) && f.gasoleoFuente ? ' · puede estar desfasado' : '');
  }
  function pintarGasoleo() { const e = $('pt-gasoleo-txt'); if (e) e.textContent = textoGasoleo(); const b = $('pt-actualizar'); if (b) b.disabled = F().cargando; }

  /* ---------- Resultado ---------- */
  function tarifa() {
    const f = F().f, viaje = costeViaje(f), lin = lineasViaje(f);
    const reparto = lin.length ? repartoPorVolumen(viaje.total, lin, volLinea) : null;
    return calcularTarifa({ productos: S.productos, plantillas: plantillas(), a: f, viaje, variantesDe, nombreVariante, actual: actualConIva, categorias: CATS, reparto });
  }
  function resumenViaje(v, f) {
    const linea = (n, val, nota) => '<div class="pt-fila"><span>' + n + (nota ? ' <small>' + nota + '</small>' : '') + '</span><b>' + euros(val) + '</b></div>';
    let aviso = '';
    if (!(leer(f.gasoleo) > 0)) aviso = '<p class="e-nd">Falta el precio del gasóleo: sin él el porte sale más barato de lo que es.</p>';
    else if (!v.unidades) aviso = '<p class="e-nd">Escribe cuántas unidades caben en un viaje.</p>';
    return aviso + linea('Gasóleo', v.gasoleo, v.litros.toString().replace('.', ',') + ' l en ' + v.km + ' km') + linea('Alquiler del vehículo', v.alquiler, f.dias + (Number(f.dias) === 1 ? ' día' : ' días')) +
      linea('Peajes y otros gastos', v.otros) + '<div class="pt-fila pt-total"><span>Un viaje cuesta</span><b>' + euros(v.total) + '</b></div>' +
      '<div class="pt-fila pt-total"><span>' + (v.porVolumen ? 'Porte medio por unidad <small>(' + v.unidades + ' unidades; cada medida paga según lo que ocupa)</small>' : 'Porte por unidad <small>(' + v.unidades + ' unidades por viaje)</small>') + '</span><b>' + euros(v.porUnidad) + '</b></div>';
  }
  function filtradas(t) {
    const P = F(), q = String(P.buscar || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    return t.filas.filter((r) => (P.cat === 'todas' || r.categoria === P.cat) && (!q || (r.producto + ' ' + r.ref + ' ' + r.medida).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(q)));
  }
  function tablaTarifa(t) {
    const lista = filtradas(t), con = t.recargoPct > 0;
    if (!S.listo.productos) return '<div class="vacio">Cargando productos…</div>';
    if (!S.productos.length) return '<div class="vacio">Todavía no hay productos. Carga la tarifa de Azorín en Gestión → Productos.</div>';
    if (!lista.length) return '<div class="vacio">Ninguna medida con este filtro.</div>';
    const th = (x) => '<th class="num">' + x + '</th>';
    const cab = '<thead><tr><th>Producto · medida</th>' + th('Compra<br><small>con IVA y recargo</small>') + th('Otros costes') + th('Venta sin IVA') + th('IVA') + (con ? th('Recargo') : '') + th('PVP Azorín') + th('PVP final (1 ud.)<br><small>+ porte − dto.</small>') +
      th('Uds.') + th('PVP final total') + th('Ahora (1 ud.)') + th('Cambio') + th('Margen €<br><small>del total</small>') + th('Margen %') + '<th></th></tr></thead>';
    let sumaPvp = 0, sumaBen = 0, sumaVenta = 0, sumaUds = 0;
    const filas = lista.map((r) => {
      const nombre = '<td><b>' + esc(r.producto) + '</b>' + (r.medida ? ' · ' + esc(r.medida) : '') + '</td>';
      if (r.motivo) return '<tr>' + nombre + '<td colspan="' + (12 + (con ? 1 : 0)) + '" class="e-nd">' + esc(r.motivo) + '</td></tr>';
      const u = r.unidades, k = u || 1, dif = r.actual ? r.totalDto - r.actual : 0, ben = r.beneficioDto * k;
      if (u) { sumaPvp += r.totalDto * u; sumaBen += ben; sumaVenta += r.cobrado * u; sumaUds += u; }
      const marcas = (r.base === 'escandallo' ? '<span class="pill" title="Azorín no da PVP para esta medida: el precio sale del margen del escandallo de la categoría">sin PVP Azorín</span> ' : '') + (r.manual ? '<span class="pill" title="Tiene un precio puesto a mano: el panel seguirá usándolo">a mano</span> ' : '') +
        (r.propio ? '<span class="pill" title="Tiene escandallo propio: no cambia con el porte">propio</span>' : '');
      return '<tr>' + nombre + '<td class="num">' + euros(r.coste) + '</td><td class="num">' + euros(r.otros) + '</td><td class="num">' + euros(r.precio) + '</td><td class="num">' + euros(r.iva) + '</td>' +
        (con ? '<td class="num">' + euros(r.recargo) + '</td>' : '') + '<td class="num">' + euros(r.total) + '</td><td class="num">' + euros(r.totalDto) + '</td><td class="num">' + (u || '—') + '</td>' +
        '<td class="num"><b>' + (u ? euros(r.totalDto * u) : '—') + '</b></td><td class="num">' + (r.actual ? euros(r.actual) : '—') + '</td>' +
        '<td class="num ' + (dif > 0.5 ? 'e-malo' : dif < -0.5 ? 'e-bien' : '') + '">' + (r.actual ? (dif > 0 ? '+' : '') + euros(dif) : '—') + '</td><td class="num ' + (ben < 0 ? 'e-malo' : '') + '">' + euros(ben) + '</td><td class="num">' + coma(r.margenDto) + ' %</td><td>' + marcas + '</td></tr>';
    }).join('');
    const pie = sumaUds ? '<tfoot><tr class="pt-pie"><td><b>Total del viaje</b></td><td colspan="' + (6 + (con ? 1 : 0)) + '"></td><td class="num"><b>' + sumaUds + '</b></td><td class="num"><b>' + euros(sumaPvp) + '</b></td><td colspan="2"></td><td class="num"><b>' + euros(sumaBen) + '</b></td><td class="num"><b>' + coma(sumaVenta ? sumaBen / sumaVenta * 100 : 0) + ' %</b></td><td></td></tr></tfoot>' : '';
    return '<div class="tabla-wrap pt-tabla"><table class="mov e-tabla">' + cab + '<tbody>' + filas + '</tbody>' + pie + '</table></div>';
  }
  function resultado() {
    const f = F().f, v = costeViaje(f), t = tarifa();
    const rec = f.recargo ? RECARGOS[Number(f.iva)] || 0 : 0;
    const con = t.filas.filter((r) => !r.motivo && r.actual);
    const subida = con.length ? con.reduce((a, r) => a + (r.total - r.actual) / r.actual, 0) / con.length * 100 : 0;
    const info = con.length ? '<p class="p-ayuda">Con estos datos el PVP medio ' + (subida >= 0 ? 'sube' : 'baja') + ' un ' + coma(Math.abs(subida)) + ' % respecto a los precios actuales del panel (' + con.length + ' medidas comparadas).</p>' : '';
    const el = $('pt-rec-txt'); if (el) el.textContent = rec ? 'Recargo de equivalencia: ' + coma(rec) + ' %' : 'Recargo de equivalencia';
    return '<div class="pt-res"><div class="card pt-viaje"><h3>Lo que cuesta el porte</h3>' + resumenViaje(v, f) + '</div></div>' + info + tablaTarifa(t);
  }
  function pintar() { const e = $('pt-res'); if (e) e.innerHTML = resultado(); }

  /* ---------- Productos del viaje ---------- */
  const sinTil = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const buscarVar = (p, vid) => variantesDe(p).find((v) => v.id === vid) || null;
  const volLinea = (l) => { const p = S.productos.find((q) => q.id === l.pid); return p ? volumenDe(p, l.vid && l.vid !== '_' ? buscarVar(p, l.vid) : null, l.volPropio) : 0; };
  function listaSel() {
    const P = F(), sel = P.f.seleccion || (P.f.seleccion = {});
    if (!S.listo.productos) return '<p class="p-ayuda">Cargando productos…</p>';
    const q = sinTil(P.selBuscar).split(/\s+/).filter(Boolean);
    const activos = S.productos.filter((p) => p.activo !== false && CATS.includes(p.categoria));
    const elegidos = activos.filter((p) => p.id in sel);
    const otros = q.length ? activos.filter((p) => !(p.id in sel) && q.every((w) => sinTil(p.nombre + ' ' + p.ref + ' ' + p.categoria).includes(w))).slice(0, 12) : [];
    const ro = '';
    const cab = (p, on) => '<label class="pt-prod"><input type="checkbox" id="pt-s-' + esc(p.id) + '"' + (on ? ' checked' : '') + ro + '> <b>' + esc(p.nombre || '') + '</b> <small>' + esc(p.categoria) + '</small></label>';
    const medidas = (p) => {
      const vs = variantesDe(p).slice().sort((a, b) => 0), lista = vs.length ? vs : [null];
      return '<div class="pt-med"><div class="pt-med-cab"><span>Medida / acabado</span><span>Unidades</span><span title="m³ por unidad: el del catálogo o una estimación que puedes cambiar">m³ por ud.</span></div>' + lista.map((v) => {
        const vid = v ? v.id : '_', d = (sel[p.id] || {})[vid] || {};
        const cat = Number((v || p).volumen) > 0, est = volumenEstimado(p, v);
        const mostrado = d.vol || (cat ? Number((v || p).volumen) : est);
        return '<div class="pt-med-fila"><span>' + esc(v ? nombreVariante(v) : p.medidas || 'Único') + '</span>' +
          '<input class="pt-q" id="pt-q-' + esc(p.id) + '~' + esc(vid) + '" inputmode="numeric" placeholder="0" value="' + esc(d.u || '') + '" aria-label="Unidades"' + ro + '>' +
          '<input class="pt-q" id="pt-v-' + esc(p.id) + '~' + esc(vid) + '" inputmode="decimal" value="' + esc(String(mostrado).replace('.', ',')) + '" aria-label="Volumen en m³"' + ro + '>' + (d.vol || cat ? '' : '<small class="pt-est" title="Estimado por la medida: cámbialo si lo sabes">est.</small>') + '</div>';
      }).join('') + '</div>';
    };
    const tot = costeViaje(P.f);
    const aviso = elegidos.length ? '<div class="pt-sel-tot"><span id="pt-sel-n">' + (tot.porVolumen ? tot.unidades + ' unidades en el viaje' : 'Pon las unidades de cada medida') + '</span> <button type="button" class="btn mini" data-pt-vaciar="1">Quitar todos</button></div>' : '';
    return aviso + elegidos.map((p) => '<div class="pt-bloque">' + cab(p, true) + medidas(p) + '</div>').join('') + otros.map((p) => '<div class="pt-bloque">' + cab(p, false) + '</div>').join('') + (q.length && !otros.length ? '<p class="p-ayuda">Ningún producto con esa búsqueda.</p>' : '');
  }
  function pintarSel() {
    const e = $('pt-psel'); if (e) e.innerHTML = listaSel();
    const u = $('pt-unidades-sel'); if (u) u.value = costeViaje(F().f).unidades;
  }

  /* ---------- Vista ---------- */
  function vista() {
    preparar();
    const P = F(), f = P.f, ro = '';
    if (!P.intentado && S.listo.ajustes !== false) { P.intentado = true; if (antiguo(f.gasoleoFecha)) setTimeout(() => actualizarGasoleo(true), 0); }
    const campo = (id, etiqueta, valor, extra) => '<div class="campo"><label for="' + id + '">' + etiqueta + '</label><input id="' + id + '" inputmode="decimal" value="' + esc(valor ? String(valor).replace('.', ',') : '') + '"' + ro + (extra || '') + '></div>';
    const marca = (id, etiqueta, on) => '<div class="chk-linea campo"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + ro + '><label for="' + id + '">' + etiqueta + '</label></div>';
    const cats = ['todas'].concat(CATS.filter((c) => S.productos.some((p) => p.categoria === c)));
    return '<p class="p-ayuda" style="max-width:880px;margin-top:10px">Pon los kilómetros hasta la ciudad a la que hacéis el porte, el vehículo, el IVA y el descuento que quieras dar: aquí abajo sale la tarifa de Azorín con su PVP, y se ve cuánto margen queda (en € y en %) después de pagar el porte. El porte se suma al coste de cada producto. El gasóleo se lee solo del precio medio de la zona. Esto solo sirve para ver la tarifa con estas condiciones: no cambia los precios del panel.</p>' +
      '<div class="rejilla-cards pt-cards">' +
      '<section class="card"><h3>Transporte</h3><div class="pt-form">' +
      campo('pt-km', 'Kilómetros del porte (hasta la ciudad de entrega)', f.km) + marca('pt-ida', 'Ida y vuelta (cuenta el doble)', f.idaVuelta) +
      '<div class="campo"><label for="pt-vehiculo">Vehículo</label><select id="pt-vehiculo"' + ro + '>' + VEHICULOS.map((v) => '<option value="' + v.k + '"' + (f.vehiculo === v.k ? ' selected' : '') + '>' + v.n + '</option>').join('') + '</select></div>' +
      campo('pt-consumo', 'Consumo (l a los 100 km)', f.consumo) + campo('pt-alquiler', 'Alquiler por día (€ sin IVA)', f.alquiler) + campo('pt-dias', 'Días de alquiler', f.dias) +
      campo('pt-otros', 'Peajes, conductor y otros (€ por viaje)', f.otros) + (costeViaje(f).porVolumen ? '<div class="campo"><label>Unidades del viaje</label><input id="pt-unidades-sel" value="' + costeViaje(f).unidades + '" disabled></div>' : campo('pt-unidades', 'Unidades que caben en un viaje', f.unidades)) +
      '</div><p class="p-ayuda">Los consumos y alquileres que salen al elegir vehículo son ejemplos: cámbialos por los vuestros.</p></section>' +
      '<section class="card pt-sel"><h3>Productos que van en el porte</h3><p class="p-ayuda">Elige lo que lleváis y cuántas unidades de cada medida y acabado. El coste del viaje se reparte según lo que ocupa cada uno (m³), no a partes iguales, y la tarifa de abajo sale solo con esas medidas. Sin elegir ninguna, el porte se reparte a partes iguales entre «unidades que caben en un viaje».</p>' +
      '<input type="search" id="pt-psel-buscar" class="g-buscar" placeholder="Buscar producto para añadir" value="' + esc(P.selBuscar || '') + '" aria-label="Buscar producto"><div id="pt-psel">' + listaSel() + '</div></section>' +
      '<section class="card"><h3>Gasóleo</h3><div class="pt-form">' + campo('pt-gasoleo', 'Precio del litro (€, con IVA)', f.gasoleo) +
      '<div class="campo" style="align-self:end"><button type="button" class="btn" id="pt-actualizar" data-pt-gasoleo="1"' + ro + '>Actualizar precio</button></div>' +
      marca('pt-ivag', 'Descontar el IVA del gasóleo (lo recupero)', f.ivaGasoleo) + '</div><p class="p-ayuda" id="pt-gasoleo-txt">' + esc(textoGasoleo()) + '</p></section>' +
      '<section class="card"><h3>Precio de venta</h3><div class="pt-form">' + '<div class="campo"><label for="pt-iva">IVA</label><select id="pt-iva"' + ro + '>' + IVAS.map(([k, n]) => '<option value="' + k + '"' + (Number(f.iva) === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>' +
      marca('pt-recargo', '<span id="pt-rec-txt">Recargo de equivalencia</span>', f.recargo) + campo('pt-dto', 'Descuento comercial (% sobre el PVP)', f.dto) + '</div>' +
      '<p class="p-ayuda">El recargo (5,2 % con IVA 21 %, 1,4 % con 10 %, 0,5 % con 4 %) lo paga el cliente que es comerciante minorista en ese régimen y se suma al PVP. Los documentos del panel no lo calculan: va en esta tarifa.</p></section></div>' +
      '<h2 class="e-h2">Tarifa recalculada</h2><div class="filtros">' + cats.map((c) => '<button class="chip" type="button" data-pt-cat="' + esc(c) + '" aria-pressed="' + (P.cat === c) + '">' + esc(c === 'todas' ? 'Todas' : c) + '</button>').join('') +
      '<input type="search" id="pt-buscar" class="g-buscar" placeholder="Buscar producto o medida" value="' + esc(P.buscar) + '" aria-label="Buscar"></div><div id="pt-res">' + resultado() + '</div>';
  }

  /* ---------- Acciones ---------- */

  const CAMPOS = { 'pt-km': 'km', 'pt-consumo': 'consumo', 'pt-alquiler': 'alquiler', 'pt-dias': 'dias', 'pt-otros': 'otros', 'pt-unidades': 'unidades', 'pt-gasoleo': 'gasoleo', 'pt-dto': 'dto' };
  const MARCAS = { 'pt-ida': 'idaVuelta', 'pt-ivag': 'ivaGasoleo', 'pt-recargo': 'recargo' };
  function alEscribir(e) {
    const id = e.target.id || '';
    if (!id.startsWith('pt-')) return false;
    const P = F(); if (!P) return true;
    if (id === 'pt-buscar') { P.buscar = e.target.value; pintar(); return true; }
    if (id === 'pt-psel-buscar') { P.selBuscar = e.target.value; pintarSel(); return true; }
    if (id.startsWith('pt-s-')) {
      const sel = P.f.seleccion || (P.f.seleccion = {}), pid = id.slice(5);
      if (e.target.checked) sel[pid] = sel[pid] || {}; else delete sel[pid];
      P.sucio = true; render(); return true;
    }
    if (id.startsWith('pt-q-') || id.startsWith('pt-v-')) {
      const sel = P.f.seleccion || (P.f.seleccion = {}), [pid, vid] = id.slice(5).split('~');
      const d = ((sel[pid] = sel[pid] || {})[vid] = sel[pid][vid] || {});
      if (id.startsWith('pt-q-')) d.u = Math.max(0, Math.floor(leer(e.target.value))); else d.vol = Math.max(0, leer(e.target.value));
      P.sucio = true;
      const tot = costeViaje(P.f), u = $('pt-unidades-sel'), n = $('pt-sel-n');
      if (u) u.value = tot.unidades; if (n) n.textContent = tot.porVolumen ? tot.unidades + ' unidades en el viaje' : 'Pon las unidades de cada medida';
      if (!!u !== tot.porVolumen) { render(); const el = $(id); if (el) { el.focus(); const l = el.value.length; try { el.setSelectionRange(l, l); } catch (x) {} } return true; }
      pintar(); return true;
    }
    if (CAMPOS[id]) {
      P.f[CAMPOS[id]] = leer(e.target.value);
      if (id === 'pt-gasoleo') { P.f.gasoleoFuente = ''; P.f.gasoleoFecha = new Date().toISOString(); P.f.gasoleoEstaciones = 0; P.error = ''; pintarGasoleo(); }
      if (id === 'pt-consumo' || id === 'pt-alquiler') { P.f.vehiculo = 'otro'; const s = $('pt-vehiculo'); if (s) s.value = 'otro'; }
    } else if (MARCAS[id]) P.f[MARCAS[id]] = e.target.checked;
    else if (id === 'pt-iva') P.f.iva = Number(e.target.value);
    else if (id === 'pt-vehiculo') {
      P.f.vehiculo = e.target.value;
      const v = VEHICULOS.find((q) => q.k === e.target.value);
      if (v && v.k !== 'otro') { P.f.consumo = v.consumo; P.f.alquiler = v.alquiler; $('pt-consumo').value = String(v.consumo); $('pt-alquiler').value = String(v.alquiler); }
    }
    P.sucio = true; pintar();
    return true;
  }
  function alClic(b) {
    if (b.dataset.ptCat != null) { preparar(); F().cat = b.dataset.ptCat; render(); return true; }
    if (b.dataset.ptVaciar) { preparar(); F().f.seleccion = {}; F().sucio = true; render(); return true; }
    if (b.dataset.ptGasoleo) { actualizarGasoleo(false); return true; }
    return false;
  }
  return { vista, alClic, alEscribir };
}

export const ESTILOS_PORTES = `
  .pt-cards { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); margin-top: 12px; }
  .pt-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px 12px; margin: 8px 0; }
  .pt-acc { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 4px; }
  .pt-res { display: grid; margin: 8px 0 14px; }
  .pt-viaje { max-width: 520px; }
  .pt-fila { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
  .pt-fila small { color: var(--muted); font-weight: 400; }
  .pt-sel-fila { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
  .pt-sel-fila small { color: var(--muted); }
  .pt-tabla { max-height: 70vh; overflow: auto; }
  .pt-tabla thead th { position: sticky; top: 0; background: var(--card, #fff); z-index: 1; }
  .pt-pie td { position: sticky; bottom: 0; background: var(--card, #fff); border-top: 2px solid var(--line); }
  .pt-bloque { border-bottom: 1px solid var(--line); padding: 6px 0; }
  .pt-prod { display: flex; gap: 6px; align-items: center; font-size: 14px; }
  .pt-med { margin: 4px 0 4px 22px; display: grid; gap: 3px; }
  .pt-med-cab, .pt-med-fila { display: grid; grid-template-columns: 1fr 70px 80px 26px; gap: 6px; align-items: center; font-size: 13px; }
  .pt-med-cab { color: var(--muted); font-size: 12px; }
  .pt-est { color: var(--muted); font-size: 11px; }
  .pt-q { width: 64px; text-align: right; }
  .pt-sel-tot { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; font-weight: 700; }
  #pt-psel { max-height: 280px; overflow: auto; margin-top: 8px; }
  .pt-total { font-weight: 700; border-bottom: 0; }
`;
