const issues = $input.all().flatMap(item => Array.isArray(item.json) ? item.json : [item.json]);
for (const issue of issues.filter(owned)) {
  const active = S.find(label => has(issue, label));
  if (!['Ideas', 'Refining', 'Ready for approval', 'Waiting for you'].includes(active)) continue;

  const thread = await comments(issue);
  const updates = thread.filter(human);
  if (active === 'Waiting for you') {
    const question = thread.findLast(c => c.body.startsWith('<!-- factory:result:') && c.body.includes('**Spørgsmål**'));
    if (question && updates.some(c => c.id > question.id)) await state(issue, active, 'Approved');
    continue;
  }

  const last = thread.findLast(c => c.body.startsWith('<!-- factory:refine:'));
  if (active === 'Ready for approval' && !updates.some(c => !last || c.id > last.id)) continue;

  const current = await G('/issues/' + issue.number);
  if (!has(current, active) || names(current).filter(name => S.includes(name)).length !== 1) continue;
  const marker = '<!-- factory:refine:' + (updates.at(-1)?.id ?? 0) + ' -->';
  return [{ json: {
    number: issue.number,
    labels: names(current).filter(name => !S.includes(name)),
    marker,
    alreadyPosted: thread.some(c => c.body.startsWith(marker)),
    input: JSON.stringify({ title: current.title, idea: current.body, comments: updates.map(c => c.body) }).slice(0, 15000)
  } }];
}
return [];
