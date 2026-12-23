// node --test tests/unit/mail-recipients.test.cjs
// Who receives the e-mail of a "Send an e-mail" step. To, Cc and Bcc hold addresses separated by a comma or a semicolon, or
// the value of a field ({{ email }}, a text of the respondent):
// - every valid address receives the e-mail in the list it was given, whatever its place;
// - an empty address or one that is not valid is left out, the others receive the e-mail;
// - To, Cc and Bcc keep their own addresses, with or without To;
// - a long text in a setting is read as any other;
// - an address that is not valid is named in the log by its place and its action, never written there.
// Without anybody to write to, see tests/unit/mail-flow.test.cjs.
// The code of the sequence runs in Rhino with the JavaMail of a Convertigo engine (tests/rhino/mail-recipients-run.js):
// C8O_DEPENDENCIES_JAR (found in ~/convertigo-headless otherwise) and a java (C8O_JAVA, else java). Skipped without them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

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
const yaml = fs.readFileSync(path.join(root, '_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml'), 'utf8');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-recipients-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let count = 0;
const run = (...jobs) => {
  const file = path.join(tmp, `jobs${++count}.json`);
  fs.writeFileSync(file, JSON.stringify(jobs));
  const out = execFileSync(java, ['-Djava.awt.headless=true', '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', jar, 'org.mozilla.javascript.tools.shell.Main', '-encoding', 'UTF-8',
    path.join(root, 'tests/rhino/mail-recipients-run.js'), root, file], { encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out.trim().split('\n').pop());
};
const people = ({ to, cc, bcc }) => ({ to, cc, bcc });

test('every valid address receives the e-mail in the list it was given, whatever its place', { skip }, () => {
  const [ordinary, unusual, reversed, javaText] = run(
    { to: 'alice@example.com; bob@example.fr', cc: 'carol@example.org', bcc: 'dan@example.net' },
    { to: "alice@example.com, bob@example.info;o'neil@example.com", cc: 'carol+hr@example.com;first.last-name_1@mail.example.photography', bcc: 'dan@example.paris; intranet@mailhost' },
    { to: 'intranet@mailhost;bob@example.info;alice@example.com', cc: 'x@xn--exmple-cua.example', bcc: '' },
    { to: 'alice@example.com; bob@example.info', cc: '', bcc: '', java: true });
  assert.deepEqual(people(ordinary), { to: ['alice@example.com', 'bob@example.fr'], cc: ['carol@example.org'], bcc: ['dan@example.net'] });
  assert.deepEqual(people(unusual), {
    to: ['alice@example.com', 'bob@example.info', "o'neil@example.com"],
    cc: ['carol+hr@example.com', 'first.last-name_1@mail.example.photography'],
    bcc: ['dan@example.paris', 'intranet@mailhost'],
  });
  assert.deepEqual(people(reversed), { to: ['intranet@mailhost', 'bob@example.info', 'alice@example.com'], cc: ['x@xn--exmple-cua.example'], bcc: [] });
  assert.deepEqual(people(javaText).to, ['alice@example.com', 'bob@example.info']);
  assert.deepEqual([ordinary, unusual, reversed, javaText].flatMap((sent) => sent.logs), [], 'nothing refused');
});

test('an address written Name <address> receives the e-mail, its name kept', { skip }, () => {
  const [sent, quotes] = run(
    { to: 'Alice Martin <alice@example.com>; "Durand, Bob" <bob@example.info> ,Zoé Élan<zoe@example.com>', cc: '<carol@example.com>', bcc: 'Dan < dan@example.com >' },
    { to: '"alice@example.com, bob@example.com; "carol" dan@example.com, eve@example.com', cc: '', bcc: '' });
  assert.deepEqual(people(sent), { to: ['alice@example.com', 'bob@example.info', 'zoe@example.com'], cc: ['carol@example.com'], bcc: ['dan@example.com'] });
  assert.deepEqual(sent.names, ['Alice Martin', 'Durand, Bob', 'Zoé Élan', null, 'Dan']);
  assert.match(sent.headers, /^To: Alice Martin <alice@example\.com>, "Durand, Bob" <bob@example\.info>/m);
  // a quote that opens no name before an address hides none of the next ones
  assert.deepEqual(quotes.to, ['bob@example.com', 'eve@example.com']);
});

test('an empty address or one that is not valid is left out, the others receive the e-mail', { skip }, () => {
  const [empty, spaces, first, middle, broken] = run(
    { to: '; boss@example.com', cc: 'carol@example.com', bcc: '' },
    { to: ' ,\n; boss@example.com ;;', cc: ' ', bcc: ';' },
    { to: 'not an address; boss@example.com', cc: 'carol@example.com', bcc: 'dan@example.com' },
    { to: 'boss@example.com;ann@@example.com;ann@example..com;@example.com;ann@;ann@.example.com;ann@example.com.;é@example.com;undefined;zoe@example.com', cc: 'Ann <ann@example.com; carol@example.com', bcc: '' },
    { to: 'boss@example.com', cc: 'x\r\nSubject: other <a(b)@example.com>, a"b@example.com,a\\b@example.com;[ann]@example.com', bcc: '' });
  assert.deepEqual(people(empty), { to: ['boss@example.com'], cc: ['carol@example.com'], bcc: [] });
  assert.deepEqual(people(spaces), { to: ['boss@example.com'], cc: [], bcc: [] });
  assert.deepEqual([...empty.logs, ...spaces.logs], [], 'an empty address is no mistake');
  assert.deepEqual(people(first), { to: ['boss@example.com'], cc: ['carol@example.com'], bcc: ['dan@example.com'] });
  assert.equal(first.logs.length, 1);
  assert.match(first.logs[0], /the address 1 of TO is not valid, it is ignored$/);
  assert.deepEqual(people(middle), { to: ['boss@example.com', 'zoe@example.com'], cc: ['carol@example.com'], bcc: [] });
  assert.equal(middle.logs.length, 9);
  assert.deepEqual(people(broken), { to: ['boss@example.com'], cc: [], bcc: [] });
  assert.ok(broken.logs.every((line) => !/[\r\n]/.test(line)), 'one line of the log for each');
});

test('the name of a recipient stays on its line', { skip }, () => {
  const [sent] = run({ to: 'Ann\r\nBcc: other@example.com\r\n <ann@example.com>', cc: '', bcc: '' });
  assert.deepEqual(people(sent), { to: ['ann@example.com'], cc: [], bcc: [] });
  assert.doesNotMatch(sent.headers, /^Bcc:/m);
});

test('To, Cc and Bcc keep their own addresses, with or without To', { skip }, () => {
  const [withTo, alone, owner] = run(
    { to: 'alice@example.com', cc: '', bcc: 'hidden1@example.com; hidden2@example.com' },
    { to: '', cc: '', bcc: 'hidden1@example.com; hidden2@example.com' },
    { to: '', cc: 'carol@example.com', bcc: 'hidden1@example.com', owner: 'hidden2@example.com' });
  assert.deepEqual(people(withTo), { to: ['alice@example.com'], cc: [], bcc: ['hidden1@example.com', 'hidden2@example.com'] });
  assert.deepEqual(people(alone), { to: [], cc: [], bcc: ['hidden1@example.com', 'hidden2@example.com'] });
  assert.deepEqual(people(owner), { to: [], cc: ['carol@example.com'], bcc: ['hidden2@example.com', 'hidden1@example.com'] });
  for (const sent of [withTo, alone, owner]) {
    assert.doesNotMatch(sent.headers, /hidden/);
  }
});

test('a long text in a setting is read as any other', { skip }, () => {
  const long = 'a'.repeat(60_000);
  const texts = ['christophe.martin@laboutique.example', `${long}@example.com!`, `a@${long}!`, `${'a.'.repeat(30_000)}@b`, `a@${'a-'.repeat(30_000)}!`, '"'.repeat(60_000), '" '.repeat(30_000), '<'.repeat(60_000), ' '.repeat(60_000) + 'x', '@'.repeat(60_000)];
  const results = run({ to: 'service@example.com', cc: '', bcc: '' }, ...texts.map((cc) => ({ to: 'service@example.com', cc, bcc: '' })));
  results.forEach((sent, i) => {
    assert.deepEqual(sent.to, ['service@example.com']);
    // reading such a text takes some tens of milliseconds; the limit leaves time to a busy machine
    assert.ok(sent.cpu < 3_000, `${sent.cpu} ms of processor time for the text ${i}`);
  });
  assert.deepEqual(results[1].cc, ['christophe.martin@laboutique.example']);
});

test('the log names the action and the place of an address that is not valid, never the address', { skip }, () => {
  const step = JSON.stringify({ name: 'Notify\nthe team', type: 'submit' });
  const [wrong, nobody, unnamed, undeclared] = run(
    { to: 'alice@example.com; jean.dupont@exemple', cc: 'jean dupont, bob@example.com', bcc: '', step }, { to: 'jean.dupont@', cc: ';', bcc: '', step }, { to: '', cc: '', bcc: '', step: '{}' }, {});
  assert.deepEqual([wrong.to, wrong.cc], [['alice@example.com', 'jean.dupont@exemple'], ['bob@example.com']]);
  const at = '[forms_notify_response_simple_by_mail_simple] ';
  assert.deepEqual(wrong.logs, [`${at}the action "Notify the team": the address 1 of CC is not valid, it is ignored`]);
  assert.deepEqual(nobody.logs, [`${at}the action "Notify the team": the address 1 of TO is not valid, it is ignored`, `${at}the action "Notify the team" has no valid recipient: no e-mail is sent`]);
  assert.equal(nobody.count, 0);
  for (const { count, logs } of [unnamed, undeclared]) {
    assert.deepEqual([count, logs], [0, [`${at}the action has no valid recipient: no e-mail is sent`]]);
  }
});

test('an address the mail server refuses does not keep the others from receiving the e-mail', () => {
  assert.match(yaml, /props\.put\("mail\."\+smtpKind\+"\.sendpartial", "true"\);/);
});
