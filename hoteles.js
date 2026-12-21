// Hoteles y alojamientos: la lista de contactos a los que se llama para ofrecerles colchones.
// Cada uno guarda sus datos de contacto, lo que necesita, el estado y el registro de llamadas (día, resultado y qué dijeron).
export const TIPOS_ALOJ = ['Hotel', 'Hostal / Hostel', 'Apartamentos turísticos', 'Gestora de apartamentos turísticos', 'Residencia de estudiantes', 'Residencia de ancianos'];
// Apartados de la sección: cada uno junta los tipos que le tocan. El primer tipo es el que se pone a un contacto nuevo.
const SECCIONES = [['todas', 'Todo', TIPOS_ALOJ], ['hoteles', 'Hoteles', ['Hotel']], ['hostales', 'Hostales y hostels', ['Hostal / Hostel']], ['apartamentos', 'Apartamentos', ['Apartamentos turísticos', 'Gestora de apartamentos turísticos']],
  ['estudiantes', 'Residencias de estudiantes', ['Residencia de estudiantes']], ['ancianos', 'Residencias de ancianos', ['Residencia de ancianos']]];
export const PROVINCIAS = ['Murcia', 'Alicante', 'Valencia'];
export const ESTADOS_ALOJ = [['pendiente', 'Pendiente', ''], ['sin-respuesta', 'Llamado sin respuesta', 'warn'], ['interesado', 'Interesado', 'azul'], ['presupuesto', 'Presupuesto enviado', 'azul'], ['cliente', 'Cliente', 'ok'], ['no', 'No interesado', 'bad']];
export const RESULTADOS = [['positiva', 'Positiva', 'ok'], ['negativa', 'Negativa', 'bad'], ['sin-respuesta', 'No contesta', 'warn'], ['volver', 'Volver a llamar', 'azul']];
const PRIORIDADES = [['alta', 'Alta'], ['media', 'Media'], ['normal', 'Normal']];
const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const infoDe = (lista, k) => lista.find((x) => x[0] === k);

export function crearHoteles({ S, $, esc, escribir, col, aviso, render, nuevoId, hoyIso, textoFecha, cabecera, abrirHoja }) {
  S.hot = Object.assign({ estado: 'todos', provincia: 'todas', seccion: 'todas', prioridad: 'todas', orden: 'prioridad', buscar: '', soloHoy: false }, S.hot || {});
  const llamadasDe = (h) => (Array.isArray(h.llamadas) ? h.llamadas : []).slice().sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  const pill = (txt, clase) => '<span class="pill ' + (clase || '') + '">' + esc(txt) + '</span>';
  const ultima = (h) => llamadasDe(h)[0] || null;
  const paraLlamar = (h) => h.proximaLlamada && h.proximaLlamada <= hoyIso() && h.estado !== 'cliente' && h.estado !== 'no';
  const RANGO = { alta: 0, media: 1, normal: 2 };

  const seccionActual = () => SECCIONES.find((s) => s[0] === S.hot.seccion) || SECCIONES[0];
  const deSeccion = () => (S.hot.seccion === 'todas' ? S.hoteles : S.hoteles.filter((h) => seccionActual()[2].includes(h.tipo)));

  function filtrados() {
    const H = S.hot, q = sinTildes(H.buscar);
    const lista = deSeccion().filter((h) =>
      (H.estado === 'todos' || (h.estado || 'pendiente') === H.estado) && (H.provincia === 'todas' || h.provincia === H.provincia) &&
      (H.prioridad === 'todas' || (h.prioridad || 'normal') === H.prioridad) && (!H.soloHoy || paraLlamar(h)) &&
      (!q || sinTildes([h.nombre, h.localidad, h.provincia, h.telefono, h.correo, h.persona, h.necesidades, h.notas, h.direccion].join(' ')).includes(q)));
    const num = (h) => Number(h.n) || 0;
    if (H.orden === 'reciente') lista.sort((a, b) => String((ultima(b) || {}).fecha || '').localeCompare(String((ultima(a) || {}).fecha || '')) || num(a) - num(b));
    else if (H.orden === 'nombre') lista.sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
    else if (H.orden === 'numero') lista.sort((a, b) => num(a) - num(b));
    else lista.sort((a, b) => (RANGO[a.prioridad || 'normal'] ?? 2) - (RANGO[b.prioridad || 'normal'] ?? 2) || num(a) - num(b));
    return lista;
  }

  function vista() {
    const H = S.hot;
    if (!S.listo.hoteles) return cabecera('Hoteles', 'Cargando…') + '<div class="vacio">Cargando la lista de hoteles…</div>';
    const todos = deSeccion();
    const llamadas = todos.reduce((n, h) => n + llamadasDe(h).length, 0);
    const positivas = todos.reduce((n, h) => n + llamadasDe(h).filter((l) => l.resultado === 'positiva').length, 0);
    const llamados = todos.filter((h) => llamadasDe(h).length).length;
    const hoy = todos.filter(paraLlamar).length;
    const resumen = todos.length + ' contactos · ' + llamados + ' con llamadas (' + llamadas + ' llamadas, ' + positivas + ' positivas) · ' + todos.filter((h) => h.estado === 'interesado' || h.estado === 'presupuesto').length + ' interesados · ' +
      todos.filter((h) => h.estado === 'cliente').length + ' clientes';
    const cuenta = (k) => todos.filter((h) => (h.estado || 'pendiente') === k).length;
    const chips = ['<button class="chip" type="button" data-hchip="todos" aria-pressed="' + (H.estado === 'todos') + '">Todos <span class="n">' + todos.length + '</span></button>']
      .concat(ESTADOS_ALOJ.map(([k, n]) => '<button class="chip" type="button" data-hchip="' + k + '" aria-pressed="' + (H.estado === k) + '">' + esc(n) + ' <span class="n">' + cuenta(k) + '</span></button>'))
      .concat(['<button class="chip" type="button" data-hhoy="1" aria-pressed="' + H.soloHoy + '">Para llamar hoy <span class="n">' + hoy + '</span></button>']);
    const sel = (id, valor, ops, todas) => '<select id="' + id + '" aria-label="' + esc(todas) + '"><option value="todas">' + esc(todas) + '</option>' +
      ops.map((o) => { const [k, l] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(k) + '"' + (valor === k ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>';
    let html = cabecera('Hoteles', esc(resumen), '<button class="btn primario" type="button" data-nuevo="hotel">+ Contacto</button>') +
      '<div class="filtros" role="group" aria-label="Apartado">' + SECCIONES.map(([k, n, tipos]) => '<button class="chip" type="button" data-hsec="' + k + '" aria-pressed="' + (H.seccion === k) + '">' + esc(n) + ' <span class="n">' + (k === 'todas' ? S.hoteles.length : S.hoteles.filter((h) => tipos.includes(h.tipo)).length) + '</span></button>').join('') + '</div>' +
      '<div class="filtros">' + chips.join('') + '</div>' +
      '<div class="filtros">' + sel('h-prov', H.provincia, PROVINCIAS, 'Todas las provincias') + sel('h-prior', H.prioridad, PRIORIDADES, 'Cualquier prioridad') +
      '<select id="h-orden" aria-label="Orden">' + [['prioridad', 'Orden: prioridad'], ['numero', 'Orden: lista original'], ['reciente', 'Orden: última llamada'], ['nombre', 'Orden: nombre']].map(([k, l]) => '<option value="' + k + '"' + (H.orden === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      '<input type="search" id="h-buscar" class="g-buscar" placeholder="Buscar por nombre, localidad, teléfono, correo, notas…" value="' + esc(H.buscar) + '" aria-label="Buscar"></div>';
    if (!todos.length) return html + '<div class="vacio">La lista está vacía. Se carga sola al entrar; si no aparece, recarga la página.</div>';
    const lista = filtrados();
    if (!lista.length) return html + '<div class="vacio">Ningún contacto coincide con estos filtros.</div>';
    return html + '<div class="tabla-wrap"><table class="mov hot-tabla"><thead><tr><th>Nombre</th><th>Tipo</th><th>Teléfono</th><th>Prior.</th><th>Estado</th><th>Última llamada</th><th>Qué necesitan / notas</th></tr></thead><tbody>' +
      lista.map((h) => {
        const e = infoDe(ESTADOS_ALOJ, h.estado || 'pendiente') || ESTADOS_ALOJ[0], u = ultima(h), r = u && infoDe(RESULTADOS, u.resultado);
        const nota = h.necesidades || h.notas || '';
        return '<tr class="clic" tabindex="0" data-abrir="hoteles:' + esc(h.id) + '"><td><b>' + esc(h.nombre) + '</b><div class="hot-sub">' + esc([h.localidad, h.provincia].filter(Boolean).join(' · ')) + '</div></td>' +
          '<td>' + esc(h.tipo) + '</td><td class="hot-tel">' + esc(h.telefono) + (h.correo ? '<div class="hot-sub">' + esc(h.correo) + '</div>' : '') + '</td>' +
          '<td>' + (h.prioridad === 'alta' ? pill('Alta', 'rosa') : h.prioridad === 'media' ? pill('Media', 'azul') : '') + '</td><td>' + pill(e[1], e[2]) + '</td>' +
          '<td>' + (u ? esc(textoFecha(u.fecha)) + ' ' + pill(r ? r[1] : u.resultado, r ? r[2] : '') + '<div class="hot-sub">' + llamadasDe(h).length + (llamadasDe(h).length === 1 ? ' llamada' : ' llamadas') + '</div>' : '') +
          (h.proximaLlamada ? '<div class="hot-sub' + (paraLlamar(h) ? ' hot-ya' : '') + '">Volver a llamar: ' + esc(textoFecha(h.proximaLlamada)) + '</div>' : '') + '</td>' +
          '<td class="hot-nota">' + esc(nota.length > 140 ? nota.slice(0, 140) + '…' : nota) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ---------- Ficha ---------- */
  function form(h) {
    const nuevo = !h;
    h = h || { estado: 'pendiente', prioridad: 'normal', provincia: 'Murcia', tipo: seccionActual()[2][0] };
    const llamadas = llamadasDe(h).map((l) => Object.assign({}, l));
    const campos = [
      { n: 'nombre', l: 'Nombre', req: true, ancho: true, max: 160 },
      { n: 'tipo', l: 'Tipo', t: 'select', op: TIPOS_ALOJ },
      { n: 'prioridad', l: 'Prioridad', t: 'select', op: PRIORIDADES },
      { n: 'provincia', l: 'Provincia', t: 'select', op: [['', '—']].concat(PROVINCIAS.map((p) => [p, p])) },
      { n: 'localidad', l: 'Localidad', max: 120 },
      { n: 'direccion', l: 'Dirección', ancho: true, max: 200 },
      { n: 'sepC', l: 'Contacto', t: 'sep' },
      { n: 'telefono', l: 'Teléfono', max: 40 },
      { n: 'tipoTelefono', l: 'Tipo de teléfono', t: 'select', op: [['', '—'], ['Fijo', 'Fijo'], ['Móvil (posible WhatsApp)', 'Móvil (posible WhatsApp)']] },
      { n: 'correo', l: 'Correo', t: 'email', max: 120 },
      { n: 'persona', l: 'Persona de contacto (gobernanta, compras, dirección…)', max: 160 },
      { n: 'sepN', l: 'Seguimiento', t: 'sep' },
      { n: 'estado', l: 'Estado', t: 'select', op: ESTADOS_ALOJ.map(([k, l]) => [k, l]) },
      { n: 'proximaLlamada', l: 'Volver a llamar el', t: 'date' },
      { n: 'necesidades', l: 'Qué necesitan (nº de camas, medidas, cuándo renuevan, presupuesto…)', t: 'textarea', ancho: true, max: 3000 },
      { n: 'notas', l: 'Notas', t: 'textarea', ancho: true, max: 3000 }
    ];
    const google = [h.valoracion && 'Valoración en Google: ' + h.valoracion + (h.resenas ? ' (' + h.resenas + ' reseñas)' : ''), h.tamano && 'Tamaño: ' + h.tamano, h.opinionCamas && 'Opinión sobre las camas: ' + h.opinionCamas].filter(Boolean);
    const tel = String(h.telefono || '').replace(/[^\d+]/g, '');
    const extra = (google.length ? '<div class="campo ancho nota-pie" style="font-size:12.5px;color:var(--muted)">' + google.map(esc).join(' · ') + '</div>' : '') +
      (tel ? '<div class="campo ancho"><a class="btn" href="tel:' + esc(tel) + '">Llamar al ' + esc(h.telefono) + '</a>' + (/móvil/i.test(h.tipoTelefono || '') ? ' <a class="btn" href="https://wa.me/34' + esc(tel.replace(/^\+?34/, '')) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + '</div>' : '') +
      '<div class="campo ancho"><span class="lbl">Llamadas</span><ul class="llam" id="llam"></ul>' +
      (S.escribir ? '<div class="llam-nueva"><input type="date" id="ll-fecha" value="' + hoyIso() + '" aria-label="Día de la llamada"><select id="ll-res" aria-label="Resultado">' +
        RESULTADOS.map(([k, l]) => '<option value="' + k + '">' + esc(l) + '</option>').join('') + '</select><input id="ll-nota" maxlength="300" placeholder="Qué dijeron" aria-label="Qué dijeron">' +
        '<button type="button" class="btn" id="ll-add">Registrar llamada</button></div>' : '') + '</div>';
    abrirHoja({
      titulo: nuevo ? 'Nuevo contacto' : h.nombre, campos, valores: h, extra,
      alMontar(f) {
        const pintar = () => {
          $('llam').innerHTML = llamadas.length ? llamadas.map((l, i) => {
            const r = infoDe(RESULTADOS, l.resultado);
            return '<li><span class="ll-dia">' + esc(textoFecha(l.fecha)) + '</span>' + pill(r ? r[1] : l.resultado, r ? r[2] : '') + '<span class="ll-txt">' + esc(l.nota || '') + '</span>' +
              (S.escribir ? '<button type="button" class="p-x" data-ll-quitar="' + i + '" aria-label="Quitar llamada">×</button>' : '') + '</li>';
          }).join('') : '<li class="ll-vacio">Todavía no se ha llamado.</li>';
        };
        pintar();
        const orden = () => llamadas.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
        if (!S.escribir) return;
        $('ll-add').onclick = () => {
          const fecha = $('ll-fecha').value || hoyIso(), resultado = $('ll-res').value, nota = $('ll-nota').value.trim();
          llamadas.push({ id: nuevoId(), fecha, resultado, nota, por: S.yo || '' }); orden(); $('ll-nota').value = ''; pintar();
          // Un contacto que estaba sin tocar pasa solo al estado que corresponde; se puede cambiar a mano antes de guardar.
          const est = f.elements.estado;
          if (est.value === 'pendiente' || est.value === 'sin-respuesta') {
            if (resultado === 'positiva') est.value = 'interesado';
            else if (resultado === 'negativa' && est.value === 'pendiente') est.value = 'no';
            else if (est.value === 'pendiente') est.value = 'sin-respuesta';
          }
          if (resultado === 'volver' && !f.elements.proximaLlamada.value) f.elements.proximaLlamada.focus();
        };
        $('llam').addEventListener('click', (e) => { const b = e.target.closest('[data-ll-quitar]'); if (!b) return; llamadas.splice(Number(b.dataset.llQuitar), 1); pintar(); });
      },
      alGuardar(d) {
        delete d.sepC; delete d.sepN;
        const pend = $('ll-nota') && $('ll-nota').value.trim();
        if (pend && !confirm('Has escrito «' + pend + '» en la llamada pero no has pulsado «Registrar llamada». ¿Guardar sin registrarla?')) return false;
        d.llamadas = llamadas; d.ultimaLlamada = llamadas.length ? llamadas[0].fecha : ''; d.ultimoResultado = llamadas.length ? llamadas[0].resultado : '';
        d.actualizado = new Date().toISOString(); d.actualizadoPor = S.yo || '';
        if (nuevo) {
          d.n = S.hoteles.reduce((m, x) => Math.max(m, Number(x.n) || 0), 0) + 1; d.creado = d.actualizado;
          return escribir(() => col('hoteles').doc(nuevoId()).set(d), 'Contacto añadido', 'añadió el contacto «' + d.nombre + '» en Hoteles');
        }
        const nuevas = llamadas.length - llamadasDe(h).length;
        return escribir(() => col('hoteles').doc(h.id).update(d), 'Contacto guardado', (nuevas > 0 ? 'registró ' + nuevas + (nuevas === 1 ? ' llamada' : ' llamadas') + ' a «' : 'actualizó «') + d.nombre + '»');
      },
      alBorrar: nuevo ? null : () => escribir(() => col('hoteles').doc(h.id).delete(), 'Contacto eliminado', 'quitó el contacto «' + h.nombre + '» de Hoteles')
    });
  }

  function alClic(b) {
    if (b.dataset.hsec) { S.hot.seccion = b.dataset.hsec; render(); return true; }
    if (b.dataset.hchip) { S.hot.estado = b.dataset.hchip; render(); return true; }
    if (b.dataset.hhoy) { S.hot.soloHoy = !S.hot.soloHoy; render(); return true; }
    return false;
  }
  function alEscribir(e) {
    if (e.target.id !== 'h-buscar') return false;
    S.hot.buscar = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const x = $('h-buscar'); if (x) { x.focus(); try { x.setSelectionRange(pos, pos); } catch (err) {} }
    return true;
  }
  function alCambiar(e) {
    const m = { 'h-prov': 'provincia', 'h-prior': 'prioridad', 'h-orden': 'orden' }[e.target.id];
    if (!m) return false;
    S.hot[m] = e.target.value; render(); return true;
  }
  return { render: vista, alClic, alEscribir, alCambiar, abrir: form };
}

export const ESTILOS_HOTELES = `
  .hot-tabla td { vertical-align: top; }
  .hot-sub { font-size: 12px; color: var(--muted); margin-top: 2px; font-weight: 400; }
  .hot-ya { color: var(--bad); font-weight: 700; }
  .hot-tel { white-space: nowrap; }
  .hot-nota { min-width: 220px; max-width: 360px; color: var(--muted); }
  .chip .n { font-size: 12px; opacity: .7; }
  .llam { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
  .llam li { display: flex; gap: 8px; align-items: center; background: var(--sunk); border-radius: 10px; padding: 6px 10px; font-size: 13.5px; }
  .llam .ll-dia { font-weight: 700; white-space: nowrap; }
  .llam .ll-txt { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .llam .ll-vacio { color: var(--muted); background: transparent; padding-left: 0; }
  .llam-nueva { display: flex; flex-wrap: wrap; gap: 6px; }
  .llam-nueva input, .llam-nueva select { border: 1px solid var(--line); background: var(--bg); border-radius: 8px; padding: 6px 8px; font: inherit; }
  .llam-nueva #ll-nota { flex: 1 1 200px; min-width: 0; }
`;
