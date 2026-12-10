const updates = [];
for (const issue of issues) {
  if (issue.pull_request || issue.user.login.toLowerCase() !== $env.FACTORY_OWNER.toLowerCase()) continue;
  const from = states.find(label => issue.labels.some(item => item.name === label));
  if (!from || from === 'Done') continue;

  const pull = pulls.find(pr => pr.base.ref === 'main'
    && pr.head.repo?.full_name === $env.FACTORY_REPO
    && pr.head.ref === 'issue-' + issue.number);

  let to;
  let closeIssue = false;
  if (issue.state === 'closed' || pull?.merged_at) {
    to = 'Done';
  } else if ($env.FACTORY_MODE === 'manual' && pull?.state === 'open' && from === 'Building') {
    to = 'Your QA';
  } else if (from === 'Your QA' && pull?.state === 'closed') {
    to = 'Done';
    closeIssue = true;
  }
  if (to) updates.push({ json: { number: issue.number, from, to, closeIssue } });
}
return updates;
