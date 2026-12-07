const closed = await list('/issues?state=closed&sort=updated&direction=desc');
for (const issue of closed.filter(owned)) {
  const active = S.find(label => has(issue, label));
  if (active && active !== 'Done' && await state(issue, active, 'Done')) changes.push({ issue: issue.number, state: 'Done' });
}
const pulls = await list('/pulls?state=all&sort=updated&direction=desc');
for (const issue of (await open()).filter(owned)) {
  const pull = pulls.find(pr => pr.base.ref === 'main' && pr.head.repo?.full_name === $env.FACTORY_REPO && pr.head.ref === 'issue-' + issue.number);
  const active = S.find(label => has(issue, label));
  if (pull?.merged_at && active && active !== 'Done') {
    if (await state(issue, active, 'Done')) changes.push({ issue: issue.number, state: 'Done', pr: pull.html_url });
  } else if ($env.FACTORY_MODE === 'manual' && pull?.state === 'open' && active === 'Building') {
    if (await state(issue, active, 'Your QA')) changes.push({ issue: issue.number, state: 'Your QA', pr: pull.html_url });
  } else if (active === 'Your QA' && pull?.state === 'closed') {
    if (await state(issue, active, 'Done')) {
      await G('/issues/' + issue.number, 'PATCH', { state: 'closed', state_reason: 'not_planned' });
      changes.push({ issue: issue.number, state: 'Done', pr: pull.html_url });
    }
  }
}
