// Motor de la demo: reglas fijas y datos inventados. No llama a ningún servicio.
(function (raiz) {
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const FERIADOS = ['1/1', '1/5', '25/5', '9/7', '8/12', '25/12'];
  const COBERTURAS = { osde: 'OSDE', 'swiss medical': 'Swiss Medical', galeno: 'Galeno', medife: 'Medifé' };
  const MOTIVOS = [
    [/urgenc|dolor|duele/, 'Urgencia'],
    [/limpieza/, 'Limpieza'],
    [/ortodonc|bracket|alineador|invisible/, 'Evaluación de ortodoncia'],
    [/implante/, 'Evaluación de implante'],
    [/consulta|control|general/, 'Consulta general'],
  ];

  const normalizar = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  function crearAgenda(hoy) {
    const agenda = [];
    const horas = ['10:00', '11:30', '16:00', '17:30'];
    const ocupados = { '0-0': 'Marta G. · Limpieza', '0-2': 'Julián P. · Ortodoncia', '1-1': 'Sofía R. · Control', '2-3': 'Diego M. · Implante' };
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    for (let n = 0; n < 3; n++) {
      do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6 || FERIADOS.includes(`${d.getDate()}/${d.getMonth() + 1}`));
      const dia = `${DIAS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
      horas.forEach((hora, h) => agenda.push({ id: `${n}-${h}`, dia, hora, paciente: ocupados[`${n}-${h}`] || null, propio: false }));
    }
    return agenda;
  }

  function crearMotor(hoy = new Date()) {
    const e = { agenda: crearAgenda(hoy), paso: null, motivo: null, elegido: null, turno: null, pausado: false, avisos: [], respondidas: 0 };

    const nombreTurno = (t) => `${t.dia} a las ${t.hora}`;
    const avisar = (tipo, texto) => e.avisos.unshift({ tipo, texto });
    const msg = (texto, opciones = []) => ({ texto, opciones });

    // Uno o dos horarios por día, para no mandar una lista larga por WhatsApp.
    function libres(soloPrimero) {
      const todos = e.agenda.filter((t) => !t.paciente);
      return soloPrimero ? todos.slice(0, 2) : todos.filter((t) => ['0', '1', '3'].includes(t.id.split('-')[1])).slice(0, 5);
    }
    function ofrecer(intro, soloPrimero) {
      e.paso = 'horario';
      return msg(intro, libres(soloPrimero).map(nombreTurno));
    }
    function derivar(tipo, texto, respuesta) {
      e.pausado = true;
      e.paso = null;
      avisar(tipo, texto);
      return msg(respuesta);
    }
    function pedirTurno(t) {
      const m = MOTIVOS.find(([r]) => r.test(t));
      if (!m) {
        e.paso = 'motivo';
        return msg('¡Dale! ¿Para qué es el turno?', ['Limpieza', 'Consulta general', 'Ortodoncia', 'Implante']);
      }
      e.motivo = m[1];
      return ofrecer(`Perfecto, ${m[1].toLowerCase()}. Estos son los próximos horarios libres:`, m[1] === 'Urgencia');
    }
    function buscarHorario(t) {
      const libresAhora = e.agenda.filter((x) => !x.paciente);
      const exacto = libresAhora.find((x) => t === normalizar(nombreTurno(x)));
      if (exacto) return exacto;
      const hora = t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\b(?!\/)/g);
      const dia = DIAS.map(normalizar).find((d) => t.includes(d));
      const candidatos = libresAhora.filter((x) => (!dia || normalizar(x.dia).startsWith(dia)) &&
        (!hora || hora.some((h) => x.hora === (/[:.]/.test(h) ? h.replace('.', ':') : `${h}:00`))));
      return (dia || hora) && candidatos.length === 1 ? candidatos[0] : null;
    }
    function reservar(nombre) {
      const nuevo = e.elegido;
      if (e.turno) Object.assign(e.turno, { paciente: null, propio: false });
      nuevo.paciente = `${nombre} · ${e.motivo}`;
      nuevo.propio = true;
      const cambio = Boolean(e.turno);
      e.turno = nuevo;
      e.nombre = nombre;
      e.paso = null;
      avisar('turno', `${cambio ? 'Turno cambiado' : 'Turno nuevo'}: ${nombre}, ${nombreTurno(nuevo)}`);
      return msg(`¡Listo, ${nombre}! ${cambio ? 'Cambié tu turno' : 'Te anoté'}: ${e.motivo.toLowerCase()}, ${nombreTurno(nuevo)}.\nUn día antes te mando un recordatorio. Si no podés venir, lo cambiás por acá.`);
    }
    function cancelar() {
      if (!e.turno) return msg('No encuentro un turno a tu nombre. ¿Querés sacar uno?', ['Quiero un turno']);
      const t = e.turno;
      Object.assign(t, { paciente: null, propio: false });
      e.turno = null;
      e.paso = null;
      avisar('turno', `Turno cancelado: ${e.nombre}, ${nombreTurno(t)}. El horario quedó libre`);
      return msg('Listo, cancelé el turno y el horario quedó libre. Cuando quieras otro, escribime.', ['Quiero un turno']);
    }

    function contestar(original) {
      const t = normalizar(original);

      // 1. Lo clínico va siempre primero, aunque haya un turno a medio sacar.
      if (/sangr|hincha|inflama|fiebre|\bpus\b|infec|golpe|pastilla|antibiotic|ibuprofeno|medicamento|que tomo|puedo tomar/.test(t)) {
        return derivar('urgente', `Consulta clínica: “${original}”`,
          'Eso lo tiene que ver un profesional, así que no te doy indicaciones por acá. Ya le avisé a la recepción con prioridad y te escriben por este chat.\nSi sentís que es grave, andá a una guardia.');
      }
      if (/persona|humano|recepcion|secretaria|hablar con alguien|queja|reclamo/.test(t)) {
        return derivar('persona', `Pide hablar con una persona: “${original}”`, 'Claro, le paso tu mensaje a la recepción y te contestan por acá.');
      }
      if (/cancel|anular/.test(t)) return cancelar();
      if (/cambiar|reprogram|mover|no puedo (ir|venir)/.test(t)) {
        if (!e.turno) return msg('No encuentro un turno a tu nombre. ¿Querés sacar uno?', ['Quiero un turno']);
        return ofrecer(`Tenés turno el ${nombreTurno(e.turno)}. ¿A cuál lo paso?`);
      }
      if (/duele|dolor|urgenc/.test(t)) {
        e.motivo = 'Urgencia';
        avisar('urgente', 'Paciente con dolor: se le ofrecieron los primeros horarios libres');
        return ofrecer('Uh, qué feo. Lo tomo como urgencia y ya le avisé a la recepción. Lo primero que hay libre:', true);
      }

      // 2. Pasos del turno.
      if (e.paso === 'horario') {
        const h = buscarHorario(t);
        if (h) {
          e.elegido = h;
          if (e.turno) return reservar(e.nombre);
          e.paso = 'nombre';
          return msg(`Bien, ${nombreTurno(h)}. ¿A nombre de quién lo pongo?`);
        }
      }

      // 3. Preguntas frecuentes. Si hay un turno a medio sacar, responde y lo retoma.
      const faq = preguntaFrecuente(t);
      if (faq) {
        if (e.paso === 'horario') faq.opciones = libres(e.motivo === 'Urgencia').map(nombreTurno);
        if (e.paso === 'nombre') faq.texto += '\n\n¿Y a nombre de quién pongo el turno?';
        return faq;
      }
      if (e.paso === 'nombre') {
        const limpio = original.replace(/^\s*(soy|me llamo|a nombre de|mi nombre es)\s+/i, '').trim();
        if (/^[\p{L}' .-]{2,40}$/u.test(limpio)) return reservar(limpio);
        return msg('Pasame solo el nombre y apellido, así lo anoto.');
      }
      if (e.paso === 'motivo' || /turno|cita|reserv|agendar/.test(t)) return pedirTurno(t);
      if (e.paso === 'horario') return ofrecer('Ese horario no lo tengo libre. Te quedan estos:', e.motivo === 'Urgencia');
      if (/^confirmo/.test(t) && e.turno) {
        avisar('turno', `Asistencia confirmada: ${e.nombre}, ${nombreTurno(e.turno)}`);
        return msg('¡Gracias! Quedó confirmado. Te esperamos.');
      }
      if (/^(hola|buenas|buen dia)/.test(t)) return msg('¡Hola! Soy el asistente de Sonrisa Norte. ¿En qué te ayudo?', ['Quiero un turno', '¿Cuánto sale una limpieza?']);
      if (/gracias|genial|perfecto|^ok/.test(t)) return msg('¡De nada! Cualquier cosa, escribime.');

      return derivar('persona', `No supo responder: “${original}”`, 'Esa no la sé y prefiero no inventarte. Le paso la consulta a la recepción y te contestan por acá.');
    }

    function preguntaFrecuente(t) {
      const turno = ['Quiero un turno'];
      if (/obra social|prepaga|cobertura|osde|swiss|galeno|medife|pami|ioma/.test(t)) {
        const c = Object.keys(COBERTURAS).find((k) => t.includes(k.split(' ')[0]));
        if (c) return msg(`Sí, atendemos por ${COBERTURAS[c]}. Traé la credencial el día del turno.`, turno);
        if (/pami|ioma/.test(t)) return msg('Con esa no trabajamos. Podés atenderte de forma particular y te damos la factura para pedir el reintegro.', turno);
        return msg('Trabajamos con OSDE, Swiss Medical, Galeno y Medifé. ¿Cuál tenés?', Object.values(COBERTURAS));
      }
      if (/cuota|tarjeta|transferencia|efectivo|medios? de pago|mercado ?pago/.test(t)) return msg('Podés pagar en efectivo, transferencia, tarjeta o Mercado Pago. Los tratamientos largos se pagan en 3 o 6 cuotas.', turno);
      if (/donde|direccion|ubicacion|estaciona|como llego/.test(t)) return msg('Estamos en Belgrano, CABA (dirección de ejemplo: Av. Siempreviva 742). Hay un garage a 50 metros.', turno);
      if (/chico|hijo|hija|nene|nena|nino|bebe/.test(t)) return msg('Sí, atendemos chicos desde los 3 años, los martes y jueves con la odontopediatra.', turno);
      if (/horario de atencion|a que hora (abren|cierran)|que dias|atienden los|sabado|domingo/.test(t)) return msg('Atendemos de lunes a viernes de 9 a 19. Yo te respondo por acá a cualquier hora.', turno);
      if (/implante/.test(t) && !/turno/.test(t) && e.paso !== 'motivo') return msg('El precio de un implante depende de cada caso, así que no te tiro un número al aire. La evaluación sale $30.000 y te llevás el presupuesto por escrito.', ['Turno para evaluación de implante']);
      if (/ortodonc|bracket|alineador|invisible/.test(t) && !/turno/.test(t) && e.paso !== 'motivo') return msg('Sí, hacemos brackets y alineadores invisibles. El precio sale de la evaluación, que cuesta $30.000 y se descuenta si empezás el tratamiento.', ['Turno para evaluación de ortodoncia']);
      if (/limpieza/.test(t) && !/turno/.test(t) && e.paso !== 'motivo') return msg('La limpieza sale $45.000. Incluye control completo y dura unos 40 minutos.', ['Turno para limpieza']);
      if (/cuanto|precio|sale|cuesta|valor/.test(t)) return msg('La consulta general sale $30.000 y la limpieza, $45.000. ¿Qué necesitás hacerte?', ['¿Cuánto sale un implante?', 'Quiero un turno']);
      return null;
    }

    return {
      estado: e,
      responder(texto) {
        if (e.pausado) return null; // La charla la tiene una persona: el asistente no se mete.
        const r = contestar(texto);
        if (!e.pausado) e.respondidas++;
        return r;
      },
      retomar() { e.pausado = false; return msg('Sigo yo por acá. ¿Te ayudo con algo más?', ['Quiero un turno']); },
      recordatorio() {
        if (!e.turno || e.pausado) return null;
        return msg(`¡Hola, ${e.nombre}! Te recuerdo tu turno del ${nombreTurno(e.turno)} en Sonrisa Norte. ¿Venís?`, ['Confirmo', 'Quiero cambiar el turno', 'Cancelar el turno']);
      },
    };
  }

  if (typeof module !== 'undefined') module.exports = { crearMotor };
  else raiz.crearMotor = crearMotor;
})(this);
