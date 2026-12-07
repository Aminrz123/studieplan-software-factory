const issues = $input.all().flatMap(item => Array.isArray(item.json) ? item.json : [item.json]).filter(issue => issue.user && owned(issue));
if (!issues.some(issue => has(issue, 'Building'))) {
  for (const issue of issues.filter(issue => has(issue, 'Approved'))) {
    const thread = await comments(issue);
    const advice = thread.findLast(c => c.body.startsWith('<!-- factory:refine:'));
    const approval = (await events(issue)).findLast(e => e.event === 'labeled' && e.label?.name === 'Approved' && e.actor?.login.toLowerCase() === owner.toLowerCase());
    if (!advice || !approval || Date.parse(approval.created_at) < Date.parse(advice.created_at)) continue;
    const dependencies = [...(issue.body ?? '').matchAll(/^Kræver: #([1-9]\d*)\s*$/gm)].map(m => Number(m[1]));
    let blocked = false;
    for (const dependency of dependencies) {
      const linked = await G('/issues/' + dependency);
      const pulls = await list('/pulls?state=closed&head=' + encodeURIComponent(owner + ':issue-' + dependency));
      if (linked.state !== 'closed' || !pulls.some(p => p.merged_at && p.base.ref === 'main')) { blocked = true; break; }
    }
    if (blocked) continue;
    const current = await G('/issues/' + issue.number);
    if (!has(current, 'Approved') || names(current).filter(name => S.includes(name)).length !== 1) continue;
    return [{ json: {
      job: issue.number + '-' + approval.id,
      issue: issue.number,
      labels: names(current).filter(name => !S.includes(name)),
      spec: JSON.stringify({ title: current.title, original: current.body, approved: advice.body, ownerComments: thread.filter(human).map(c => c.body) })
    } }];
  }
}
return [];
