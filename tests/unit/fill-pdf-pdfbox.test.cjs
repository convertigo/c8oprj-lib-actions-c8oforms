// node --test tests/unit/fill-pdf-pdfbox.test.cjs
// js/fill_pdf.js and js/fill_pdf_pdfbox.js run in Rhino with the PDFBox 3 of a Convertigo engine, on the test template
// tests/fixtures/fill_pdf_template.pdf, then the PDF made is read back. Needs the dependencies jar of an engine:
// C8O_DEPENDENCIES_JAR=<.../WEB-INF/lib/dependencies-<version>.jar> (found in ~/convertigo-headless otherwise) and a
// java (C8O_JAVA, else java). Skipped without them.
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
const java = process.env.C8O_JAVA || (fs.existsSync(path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java')) ? path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java') : 'java');
const skip = jar == null || !fs.existsSync(jar) ? 'no Convertigo dependencies jar (C8O_DEPENDENCIES_JAR)' : false;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fill-pdf-test-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const response = JSON.parse(fs.readFileSync(path.join(fixtures, 'response.json'), 'utf8'));

let count = 0;
const run = (job) => {
  const file = path.join(tmp, 'job' + (++count) + '.json');
  fs.writeFileSync(file, JSON.stringify(Object.assign({ target: path.join(tmp, 'out' + count + '.pdf') }, job)));
  const out = execFileSync(java, ['-Djava.awt.headless=true', '-cp', jar, 'org.mozilla.javascript.tools.shell.Main', path.join(root, 'tests/rhino/fill-pdf-run.js'), root, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const lines = out.trim().split('\n');
  return JSON.parse(lines[lines.length - 1]);
};
const template = path.join(fixtures, 'fill_pdf_template.pdf');
const base = { template, resp: response.resp, form: response.form, language: 'fr', files: { photo: path.join(fixtures, 'photo.png') }, systemFonts: false };

test('the fields of the template are listed with their type and options', { skip }, () => {
  const { list } = run({ list: true, template });
  const types = Object.fromEntries(list.fields.map((f) => [f.name, f.type]));
  assert.deepEqual(types, {
    nom: 'text', date_visite: 'text', heure_visite: 'text', niveau: 'radio', options_1: 'checkbox', options_2: 'checkbox',
    options_3: 'checkbox', accord: 'checkbox', langues: 'list', ville: 'combo', options: 'text', commentaire: 'text',
    champ_inconnu: 'text', photo: 'button', signature: 'button',
  });
  assert.deepEqual(list.fields.find((f) => f.name == 'niveau').options.map((o) => o.value), ['debutant', 'confirme', 'expert']);
  assert.equal(list.fields.find((f) => f.name == 'langues').multi, true);
});

test('an existing step fills every kind of field; what 1.0.68 wrote is unchanged', { skip }, () => {
  const out = run(base);
  assert.deepEqual(out.fill.errors, []);
  assert.deepEqual(out.fill.unmatched, ['champ_inconnu']);
  assert.equal(out.fill.filled, 14);
  assert.deepEqual(out.read, {
    nom: 'Camille Exemple', date_visite: '2026-12-13', heure_visite: '14:30', niveau: 'confirme', options_1: 'On', options_2: 'Off',
    options_3: 'On', accord: 'Yes', langues: '[fr, zh]', ville: '[Lyon]', options: 'Wifi, Breakfast', commentaire: 'Très bien, ?? — Ελλάδα',
    champ_inconnu: '', photo: '', signature: '',
  });
  // as 1.0.68, a field filled is read-only
  assert.equal(out.readOnly.nom, true);
  assert.equal(out.readOnly.champ_inconnu, false);
  // the text Helvetica cannot write went through Liberation Sans; the Chinese characters no font of the test has are "?"
  assert.deepEqual(out.fill.fonts, [{ field: 'commentaire', font: 'LiberationSans (characters replaced)' }]);
});

test('"as displayed" writes the date formatted; a font the administrator gives writes any text', { skip }, () => {
  const out = run(Object.assign({}, base, { display: true }));
  assert.equal(out.read.date_visite, '13/12/2026');
  assert.equal(out.read.ville, '[Lyon]');
  const fonts = ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/Library/Fonts/Arial Unicode.ttf', '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf']
    .filter((file) => fs.existsSync(file));
  if (fonts.length > 0) {
    const withFont = run(Object.assign({}, base, { fontPaths: fonts.slice(0, 1) }));
    assert.equal(withFont.read.commentaire, 'Très bien, 谢谢 — Ελλάδα');
    assert.deepEqual(withFont.fill.fonts, [{ field: 'commentaire', font: 'configured' }]);
  }
});

test('flattened: no field is left, the values are drawn in the page', { skip }, () => {
  const out = run(Object.assign({}, base, { flatten: true }));
  assert.deepEqual(out.fill.errors, []);
  assert.equal(out.fieldCount, 0);
});

test('a value that is not an option, an image that cannot be read: errors of the field, the others are filled', { skip }, () => {
  const resp = JSON.parse(JSON.stringify(response.resp));
  resp.niveau.children[1].value = 'unknown';
  resp.niveau.children[1].displayValue = 'Unknown';
  resp.signature.value = 'data:image/png;base64,AAAA';
  const out = run(Object.assign({}, base, { resp }));
  assert.deepEqual(out.fill.errors, [{ field: 'niveau', code: 'option_not_found' }, { field: 'signature', code: 'image_unreadable' }]);
  assert.equal(out.read.nom, 'Camille Exemple');
});

test('a missing template, a file that is not a PDF, a PDF without form', { skip }, () => {
  assert.deepEqual(run(Object.assign({}, base, { template: path.join(tmp, 'none.pdf') })).fill, { error: 'template_missing' });
  const notPdf = path.join(tmp, 'not.pdf');
  fs.writeFileSync(notPdf, 'hello');
  assert.equal(run(Object.assign({}, base, { template: notPdf })).fill.error, 'template_unreadable');
  // a PDF without form: the flattened output of the test above has no field left
  const flat = run(Object.assign({}, base, { flatten: true }));
  assert.equal(flat.fieldCount, 0);
  assert.deepEqual(run(Object.assign({}, base, { template: path.join(tmp, 'out' + count + '.pdf') })).fill, { error: 'no_form' });
  assert.deepEqual(run({ list: true, template: path.join(tmp, 'none.pdf') }).list, { error: 'template_missing' });
});
