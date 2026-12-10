const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const { nodes, connections } = require('./02-start.json');
const selectionNodes = ['Find Approved når fabrikken er ledig', 'Tjek ejerens godkendelse', 'Tjek afhængigheder og vælg opgave'];

async function exercise(mode, actor, initial = 'Approved') {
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
  const env = { FACTORY_OWNER: 'owner', FACTORY_MODE: mode, FACTORY_RUNNER: 'http://local' };
  let items = [{ json: issue }];
  for (const name of selectionNodes) {
    const execute = new AsyncFunction('require', '$env', '$input', nodes.find(node => node.name === name).parameters.jsCode);
    items = await execute(() => transport, env, { all: () => items });
  }
  return items;
}

test('Basic A sætter Building på hovedstien og har en tom manuel udgang', async () => {
  const [selected] = await exercise('manual', 'owner');
  assert.equal(selected.json.issue, 2);
  assert.equal(connections['Tjek afhængigheder og vælg opgave'].main[0][0].node, 'Sæt Building');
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

test('Review matches the correct PR and selects the expected status', () => {
  const flow = require('./03-track.json');
  const match = new Function('$', '$env', flow.nodes.find(n => n.name === 'Match opgave med PR').parameters.jsCode);
  const issue = (number, state, label, login = 'owner') => ({ number, state, user: { login }, labels: [{ name: label }] });
  const pr = (number, state, merged_at, repo = 'owner/repo') => ({ state, merged_at, base: { ref: 'main' }, head: { ref: 'issue-' + number, repo: { full_name: repo } } });
  const issues = [issue(1, 'open', 'Building'), issue(2, 'open', 'Your QA'), issue(3, 'open', 'Your QA'),
    issue(4, 'closed', 'Stuck'), issue(5, 'open', 'Building'), issue(6, 'open', 'Building', 'visitor')];
  const pulls = [pr(1, 'open'), pr(2, 'closed', 'date'), pr(3, 'closed'), pr(5, 'open', null, 'other/repo'), pr(6, 'open')];
  const run = mode => match(name => ({ all: () => [{ json: name === 'Hent GitHub-issues' ? issues : pulls }] }),
    { FACTORY_OWNER: 'owner', FACTORY_REPO: 'owner/repo', FACTORY_MODE: mode }).map(row => row.json);
  const done = [
    { number: 2, from: 'Your QA', to: 'Done', closeIssue: false },
    { number: 3, from: 'Your QA', to: 'Done', closeIssue: true },
    { number: 4, from: 'Stuck', to: 'Done', closeIssue: false }
  ];
  assert.deepEqual(run('manual'), [{ number: 1, from: 'Building', to: 'Your QA', closeIssue: false }, ...done]);
  assert.deepEqual(run('auto'), done);
  assert.deepEqual(flow.connections['Skal opgaven til Your QA?'].main.map(branch => branch[0].node), ['Sæt Your QA', 'Sæt Done']);
});

test('Forfinelse tager kun Ideas og opgaver i et igangværende forløb', () => {
  const flow = require('./01-refine.json');
  const filter = flow.nodes.find(node => node.type === 'n8n-nodes-base.filter');
  const expression = filter.parameters.conditions.conditions[0].leftValue;
  const accepts = new Function('$json', 'return (' + expression.slice(4, -3) + ')');
  assert.equal(accepts({ labels: [{ name: 'Ideas' }] }), true);
  assert.equal(accepts({ labels: [{ name: 'Waiting for you' }] }), true);
  assert.equal(accepts({ labels: [] }), false);
  assert.equal(accepts({ labels: [{ name: 'Stuck' }] }), false);
  assert.equal(accepts({ pull_request: {}, labels: [{ name: 'Ideas' }] }), false);
});
