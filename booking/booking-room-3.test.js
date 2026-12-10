const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, 'bookings.js'), 'utf8');

function createPage() {
  const rows = [];
  const fields = { room: {}, date: {}, start: {}, end: {} };
  const filterDate = { value: '' };
  const filterRoom = { value: '' };
  const controls = { '#filter-date': filterDate, '#filter-room': filterRoom };
  const error = {};
  const status = {};
  let change;
  let submit;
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
  const elements = {
    'booking-table': { tBodies: [body] },
    'booking-empty': {},
    'booking-filters': {
      querySelector(selector) { return controls[selector]; },
      addEventListener(type, handler) {
        assert.equal(type, 'change');
        change = handler;
      },
    },
    'booking-form': {
      elements: fields,
      addEventListener(type, handler) {
        assert.equal(type, 'submit');
        submit = handler;
      },
      reset() {
        for (const field of Object.values(fields)) field.value = '';
      },
    },
    'booking-error': error,
    'booking-status': status,
  };
  vm.runInNewContext(source, {
    Date: function () { return new Date(2026, 11, 7); },
    document: { getElementById(id) { return elements[id]; } },
  });

  return {
    error,
    status,
    readRows() { return rows.map((row) => row.map((cell) => cell.textContent)); },
    setFilters(date, room) {
      filterDate.value = date;
      filterRoom.value = room;
      change();
    },
    submit(booking) {
      for (const [name, field] of Object.entries(fields)) field.value = booking[name];
      submit({ preventDefault() {} });
    },
  };
}

test('Rum 3 kan vælges som filter på bookingtavlen', () => {
  const filter = html.match(/<select id="filter-room">([\s\S]*?)<\/select>/);
  assert.ok(filter);
  assert.match(filter[1], /<option value="Rum 3">Rum 3<\/option>/);
});

test('Rum 3 kan planlægges på en senere dato og afviser overlap i samme rum', () => {
  const page = createPage();
  const booking = { room: 'Rum 3', date: '2026-12-08', start: '09:00', end: '10:00' };
  const expectedRow = ['Rum 3', '09:00', '10:00'];
  const todaysRows = page.readRows();

  page.submit({ ...booking, room: 'Birk' });
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  page.submit(booking);
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.deepEqual(page.readRows(), todaysRows);

  page.setFilters(booking.date, '');
  assert.deepEqual(page.readRows(), [['Rum 1', '09:00', '10:00'], expectedRow]);
  page.setFilters(booking.date, booking.room);
  assert.deepEqual(page.readRows(), [expectedRow]);

  page.submit({ ...booking, start: '09:30', end: '10:30' });
  assert.equal(page.error.textContent, 'Rummet er allerede booket i det valgte tidsrum.');
  assert.equal(page.status.textContent, '');
  assert.deepEqual(page.readRows(), [expectedRow]);

  page.submit({ ...booking, start: '10:00', end: '11:00' });
  assert.equal(page.error.textContent, '');
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.deepEqual(page.readRows(), [expectedRow, ['Rum 3', '10:00', '11:00']]);
});
