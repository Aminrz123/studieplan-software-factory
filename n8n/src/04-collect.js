const issues = $input.all().flatMap(item => Array.isArray(item.json) ? item.json : [item.json]);
for (const issue of issues.filter(issue => issue.user && owned(issue) && has(issue, 'Building'))) {
  const approval = (await events(issue)).findLast(e => e.event === 'labeled' && e.label?.name === 'Approved' && e.actor?.login.toLowerCase() === owner.toLowerCase());
  const result = results.find(row => row.job === issue.number + '-' + approval?.id);
  if (!result || result.status === 'running') continue;
  return [{ json: { issue, result } }];
}
return [];
