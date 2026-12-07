const specificationPrompt = __PROMPT__;
const template = __TEMPLATE__;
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
      model: $env.FACTORY_MODEL, stream: false, options: { temperature: 0.1, num_predict: 650 },
      messages: [
        { role: 'system', content: specificationPrompt + '\n\n' + template },
        { role: 'user', content: JSON.stringify({ title: issue.title, idea: issue.body, comments: updates.map(c => c.body) }).slice(0, 15000) }
      ]
    });
    const advice = response.message.content.trim();
    const headings = [...advice.matchAll(/^## (.+)$/gm)].map(match => match[1]).join('\n');
    if (headings !== template.trim().replace(/^## /gm, '')) throw new Error('Modellen fulgte ikke de faste overskrifter for #' + issue.number);
    await post(issue, marker + '\n' + advice);
    changes.push({ issue: issue.number, state: 'Ready for approval', model: $env.FACTORY_MODEL, advice });
  }
  await state(issue, 'Refining', 'Ready for approval');
}
