const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSampleBookings, bookingsForDate, renderBookings } = require('./bookings.js');

const today = new Date(2026, 11, 7, 0, 5);

function createSchedule() {
  const rows = [];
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
  return { rows, table: { tBodies: [body], hidden: true }, empty: { hidden: true } };
}

test('Prøvebookinger bruger den lokale dato og sorteres uden at ændre kilden', () => {
  const samples = createSampleBookings(today);
  const original = samples.slice();
  const otherBooking = { date: '2026-12-06', room: 'Eg', start: '08:00', end: '09:00' };
  const bookings = [...samples, otherBooking];

  assert.deepEqual(bookingsForDate(bookings, today), [
    { date: '2026-12-07', room: 'Birk', start: '09:00', end: '10:00' },
    { date: '2026-12-07', room: 'Eg', start: '10:30', end: '12:00' },
    { date: '2026-12-07', room: 'Birk', start: '13:00', end: '14:30' },
  ]);
  assert.deepEqual(bookings, [...original, otherBooking]);
  assert.deepEqual(bookingsForDate(bookings, new Date(2026, 11, 8)), []);
});

test('Siden indlæser scriptet og viser rum, start og slut i tre rækker', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.match(html, /<script src="bookings\.js" defer><\/script>/);
  assert.match(html, /<th scope="col">Rum<\/th>\s*<th scope="col">Start<\/th>\s*<th scope="col">Slut<\/th>/);

  const { rows, table, empty } = createSchedule();
  const elements = { 'booking-table': table, 'booking-empty': empty };
  const source = fs.readFileSync(path.join(__dirname, 'bookings.js'), 'utf8');
  vm.runInNewContext(source, {
    document: {
      getElementById(id) {
        assert.ok(html.includes(`id="${id}"`));
        return elements[id];
      },
    },
  });

  assert.deepEqual(rows.map((row) => row.map((cell) => cell.textContent)), [
    ['Rum 1', '09:00', '10:00'],
    ['Rum 2', '10:30', '12:00'],
    ['Rum 1', '13:00', '14:30'],
  ]);
  assert.equal(table.hidden, false);
  assert.equal(empty.hidden, true);
});

test('En dato uden bookinger viser beskeden og fjerner tidligere rækker', () => {
  const { rows, table, empty } = createSchedule();
  const bookings = createSampleBookings(today);
  renderBookings(table, empty, bookingsForDate(bookings, today));
  renderBookings(table, empty, bookingsForDate(bookings, new Date(2026, 11, 8)));

  assert.deepEqual(rows, []);
  assert.equal(table.hidden, true);
  assert.equal(empty.hidden, false);
});
