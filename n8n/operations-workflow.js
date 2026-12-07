module.exports = function addOperationNodes(flow, slug, read) {
  const expr = text => '={{ ' + text + ' }}';
  const selected = name => '$(' + JSON.stringify(name) + ').first().json';
  const all = name => '$(' + JSON.stringify(name) + ').all().flatMap(item => Array.isArray(item.json) ? item.json : [item.json])';
  const runner = '$env.FACTORY_RUNNER';
  const github = runner + ' + "/github"';
  const shared = read('src/shared.js');
  const body = read('src/' + slug + '.js');

  function add(name, x, y, type, typeVersion, parameters, options = {}) {
    flow.nodes.push({ id: slug + '-' + flow.nodes.length, name, position: [x, y], type: 'n8n-nodes-base.' + type, typeVersion, parameters, ...options });
  }
  function http(name, x, y, method, url, json, options = {}) {
    add(name, x, y, 'httpRequest', 4.2, {
      method, url: expr(url), sendHeaders: true,
      headerParameters: { parameters: [{ name: 'Authorization', value: expr('"Bearer " + $env.FACTORY_KEY') }] },
      ...(json ? { sendBody: true, specifyBody: 'json', jsonBody: expr(json) } : {}),
      options: { timeout: 30000 }
    }, options);
  }
  function list(name, x, y, url, options = {}) {
    http(name, x, y, 'GET', url, null, options);
    flow.nodes.at(-1).parameters.options.pagination = { pagination: {
      parameters: { parameters: [{ type: 'qs', name: 'page', value: expr('$pageCount + 1') }] },
      paginationCompleteWhen: 'other', completeExpression: expr('$response.body.length < 100')
    } };
    flow.nodes.at(-1).alwaysOutputData = true;
  }
  function code(name, x, y, source) {
    Object.getPrototypeOf(async function () {}).constructor(source);
    add(name, x, y, 'code', 2, { jsCode: source });
  }
  function check(name, x, y, condition) {
    add(name, x, y, 'if', 2.2, { conditions: {
      options: { caseSensitive: true, typeValidation: 'strict', version: 2 },
      conditions: [{ id: slug + '-condition', leftValue: expr(condition), rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and'
    } }, { executeOnce: true });
  }
  function connect(from, ...destinations) {
    flow.connections[from] = { main: destinations.map(name => name ? [{ node: name, type: 'main', index: 0 }] : []) };
  }
  function start(name) {
    connect('Hvert minut', name);
    connect('Kør nu', name);
  }

  if (slug === '02-start') {
    const find = 'Vælg en godkendt opgave';
    const job = selected(find);
    list('Hent åbne GitHub-issues', 240, 80, github + ' + "/issues?state=open&sort=created&direction=asc&per_page=100"');
    code(find, 480, 80, shared + '\n' + body);
    http('Sæt Building', 720, 80, 'PUT', github + ' + "/issues/" + ' + job + '.issue + "/labels"',
      '({ labels: [...' + job + '.labels, "Building"] })');
    check('Starter runneren automatisk?', 960, 80, '$env.FACTORY_MODE !== "manual"');
    http('Start runneren', 1200, 0, 'POST', runner + ' + "/run"',
      '({ job: ' + job + '.job, issue: ' + job + '.issue, spec: ' + job + '.spec })', { onError: 'continueErrorOutput' });
    code('Registrér startfejl', 1440, 160, shared + '\n' +
      'const issue = { number: ' + job + '.issue };\n' +
      'await post(issue, "<!-- factory:dispatch -->\\nRunneren kunne ikke bekræfte start. Kontrollér runneren før retry.");\n' +
      'await state(issue, "Building", "Stuck");\n' +
      'return [{ json: { issue: issue.number, state: "Stuck" } }];');
    start('Hent åbne GitHub-issues');
    connect('Hent åbne GitHub-issues', find);
    connect(find, 'Sæt Building');
    connect('Sæt Building', 'Starter runneren automatisk?');
    connect('Starter runneren automatisk?', 'Start runneren');
    connect('Start runneren', null, 'Registrér startfejl');
  }

  if (slug === '03-track') {
    const issues = 'Hent GitHub-issues';
    const pulls = 'Hent pull requests';
    list(issues, 240, 80, github + ' + "/issues?state=all&sort=updated&direction=desc&per_page=100"');
    list(pulls, 480, 80, github + ' + "/pulls?state=all&sort=updated&direction=desc&per_page=100"', { executeOnce: true });
    code('Opdatér status efter review', 720, 80, shared + '\n' +
      'const issues = (' + all(issues) + ').filter(issue => issue.user);\n' +
      'const pulls = (' + all(pulls) + ').filter(pull => pull.base);\n' +
      body + '\nreturn [{ json: { changes } }];');
    start(issues);
    connect(issues, pulls);
    connect(pulls, 'Opdatér status efter review');
  }

  if (slug === '04-collect') {
    const results = 'Hent resultater fra runneren';
    const issues = 'Hent issues i Building';
    const find = 'Match resultat med issue';
    const chosen = selected(find);
    check('Bruger vi runneren?', 240, 80, '$env.FACTORY_MODE !== "manual"');
    http(results, 480, 80, 'GET', runner + ' + "/results"');
    list(issues, 720, 80, github + ' + "/issues?state=open&labels=Building&per_page=100"');
    code(find, 960, 80, shared + '\nconst { results } = ' + selected(results) + ';\n' + body);
    check('Er koden klar til review?', 1200, 80, '$json.result.status === "done"');
    http('Åbn eller opdatér pull request', 1440, 0, expr('$json.method'), github + ' + $json.route', '$json.body');
    code('Sæt Your QA', 1680, 0, shared + '\n' +
      'const { issue, result } = ' + chosen + ';\n' +
      'await state(issue, "Building", "Your QA", result.flagged);\n' +
      'return [{ json: { issue: issue.number, state: "Your QA", pr: $input.first().json.html_url } }];');
    code('Skriv spørgsmål eller fejl', 1440, 200, shared + '\n' +
      'const { issue, result } = ' + chosen + ';\n' +
      'const marker = "<!-- factory:result:" + result.job + " -->";\n' +
      'const question = result.status === "question";\n' +
      'if (!(await comments(issue)).some(c => c.body.startsWith(marker))) {\n' +
      '  await post(issue, marker + "\\n" + (question ? "**Spørgsmål**" : "**Stuck**") + "\\n\\n" + result.summary);\n' +
      '}\n' +
      'const next = question ? "Waiting for you" : "Stuck";\n' +
      'await state(issue, "Building", next);\n' +
      'return [{ json: { issue: issue.number, state: next } }];');
    start('Bruger vi runneren?');
    connect('Bruger vi runneren?', results);
    connect(results, issues);
    connect(issues, find);
    connect(find, 'Er koden klar til review?');
    connect('Er koden klar til review?', 'Åbn eller opdatér pull request', 'Skriv spørgsmål eller fejl');
    connect('Åbn eller opdatér pull request', 'Sæt Your QA');
  }
};
