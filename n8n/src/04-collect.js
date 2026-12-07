if ($env.FACTORY_MODE !== 'manual') {
  const { results } = await R('/results');
  for (const issue of (await open()).filter(issue => owned(issue) && has(issue, 'Building'))) {
    const approval = (await events(issue)).findLast(e => e.event === 'labeled' && e.label?.name === 'Approved' && e.actor?.login.toLowerCase() === owner.toLowerCase());
    const result = results.find(row => row.job === issue.number + '-' + approval?.id);
    if (!result || result.status === 'running') continue;
    const marker = '<!-- factory:result:' + result.job + ' -->';
    if (result.status === 'done') {
      let pull = (await list('/pulls?state=open&base=main&head=' + encodeURIComponent(owner + ':' + result.branch)))[0];
      const body = 'Closes #' + issue.number + '\n\n' + result.summary + '\n\n**Runnerens egne tests** (' + result.seconds + ' s)\n\n' + result.tests.trim().split('\n').map(line => '    ' + line).join('\n') + (result.flagged ? '\n\n**Flagged** · En eksisterende test er ændret.' : '');
      if (!pull) pull = await G('/pulls', 'POST', { title: issue.title, head: result.branch, base: 'main', body });
      else await G('/pulls/' + pull.number, 'PATCH', { body });
      await state(issue, 'Building', 'Your QA', result.flagged);
      changes.push({ issue: issue.number, state: 'Your QA', pr: pull.html_url, seconds: result.seconds });
    } else {
      const question = result.status === 'question';
      if (!(await comments(issue)).some(c => c.body.startsWith(marker))) {
        await post(issue, marker + '\n' + (question ? '**Spørgsmål**' : '**Stuck**') + '\n\n' + result.summary);
      }
      const next = question ? 'Waiting for you' : 'Stuck';
      await state(issue, 'Building', next);
      changes.push({ issue: issue.number, state: next, seconds: result.seconds });
    }
  }
}
