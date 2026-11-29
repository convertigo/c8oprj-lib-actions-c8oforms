// node --test tests/security/mail-files.test.cjs
// mail_files of forms_notify_response_simple_by_mail_simple: the files a caller hands over to the e-mail besides the files
// of the response. Only a file directly inside the folder the caller made for this email (mail_files_dir:
// <java.io.tmpdir>/c8o-mail-files-<random UUID>) is accepted, once canonical (no "..", no symbolic link out of it, no other
// folder of the same kind); the sequence deletes the files it took over, never a file it refused. Beyond
// mail_files_max_count files or mail_files_max_bytes bytes, nothing is sent and the sequence answers an error.
// The code of the CheckMailFiles step runs here as it is, with java.io.File backed by real files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

const yaml = fs.readFileSync(path.join(__dirname, '../../_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml'), 'utf8');
const stepCode = (name) => {
  const m = yaml.match(new RegExp(`↓${name} \\[steps\\.SimpleStep-\\d+\\]: \\n(?:  comment: [^\\n]*\\n)?  expression: \\|\\n([\\s\\S]*?)\\n(?=↓|  [a-zA-Z]+:)`));
  assert.ok(m, name);
  return m[1].split('\n').map((l) => l.slice(4)).join('\n').trim().replace(/^'/, '').replace(/'$/, '').replace(/''/g, "'");
};
const check = stepCode('CheckMailFiles');
const safeFileName = yaml.match(/var safeFileName = function \(name\) \{[\s\S]*?\n\s*\};/)[0].replace(/''/g, "'");

function javaFor(tmpdir) {
  class JFile {
    constructor(p) { this.p = String(p); }
    isAbsolute() { return path.isAbsolute(this.p); }
    getCanonicalFile() { let real; try { real = fs.realpathSync(this.p); } catch (e) { real = path.resolve(this.p); } return new JFile(real); }
    getParentFile() { const parent = path.dirname(this.p); return parent === this.p ? null : new JFile(parent); }
    getName() { return path.basename(this.p); }
    getPath() { return this.p; }
    isFile() { try { return fs.statSync(this.p).isFile(); } catch (e) { return false; } }
    isDirectory() { try { return fs.statSync(this.p).isDirectory(); } catch (e) { return false; } }
    length() { try { return fs.statSync(this.p).size; } catch (e) { return 0; } }
    equals(other) { return other != null && other.p === this.p; }
    delete() { try { fs.rmSync(this.p, { recursive: false }); return true; } catch (e) { try { fs.rmdirSync(this.p); return true; } catch (e2) { return false; } } }
  }
  return { io: { File: JFile }, lang: { System: { getProperty: (name) => (name === 'java.io.tmpdir' ? tmpdir : null) } } };
}

function run(mailFiles, limits = {}, dir = undefined) {
  const warnings = [];
  const sandbox = {
    java: javaFor(tmp),
    log: { warn: (m) => warnings.push(m), debug() {}, info() {} },
    mail_files: mailFiles,
    mail_files_dir: dir === undefined ? lastFolder : dir,
    mail_files_max_count: limits.count,
    mail_files_max_bytes: limits.bytes,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${safeFileName}\n${check}`, sandbox);
  return { files: sandbox.mailFiles, dirs: sandbox.mailFilesDirs, error: sandbox.mailFilesError, warnings };
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lib-actions-mail-files-')));
let lastFolder = null;
// the folder of one email, as C8Oforms makes it; n only tells the tests apart
const folder = () => { const dir = path.join(tmp, `c8o-mail-files-${randomUUID()}`); fs.mkdirSync(dir, { recursive: true }); lastFolder = dir; return dir; };
const file = (dir, name, size = 10) => { const p = path.join(dir, name); fs.writeFileSync(p, Buffer.alloc(size, 1)); return p; };
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('empty, the default: nothing more is attached and nothing is refused', () => {
  for (const value of [undefined, null, '', '  ', 'null', '[]']) {
    const out = run(value);
    assert.equal(out.error, null, String(value));
    assert.deepEqual(JSON.parse(JSON.stringify(out.files)), []);
  }
});

test('a file handed over is attached under its name, its folder deleted after the e-mail', () => {
  const dir = folder();
  const a = file(dir, 'a.bin');
  const out = run(JSON.stringify([{ path: a, name: 'Terms and conditions.pdf' }]));
  assert.equal(out.error, null);
  assert.equal(out.files.length, 1);
  assert.equal(out.files[0].path, a);
  assert.match(out.files[0].name, /^\d+_Terms and conditions\.pdf$/);
  assert.deepEqual(JSON.parse(JSON.stringify(out.dirs)), [dir]);
  // the name is a file name only
  const b = file(dir, 'b.bin');
  assert.match(run(JSON.stringify([{ path: b, name: '../../etc/passwd' }])).files[0].name, /^\d+_passwd$/);
});

test('a path outside a handed over folder is refused, nothing is sent and the file is left alone', () => {
  const outside = file(tmp, 'secret.txt');
  const other = path.join(tmp, 'c8o-mail-files-x'); fs.mkdirSync(other); const otherFile = file(other, 'x.bin');
  const nested = path.join(folder(), 'sub'); fs.mkdirSync(nested); const nestedFile = file(nested, 'n.bin');
  // a folder of another email, of the right kind: refused too, only the folder given is read
  const another = folder(); const anotherFile = file(another, 'a.bin');
  const digits = path.join(tmp, 'c8o-mail-files-123456'); fs.mkdirSync(digits); const digitsFile = file(digits, 'd.bin');
  const dir = folder();
  const escape = path.join(dir, '..', 'secret.txt');
  const link = path.join(dir, 'link.txt'); fs.symlinkSync(outside, link);
  for (const candidate of [outside, otherFile, nestedFile, anotherFile, digitsFile, escape, link, 'relative/c8o-mail-files-1/a', dir, '/etc/passwd']) {
    const out = run(JSON.stringify([{ path: candidate, name: 'x' }]));
    assert.equal(out.error && out.error.details, 'refused', candidate);
    assert.equal(out.files.length, 0);
  }
  assert.ok(fs.existsSync(outside), 'a file refused is never deleted');
  assert.ok(fs.existsSync(otherFile) && fs.existsSync(nestedFile) && fs.existsSync(anotherFile) && fs.existsSync(digitsFile));
  // the folder itself must be one of the caller: under java.io.tmpdir, named c8o-mail-files-<UUID>
  const outsideTmp = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), `.c8o-mail-files-test-`)));
  const foreign = path.join(outsideTmp, `c8o-mail-files-${randomUUID()}`); fs.mkdirSync(foreign);
  test.after(() => fs.rmSync(outsideTmp, { recursive: true, force: true }));
  for (const given of [digits, other, tmp, foreign, path.join(dir, '..', path.basename(dir)) + '/../x', '', null]) {
    const inside = given && fs.existsSync(given) && fs.statSync(given).isDirectory() ? file(given, `g${Math.random()}.bin`) : path.join(dir, 'missing.bin');
    const out = run(JSON.stringify([{ path: inside, name: 'x' }]), {}, given);
    assert.equal(out.error && out.error.details, 'refused', String(given));
  }
});

test('one refused file refuses the e-mail and deletes the files it had taken over', () => {
  const dir = folder();
  const kept = file(dir, 'ok.bin');
  const outside = file(tmp, 'other.txt');
  const out = run(JSON.stringify([{ path: kept, name: 'ok' }, { path: outside, name: 'no' }]));
  assert.equal(out.error.details, 'refused');
  assert.equal(fs.existsSync(kept), false);
  assert.equal(fs.existsSync(dir), false);
  assert.ok(fs.existsSync(outside));
});

test('a value that is not a list of files is refused', () => {
  for (const value of ['{"path":"/tmp/x"}', 'not json', '"x"', '[1]', '[null]', '[{"name":"x"}]']) {
    const out = run(value);
    assert.ok(out.error != null, value);
    assert.ok(['invalid', 'refused'].includes(out.error.details), value);
  }
});

test('the limits: more files or more bytes than allowed send nothing, with an explicit message', () => {
  const dir = folder();
  const list = [1, 2, 3].map((n) => ({ path: file(dir, `f${n}.bin`, 600), name: `f${n}.pdf` }));
  let out = run(JSON.stringify(list), { count: '2', bytes: '100000' });
  assert.equal(out.error.details, 'too_many');
  assert.match(out.error.message, /3 added attachments, 2 at most/);
  assert.equal(fs.existsSync(dir), false, 'the files taken over are deleted');
  const dir2 = folder();
  const list2 = [1, 2].map((n) => ({ path: file(dir2, `g${n}.bin`, 600), name: `g${n}.pdf` }));
  out = run(JSON.stringify(list2), { count: '10', bytes: '1000' });
  assert.equal(out.error.details, 'too_large');
  assert.match(out.error.message, /at most: the e-mail is not sent/);
  // within the limits
  const dir3 = folder();
  const list3 = [1, 2].map((n) => ({ path: file(dir3, `h${n}.bin`, 400), name: `h${n}.pdf` }));
  out = run(JSON.stringify(list3), { count: '2', bytes: '800' });
  assert.equal(out.error, null);
  assert.equal(out.files.length, 2);
});

test('the default limits are 10 files and 20 MB, read from the symbols of the lib', () => {
  assert.match(yaml, /↓mail_files_max_count \[variables\.RequestableVariable-\d+\]: \n[^\n]*\n  value: \$\{lib\.actions\.c8oforms\.mail\.files\.max_count=10\}\n/);
  assert.match(yaml, /↓mail_files_max_bytes \[variables\.RequestableVariable-\d+\]: \n[^\n]*\n  value: \$\{lib\.actions\.c8oforms\.mail\.files\.max_bytes=20971520\}\n/);
  assert.match(check, /mail_files_max_count, 10\)/);
  assert.match(check, /mail_files_max_bytes, 20971520\)/);
  // none of these variables is a forms_ variable: a step of a form never sets them; the sequence is not public
  assert.doesNotMatch(yaml, /↓forms_mail_files/);
  assert.match(yaml, /^accessibility: Private\n/);
  assert.match(yaml, /↓mail_files_dir \[variables\.RequestableVariable-\d+\]: \n/);
});

test('an error stops the sequence before anything is written or sent', () => {
  const at = (header) => yaml.indexOf(header);
  const ifError = at('↓IfMailFilesError [steps.IfStep-');
  assert.ok(at('↓CheckMailFiles [steps.SimpleStep-') < ifError);
  assert.ok(ifError < at('↓jIterator [steps.SimpleIteratorStep-1599656293391]'));
  const block = yaml.slice(ifError, at('↓jIterator [steps.SimpleIteratorStep-1599656293391]'));
  assert.match(block, /condition: mailFilesError != null/);
  assert.match(block, /→→: MAIL_FILES/);
  assert.match(block, /→→: mailFilesError\.details/);
  assert.match(block, /↓Return \[steps\.ReturnStep-\d+\]: \n$/);
  // the files handed over are attached and their folders deleted after the e-mail, or in a finally when the step fails
  // before its thread takes them
  const smtp = yaml.slice(at('↓SmtpStepSequence ['));
  assert.match(smtp, /var mailFilesTaken = false;\n\s+try \{\n/);
  assert.match(smtp, /new java\.lang\.Thread\(r\)\.start\(\);\n\s+mailFilesTaken = true;\n\s+\}\n\s+finally \{\n\s+if \(!mailFilesTaken\) \{/);
  assert.match(smtp, /for\(var att in mailFiles\)\{\n\s+attachments\.push\(\{"path": mailFiles\[att\]\.path, "name": mailFiles\[att\]\.name\}\);/);
  assert.match(smtp, /var mailFilesDirsRunnable = mailFilesDirs;/);
  assert.match(smtp, /new java\.io\.File\(mailFilesDirsRunnable\[d\]\)\["delete"\]\(\);/);
});
