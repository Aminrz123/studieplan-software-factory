const issues = $input.all().flatMap(item => Array.isArray(item.json) ? item.json : [item.json]);
for (const issue of issues.filter(issue => issue.user && owned(issue) && has(issue, 'Building'))) {
  const approval = (await events(issue)).findLast(e => e.event === 'labeled' && e.label?.name === 'Approved' && e.actor?.login.toLowerCase() === owner.toLowerCase());
  const result = results.find(row => row.job === issue.number + '-' + approval?.id);
  if (!result || result.status === 'running') continue;
  if (result.status !== 'done') return [{ json: { issue, result } }];

  const pull = (await list('/pulls?state=open&base=main&head=' + encodeURIComponent(owner + ':' + result.branch)))[0];
  const body = 'Closes #' + issue.number + '\n\n' + result.summary + '\n\n**Runnerens egne tests** (' + result.seconds + ' s)\n\n' +
    result.tests.trim().split('\n').map(line => '    ' + line).join('\n') +
    (result.flagged ? '\n\n**Flagged** · En eksisterende test er ændret.' : '');
  return [{ json: {
    issue, result, route: pull ? '/pulls/' + pull.number : '/pulls', method: pull ? 'PATCH' : 'POST',
    body: pull ? { body } : { body, title: issue.title, head: result.branch, base: 'main' }
  } }];
}
return [];
