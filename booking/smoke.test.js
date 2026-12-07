const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Startsiden er på dansk og har en navngivet bookingoversigt', () => {
  const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.match(page, /<html lang="da">/);
  assert.match(page, /<h1>Grupperum<\/h1>/);
  assert.match(page, /id="schedule-title"/);
});
