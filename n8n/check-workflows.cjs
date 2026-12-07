const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const { nodes } = require('./02-start.json');
const execute = new AsyncFunction('require', '$env', nodes.find(node => node.type.endsWith('.code')).parameters.jsCode);

function exercise(mode, actor, initial = 'Approved') {
  const calls = [];
  const issue = { number: 2, title: 'Book et rum', body: 'En formular', user: { login: 'owner' }, labels: [{ name: initial }] };
  const git = '/github/issues';
  const responses = {
    ['GET ' + git]: [issue],
    ['GET ' + git + '/2/comments']: [{ user: { login: 'owner' }, body: '<!-- factory:refine:0 --> Specifikation', created_at: '2026-12-01T10:00:00Z' }],
    ['GET ' + git + '/2/events']: [{ event: 'labeled', actor: { login: actor }, label: { name: 'Approved' }, created_at: '2026-12-01T10:01:00Z', id: 8 }],
    ['GET ' + git + '/2']: issue,
    ['PUT ' + git + '/2/labels']: [],
    'POST /run': { status: 'started' }
  };
  const transport = {
    request(url, options, handle) {
      const key = options.method + ' ' + new URL(url).pathname;
      const req = new EventEmitter();
      req.setTimeout = () => req;
      req.end = raw => {
        assert.ok(Object.hasOwn(responses, key), key);
        calls.push([key, raw && JSON.parse(raw)]);
        const res = new EventEmitter();
        res.statusCode = 200;
        res.setEncoding = () => res;
        handle(res);
        res.emit('data', JSON.stringify(responses[key]));
        res.emit('end');
      };
      return req;
    }
  };
  return execute(() => transport, { FACTORY_OWNER: 'owner', FACTORY_MODE: mode, FACTORY_RUNNER: 'http://local' }).then(() => calls);
}

test('Basic A sætter Building; mennesket starter agenten', async () => {
  const calls = await exercise('manual', 'owner');
  assert.deepEqual(calls.at(-1), ['PUT /github/issues/2/labels', { labels: ['Building'] }]);
});

test('Basic B sender kun ejerens godkendte issue til runneren', async () => {
  const calls = await exercise('auto', 'owner');
  assert.equal(calls.at(-1)[0], 'POST /run');
  assert.equal(calls.at(-1)[1].job, '2-8');
});

test('En tredjeparts godkendelse eller en aktiv kørsel starter ikke agenten', async () => {
  assert.ok(!(await exercise('auto', 'visitor')).some(([key]) => key.startsWith('POST')));
  assert.ok(!(await exercise('auto', 'owner', 'Building')).some(([key]) => key.startsWith('POST')));
});
