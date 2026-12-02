/* ============================================================
   EQUIPO · monitores · /admin/equipo/
   ------------------------------------------------------------
   La plantilla de Ítaka: contacto, titulaciones y el certificado
   de delitos sexuales (LOPIVI). Habla directo con Supabase (la
   tabla `monitores` ya tiene RLS de administración).
   ============================================================ */
(function () {
  'use strict';

  var P = window.PANEL;
  var esc = P.esc;
  var monitores = [];
  var vista = 'activos';
  var buscar = '';
  var editando = null;
  var SB = null;

  var filas = document.getElementById('filas');
  var caja = document.getElementById('caja-tabla');
  var sinFilas = document.getElementById('sin-filas');

  /* --- datos: real contra Supabase, inventados con ?demo --------- */

  var DEMO_LISTA = [
    { id: 'm1', nombre: 'Lucía Pérez', dni: '00000000T', email: 'lucia@example.com', telefono: '600 111 222',
      titulaciones: ['TAFAD', 'Socorrismo'], certificado_delitos_fecha: '2026-09-01', activo: true, notas: 'Campamentos y matinera.' },
    { id: 'm2', nombre: 'Jorge Soler', dni: null, email: null, telefono: '600 333 444',
      titulaciones: ['Monitor de ocio'], certificado_delitos_fecha: null, activo: true, notas: null },
    { id: 'm3', nombre: 'Ana Ferrer', dni: null, email: 'ana@example.com', telefono: null,
      titulaciones: [], certificado_delitos_fecha: '2024-02-10', activo: false, notas: 'Baja en junio.' }
  ];

  function cargar() {
    if (P.DEMO) return Promise.resolve(JSON.parse(JSON.stringify(DEMO_LISTA)));
    return SB.from('monitores').select('*').order('activo', { ascending: false }).order('nombre')
      .then(function (r) {
        if (r.error) {
          var e = new Error(r.error.message);
          e.sinTablas = r.error.code === 'PGRST205' || r.error.code === '42P01';
          throw e;
        }
        return r.data;
      });
  }

  function guardar(d) {
    if (P.DEMO) return Promise.resolve();
    var q = d.id ? SB.from('monitores').update(sinId(d)).eq('id', d.id).select('id')
                 : SB.from('monitores').insert(d).select('id');
    return q.then(function (r) {
      if (r.error) {
        var e = new Error(r.error.code === '23505' ? 'Ya hay un monitor con ese email de acceso.' : r.error.message);
        throw e;
      }
      return r.data[0].id;
    });
  }
  function sinId(d) { var c = Object.assign({}, d); delete c.id; return c; }

  P.entrar().then(function (sesion) {
    SB = sesion.cliente;
    return cargar();
  }).then(function (l) {
    monitores = l;
    pintar();
  }).catch(fallo);

  function fallo(e) {
    caja.hidden = true; sinFilas.hidden = false;
    sinFilas.innerHTML = '<div class="pn-cuerpo"><div class="pn-aviso mal" role="alert"><i data-lucide="x-circle" aria-hidden="true"></i><div>' +
      esc(e.sinTablas ? 'Falta la tabla de monitores en la base de datos.' : 'No se han podido cargar los monitores: ' + e.message + '.') +
      ' <button class="pn-boton peq" onclick="location.reload()">Reintentar</button></div></div></div>';
    document.querySelectorAll('#cifras dd').forEach(function (d) { d.textContent = '—'; });
    document.getElementById('cifras').setAttribute('aria-busy', 'false');
    P.iconos();
  }

  function recargar() {
    return cargar().then(function (l) { monitores = l; pintar(); });
  }

  /* ------------------- clasificar ------------------------------ */

  function enVista(m, v) {
    if (v === 'activos') return m.activo;
    if (v === 'bajas') return !m.activo;
    return true;
  }
  function quitarTildes(t) { return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* ------------------- pintar ---------------------------------- */

  function pintar() {
    var activos = monitores.filter(function (m) { return m.activo; });
    var conCert = activos.filter(function (m) { return m.certificado_delitos_fecha; });
    var sinCert = activos.filter(function (m) { return !m.certificado_delitos_fecha; });
    var bajas = monitores.length - activos.length;

    var cifras = document.getElementById('cifras');
    cifras.innerHTML =
      '<div><dt>En plantilla</dt><dd>' + activos.length + '</dd></div>' +
      '<div><dt>Certificado al día</dt><dd>' + conCert.length + '</dd><div class="pn-nota">con fecha apuntada</div></div>' +
      '<div' + (sinCert.length ? ' class="peligro"' : '') + '><dt>Sin certificado</dt><dd>' + sinCert.length + '</dd><div class="pn-nota">' +
        (sinCert.length ? 'falta apuntar la fecha' : 'Ninguno') + '</div></div>' +
      '<div><dt>Bajas</dt><dd>' + bajas + '</dd></div>';
    cifras.setAttribute('aria-busy', 'false');

    var avisoCaja = document.getElementById('aviso-lopivi');
    if (sinCert.length) {
      avisoCaja.innerHTML = '<div class="pn-aviso aviso" role="status" style="margin-bottom:var(--s-4)"><i data-lucide="alert-triangle" aria-hidden="true"></i>' +
        'Sin fecha de certificado de delitos: ' + esc(sinCert.map(function (m) { return m.nombre.split(' ')[0]; }).join(', ')) +
        '. Por la LOPIVI tiene que estar entregado antes de trabajar con menores.</div>';
    } else { avisoCaja.innerHTML = ''; }

    document.querySelectorAll('#segmento button').forEach(function (b) {
      var v = b.getAttribute('data-v');
      var n = monitores.filter(function (m) { return enVista(m, v); }).length;
      b.setAttribute('aria-pressed', v === vista ? 'true' : 'false');
      b.textContent = b.textContent.replace(/\s\(\d+\)$/, '') + (n ? ' (' + n + ')' : '');
    });

    var t = quitarTildes(buscar.trim());
    var lista = monitores.filter(function (m) {
      if (!enVista(m, vista)) return false;
      if (!t) return true;
      return quitarTildes([m.nombre, m.dni, m.email, m.telefono, m.notas, (m.titulaciones || []).join(' ')].join(' ')).indexOf(t) >= 0;
    });
    caja.setAttribute('aria-busy', 'false');
    document.getElementById('resumen-tabla').textContent = lista.length + ' monitores';

    if (!lista.length) {
      caja.hidden = true; sinFilas.hidden = false;
      var hay = monitores.length > 0;
      sinFilas.innerHTML = '<div class="pn-vacio"><i data-lucide="' + (hay ? 'search-x' : 'id-card') + '" aria-hidden="true"></i><h3>' +
        (hay ? 'Nadie con este filtro' : 'Todavía no hay monitores') + '</h3><p>' +
        (hay ? 'Prueba con otra pestaña o quita la búsqueda.' : 'Da de alta a quien trabaja en Ítaka para tenerlo todo junto.') + '</p>' +
        (hay ? '' : '<button class="pn-boton primario" id="vacio-nuevo">Añadir monitor</button>') + '</div>';
      var b = document.getElementById('vacio-nuevo');
      if (b) b.addEventListener('click', function () { abrir(null); });
      P.iconos();
      return;
    }
    caja.hidden = false; sinFilas.hidden = true;
    filas.innerHTML = lista.map(function (m) {
      var titus = (m.titulaciones || []).length
        ? '<div class="titus">' + m.titulaciones.map(function (x) { return '<span class="pn-chip">' + esc(x) + '</span>'; }).join('') + '</div>'
        : '<span class="sub">—</span>';
      var cert = m.certificado_delitos_fecha
        ? '<span class="pn-chip ok">Entregado</span><span class="sub">' + P.fechaCorta(m.certificado_delitos_fecha) + ' ' + m.certificado_delitos_fecha.slice(0, 4) + '</span>'
        : '<span class="pn-chip aviso">Sin fecha</span>';
      var contacto = (m.telefono ? esc(m.telefono) : '') + (m.telefono && m.email ? '<span class="sub">' : '') +
        (m.email ? esc(m.email) : '') + (m.telefono && m.email ? '</span>' : '');
      return '<tr>' +
        '<td data-titulo="Monitor" class="principal"><div class="pn-con-iniciales"><span class="pn-iniciales" aria-hidden="true">' + esc(P.iniciales(m.nombre)) + '</span>' +
          '<div><strong>' + esc(m.nombre) + '</strong>' + (m.activo ? '' : ' <span class="pn-chip anulada">Baja</span>') +
          '<span class="sub">' + esc(m.notas || (m.dni ? 'DNI ' + m.dni : '')) + '</span></div></div></td>' +
        '<td data-titulo="Contacto">' + (contacto || '—') + '</td>' +
        '<td data-titulo="Titulaciones" class="ancho-solo">' + titus + '</td>' +
        '<td data-titulo="Certificado">' + cert + '</td>' +
        '<td data-titulo=""><div style="display:flex;gap:6px;justify-content:flex-end">' +
          '<button class="pn-boton peq fantasma" data-editar="' + esc(m.id) + '" aria-label="Editar a ' + esc(m.nombre) + '"><i data-lucide="pencil" aria-hidden="true"></i></button>' +
        '</div></td></tr>';
    }).join('');
    P.iconos();
  }

  /* ------------------- filtros ----------------------------------- */

  document.getElementById('segmento').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) { vista = b.getAttribute('data-v'); pintar(); }
  });
  var pausa = null;
  document.getElementById('buscar').addEventListener('input', function () {
    var v = this.value;
    clearTimeout(pausa);
    pausa = setTimeout(function () { buscar = v; pintar(); }, 200);
  });

  filas.addEventListener('click', function (e) {
    var ed = e.target.closest('[data-editar]');
    if (ed) abrir(monitores.filter(function (x) { return x.id === ed.getAttribute('data-editar'); })[0]);
  });

  /* ------------------- alta y edición ----------------------------- */

  var modal = document.getElementById('modal');
  var form = document.getElementById('form');
  var abridor = null;
  document.getElementById('btn-nuevo').addEventListener('click', function () { abrir(null); });
  document.getElementById('f-cancelar').addEventListener('click', function () { modal.close(); });
  modal.addEventListener('close', function () { if (abridor && document.body.contains(abridor)) abridor.focus(); });

  function abrir(m) {
    editando = m;
    abridor = document.activeElement;
    limpiar();
    document.getElementById('m-titulo').textContent = m ? 'Editar a ' + m.nombre.split(' ')[0] : 'Añadir monitor';
    document.getElementById('f-nombre').value = m ? m.nombre : '';
    document.getElementById('f-dni').value = m && m.dni ? m.dni : '';
    document.getElementById('f-telefono').value = m && m.telefono ? m.telefono : '';
    document.getElementById('f-email').value = m && m.email ? m.email : '';
    document.getElementById('f-titulaciones').value = m ? (m.titulaciones || []).join(', ') : '';
    document.getElementById('f-certificado').value = m && m.certificado_delitos_fecha ? m.certificado_delitos_fecha : '';
    document.getElementById('f-activo').value = !m || m.activo ? 'si' : 'no';
    document.getElementById('f-notas').value = m && m.notas ? m.notas : '';
    modal.showModal();
    document.getElementById('f-nombre').focus();
  }

  function limpiar() {
    form.querySelectorAll('[aria-invalid="true"]').forEach(function (x) { x.setAttribute('aria-invalid', 'false'); });
    form.querySelectorAll('.pn-error').forEach(function (x) { x.hidden = true; });
    document.getElementById('f-error').hidden = true;
  }
  function error(id, texto) {
    var el = document.getElementById(id);
    el.setAttribute('aria-invalid', 'true');
    var e = document.getElementById(id + '-err');
    e.textContent = texto; e.hidden = false;
    return el;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    limpiar();
    var nombre = document.getElementById('f-nombre').value.trim();
    var email = document.getElementById('f-email').value.trim();
    var primero = null;
    if (!nombre) primero = error('f-nombre', 'Pon el nombre.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) primero = primero || error('f-email', 'Ese email no parece completo.');
    if (primero) { primero.focus(); return; }

    var datos = {
      nombre: nombre,
      dni: document.getElementById('f-dni').value.trim() || null,
      telefono: document.getElementById('f-telefono').value.trim() || null,
      email: email || null,
      titulaciones: document.getElementById('f-titulaciones').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean),
      certificado_delitos_fecha: document.getElementById('f-certificado').value || null,
      activo: document.getElementById('f-activo').value === 'si',
      notas: document.getElementById('f-notas').value.trim() || null
    };
    if (editando) datos.id = editando.id;
    var boton = document.getElementById('f-guardar');
    boton.setAttribute('aria-busy', 'true');
    guardar(datos).then(function () {
      boton.removeAttribute('aria-busy');
      abridor = document.getElementById('btn-nuevo');
      modal.close();
      P.avisar(nombre + (editando ? ' guardado.' : ' dado de alta.') + (P.DEMO ? ' (Demostración: no se guarda de verdad.)' : ''));
      return recargar();
    }).catch(function (err) {
      boton.removeAttribute('aria-busy');
      var c = document.getElementById('f-error');
      c.textContent = 'No se ha guardado: ' + err.message;
      c.hidden = false;
    });
  });
})();
