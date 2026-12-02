/* ============================================================
   GASTOS · /admin/gastos/
   ------------------------------------------------------------
   Lo que paga Ítaka: facturas de proveedores, material, gasolina…
   El ticket (foto o PDF) va al bucket privado «gastos». Habla
   directo con Supabase (RLS de administración ya puesta).
   ============================================================ */
(function () {
  'use strict';

  var P = window.PANEL;
  var esc = P.esc;
  var hoy = P.hoy();
  var gastos = [];
  var proveedores = [];
  var vista = 'todos';
  var buscar = '';
  var editando = null;
  var SB = null;

  var CATEGORIAS = {
    material: 'Material', transporte: 'Transporte', comida: 'Comida', alojamiento: 'Alojamiento',
    personal: 'Personal', seguros: 'Seguros', publicidad: 'Publicidad', instalaciones: 'Instalaciones', otros: 'Otros'
  };
  var ESTADOS = { nuevo: 'Nuevo', revisar: 'Por revisar', hecho: 'Revisado' };

  var filas = document.getElementById('filas');
  var caja = document.getElementById('caja-tabla');
  var sinFilas = document.getElementById('sin-filas');

  /* --- datos: real contra Supabase, inventados con ?demo --------- */

  function DEMO_LISTA() {
    return [
      { id: 'g1', fecha: hoy.slice(0, 8) + '05', concepto: 'Sonorización y cantante · bailes de Elda', categoria: 'otros',
        base_centimos: 92000, iva_centimos: 19320, total_centimos: 111320, metodo: 'transferencia', adjunto: 'demo.pdf',
        estado: 'hecho', proveedor: { id: 'pr1', nombre: 'Pedro Cores' } },
      { id: 'g2', fecha: hoy.slice(0, 8) + '12', concepto: 'Material de deporte para el campamento', categoria: 'material',
        base_centimos: 8420, iva_centimos: 1768, total_centimos: 10188, metodo: 'tarjeta', adjunto: null,
        estado: 'revisar', proveedor: null }
    ];
  }

  function okR(r) {
    if (r.error) {
      var e = new Error(r.error.message);
      e.sinTablas = r.error.code === 'PGRST205' || r.error.code === '42P01';
      throw e;
    }
    return r.data;
  }

  function cargar() {
    if (P.DEMO) return Promise.resolve([DEMO_LISTA(), [{ id: 'pr1', nombre: 'Pedro Cores' }]]);
    return Promise.all([
      SB.from('gastos').select('*, proveedor:proveedores(id,nombre,nif)').order('fecha', { ascending: false }).then(okR),
      SB.from('proveedores').select('id,nombre,nif').order('nombre').then(okR)
    ]);
  }

  P.entrar().then(function (sesion) {
    SB = sesion.cliente;
    return cargar();
  }).then(function (r) {
    gastos = r[0]; proveedores = r[1];
    pintarProveedores();
    pintar();
  }).catch(fallo);

  function pintarProveedores() {
    document.getElementById('lista-proveedores').innerHTML = proveedores.map(function (p) {
      return '<option value="' + esc(p.nombre) + '"></option>';
    }).join('');
  }

  function fallo(e) {
    caja.hidden = true; sinFilas.hidden = false;
    sinFilas.innerHTML = '<div class="pn-cuerpo"><div class="pn-aviso mal" role="alert"><i data-lucide="x-circle" aria-hidden="true"></i><div>' +
      esc(e.sinTablas ? 'Falta la tabla de gastos en la base de datos.' : 'No se han podido cargar los gastos: ' + e.message + '.') +
      ' <button class="pn-boton peq" onclick="location.reload()">Reintentar</button></div></div></div>';
    document.querySelectorAll('#cifras dd').forEach(function (d) { d.textContent = '—'; });
    document.getElementById('cifras').setAttribute('aria-busy', 'false');
    P.iconos();
  }

  function recargar() {
    return cargar().then(function (r) { gastos = r[0]; proveedores = r[1]; pintarProveedores(); pintar(); });
  }

  /* ------------------- clasificar ------------------------------ */

  function enVista(g, v) {
    if (v === 'revisar') return g.estado === 'nuevo' || g.estado === 'revisar';
    if (v === 'hechos') return g.estado === 'hecho';
    return true;
  }
  function suma(l) { return l.reduce(function (s, g) { return s + (g.total_centimos || 0); }, 0); }
  function quitarTildes(t) { return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* ------------------- pintar ---------------------------------- */

  function pintar() {
    var mes = hoy.slice(0, 7), anyo = hoy.slice(0, 4);
    var esteMes = gastos.filter(function (g) { return g.fecha.slice(0, 7) === mes; });
    var esteAnyo = gastos.filter(function (g) { return g.fecha.slice(0, 4) === anyo; });
    var porRevisar = gastos.filter(function (g) { return g.estado !== 'hecho'; });
    var sinTicket = gastos.filter(function (g) { return !g.adjunto; });

    var cifras = document.getElementById('cifras');
    cifras.innerHTML =
      '<div><dt>Gastado este mes</dt><dd>' + P.euros(suma(esteMes)) + '</dd><div class="pn-nota">' + esteMes.length + ' gastos</div></div>' +
      '<div><dt>Gastado en ' + anyo + '</dt><dd>' + P.euros(suma(esteAnyo)) + '</dd><div class="pn-nota">' + esteAnyo.length + ' gastos</div></div>' +
      '<div' + (porRevisar.length ? ' class="peligro"' : '') + '><dt>Por revisar</dt><dd>' + porRevisar.length + '</dd><div class="pn-nota">' +
        (porRevisar.length ? P.euros(suma(porRevisar)) : 'Ninguno') + '</div></div>' +
      '<div><dt>Sin ticket</dt><dd>' + sinTicket.length + '</dd><div class="pn-nota">' + (sinTicket.length ? 'falta el justificante' : 'Todo con justificante') + '</div></div>';
    cifras.setAttribute('aria-busy', 'false');

    document.querySelectorAll('#segmento button').forEach(function (b) {
      var v = b.getAttribute('data-v');
      var n = gastos.filter(function (g) { return enVista(g, v); }).length;
      b.setAttribute('aria-pressed', v === vista ? 'true' : 'false');
      b.textContent = b.textContent.replace(/\s\(\d+\)$/, '') + (n ? ' (' + n + ')' : '');
    });

    var mesFiltro = document.getElementById('mes').value;
    var t = quitarTildes(buscar.trim());
    var lista = gastos.filter(function (g) {
      if (!enVista(g, vista)) return false;
      if (mesFiltro && g.fecha.slice(0, 7) !== mesFiltro) return false;
      if (!t) return true;
      return quitarTildes([g.concepto, g.proveedor && g.proveedor.nombre, CATEGORIAS[g.categoria]].join(' ')).indexOf(t) >= 0;
    });
    caja.setAttribute('aria-busy', 'false');
    document.getElementById('resumen-tabla').textContent = lista.length + ' gastos';

    if (!lista.length) {
      caja.hidden = true; sinFilas.hidden = false;
      var hay = gastos.length > 0;
      sinFilas.innerHTML = '<div class="pn-vacio"><i data-lucide="' + (hay ? 'search-x' : 'receipt') + '" aria-hidden="true"></i><h3>' +
        (hay ? 'Ninguno con este filtro' : 'Todavía no hay gastos') + '</h3><p>' +
        (hay ? 'Prueba con otra pestaña, otro mes o quita la búsqueda.' : 'Apunta aquí lo que paga Ítaka, con su ticket o factura.') + '</p>' +
        (hay ? '' : '<button class="pn-boton primario" id="vacio-nuevo">Apuntar gasto</button>') + '</div>';
      var b = document.getElementById('vacio-nuevo');
      if (b) b.addEventListener('click', function () { abrir(null); });
      document.getElementById('pie').hidden = true;
      P.iconos();
      return;
    }
    caja.hidden = false; sinFilas.hidden = true;
    filas.innerHTML = lista.map(function (g) {
      var desglose = 'Base ' + P.euros(g.base_centimos) + (g.iva_centimos ? ' · IVA ' + P.euros(g.iva_centimos) : '');
      return '<tr>' +
        '<td data-titulo="Fecha" class="ancho-solo">' + P.fechaCorta(g.fecha) + '<span class="sub">' + g.fecha.slice(0, 4) + '</span></td>' +
        '<td data-titulo="Concepto" class="principal"><strong>' + esc(g.concepto) + '</strong><span class="sub">' +
          esc(g.proveedor ? g.proveedor.nombre : '—') + '</span></td>' +
        '<td data-titulo="Categoría"><span class="pn-chip">' + esc(CATEGORIAS[g.categoria] || g.categoria) + '</span></td>' +
        '<td data-titulo="Total" class="num"><strong>' + P.euros(g.total_centimos) + '</strong><span class="sub">' + esc(desglose) + '</span></td>' +
        '<td data-titulo="Estado">' + selectorEstado(g) + '</td>' +
        '<td data-titulo=""><div style="display:flex;gap:6px;justify-content:flex-end">' +
          (g.adjunto ? '<button class="pn-boton peq" data-ticket="' + esc(g.id) + '" aria-label="Abrir el ticket"><i data-lucide="file-text" aria-hidden="true"></i>Ticket</button>'
                     : '<span class="pn-chip" title="Falta el ticket">Sin ticket</span>') +
          '<button class="pn-boton peq fantasma" data-editar="' + esc(g.id) + '" aria-label="Editar el gasto"><i data-lucide="pencil" aria-hidden="true"></i></button>' +
        '</div></td></tr>';
    }).join('');
    document.getElementById('pie').hidden = false;
    document.getElementById('pie-total').textContent = P.euros(suma(lista));
    P.iconos();
  }

  function selectorEstado(g) {
    var color = g.estado === 'hecho' ? 'cobrada' : 'pendiente';
    return '<label class="solo-lector" for="e-' + esc(g.id) + '">Estado del gasto</label>' +
      '<select class="pn-estado" id="e-' + esc(g.id) + '" data-gasto="' + esc(g.id) + '" data-estado="' + color + '">' +
      Object.keys(ESTADOS).map(function (k) { return '<option value="' + k + '"' + (k === g.estado ? ' selected' : '') + '>' + ESTADOS[k] + '</option>'; }).join('') + '</select>';
  }

  /* ------------------- acciones de la tabla --------------------- */

  filas.addEventListener('change', function (e) {
    var s = e.target.closest('select.pn-estado');
    if (!s) return;
    var g = gastos.filter(function (x) { return x.id === s.getAttribute('data-gasto'); })[0];
    if (!g) return;
    var antes = g.estado;
    var listo = P.DEMO ? Promise.resolve() : SB.from('gastos').update({ estado: s.value }).eq('id', g.id).then(okR);
    listo.then(function () {
      P.avisar('Gasto: ' + ESTADOS[s.value].toLowerCase() + '.');
      return recargar();
    }).then(function () {
      var x = document.getElementById('e-' + g.id);
      if (x) x.focus();
    }).catch(function (err) {
      s.value = antes;
      P.avisar('No se ha podido cambiar: ' + err.message, true);
    });
  });

  filas.addEventListener('click', function (e) {
    var tk = e.target.closest('[data-ticket]');
    if (tk) {
      var g = gastos.filter(function (x) { return x.id === tk.getAttribute('data-ticket'); })[0];
      /* la ventana se abre antes de pedir el enlace, para que el
         navegador no la bloquee */
      var ventana = P.DEMO ? null : window.open('', '_blank');
      var enlace = P.DEMO ? Promise.reject(new Error('En la demostración no hay tickets de verdad.'))
        : SB.storage.from('gastos').createSignedUrl(g.adjunto, 120).then(function (r) {
            if (r.error) throw new Error(r.error.message);
            return r.data.signedUrl;
          });
      enlace.then(function (url) {
        if (ventana) ventana.location = url; else window.open(url, '_blank');
      }).catch(function (err) {
        if (ventana) ventana.close();
        P.avisar(err.message, !P.DEMO);
      });
      return;
    }
    var ed = e.target.closest('[data-editar]');
    if (ed) abrir(gastos.filter(function (x) { return x.id === ed.getAttribute('data-editar'); })[0]);
  });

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
  document.getElementById('mes').addEventListener('change', pintar);

  /* ------------------- alta y edición ----------------------------- */

  var modal = document.getElementById('modal');
  var form = document.getElementById('form');
  var abridor = null;
  document.getElementById('btn-nuevo').addEventListener('click', function () { abrir(null); });
  document.getElementById('f-cancelar').addEventListener('click', function () { modal.close(); });
  modal.addEventListener('close', function () { if (abridor && document.body.contains(abridor)) abridor.focus(); });

  function centimos(t) {
    t = String(t || '').trim().replace(/\s|€/g, '');
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '');
    t = t.replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    return Math.round(parseFloat(t) * 100);
  }
  function aEuros(c) { return (c / 100).toFixed(2).replace('.', ','); }

  function calcular() {
    var b = centimos(document.getElementById('f-base').value) || 0;
    var iva = Math.round(b * parseFloat(document.getElementById('f-iva').value) / 100);
    document.getElementById('t-iva').textContent = P.euros(iva);
    document.getElementById('t-total').textContent = P.euros(b + iva);
    return { base: b, iva: iva };
  }
  ['f-base', 'f-iva'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', calcular);
    document.getElementById(id).addEventListener('change', calcular);
  });

  function abrir(g) {
    editando = g;
    abridor = document.activeElement;
    limpiar();
    document.getElementById('m-titulo').textContent = g ? 'Editar gasto' : 'Apuntar gasto';
    document.getElementById('f-concepto').value = g ? g.concepto : '';
    document.getElementById('f-proveedor').value = g && g.proveedor ? g.proveedor.nombre : '';
    document.getElementById('f-fecha').value = g ? g.fecha : hoy;
    document.getElementById('f-categoria').value = g ? g.categoria : 'otros';
    document.getElementById('f-metodo').value = g && g.metodo ? g.metodo : '';
    document.getElementById('f-base').value = g ? aEuros(g.base_centimos) : '';
    var ivaPct = g && g.base_centimos ? Math.round(g.iva_centimos * 100 / g.base_centimos) : 21;
    document.getElementById('f-iva').value = [0, 4, 10, 21].indexOf(ivaPct) >= 0 ? String(ivaPct) : '21';
    document.getElementById('f-estado').value = g ? g.estado : 'nuevo';
    document.getElementById('f-ticket').value = '';
    document.getElementById('f-ticket-ayuda').textContent = g && g.adjunto ? 'Ya tiene ticket. Elige otro solo si quieres cambiarlo.' : 'Mejor con el ticket: así está todo junto.';
    calcular();
    modal.showModal();
    document.getElementById('f-concepto').focus();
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

  /* si el proveedor escrito no existe, se crea con solo el nombre */
  function proveedorId(nombre) {
    if (!nombre) return Promise.resolve(null);
    var p = proveedores.filter(function (x) { return x.nombre.toLowerCase() === nombre.toLowerCase(); })[0];
    if (p) return Promise.resolve(p.id);
    if (P.DEMO) return Promise.resolve('pr-demo');
    return SB.from('proveedores').insert({ nombre: nombre }).select('id').then(okR).then(function (d) { return d[0].id; });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    limpiar();
    var concepto = document.getElementById('f-concepto').value.trim();
    var fecha = document.getElementById('f-fecha').value;
    var baseC = centimos(document.getElementById('f-base').value);
    var archivo = document.getElementById('f-ticket').files[0] || null;
    var primero = null;
    if (!concepto) primero = error('f-concepto', 'Escribe un concepto corto.');
    if (!fecha) primero = primero || error('f-fecha', 'Pon la fecha.');
    if (baseC === null) primero = primero || error('f-base', 'Escribe la base, por ejemplo 48 o 48,50.');
    if (archivo && archivo.size > 10 * 1024 * 1024) primero = primero || error('f-ticket', 'Pesa más de 10 MB.');
    if (primero) { primero.focus(); return; }

    var t = calcular();
    var boton = document.getElementById('f-guardar');
    boton.setAttribute('aria-busy', 'true');

    proveedorId(document.getElementById('f-proveedor').value.trim()).then(function (provId) {
      /* primero el ticket (si hay) y luego la fila; si la fila no
         entra, el ticket subido se borra para no dejar huérfanos */
      var ruta = null;
      var subir = Promise.resolve();
      if (archivo && !P.DEMO) {
        var ext = (archivo.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '');
        ruta = fecha.slice(0, 7) + '/' + concepto.slice(0, 40).replace(/[^A-Za-z0-9_-]+/g, '-') + '-' + Date.now() + '.' + ext;
        subir = SB.storage.from('gastos').upload(ruta, archivo, { contentType: archivo.type || 'application/pdf', upsert: false })
          .then(function (r) { if (r.error) throw new Error('No se pudo subir el ticket: ' + r.error.message); });
      }
      return subir.then(function () {
        var fila = {
          proveedor_id: provId, fecha: fecha, concepto: concepto,
          categoria: document.getElementById('f-categoria').value,
          base_centimos: t.base, iva_centimos: t.iva,
          metodo: document.getElementById('f-metodo').value || null,
          estado: document.getElementById('f-estado').value
        };
        if (ruta) fila.adjunto = ruta;
        if (P.DEMO) return Promise.resolve();
        var q = editando ? SB.from('gastos').update(fila).eq('id', editando.id).select('id')
                         : SB.from('gastos').insert(fila).select('id');
        return q.then(function (r) {
          if (r.error) {
            if (ruta) SB.storage.from('gastos').remove([ruta]);
            throw new Error(r.error.message);
          }
        });
      });
    }).then(function () {
      boton.removeAttribute('aria-busy');
      abridor = document.getElementById('btn-nuevo');
      modal.close();
      P.avisar('Gasto guardado' + (archivo ? ' con su ticket.' : '.') + (P.DEMO ? ' (Demostración: no se guarda de verdad.)' : ''));
      return recargar();
    }).catch(function (err) {
      boton.removeAttribute('aria-busy');
      var c = document.getElementById('f-error');
      c.textContent = 'No se ha guardado: ' + err.message;
      c.hidden = false;
    });
  });

  /* ------------------- CSV ------------------------------------------ */

  document.getElementById('btn-csv').addEventListener('click', function () {
    var mesFiltro = document.getElementById('mes').value;
    var l = gastos.filter(function (g) { return enVista(g, vista) && (!mesFiltro || g.fecha.slice(0, 7) === mesFiltro); });
    if (!l.length) { P.avisar('No hay gastos que descargar con este filtro.', true); return; }
    var cab = ['Fecha', 'Concepto', 'Proveedor', 'NIF', 'Categoría', 'Base (€)', 'IVA (€)', 'Total (€)', 'Pago', 'Estado'];
    var d = function (c) { return (c / 100).toFixed(2).replace('.', ','); };
    var lineas = [cab].concat(l.map(function (g) {
      return [g.fecha, g.concepto, g.proveedor ? g.proveedor.nombre : '', g.proveedor ? (g.proveedor.nif || '') : '',
        CATEGORIAS[g.categoria] || g.categoria, d(g.base_centimos), d(g.iva_centimos), d(g.total_centimos), g.metodo || '', ESTADOS[g.estado]];
    }));
    var csv = '﻿' + lineas.map(function (r) {
      return r.map(function (v) { v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'gastos-itaka' + (mesFiltro ? '-' + mesFiltro : '') + '.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    P.avisar(l.length + ' gastos descargados.');
  });
})();
