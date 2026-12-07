const http = require('http');
const https = require('https');
function request(url, method = 'GET', body, token) {
  return new Promise((resolve, reject) => {
    const headers = { 'User-Agent': 'booking-software-factory', 'Accept': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const req = (url.startsWith('https:') ? https : http).request(url, { method, headers }, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => raw += chunk);
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error(method + ' HTTP ' + res.statusCode + ' ' + raw.slice(0, 250)));
        try { resolve(raw ? JSON.parse(raw) : null); } catch (error) { reject(error); }
      });
    });
    req.setTimeout(180000, () => req.destroy(new Error('HTTP timeout')));
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const G = (path, method, data) => request('https://api.github.com/repos/' + $env.FACTORY_REPO + path, method, data, $env.FACTORY_GITHUB_TOKEN);
const R = (path, method, data) => request($env.FACTORY_RUNNER + path, method, data, $env.FACTORY_KEY);
const owner = $env.FACTORY_OWNER;
const S = ['Ideas','Refining','Ready for approval','Approved','Building','Waiting for you','Stuck','Your QA','Done'];
const names = issue => issue.labels.map(label => label.name);
const has = (issue, state) => names(issue).includes(state);
const owned = issue => !issue.pull_request && issue.user.login.toLowerCase() === owner.toLowerCase();
async function list(path) {
  const values = [];
  for (let page = 1; ; page++) {
    const batch = await G(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + page);
    values.push(...batch);
    if (batch.length < 100) return values;
  }
}
const comments = issue => list('/issues/' + issue.number + '/comments');
const events = issue => list('/issues/' + issue.number + '/events');
const post = (issue, body) => G('/issues/' + issue.number + '/comments', 'POST', { body });
const human = c => c.user.login.toLowerCase() === owner.toLowerCase() && !c.body.startsWith('<!-- factory:');
async function state(issue, from, to, flagged = false) {
  const current = await G('/issues/' + issue.number);
  if (!has(current, from) || names(current).filter(name => S.includes(name)).length !== 1) return false;
  await G('/issues/' + issue.number + '/labels', 'PUT', { labels: [...new Set([...names(current).filter(name => !S.includes(name)), to, ...(flagged ? ['Flagged'] : [])])] });
  return true;
}
const open = () => list('/issues?state=open&sort=created&direction=asc');
const changes = [];

