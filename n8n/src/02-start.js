const issues = (await open()).filter(owned);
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
    if (blocked || !await state(issue, 'Approved', 'Building')) continue;
    if ($env.FACTORY_MODE === 'manual') {
      changes.push({ issue: issue.number, state: 'Building', mode: 'manual' });
      break;
    }
    const job = issue.number + '-' + approval.id;
    try {
      await R('/run', 'POST', {
        job, issue: issue.number,
        spec: JSON.stringify({ title: issue.title, original: issue.body, approved: advice.body, ownerComments: thread.filter(human).map(c => c.body) })
      });
      changes.push({ issue: issue.number, state: 'Building', job });
    } catch (error) {
      await post(issue, '<!-- factory:dispatch -->\nRunneren kunne ikke bekræfte start. Kontrollér runneren før retry.');
      await state(issue, 'Building', 'Stuck');
      throw error;
    }
    break;
  }
}
