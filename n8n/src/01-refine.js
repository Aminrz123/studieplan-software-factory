const specificationPrompt = __PROMPT__;
const template = __TEMPLATE__;
const fields = template.trim().split('\n').map(line => line.slice(3));
const schema = { type: 'object', additionalProperties: false, required: fields,
  properties: Object.fromEntries(fields.map(name => [name, { type: 'string' }])) };
for (const issue of (await open()).filter(owned)) {
  const active = S.find(label => has(issue, label));
  if (!['Ideas','Refining','Ready for approval','Waiting for you'].includes(active)) continue;
  const thread = await comments(issue);
  if (active === 'Waiting for you') {
    const question = thread.findLast(c => c.body.startsWith('<!-- factory:result:') && c.body.includes('**Spørgsmål**'));
    if (question && thread.some(c => c.id > question.id && human(c)) && await state(issue, active, 'Approved')) changes.push({ issue: issue.number, state: 'Approved', trigger: 'owner answer' });
    continue;
  }
  const last = thread.findLast(c => c.body.startsWith('<!-- factory:refine:'));
  const updates = thread.filter(human);
  const marker = '<!-- factory:refine:' + (updates.at(-1)?.id ?? 0) + ' -->';
  if (active === 'Ready for approval' && !updates.some(c => !last || c.id > last.id)) continue;
  if (active !== 'Refining' && !await state(issue, active, 'Refining')) continue;
  if (!thread.some(c => c.body.startsWith(marker))) {
    const response = await request($env.FACTORY_OLLAMA + '/api/chat', 'POST', {
      model: $env.FACTORY_MODEL, stream: false, format: schema, options: { temperature: 0.1, num_predict: 420 },
      messages: [
        { role: 'system', content: specificationPrompt + '\n\nReturnér et JSON-objekt. Brug overskrifterne som feltnavne. Skriv kun indholdet som feltværdier.\n\n' + template },
        { role: 'user', content: JSON.stringify({ title: issue.title, idea: issue.body, comments: updates.map(c => c.body) }).slice(0, 15000) }
      ]
    });
    const output = JSON.parse(response.message.content);
    if (fields.some(field => typeof output[field] !== 'string' || !output[field].trim())) throw new Error('Modellen returnerede et tomt felt for #' + issue.number);
    const advice = fields.map(field => '## ' + field + '\n' + output[field].trim()).join('\n\n');
    await post(issue, marker + '\n' + advice);
    changes.push({ issue: issue.number, state: 'Ready for approval', model: $env.FACTORY_MODEL, advice });
  }
  await state(issue, 'Refining', 'Ready for approval');
  break;
}
