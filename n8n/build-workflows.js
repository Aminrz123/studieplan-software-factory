const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
const steps = [['01-refine', 'Forfin opgave'], ['02-start', 'Start opgave'], ['03-track', 'Følg review'], ['04-collect', 'Saml runnerresultater']];
for (const [slug, name] of steps) {
  const trigger = 'Hvert minut';
  const manual = 'Kør nu';
  const flow = {
    id: 'BookingFactory' + slug.slice(0, 2),
    name: slug.slice(0, 2) + ' · Software Factory · ' + name,
    active: false,
    settings: { executionOrder: 'v1', timezone: 'Europe/Copenhagen' },
    nodes: [
      { id: slug + '-schedule', name: trigger, position: [0, 0], type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 1 }] } } },
      { id: slug + '-manual', name: manual, position: [0, 180], type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, parameters: {} }
    ],
    connections: {}
  };
  if (slug === '01-refine') require('./refine-workflow.js')(flow, read);
  else require('./operations-workflow.js')(flow, slug, read);
  fs.writeFileSync(path.join(__dirname, slug + '.json'), JSON.stringify(flow, null, 2) + '\n');
}
