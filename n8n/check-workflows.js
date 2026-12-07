const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const { nodes, connections } = require('./02-start.json');
const execute = new AsyncFunction('require', '$env', '$input', nodes.find(node => node.name === 'Vælg en godkendt opgave').parameters.jsCode);

function exercise(mode, actor, initial = 'Approved') {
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
      req.end = () => {
        assert.ok(Object.hasOwn(responses, key), key);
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
  return execute(() => transport, { FACTORY_OWNER: 'owner', FACTORY_MODE: mode, FACTORY_RUNNER: 'http://local' }, { all: () => [{ json: issue }] });
}

test('Basic A sætter Building på hovedstien og har en tom manuel udgang', async () => {
  const [selected] = await exercise('manual', 'owner');
  assert.equal(selected.json.issue, 2);
  assert.equal(connections['Vælg en godkendt opgave'].main[0][0].node, 'Sæt Building');
  assert.equal(connections['Starter runneren automatisk?'].main[0][0].node, 'Start runneren');
  assert.equal(connections['Starter runneren automatisk?'].main[1], undefined);
});

test('Basic B får job-id og specifikation fra den godkendte opgave', async () => {
  const [selected] = await exercise('auto', 'owner');
  assert.equal(selected.json.job, '2-8');
  assert.match(selected.json.spec, /Specifikation/);
});

test('En tredjeparts godkendelse eller en aktiv kørsel vælger ingen opgave', async () => {
  assert.deepEqual(await exercise('auto', 'visitor'), []);
  assert.deepEqual(await exercise('auto', 'owner', 'Building'), []);
});
