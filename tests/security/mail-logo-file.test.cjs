// node --test tests/security/mail-logo-file.test.cjs
// convertigo/C8oForms#2240 mail_logo_file of forms_notify_response_simple_by_mail_simple: the logo of the header as an image
// file the caller hands over. Only a file directly inside the folder the caller made for this e-mail (mail_files_dir:
// <java.io.tmpdir>/c8o-mail-files-<random UUID>) is read, once canonical; it is deleted once read (the caller's copy), a file
// refused never is. A file larger than 1 MB, or whose bytes are not a PNG, JPEG or GIF image (an SVG, a WebP, a text named
// .png), gives no logo: the e-mail is sent without it, with a warning in the log. The sequence never reads a path from
// forms_mail_logo nor downloads its URL. js/mail_logo.js runs here as it is, with java.io.File backed by real files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

const root = path.join(__dirname, '../..');
const code = fs.readFileSync(path.join(root, 'js/mail_logo.js'), 'utf8');
const yaml = fs.readFileSync(path.join(root, '_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml'), 'utf8');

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
    delete() { try { if (fs.statSync(this.p).isDirectory()) { fs.rmdirSync(this.p); } else { fs.rmSync(this.p); } return true; } catch (e) { return false; } }
  }
  return { io: { File: JFile }, lang: { System: { getProperty: (name) => (name === 'java.io.tmpdir' ? tmpdir : null) } } };
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lib-actions-mail-logo-')));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const sandbox = { java: javaFor(tmp), JSON };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const logo = sandbox.c8oMailLogo;

const read = (value, dir) => {
  const warnings = [];
  const out = logo.read(value, dir, { warn: (m) => warnings.push(String(m)) }, { readBytes: (file) => fs.readFileSync(file.getPath()), uuid: () => 'test-uuid' });
  return { out, warnings };
};
const folder = () => { const dir = path.join(tmp, `c8o-mail-files-${randomUUID()}`); fs.mkdirSync(dir); return dir; };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 7)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(40, 7)]);
const put = (dir, name, bytes) => { const p = path.join(dir, name); fs.writeFileSync(p, bytes); return p; };
const given = (p, name = 'logo.png') => JSON.stringify({ path: p, name });

test('empty, the default: no logo, nothing logged, the e-mail as before', () => {
  for (const value of [undefined, null, '', '  ', 'null', 'undefined']) {
    const { out, warnings } = read(value, folder());
    assert.equal(out, null, String(value));
    assert.deepEqual(warnings, []);
  }
});

test('a PNG, JPEG or GIF file of the folder of the e-mail is read, then deleted with its folder', () => {
  for (const [bytes, type, name, expected] of [[PNG, 'image/png', 'Logo.png', 'Logo.png'], [JPEG, 'image/jpeg', 'photo.jpeg', 'photo.jpg'], [GIF, 'image/gif', 'a.gif', 'a.gif']]) {
    const dir = folder();
    const file = put(dir, '1_logo', bytes);
    const { out, warnings } = read(given(file, name), dir);
    assert.deepEqual(warnings, []);
    assert.equal(out.type, type);
    assert.equal(out.name, expected, 'the name given, with the extension of the real format');
    assert.equal(Buffer.from(out.bytes).equals(bytes), true);
    assert.equal(out.cid, 'c8o-mail-logo-test-uuid@c8oforms');
    assert.equal(fs.existsSync(file), false, 'the copy of the caller is deleted once read');
    assert.equal(fs.existsSync(dir), false, 'and its folder, empty');
  }
});

test('the folder is kept while it holds the files of mail_files', () => {
  const dir = folder();
  const attached = put(dir, '1_terms.pdf', Buffer.from('%PDF'));
  const file = put(dir, '2_logo.png', PNG);
  assert.ok(read(given(file), dir).out != null);
  assert.equal(fs.existsSync(file), false);
  assert.ok(fs.existsSync(attached) && fs.existsSync(dir), 'what mail_files hands over stays for CheckMailFiles');
});

test('the name of the image is a file name only, with the extension of its format', () => {
  const cases = [['../../etc/passwd', 'passwd.png'], ['C:\\logos\\company.svg', 'company.png'], ['', 'logo.png'], ['...', 'logo.png'], ['a"b<c>.png', 'a b c.png']];
  for (const [name, expected] of cases) {
    const dir = folder();
    assert.equal(read(given(put(dir, 'l', PNG), name), dir).out.name, expected, name);
  }
});

test('a path outside the folder of the e-mail gives no logo, and the file is left alone', () => {
  const outside = put(tmp, 'secret.png', PNG);
  const other = folder(); const otherFile = put(other, 'x.png', PNG);
  const dir = folder();
  const nested = path.join(dir, 'sub'); fs.mkdirSync(nested); const nestedFile = put(nested, 'n.png', PNG);
  const escape = path.join(dir, '..', 'secret.png');
  const link = path.join(dir, 'link.png'); fs.symlinkSync(outside, link);
  for (const candidate of [outside, otherFile, nestedFile, escape, link, 'relative/logo.png', dir, '/etc/passwd']) {
    const { out, warnings } = read(given(candidate), dir);
    assert.equal(out, null, candidate);
    assert.match(warnings.join('\n'), /not in the folder of this e-mail: the e-mail is sent without its logo/, candidate);
  }
  assert.ok(fs.existsSync(outside) && fs.existsSync(otherFile) && fs.existsSync(nestedFile) && fs.existsSync(link), 'a file refused is never deleted');
  // the folder must be one the caller made: under java.io.tmpdir, named c8o-mail-files-<UUID>
  const digits = path.join(tmp, 'c8o-mail-files-123456'); fs.mkdirSync(digits);
  const outsideTmp = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), '.c8o-mail-logo-test-')));
  test.after(() => fs.rmSync(outsideTmp, { recursive: true, force: true }));
  const foreign = path.join(outsideTmp, `c8o-mail-files-${randomUUID()}`); fs.mkdirSync(foreign);
  for (const dirGiven of [digits, foreign, tmp, '', null, 'relative']) {
    const inside = dirGiven && fs.existsSync(dirGiven) ? put(dirGiven, `g${Math.random()}.png`, PNG) : path.join(dir, 'missing.png');
    const { out } = read(given(inside), dirGiven);
    assert.equal(out, null, String(dirGiven));
    if (fs.existsSync(path.dirname(inside))) {
      assert.ok(fs.existsSync(inside) || inside.endsWith('missing.png'), 'left alone');
    }
  }
});

test('a value that is not {path, name} gives no logo', () => {
  for (const value of ['not json', '"x"', '[]', '[{"path":"/x"}]', '{"name":"x"}', '{"path":""}', '42']) {
    const { out, warnings } = read(value, folder());
    assert.equal(out, null, value);
    assert.match(warnings.join('\n'), /e-mail is sent without its logo/, value);
  }
});

test('more than 1 MB, empty, or not a PNG, JPEG or GIF image (an SVG, a WebP, a text named .png): no logo, the file deleted', () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(20)]);
  const cases = [
    [Buffer.concat([PNG, Buffer.alloc(1048576)]), /weighs \d+ bytes, 1048576 at most/],
    [Buffer.alloc(0), /cannot be read/],
    [svg, /not a PNG, JPEG or GIF image/],
    [webp, /not a PNG, JPEG or GIF image/],
    [Buffer.from('hello, I am a text'), /not a PNG, JPEG or GIF image/],
  ];
  for (const [bytes, message] of cases) {
    const dir = folder();
    const file = put(dir, 'logo.png', bytes);
    const { out, warnings } = read(given(file), dir);
    assert.equal(out, null);
    assert.match(warnings.join('\n'), message);
    assert.match(warnings.join('\n'), /the e-mail is sent without its logo/);
    assert.equal(fs.existsSync(file), false, 'taken over: deleted');
  }
  // exactly 1 MB is accepted
  const dir = folder();
  assert.ok(read(given(put(dir, 'l.png', Buffer.concat([PNG, Buffer.alloc(1048576 - PNG.length)]))), dir).out != null);
});

test('the sequence: mail_logo_file is not a forms_ variable, read before anything is written or sent, the URL never fetched', () => {
  assert.match(yaml, /↓mail_logo_file \[variables\.RequestableVariable-\d+\]: \n/);
  assert.doesNotMatch(yaml, /↓forms_mail_logo_file/);
  assert.match(yaml, /^accessibility: Private\n/);
  const at = (header) => yaml.indexOf(header);
  assert.ok(at('↓CheckMailLogo [steps.SimpleStep-') > 0 && at('↓CheckMailLogo [steps.SimpleStep-') < at('↓CheckMailFiles [steps.SimpleStep-'));
  const step = yaml.slice(at('↓CheckMailLogo ['), at('↓CheckMailFiles ['));
  assert.match(step, /include\("js\/mail_logo\.js"\);/);
  assert.match(step, /c8oMailLogo\.read\(typeof mail_logo_file == "undefined" \? null : mail_logo_file, typeof mail_files_dir == "undefined" \? null : mail_files_dir, log\)/);
  // the URL of forms_mail_logo is only written into the template: nothing reads it as a file or opens it (its layout
  // settings, forms_mail_logo_show..., are other variables)
  const urlUses = yaml.split('\n').filter((line) => /forms_mail_logo(?!_)/.test(line) && !/^\s*(comment:|\/\/)/.test(line) &&
    !/forms_mail_logo \[variables|↑value: \.\/forms_mail_logo\/text\(\)/.test(line));
  assert.deepEqual(urlUses, []);
  assert.doesNotMatch(code, /openStream|openConnection|URL\(|HttpClient|getFilepathFromProperty/);
});

test('cite: every <emailLogo> holds cid:<Content-ID>', () => {
  const nodes = [{ setTextContent(v) { this.text = v; } }, { setTextContent(v) { this.text = v; } }];
  const doc = { getElementsByTagName: (name) => (name === 'emailLogo' ? { getLength: () => nodes.length, item: (i) => nodes[i] } : { getLength: () => 0 }) };
  assert.equal(logo.cite(doc, { cid: 'c8o-mail-logo-1@c8oforms' }), 2);
  assert.deepEqual(nodes.map((n) => n.text), ['cid:c8o-mail-logo-1@c8oforms', 'cid:c8o-mail-logo-1@c8oforms']);
});
