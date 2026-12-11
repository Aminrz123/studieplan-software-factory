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
  function check(name, x, y, condition, executeOnce = true) {
    add(name, x, y, 'if', 2.2, { conditions: {
      options: { caseSensitive: true, typeValidation: 'strict', version: 2 },
      conditions: [{ id: slug + '-condition', leftValue: expr(condition), rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and'
    } }, { executeOnce });
  }
  function connect(from, ...destinations) {
    flow.connections[from] = { main: destinations.map(name => name ? [{ node: name, type: 'main', index: 0 }] : []) };
  }
  function start(name) {
    connect('Hvert minut', name);
    connect('Kør nu', name);
  }

  if (slug === '02-start') {
    const candidates = 'Find Approved når fabrikken er ledig';
    const approval = 'Tjek ejerens godkendelse';
    const find = 'Tjek afhængigheder og vælg opgave';
    const job = selected(find);
    list('Hent åbne GitHub-issues', 240, 80, github + ' + "/issues?state=open&sort=created&direction=asc&per_page=100"');
    code(candidates, 480, 80, [
      'const owner = $env.FACTORY_OWNER.toLowerCase();',
      'const issues = $input.all().flatMap(item => item.json)',
      '  .filter(issue => !issue.pull_request && issue.user?.login.toLowerCase() === owner);',
      'if (issues.some(issue => issue.labels.some(label => label.name === "Building"))) return [];',
      'return issues.filter(issue => issue.labels.some(label => label.name === "Approved")).map(json => ({ json }));'
    ].join('\n'));
    code(approval, 720, 80, shared + '\n' + [
      'const approved = [];',
      'for (const { json: issue } of $input.all()) {',
      '  const thread = await comments(issue);',
      '  const advice = thread.findLast(comment => comment.body.startsWith("<!-- factory:refine:"));',
      '  if (!advice) continue;',
      '  const approval = (await events(issue)).findLast(event => event.event === "labeled"',
      '    && event.label?.name === "Approved" && event.actor?.login.toLowerCase() === owner.toLowerCase());',
      '  if (approval && Date.parse(approval.created_at) >= Date.parse(advice.created_at)) {',
      '    approved.push({ json: { issue, thread, advice, approval } });',
      '  }',
      '}',
      'return approved;'
    ].join('\n'));
    code(find, 960, 80, shared + '\n' + body);
    http('Sæt Building', 1200, 80, 'PUT', github + ' + "/issues/" + ' + job + '.issue + "/labels"',
      '({ labels: [...' + job + '.labels, "Building"] })');
    check('Starter runneren automatisk?', 1440, 80, '$env.FACTORY_MODE !== "manual"');
    http('Start runneren', 1680, 0, 'POST', runner + ' + "/run"',
      '({ job: ' + job + '.job, issue: ' + job + '.issue, spec: ' + job + '.spec })', { onError: 'continueErrorOutput' });
    code('Registrér startfejl', 1920, 160, shared + '\n' +
      'const issue = { number: ' + job + '.issue };\n' +
      'await post(issue, "<!-- factory:dispatch -->\\nRunneren kunne ikke bekræfte start. Kontrollér runneren før retry.");\n' +
      'await state(issue, "Building", "Stuck");\n' +
      'return [{ json: { issue: issue.number, state: "Stuck" } }];');
    start('Hent åbne GitHub-issues');
    connect('Hent åbne GitHub-issues', candidates);
    connect(candidates, approval);
    connect(approval, find);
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
    const match = 'Match opgave med PR';
    const candidate = '$(' + JSON.stringify(match) + ').item.json';
    const states = JSON.stringify(['Ideas', 'Refining', 'Ready for approval', 'Approved', 'Building', 'Waiting for you', 'Stuck', 'Your QA', 'Done']);
    const issueUrl = github + ' + "/issues/" + ';
    const labels = '$json.labels.map(label => label.name)';
    code(match, 720, 80,
      'const states = ' + states + ';\n' +
      'const issues = (' + all(issues) + ').filter(issue => issue.user);\n' +
      'const pulls = (' + all(pulls) + ').filter(pull => pull.base);\n' + body);
    http('Læs seneste status', 960, 80, 'GET', issueUrl + '$json.number');
    check('Er status stadig den samme?', 1200, 80,
      labels + '.filter(name => ' + states + '.includes(name)).join() === ' + candidate + '.from', false);
    check('Skal opgaven til Your QA?', 1440, 80, candidate + '.to === "Your QA"', false);
    const labelBody = to => '({ labels: [...' + labels + '.filter(name => !' + states + '.includes(name)), "' + to + '"] })';
    http('Sæt Your QA', 1680, -40, 'PUT', issueUrl + '$json.number + "/labels"', labelBody('Your QA'));
    http('Sæt Done', 1680, 200, 'PUT', issueUrl + '$json.number + "/labels"', labelBody('Done'));
    flow.nodes.at(-1).parameters.options.response = { response: { fullResponse: true } };
    check('Blev PR lukket uden merge?', 1920, 200, candidate + '.closeIssue', false);
    http('Luk opgaven', 2160, 200, 'PATCH', issueUrl + candidate + '.number',
      '({ state: "closed", state_reason: "not_planned" })');
    start(issues);
    connect(issues, pulls);
    connect(pulls, match);
    connect(match, 'Læs seneste status');
    connect('Læs seneste status', 'Er status stadig den samme?');
    connect('Er status stadig den samme?', 'Skal opgaven til Your QA?');
    connect('Skal opgaven til Your QA?', 'Sæt Your QA', 'Sæt Done');
    connect('Sæt Done', 'Blev PR lukket uden merge?');
    connect('Blev PR lukket uden merge?', 'Luk opgaven');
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
    const issueUrl = github + ' + "/issues/" + ' + chosen + '.issue.number';
    const result = chosen + '.result';
    const marker = '"<!-- factory:result:" + ' + result + '.job + " -->"';
    list('Find åben pull request', 1440, -180, github + ' + "/pulls?state=open&base=main&head=" + encodeURIComponent($env.FACTORY_OWNER + ":" + ' + result + '.branch)');
    code('Klargør pull request', 1680, -180, [
      'const { issue, result } = ' + chosen + ';',
      'const pull = $input.all().flatMap(item => item.json).find(item => item.number);',
      'const tests = result.tests.trim().split("\n").map(line => "    " + line).join("\n");',
      'const body = "Closes #" + issue.number + "\n\n" + result.summary + "\n\n**Runnerens egne tests** (" + result.seconds + " s)\n\n" + tests',
      '  + (result.flagged ? "\n\n**Flagged** · En eksisterende test er ændret." : "");',
      'return [{ json: { method: pull ? "PATCH" : "POST", route: pull ? "/pulls/" + pull.number : "/pulls",',
      '  body: pull ? { body } : { body, title: issue.title, head: result.branch, base: "main" } } }];'
    ].map(line => line.replaceAll('\n', '\\n')).join('\n'));
    http('Åbn eller opdatér pull request', 1920, -180, expr('$json.method'), github + ' + $json.route', '$json.body');

    list('Hent GitHub-kommentarer', 1440, 180, issueUrl + ' + "/comments?per_page=100"');
    check('Er beskeden allerede sendt?', 1680, 180,
      all('Hent GitHub-kommentarer') + '.some(comment => comment.body?.startsWith(' + marker + '))');
    http('Skriv spørgsmål eller fejl', 1920, 300, 'POST', issueUrl + ' + "/comments"',
      ('({ body: ' + marker + ' + "\n" + (' + result + '.status === "question" ? "**Spørgsmål**" : "**Stuck**") + "\n\n" + ' + result + '.summary })').replaceAll('\n', '\\n'));

    const statuses = JSON.stringify(['Ideas', 'Refining', 'Ready for approval', 'Approved', 'Building', 'Waiting for you', 'Stuck', 'Your QA', 'Done']);
    const labels = '$json.labels.map(label => label.name)';
    http('Læs aktuel status', 2160, 80, 'GET', issueUrl);
    check('Står opgaven stadig i Building?', 2400, 80, labels + '.filter(name => ' + statuses + '.includes(name)).join() === "Building"');
    check('Blev en pull request klargjort?', 2640, 80, result + '.status === "done"');
    const keepLabels = labels + '.filter(name => !' + statuses + '.includes(name))';
    http('Sæt Your QA', 2880, -40, 'PUT', issueUrl + ' + "/labels"',
      '({ labels: [...new Set([...'+ keepLabels + ', "Your QA", ...(' + result + '.flagged ? ["Flagged"] : [])])] })');
    http('Sæt Waiting for you eller Stuck', 2880, 200, 'PUT', issueUrl + ' + "/labels"',
      '({ labels: [...' + keepLabels + ', ' + result + '.status === "question" ? "Waiting for you" : "Stuck"] })');

    const pull = selected('Åbn eller opdatér pull request');
    const reviewFiles = 'Hent ændrede PR-filer';
    const reviewAdvice = 'Hent opgavens specifikation';
    const review = 'Bed Ollama om code review';
    const reviewPrompt = read('../prompts/review-prompt.md').trim();
    list(reviewFiles, 3120, -40, github + ' + "/pulls/" + ' + pull + '.number + "/files?per_page=100"', { executeOnce: true });
    list(reviewAdvice, 3360, -40, issueUrl + ' + "/comments?per_page=100"', { executeOnce: true });
    add(review, 3600, -40, 'httpRequest', 4.2, {
      method: 'POST', url: expr('$env.FACTORY_OLLAMA + "/api/chat"'),
      sendBody: true, specifyBody: 'json',
      jsonBody: expr('({ model: $env.FACTORY_MODEL, stream: false, options: { temperature: 0.1, num_ctx: 12288, num_predict: 600 }, messages: [' +
        '{ role: "system", content: ' + JSON.stringify(reviewPrompt) + ' }, ' +
        '{ role: "user", content: JSON.stringify({ issue: ' + chosen + '.issue.body, specification: (' + all(reviewAdvice) +
        ').findLast(c => c.user?.login.toLowerCase() === $env.FACTORY_OWNER.toLowerCase() && c.body?.startsWith("<!-- factory:refine:"))?.body, ' +
        'files: (' + all(reviewFiles) + ').filter(file => file.filename).map(file => ({ filename: file.filename, patch: file.patch })) }).slice(0, 18000) }] })'),
      options: { timeout: 180000 }
    }, { executeOnce: true });
    check('Er der et AI-review?', 3840, -40, 'Boolean($json.message?.content?.trim())');
    http('Skriv AI-review på PR', 4080, -40, 'POST', github + ' + "/issues/" + ' + pull + '.number + "/comments"',
      '({ body: ' + JSON.stringify('**AI-review (Ollama) · Rådgivende**\n\n') + ' + $json.message.content.trim() })');

    start('Bruger vi runneren?');
    connect('Bruger vi runneren?', results);
    connect(results, issues);
    connect(issues, find);
    connect(find, 'Er koden klar til review?');
    connect('Er koden klar til review?', 'Find åben pull request', 'Hent GitHub-kommentarer');
    connect('Find åben pull request', 'Klargør pull request');
    connect('Klargør pull request', 'Åbn eller opdatér pull request');
    connect('Åbn eller opdatér pull request', 'Læs aktuel status');
    connect('Hent GitHub-kommentarer', 'Er beskeden allerede sendt?');
    connect('Er beskeden allerede sendt?', 'Læs aktuel status', 'Skriv spørgsmål eller fejl');
    connect('Skriv spørgsmål eller fejl', 'Læs aktuel status');
    connect('Læs aktuel status', 'Står opgaven stadig i Building?');
    connect('Står opgaven stadig i Building?', 'Blev en pull request klargjort?');
    connect('Blev en pull request klargjort?', 'Sæt Your QA', 'Sæt Waiting for you eller Stuck');
    connect('Sæt Your QA', reviewFiles);
    connect(reviewFiles, reviewAdvice);
    connect(reviewAdvice, review);
    connect(review, 'Er der et AI-review?');
    connect('Er der et AI-review?', 'Skriv AI-review på PR');
  }
};
