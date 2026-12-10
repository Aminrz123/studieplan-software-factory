const statusLabels = ['Ideas', 'Refining', 'Ready for approval', 'Approved', 'Building', 'Waiting for you', 'Stuck', 'Your QA', 'Done'];
const threads = $('Læs GitHub-kommentarer').all().map(item => item.json);
const currentIssues = new Map($input.all().map(({ json }) => [json.number, json]));
const nextSteps = [];

for (const { issue, thread } of threads) {
  const current = currentIssues.get(issue.number);
  if (!current) continue;
  const previous = issue.labels.find(label => statusLabels.includes(label.name))?.name;
  const labels = current.labels.map(label => label.name);
  const statuses = labels.filter(label => statusLabels.includes(label));
  if (statuses.length !== 1 || statuses[0] !== previous || current.state !== 'open') continue;

  const updates = thread.filter(comment => comment.user.login.toLowerCase() === $env.FACTORY_OWNER.toLowerCase()
    && !comment.body.startsWith('<!-- factory:'));
  const otherLabels = labels.filter(label => !statusLabels.includes(label));

  if (previous === 'Waiting for you') {
    const question = thread.findLast(comment => comment.body.startsWith('<!-- factory:result:')
      && comment.body.includes('**Spørgsmål**'));
    if (question && updates.some(comment => comment.id > question.id)) {
      nextSteps.push({ json: { number: issue.number, labels: otherLabels, approve: true } });
    }
    continue;
  }

  const proposals = thread.filter(comment => comment.body.startsWith('<!-- factory:refine:'));
  const last = proposals.at(-1);
  if (previous === 'Ready for approval' && !updates.some(comment => !last || comment.id > last.id)) continue;

  nextSteps.push({ json: {
    number: current.number,
    labels: otherLabels,
    approve: false,
    title: current.title,
    idea: current.body,
    comments: updates.map(comment => comment.body),
    lastCommentId: updates.at(-1)?.id ?? 0,
    postedMarkers: proposals.map(comment => comment.body.split('\n', 1)[0])
  } });
  break;
}

return nextSteps;
