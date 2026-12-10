// Build the visible node chain for the refinement workflow.
module.exports = function addRefinementNodes(flow, read) {
  const list = 'Hent åbne issues fra booking-repoet';
  const filter = 'Nye issues med Ideas eller igangværende';
  const select = 'Vælg opgaver';
  const readComments = 'Læs GitHub-kommentarer';
  const decide = 'Vurdér næste trin';
  const prepare = 'Klargør prompt til Ollama';
  const base = '$env.FACTORY_RUNNER + "/github/issues"';
  const chosen = '$(' + JSON.stringify(prepare) + ').first().json';
  const issueUrl = base + ' + "/" + ' + chosen + '.number';
  const expr = code => '={{ ' + code + ' }}';
  const fields = read('../prompts/spec-template.md').trim().split('\n').map(line => line.slice(3));
  const prompt = read('../prompts/refine-prompt.md').trim() +
    '\n\nReturnér et JSON-objekt. Brug overskrifterne som feltnavne. Skriv kun indholdet som feltværdier.\n\n' +
    read('../prompts/spec-template.md').trim();
  const schema = {
    type: 'object', additionalProperties: false, required: fields,
    properties: Object.fromEntries(fields.map(name => [name, { type: 'string' }]))
  };

  function node(id, name, x, y, type, typeVersion, parameters) {
    flow.nodes.push({ id: 'refine-' + id, name, position: [x, y], type: 'n8n-nodes-base.' + type, typeVersion, parameters });
  }

  function http(id, name, x, y, method, url, body, github = true) {
    const parameters = { method, url: expr(url), options: { timeout: 180000 } };
    if (github) {
      parameters.sendHeaders = true;
      parameters.headerParameters = { parameters: [{ name: 'Authorization', value: expr('"Bearer " + $env.FACTORY_KEY') }] };
    }
    if (body) Object.assign(parameters, { sendBody: true, specifyBody: 'json', jsonBody: expr(body) });
    node(id, name, x, y, 'httpRequest', 4.2, parameters);
  }

  function code(id, name, x, y, jsCode) {
    Object.getPrototypeOf(async function () {}).constructor(jsCode);
    node(id, name, x, y, 'code', 2, { jsCode });
  }

  http('list', list, 240, 80, 'GET', base + ' + "?state=open&sort=created&direction=asc&per_page=100"');
  flow.nodes.at(-1).parameters.options.pagination = { pagination: {
    parameters: { parameters: [{ type: 'qs', name: 'page', value: expr('$pageCount + 1') }] },
    paginationCompleteWhen: 'other', completeExpression: expr('$response.body.length < 100')
  } };
  node('filter', filter, 480, 80, 'filter', 2.2, {
    conditions: {
      options: { caseSensitive: true, typeValidation: 'strict', version: 2 },
      conditions: [{
        id: 'refine-ideas-or-in-progress',
        leftValue: expr('!$json.pull_request && ($json.labels ?? []).some(label => ["Ideas", "Refining", "Ready for approval", "Waiting for you"].includes(label.name))'),
        rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true }
      }],
      combinator: 'and'
    }
  });
  const shared = read('src/shared.js');
  code('select', select, 720, 80, [
    'const owner = $env.FACTORY_OWNER.toLowerCase();',
    'return $input.all().filter(({ json: issue }) => issue.user?.login.toLowerCase() === owner);'
  ].join('\n'));
  code('read-comments', readComments, 960, 80,
    shared.slice(0, shared.indexOf('const owner')) +
    shared.slice(shared.indexOf('async function list'), shared.indexOf('const events')) +
    '\nconst items = [];\n' +
    'for (const { json: issue } of $input.all()) {\n' +
    '  items.push({ json: { issue, thread: await comments(issue) } });\n' +
    '}\nreturn items;');
  const fresh = 'Læs aktuel status';
  const route = 'Har ejeren svaret?';
  http('fresh', fresh, 1200, 80, 'GET', base + ' + "/" + $json.issue.number');
  code('decide', decide, 1440, 80, read('src/01-refine.js'));
  node('answered', route, 1680, 80, 'if', 2.2, {
    conditions: {
      options: { caseSensitive: true, typeValidation: 'strict', version: 2 },
      conditions: [{ id: 'refine-owner-answered', leftValue: expr('$json.approve'), rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and'
    }
  });
  http('approve-answer', 'Sæt Approved', 1920, -100, 'PUT', base + ' + "/" + $json.number + "/labels"',
    '({ labels: [...$json.labels, "Approved"] })');
  code('prepare', prepare, 1920, 180, [
    'const { number, labels, title, idea, comments, lastCommentId, postedMarkers } = $input.first().json;',
    'const marker = "<!-- factory:refine:" + lastCommentId + " -->";',
    'return [{ json: { number, labels, marker, alreadyPosted: postedMarkers.includes(marker),',
    '  input: JSON.stringify({ title, idea, comments }).slice(0, 15000) } }];'
  ].join('\n'));
  http('refining', 'Sæt Refining', 720, 80, 'PUT', issueUrl + ' + "/labels"', '({ labels: [...' + chosen + '.labels, "Refining"] })');
  node('check', 'Er forslaget allerede sendt?', 960, 80, 'if', 2.2, {
    conditions: {
      options: { caseSensitive: true, typeValidation: 'strict', version: 2 },
      conditions: [{ id: 'refine-already-posted', leftValue: expr(chosen + '.alreadyPosted'), rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and'
    }
  });
  // GitHub returns one item per label. Make sure a model call is made once.
  flow.nodes.find(item => item.name === 'Sæt Refining').executeOnce = true;
  flow.nodes.find(item => item.name === 'Er forslaget allerede sendt?').executeOnce = true;
  http('ollama', 'Spørg Ollama', 1200, 220, 'POST', '$env.FACTORY_OLLAMA + "/api/chat"',
    '({ model: $env.FACTORY_MODEL, stream: false, format: ' + JSON.stringify(schema, null, 2) +
    ', options: { temperature: 0.1, num_predict: 420 }, messages: [{ role: "system", content: ' +
    JSON.stringify(prompt) + ' }, { role: "user", content: ' + chosen + '.input }] })', false);
  code('format', 'Formatér de syv felter', 1440, 220,
    'const fields = ' + JSON.stringify(fields) + ';\n' +
    'const output = JSON.parse($input.first().json.message.content);\n' +
    'if (fields.some(field => typeof output[field] !== "string" || !output[field].trim())) throw new Error("Ollama mangler et felt.");\n' +
    'const advice = fields.map(field => "## " + field + "\\n" + output[field].trim()).join("\\n\\n");\n' +
    'return [{ json: { body: ' + chosen + '.marker + "\\n" + advice } }];');
  http('post', 'Skriv forslag på GitHub', 1680, 220, 'POST', issueUrl + ' + "/comments"', '({ body: $json.body })');
  code('ready-check', 'Tjek at opgaven stadig forfines', 1920, 80,
    read('src/shared.js') + '\n' +
    'const issue = await G("/issues/" + ' + chosen + '.number);\n' +
    'if (!has(issue, "Refining") || names(issue).filter(name => S.includes(name)).length !== 1) return [];\n' +
    'return [{ json: { labels: names(issue).filter(name => !S.includes(name)) } }];');
  http('ready', 'Sæt Ready for approval', 2160, 80, 'PUT', issueUrl + ' + "/labels"', '({ labels: [...$json.labels, "Ready for approval"] })');
  for (const step of flow.nodes.slice(flow.nodes.findIndex(step => step.id === 'refine-refining'))) {
    step.position[0] += 1440;
  }
  flow.nodes.find(step => step.id === 'refine-prepare').executeOnce = true;
  function connect(from, ...destinations) {
    flow.connections[from] = { main: destinations.map(name => [{ node: name, type: 'main', index: 0 }]) };
  }
  connect('Hvert minut', list);
  connect('Kør nu', list);
  connect(list, filter);
  connect(filter, select);
  connect(select, readComments);
  connect(readComments, fresh);
  connect(fresh, decide);
  connect(decide, route);
  connect(route, 'Sæt Approved', prepare);
  connect(prepare, 'Sæt Refining');
  connect('Sæt Refining', 'Er forslaget allerede sendt?');
  connect('Er forslaget allerede sendt?', 'Tjek at opgaven stadig forfines', 'Spørg Ollama');
  connect('Spørg Ollama', 'Formatér de syv felter');
  connect('Formatér de syv felter', 'Skriv forslag på GitHub');
  connect('Skriv forslag på GitHub', 'Tjek at opgaven stadig forfines');
  connect('Tjek at opgaven stadig forfines', 'Sæt Ready for approval');
};
