// node --test tests/unit/mail-flow.test.cjs
// A flow goes on after a "Send an e-mail" step without anybody to write to (an optional field left empty, a row of a loop
// without address): nothing is sent, the log says it, and the sequence answers without error, since C8Oforms stops a flow at
// the first error answered. The steps of the sequence run in Rhino with the JavaMail of a Convertigo engine
// (tests/rhino/mail-flow-run.js) and write to a mail server of the test: C8O_DEPENDENCIES_JAR (found in
// ~/convertigo-headless otherwise) and a java (C8O_JAVA, else java). Skipped without them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);

const root = path.join(__dirname, '../..');
const findJar = () => {
  if (process.env.C8O_DEPENDENCIES_JAR) {
    return process.env.C8O_DEPENDENCIES_JAR;
  }
  const lib = path.join(os.homedir(), 'convertigo-headless/runtime/engine/war/WEB-INF/lib');
  const jar = fs.existsSync(lib) ? fs.readdirSync(lib).find((name) => /^dependencies-.*\.jar$/.test(name)) : null;
  return jar ? path.join(lib, jar) : null;
};
const jar = findJar();
const headlessJava = path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java');
const java = process.env.C8O_JAVA || (fs.existsSync(headlessJava) ? headlessJava : 'java');
const skip = jar == null || !fs.existsSync(jar) ? 'no Convertigo dependencies jar (C8O_DEPENDENCIES_JAR)' : false;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-flow-'));
const mails = [];
let connections = 0;
const server = net.createServer((socket) => {
  connections++;
  let text = '';
  let data = false;
  const to = [];
  socket.on('error', () => {});
  socket.write('220 test\r\n');
  socket.on('data', (chunk) => {
    text += chunk;
    for (let end; (end = text.indexOf(data ? '\r\n.\r\n' : '\r\n')) !== -1;) {
      const line = text.slice(0, end);
      text = text.slice(end + (data ? 5 : 2));
      if (data) {
        mails.push(to.splice(0));
        data = false;
      }
      else if (/^RCPT TO:/i.test(line)) {
        to.push(/<(.*)>/.exec(line)[1]);
      }
      else if (/^DATA/i.test(line)) {
        data = true;
      }
      socket.write(/^DATA/i.test(line) && data ? '354 go\r\n' : /^QUIT/i.test(line) ? '221 bye\r\n' : '250 ok\r\n');
    }
  });
});
test.before(() => new Promise((done) => server.listen(0, '127.0.0.1', done)));
test.after(() => {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const run = async (...jobs) => {
  mails.length = 0;
  connections = 0;
  const file = path.join(tmp, 'jobs.json');
  fs.writeFileSync(file, JSON.stringify(jobs));
  const { stdout } = await execFile(java, ['-Djava.awt.headless=true', '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', jar, 'org.mozilla.javascript.tools.shell.Main', '-encoding', 'UTF-8',
    path.join(root, 'tests/rhino/mail-flow-run.js'), root, file, String(server.address().port)], { timeout: 60_000, killSignal: 'SIGKILL' });
  return JSON.parse(stdout.trim().split('\n').pop());
};
const mailTo = (address, more) => ({ step: 'Notify', vars: { forms_mail_recipients_to: address, forms_mail_recipients_cc: '', forms_mail_recipients_bcc: '' }, ...more });
const NOBODY = 'warn [forms_notify_response_simple_by_mail_simple] the action "Notify" has no valid recipient: no e-mail is sent';
// C8Oforms runs the steps of a flow one after the other and stops it at the first error answered
const flow = (answers, steps) => {
  const done = [];
  for (const [i, step] of steps.entries()) {
    if (answers[i].error != null) {
      break;
    }
    done.push(step);
  }
  return done;
};

test('an e-mail to an optional field left empty, then a row to add: the row is added', { skip }, async () => {
  for (const address of ['', ' ; ', 'nobody', undefined]) {
    const { results, left } = await run(mailTo(address, { files: ['1_photo.png'] }));
    assert.equal(results[0].error, null, `no error answered for ${address}`);
    assert.deepEqual(flow(results, ['add the row']), ['add the row']);
    assert.ok(results[0].logs.includes(NOBODY), results[0].logs.join('\n'));
    assert.equal(results[0].logs.some((line) => line.startsWith('error')), false, results[0].logs.join('\n'));
    // nothing is sent, not even a connection to the mail server; the files made for the e-mail are deleted; no wait
    assert.deepEqual([mails, connections, left], [[], 0, []]);
    assert.ok(results[0].time < 10_000, `${results[0].time} ms`);
  }
});

test('a loop over people, one of them without address: every other one receives the e-mail', { skip }, async () => {
  const people = ['ann@example.com', '', 'bob@example.com', 'not an address', 'carol+team@example.com'];
  const { results, left } = await run(...people.map((address, i) => mailTo(address, { files: [`${i}_photo.png`] })));
  assert.deepEqual(flow(results, people), people);
  assert.deepEqual(mails.map((to) => to.join()).sort(), ['ann@example.com', 'bob@example.com', 'carol+team@example.com']);
  assert.deepEqual(results.map(({ logs }) => logs.includes(NOBODY)), [false, true, false, true, false]);
  assert.deepEqual(left, []);
});
