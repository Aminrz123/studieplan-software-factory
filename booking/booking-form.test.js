const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, 'bookings.js'), 'utf8');
const booking = { room: 'Eg', date: '2026-12-07', start: '08:00', end: '08:30' };

function createPage() {
  const rows = [];
  const fields = { room: {}, date: {}, start: {}, end: {} };
  let submit;
  const form = {
    elements: fields,
    addEventListener(type, handler) {
      assert.equal(type, 'submit');
      submit = handler;
    },
    reset() {
      for (const field of Object.values(fields)) field.value = '';
    },
  };
  const body = {
    replaceChildren() { rows.length = 0; },
    insertRow() {
      const cells = [];
      rows.push(cells);
      return {
        insertCell() {
          const cell = {};
          cells.push(cell);
          return cell;
        },
      };
    },
  };
  const error = { textContent: '' };
  const status = { textContent: '' };
  const elements = {
    'booking-table': { tBodies: [body] },
    'booking-empty': {},
    'booking-form': form,
    'booking-error': error,
    'booking-status': status,
  };
  let today = new Date(2026, 11, 7);
  vm.runInNewContext(source, {
    Date: function () { return today; },
    document: {
      getElementById(id) {
        assert.ok(html.includes(`id="${id}"`));
        return elements[id];
      },
    },
  });

  return {
    fields,
    error,
    status,
    setToday(date) { today = date; },
    readRows() { return rows.map((row) => row.map((cell) => cell.textContent)); },
    submit(values) {
      for (const [name, field] of Object.entries(fields)) field.value = values[name] ?? '';
      let prevented = false;
      submit({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
    },
  };
}

test('Formularen har tre rumvalg og påkrævede felter til dato og tider', () => {
  const form = html.match(/<form id="booking-form" novalidate>([\s\S]*?)<\/form>/)[1];
  assert.match(form, /<select id="room" name="room" required>/);
  assert.deepEqual([...form.matchAll(/<option value="([^"]*)"/g)].map((match) => match[1]), ['', 'Birk', 'Eg', 'Rum 3']);
  assert.match(form, /<option value="Birk">Rum 1<\/option>/);
  assert.match(form, /<option value="Eg">Rum 2<\/option>/);
  assert.match(form, /<option value="Rum 3">Rum 3<\/option>/);
  assert.match(form, /<input id="date" name="date" type="date" required>/);
  assert.match(form, /<input id="start" name="start" type="time" required>/);
  assert.match(form, /<input id="end" name="end" type="time" required>/);
  assert.match(form, /id="booking-error" role="alert"/);
});

test('Formularen viser en fejl for hvert manglende felt og for samme eller tidligere sluttid', () => {
  const page = createPage();
  const initialRows = page.readRows();
  for (const name of Object.keys(booking)) {
    page.submit({ ...booking, [name]: '' });
    assert.equal(page.error.textContent, 'Vælg et rum, og udfyld dato, starttid og sluttid.');
    assert.deepEqual(page.readRows(), initialRows);
  }
  for (const end of ['08:00', '07:59']) {
    page.submit({ ...booking, end });
    assert.equal(page.error.textContent, 'Sluttiden skal være efter starttiden.');
    assert.equal(page.fields.end.value, end);
    assert.equal(page.status.textContent, '');
    assert.deepEqual(page.readRows(), initialRows);
  }

  page.submit(booking);
  assert.equal(page.error.textContent, '');
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.ok(Object.values(page.fields).every((field) => field.value === ''));
  assert.deepEqual(page.readRows(), [['Rum 2', '08:00', '08:30'], ...initialRows]);
});

test('En booking til en anden dato gemmes og vises først i oversigten på den dato', () => {
  const page = createPage();
  const initialRows = page.readRows();
  page.submit({ ...booking, date: '2026-12-08' });
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.deepEqual(page.readRows(), initialRows);

  page.setToday(new Date(2026, 11, 8));
  page.submit({ room: 'Birk', date: '2026-12-08', start: '08:15', end: '08:45' });
  assert.deepEqual(page.readRows(), [['Rum 2', '08:00', '08:30'], ['Rum 1', '08:15', '08:45']]);
});
