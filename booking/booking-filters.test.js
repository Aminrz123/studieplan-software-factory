const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, 'bookings.js'), 'utf8');
const today = new Date(2026, 11, 7, 0, 5);
const todaysRows = [
  ['Rum 1', '09:00', '10:00'],
  ['Rum 2', '10:30', '12:00'],
  ['Rum 1', '13:00', '14:30'],
];

function createPage(storage = new Map()) {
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
  const table = { tBodies: [body], hidden: true };
  const empty = { hidden: true };
  const controls = {
    '#filter-date': { value: '' },
    '#filter-room': { value: '' },
  };
  const fields = { room: {}, date: {}, start: {}, end: {} };
  let change;
  let submit;
  const elements = {
    'booking-table': table,
    'booking-count': {},
    'booking-empty': empty,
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
    'booking-error': {},
    'booking-status': {},
  };
  vm.runInNewContext(source, {
    Date: function () { return today; },
    document: { getElementById(id) { return elements[id]; } },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });

  return {
    table,
    empty,
    count: elements['booking-count'],
    status: elements['booking-status'],
    readRows() { return rows.map((row) => row.map((cell) => cell.textContent)); },
    setFilter(name, value) {
      const control = controls[`#filter-${name}`];
      control.value = value;
      change({ target: control });
    },
    submit(booking) {
      for (const [name, field] of Object.entries(fields)) field.value = booking[name];
      submit({ preventDefault() {} });
    },
  };
}

test('Tavlen starter med dagens bookinger fra alle rum og kan vende tilbage til standardvisningen', () => {
  const page = createPage();
  assert.deepEqual(page.readRows(), todaysRows);

  page.setFilter('room', 'Birk');
  assert.deepEqual(page.readRows(), [todaysRows[0], todaysRows[2]]);

  page.setFilter('date', '2026-12-08');
  assert.deepEqual(page.readRows(), []);
  assert.equal(page.table.hidden, true);
  assert.equal(page.empty.hidden, false);

  page.setFilter('date', '');
  assert.deepEqual(page.readRows(), [todaysRows[0], todaysRows[2]]);
  assert.equal(page.table.hidden, false);
  assert.equal(page.empty.hidden, true);

  page.setFilter('room', '');
  assert.deepEqual(page.readRows(), todaysRows);
});

test('Gemte bookinger overlever genindlæsning, også ved en tom gemt oversigt', () => {
  const storage = new Map();
  const page = createPage(storage);
  page.submit({ room: 'Eg', date: '2026-12-07', start: '15:00', end: '16:00' });
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.equal(createPage(storage).count.textContent, 'Antal bookinger: 4');

  storage.set('group-room-bookings', '[]');
  assert.deepEqual(createPage(storage).readRows(), []);
});

test('Tavlen virker med beskadigede data og med spærret browserlager', () => {
  const damaged = new Map([['group-room-bookings', '{']]);
  assert.deepEqual(createPage(damaged).readRows(), []);

  const blocked = {
    get() { throw new Error('Lager er spærret'); },
    set() { throw new Error('Lager er spærret'); },
  };
  const page = createPage(blocked);
  page.submit({ room: 'Eg', date: '2026-12-07', start: '15:00', end: '16:00' });
  assert.deepEqual(page.readRows(), [['Rum 2', '15:00', '16:00']]);
  assert.match(page.status.textContent, /kunne ikke gemme/);
});

test('Antallet følger det valgte rum, datoen og nye bookinger', () => {
  const page = createPage();
  assert.equal(page.count.textContent, 'Antal bookinger: 3');
  page.setFilter('room', 'Birk');
  assert.equal(page.count.textContent, 'Antal bookinger: 2');
  page.setFilter('room', 'Eg');
  assert.equal(page.count.textContent, 'Antal bookinger: 1');
  page.setFilter('date', '2026-12-08');
  assert.equal(page.count.textContent, 'Antal bookinger: 0');
  page.submit({ room: 'Eg', date: '2026-12-08', start: '13:00', end: '14:00' });
  assert.equal(page.count.textContent, 'Antal bookinger: 1');
});

test('Dato og rum kan kombineres, og nye bookinger vises efter starttid under aktive filtre', () => {
  const page = createPage();
  const date = '2026-12-08';
  page.setFilter('date', date);
  page.setFilter('room', 'Eg');
  page.submit({ room: 'Eg', date, start: '13:00', end: '14:00' });
  page.submit({ room: 'Birk', date, start: '11:00', end: '12:00' });
  page.submit({ room: 'Eg', date, start: '09:00', end: '10:00' });

  assert.deepEqual(page.readRows(), [['Rum 2', '09:00', '10:00'], ['Rum 2', '13:00', '14:00']]);
  assert.equal(page.empty.hidden, true);

  page.setFilter('room', '');
  assert.deepEqual(page.readRows(), [
    ['Rum 2', '09:00', '10:00'],
    ['Rum 1', '11:00', '12:00'],
    ['Rum 2', '13:00', '14:00'],
  ]);
});

test('Filterfelterne og tomtilstanden ligger på bookingtavlen', () => {
  const schedule = html.match(/<section aria-labelledby="schedule-title">([\s\S]*?)<\/section>/);
  assert.ok(schedule);
  assert.match(schedule[1], /id="booking-filters"/);
  assert.match(schedule[1], /id="booking-count" role="status"/);
  assert.match(schedule[1], /<input id="filter-date" type="date">/);
  assert.match(schedule[1], /<select id="filter-room">\s*<option value="">Alle rum<\/option>/);
  assert.match(schedule[1], /id="booking-empty" hidden>Der er ingen bookinger/);
  assert.doesNotMatch(html.replace(schedule[0], ''), /id="(?:booking-filters|filter-date|filter-room)"/);
});

test('Scriptet aktiverer ikke filtre på en side uden bookingtavle', () => {
  vm.runInNewContext(source, {
    document: {
      getElementById(id) {
        assert.ok(['booking-table', 'booking-empty', 'booking-form'].includes(id));
        return null;
      },
    },
  });
});
