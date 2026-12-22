// node --test tests/unit/mail-logo-mime.test.cjs
// convertigo/C8oForms#2240: the structure of the message forms_notify_response_simple_by_mail_simple sends, built in Rhino
// with the JavaMail of a Convertigo engine (tests/rhino/mail-logo-run.js runs js/mail_logo.js and the code of the step that
// sets the content of the message, read from the sequence):
// - without a logo file (an URL, no logo, a step saved before 2.4.1): the message of before, one text/html part, or
//   multipart/mixed { HTML, attachments }; no multipart/related;
// - with a logo file: multipart/related { HTML, image inline with its Content-ID }, inside multipart/mixed before the
//   attachments when there are some; the image is never one of the attachments.
// Needs the dependencies jar of an engine: C8O_DEPENDENCIES_JAR (found in ~/convertigo-headless otherwise) and a java
// (C8O_JAVA, else java). Skipped without them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '../..');
const fixtures = path.join(root, 'tests/fixtures');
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-logo-mime-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let count = 0;
const build = (job) => {
  const file = path.join(tmp, `job${++count}.json`);
  fs.writeFileSync(file, JSON.stringify({ html: HTML, contentType: 'text/html; charset=UTF-8', attachments: [], logo: null, ...job }));
  const out = execFileSync(java, ['-Djava.awt.headless=true', '-cp', jar, 'org.mozilla.javascript.tools.shell.Main', path.join(root, 'tests/rhino/mail-logo-run.js'), root, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const lines = out.trim().split('\n');
  return JSON.parse(lines[lines.length - 1]);
};

const CID = 'c8o-mail-logo-0b5f6a52-3c1e-4b1a-9d1e-2f6e8a7c4d10@c8oforms';
const HTML = `<html><body><img src="cid:${CID}" height="40" alt=""><h1>Visits</h1><p>New response</p></body></html>`;
const PHOTO = path.join(fixtures, 'photo.png');
const SIGNATURE = path.join(fixtures, 'signature.png');
const LOGO = { file: PHOTO, type: 'image/png', name: 'logo.png', cid: CID };
const pdf = path.join(tmp, 'report.pdf');
fs.writeFileSync(pdf, '%PDF-1.4\n% test\n');
const ATTACHMENTS = [{ file: pdf, name: 'Report.pdf' }, { file: SIGNATURE, name: 'Signature.png' }];
const types = (node) => (node.parts ? { [node.type]: node.parts.map(types) } : node.type);
const leaves = (node) => (node.parts ? node.parts.flatMap(leaves) : [node]);

test('no logo file, no attachment: one text/html part, as before', { skip }, () => {
  const { tree, raw } = build({});
  assert.equal(tree.type, 'text/html');
  assert.equal(tree.parts, undefined);
  assert.match(tree.text, /<h1>Visits<\/h1>/);
  assert.doesNotMatch(raw, /multipart\/related/i);
  assert.doesNotMatch(raw, /Content-ID/i);
});

test('no logo file, attachments: multipart/mixed { HTML, attachments }, as before', { skip }, () => {
  const { tree, raw } = build({ attachments: ATTACHMENTS });
  assert.deepEqual(types(tree), { 'multipart/mixed': ['text/html', 'application/octet-stream', 'image/png'] });
  assert.deepEqual(tree.parts.slice(1).map((p) => p.fileName), ['Report.pdf', 'Signature.png']);
  assert.doesNotMatch(raw, /multipart\/related/i);
  assert.doesNotMatch(raw, /Content-ID/i);
});

test('a logo file, no attachment: multipart/related { HTML, the image inline with its Content-ID }', { skip }, () => {
  const { tree, raw } = build({ logo: LOGO });
  assert.deepEqual(types(tree), { 'multipart/related': ['text/html', 'image/png'] });
  const [html, image] = tree.parts;
  assert.match(html.text, new RegExp(`src="cid:${CID.replace(/[.]/g, '\\.')}"`), 'the HTML names the image by its Content-ID');
  assert.equal(image.contentId, `<${CID}>`);
  assert.equal(image.disposition, 'inline');
  assert.equal(image.fileName, 'logo.png');
  assert.equal(image.encoding, 'base64');
  assert.equal(image.base64, fs.readFileSync(PHOTO).toString('base64'), 'the bytes of the file, unchanged');
  assert.doesNotMatch(raw, /multipart\/mixed/i);
  // RFC 2387: the type of its root (the HTML), and its boundary
  assert.match(raw, /^Content-Type: multipart\/related;\s+type="text\/html";\s+boundary="[^"]+"/im);
});

test('a logo file and attachments: multipart/mixed { multipart/related { HTML, image }, attachments }', { skip }, () => {
  const { tree, raw } = build({ logo: LOGO, attachments: ATTACHMENTS });
  assert.deepEqual(types(tree), { 'multipart/mixed': [{ 'multipart/related': ['text/html', 'image/png'] }, 'application/octet-stream', 'image/png'] });
  assert.match(raw, /^Content-Type: multipart\/related;\s+type="text\/html";\s+boundary="[^"]+"/im, 'the related part inside mixed too');
  const attachments = tree.parts.slice(1);
  assert.deepEqual(attachments.map((p) => p.fileName), ['Report.pdf', 'Signature.png'], 'the attachments, as before');
  assert.ok(attachments.every((p) => p.contentId == null && p.disposition === 'attachment'), 'attachments keep their disposition');
  const image = tree.parts[0].parts[1];
  assert.equal(image.contentId, `<${CID}>`);
  assert.equal(image.disposition, 'inline');
  // the logo is only in the related part: a mail client lists the parts of multipart/mixed after the first as attachments
  assert.equal(leaves(tree).filter((p) => p.contentId != null).length, 1);
  assert.ok(!attachments.some((p) => p.base64 === image.base64));
});

test('JPEG and GIF logos keep their type; the name is the one given, with the extension of its format', { skip }, () => {
  const jpeg = path.join(tmp, 'logo.jpg');
  fs.writeFileSync(jpeg, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]));
  const gif = path.join(tmp, 'logo.gif');
  fs.writeFileSync(gif, Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'));
  for (const [file, type, name] of [[jpeg, 'image/jpeg', 'Société logo.jpg'], [gif, 'image/gif', 'anim.gif']]) {
    const { tree } = build({ logo: { file, type, name, cid: CID } });
    const image = tree.parts[1];
    assert.equal(image.type, type);
    assert.equal(image.fileName, name);
    assert.equal(image.base64, fs.readFileSync(file).toString('base64'));
  }
});

test('the code of the step: the logo content first, the content of before otherwise, untouched', () => {
  const yaml = fs.readFileSync(path.join(root, '_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml'), 'utf8');
  const start = yaml.indexOf('    \t\t//Adding content\n');
  const block = yaml.slice(start, yaml.indexOf('    \t} catch (e1) {', start));
  assert.match(block, /if \(mailLogoContent != null\) \{[\s\S]*?ret\.setContent\(mailLogoContent\);\s*\}\s*else if \(bodyParts\.size\(\) > 0\) \{/);
  // the branches of 1.0.70, as they were
  assert.ok(block.includes(`var multipart = new javax.mail.internet.MimeMultipart();
    \t\t\tvar msgPart = new javax.mail.internet.MimeBodyPart();
    \t\t\tmsgPart.setContent(sMessageText, sContentType);
    \t\t\tmultipart.addBodyPart(msgPart);
    \t\t\tfor(var i =0; i < bodyParts.size(); i++) {
    \t\t\t\tmultipart.addBodyPart(bodyParts.get(i));
    \t\t\t}
    \t\t\tret.setContent(multipart);
    \t\t} else {
    \t\t\tret.setContent(sMessageText, sContentType);
    \t\t}`));
  // no logo given: nothing of the logo is built, <emailLogo> keeps the value of forms_mail_logo
  assert.match(yaml, /var mailLogoPart = null;\n\s*if \(mailLogo != null\) \{/);
  assert.match(yaml, /var mailLogoContent = null;\n\s*if \(mailLogoPart != null\) \{/);
});
