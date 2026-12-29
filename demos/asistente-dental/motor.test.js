// Correr con: node --test demos/asistente-dental/
const test = require('node:test');
const assert = require('node:assert/strict');
const { crearMotor } = require('./motor.js');
const nuevo = () => crearMotor(new Date(2027, 0, 8)); // viernes
const charla = (m, ...ts) => ts.map((t) => m.responder(t)).at(-1);

test('la agenda saltea el fin de semana', () => {
  assert.equal(nuevo().estado.agenda[0].dia, 'lunes 11/1');
});
test('la agenda saltea los feriados fijos', () => {
  const dias = crearMotor(new Date(2026, 11, 30)).estado.agenda.map((t) => t.dia);
  assert.deepEqual([...new Set(dias)], ['jueves 31/12', 'lunes 4/1', 'martes 5/1']);
});
test('reserva un turno completo y no duplica horarios', () => {
  const m = nuevo();
  const r = charla(m, 'Quiero un turno', 'Limpieza');
  const r2 = charla(m, r.opciones[0], 'Soy Ana Pérez');
  assert.match(r2.texto, /Listo, Ana Pérez/);
  assert.equal(m.estado.agenda.filter((t) => t.propio).length, 1);
  assert.ok(!charla(m, 'Turno para limpieza').opciones.includes(r.opciones[0]));
});
test('cambiar libera el horario anterior', () => {
  const m = nuevo();
  charla(m, 'Turno para limpieza', 'lunes 11:30', 'Ana');
  const viejo = m.estado.turno;
  const r = m.responder('Quiero cambiar mi turno');
  charla(m, r.opciones[0]);
  assert.equal(viejo.paciente, null);
  assert.equal(m.estado.agenda.filter((t) => t.propio).length, 1);
});
test('cancelar libera el horario', () => {
  const m = nuevo();
  charla(m, 'Turno para limpieza', 'lunes 11:30', 'Ana', 'Cancelar el turno');
  assert.equal(m.estado.turno, null);
  assert.equal(m.estado.agenda.filter((t) => t.propio).length, 0);
});
test('sin turno previo no inventa uno para cambiar', () => {
  assert.match(nuevo().responder('Quiero cambiar mi turno').texto, /No encuentro un turno/);
});
test('lo clínico se deriva, incluso a mitad de una reserva', () => {
  for (const t of ['Me sacaron una muela ayer y sigo sangrando', '¿Puedo tomar ibuprofeno?', 'tengo la cara hinchada']) {
    const m = nuevo();
    charla(m, 'Turno para limpieza', t);
    assert.equal(m.estado.pausado, true, t);
    assert.equal(m.estado.avisos[0].tipo, 'urgente');
    assert.equal(m.responder('hola'), null);
  }
});
test('el dolor ofrece los primeros horarios y avisa', () => {
  const m = nuevo();
  const r = m.responder('Me duele mucho una muela, ¿me ven hoy?');
  assert.equal(r.opciones[0], 'lunes 11/1 a las 11:30');
  assert.equal(m.estado.avisos[0].tipo, 'urgente');
});
test('lo que no sabe lo pasa a una persona y después retoma', () => {
  const m = nuevo();
  assert.match(m.responder('¿Hacen carillas de porcelana?').texto, /prefiero no inventarte/);
  m.retomar();
  assert.match(m.responder('¿Atienden por OSDE?').texto, /OSDE/);
});
test('responde una pregunta a mitad del turno y lo retoma', () => {
  const m = nuevo();
  const r = charla(m, 'Turno para limpieza', '¿Tienen cuotas?');
  assert.match(r.texto, /cuotas/);
  assert.ok(r.opciones.length > 1);
  assert.match(charla(m, 'lunes 11:30', 'Ana').texto, /Listo, Ana/);
});
test('un horario ocupado no se puede reservar', () => {
  const m = nuevo();
  const r = charla(m, 'Turno para limpieza', 'lunes 10:00');
  assert.match(r.texto, /no lo tengo libre/);
});
test('preguntas frecuentes', () => {
  for (const [t, re] of [['¿Cuánto sale una limpieza?', /45\.000/], ['¿Cuánto sale un implante?', /depende/], ['¿Atienden chicos?', /3 años/], ['¿Dónde quedan?', /Belgrano/], ['¿Hacen ortodoncia invisible?', /alineadores/], ['¿Trabajan con PAMI?', /no trabajamos/]]) {
    assert.match(nuevo().responder(t).texto, re, t);
  }
});
