const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'bookings.js'), 'utf8');
const sample = { room: 'Birk', date: '2026-12-07', start: '09:00', end: '10:00' };
const conflictMessage = 'Rummet er allerede booket i det valgte tidsrum.';

function createPage() {
  const rows = [];
  const fields = { room: {}, date: {}, start: {}, end: {} };
  let handleSubmit;
  let today = new Date(2026, 11, 7);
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
    'booking-error': error,
    'booking-status': status,
    'booking-form': {
      elements: fields,
      addEventListener(type, handler) {
        assert.equal(type, 'submit');
        handleSubmit = handler;
      },
      reset() {
        for (const field of Object.values(fields)) field.value = '';
      },
    },
  };
  vm.runInNewContext(source, {
    localStorage: { getItem: () => null, setItem() {} },
    Date: function () { return today; },
    document: { getElementById(id) { return elements[id]; } },
  });

  return {
    error,
    status,
    setToday(date) { today = date; },
    readInputs() {
      return Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.value]));
    },
    readRows() {
      return rows.map((row) => row.map((cell) => cell.textContent));
    },
    submit(booking) {
      for (const [name, field] of Object.entries(fields)) field.value = booking[name];
      handleSubmit({ preventDefault() {} });
    },
  };
}

test('Samme rum og dato giver fejl ved overlap og bevarer alle felter', () => {
  const page = createPage();
  const initialRows = page.readRows();

  for (const [start, end] of [
    ['09:00', '10:00'],
    ['08:45', '09:15'],
    ['09:45', '10:15'],
    ['09:15', '09:45'],
    ['08:45', '10:15'],
  ]) {
    const candidate = { ...sample, start, end };
    page.submit(candidate);
    assert.equal(page.error.textContent, conflictMessage);
    assert.equal(page.status.textContent, '');
    assert.deepEqual(page.readInputs(), candidate);
    assert.deepEqual(page.readRows(), initialRows);
  }
});

test('Bookinger må mødes på samme minut, og en rettelse fjerner konfliktbeskeden', () => {
  const page = createPage();
  page.submit(sample);
  assert.equal(page.error.textContent, conflictMessage);

  for (const [start, end] of [['08:00', '09:00'], ['10:00', '11:00']]) {
    page.submit({ ...sample, start, end });
    assert.equal(page.error.textContent, '');
    assert.equal(page.status.textContent, 'Bookingen er gemt.');
    assert.ok(page.readRows().some((row) => row[0] === 'Rum 1' && row[1] === start && row[2] === end));
  }
});

test('Samme tid kan bookes i et andet rum', () => {
  const page = createPage();
  page.submit({ ...sample, room: 'Eg' });

  assert.equal(page.error.textContent, '');
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.deepEqual(page.readRows().filter((row) => row[1] === sample.start), [
    ['Rum 1', '09:00', '10:00'],
    ['Rum 2', '09:00', '10:00'],
  ]);
});

test('Samme rum og tid kan bookes på en anden dato og giver konflikt ved gentagelse', () => {
  const page = createPage();
  const candidate = { ...sample, date: '2026-12-08' };
  const initialRows = page.readRows();
  page.submit(candidate);
  assert.equal(page.error.textContent, '');
  assert.equal(page.status.textContent, 'Bookingen er gemt.');
  assert.deepEqual(page.readRows(), initialRows);

  page.submit(candidate);
  assert.equal(page.error.textContent, conflictMessage);
  assert.equal(page.status.textContent, '');
  assert.deepEqual(page.readInputs(), candidate);

  page.setToday(new Date(2026, 11, 8));
  page.submit({ ...candidate, start: '10:00', end: '11:00' });
  assert.deepEqual(page.readRows(), [['Rum 1', '09:00', '10:00'], ['Rum 1', '10:00', '11:00']]);
});
