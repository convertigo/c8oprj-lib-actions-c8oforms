// node --test tests/unit/fill-pdf-sequence.test.cjs
// The steps of forms_fill_PDF (fillPdf, cleanup) run as the engine runs them, with js/fill_pdf.js and a fake PDF
// side: the attachment and its actionsValue entry are named as 1.0.68 named them, errors only go to the log unless the
// author chose to stop the flow, the files read or made are deleted, and no value of the response reaches the log.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const yaml = fs.readFileSync(path.join(root, '_c8oProject/sequences/forms_fill_PDF.yaml'), 'utf8');
const step = (name) => {
  const m = yaml.match(new RegExp(`↓${name} \\[steps\\.SimpleStep-\\d+\\]: \\n  expression: \\|\\n([\\s\\S]*?)\\n(?:↓|  isEnabled)`));
  assert.ok(m, name);
  return m[1].split('\n').map((l) => l.slice(4)).join('\n').trim().replace(/^'/, '').replace(/'$/, '').replace(/''/g, "'");
};
const fillPdf = step('fillPdf');
const cleanup = step('cleanup');
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/response.json'), 'utf8'));

const pdfStep = (id, name, original, vars) => ({
  id, name, type: 'submit',
  actions: { 'lib_Actions_C8Oforms.forms_fill_PDF': { enabled: true, vars: Object.assign({ forms_input_pdf_path: { from_attachment: true, original_name: original, attchament_name: '1700' } }, vars || {}) } },
});

// runs fillPdf then cleanup; fill: what the PDF side answers; scope: the variables of the sequence
function run(scope, fill) {
  const logs = [];
  const files = new Map();
  const deleted = [];
  const reads = [];
  const fillCalls = [];
  const File = function (p) { this.p = String(p); };
  File.prototype.mkdirs = function () { return true; };
  File.prototype.listFiles = function () { return null; };
  File.prototype.isFile = function () { return files.has(this.p); };
  File.prototype.length = function () { return files.has(this.p) ? files.get(this.p) : 0; };
  File.prototype.getAbsolutePath = function () { return this.p; };
  File.prototype.getName = function () { return path.basename(this.p); };
  File.prototype.delete = function () { deleted.push(this.p); files.delete(this.p); return true; };
  const log = {};
  for (const level of ['debug', 'info', 'warn', 'error']) {
    log[level] = (m) => logs.push(level + ' ' + m);
  }
  const sandbox = Object.assign({
    log,
    context: { getProjectDirectory: () => '/lib' },
    include: (file) => {
      if (file == 'js/fill_pdf.js') {
        vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox);
      }
      else {
        sandbox.c8oFillPdfBox = {
          javaMessage: (e) => String(e),
          fill: (options) => {
            fillCalls.push(options);
            if (typeof fill == 'function') {
              return fill(options);
            }
            files.set(options.target, 1000);
            return fill;
          },
        };
      }
    },
    java: {
      io: { File },
      util: { UUID: { randomUUID: () => '0000-1111' }, HashMap: function () {} },
      lang: { System: { currentTimeMillis: () => Date.now() } },
    },
    org: { apache: { commons: { lang3: { SystemUtils: { IS_OS_WINDOWS: false } } } } },
    com: { twinsoft: { convertigo: { engine: {
      util: { XMLUtils: { XmlToJson: (node) => JSON.stringify({ variable: node == 'doc' ? { _id: 'resp1', resp: fixture.resp } : scope.__form }) } },
      Engine: { theApp: { couchDbManager: { getFullSyncClient: () => ({
        getDocumentAttachment: (db, id, name, options, file) => { reads.push([db, id, name]); files.set(file.p, 10); },
      }) } } },
    } } } },
    doc: 'doc', originalDoc: 'originalDoc', forms_input_pdf_path: '/c8oforms/csv/1700_1700',
  }, scope);
  delete sandbox.__form;
  vm.createContext(sandbox);
  vm.runInContext(fillPdf, sandbox);
  vm.runInContext(cleanup, sandbox);
  return { sandbox, logs, deleted, reads, fillCalls, files };
}
const ok = { filled: 14, errors: [], unmatched: [], skipped: [], fonts: [] };
const form = (...steps) => ({ _id: 'form1', formulaire: fixture.form.formulaire, flows: [{ steps }] });

test('an existing step: the PDF is attached under the name of its template, as 1.0.68', () => {
  const contract = pdfStep(7, 'Contract', 'contrat.pdf');
  const { sandbox, deleted, reads, fillCalls } = run({ currentAction: JSON.stringify(contract), __form: form(contract) }, ok);
  assert.equal(sandbox.attachPdf, true);
  assert.equal(sandbox.stopError, null);
  assert.equal(sandbox._use_attname, 'contrat.pdf');
  assert.equal(sandbox._use_docid, 'resp1');
  assert.equal(sandbox._id, 'resp1');
  assert.equal(sandbox._use_attcontent_type, 'application/pdf');
  assert.deepEqual(JSON.parse(sandbox._use_json_base), { actionsValue: { 'contrat.pdf': { value: 'contrat.pdf', valueType: 'attachment' } } });
  // the template the engine gave, the default settings: values as before, not flattened
  assert.equal(fillCalls[0].template, '/c8oforms/csv/1700_1700');
  assert.equal(fillCalls[0].display, false);
  assert.equal(fillCalls[0].flatten, false);
  assert.match(fillCalls[0].target, /^\/lib\/csv\/fill_pdf_00001111\.pdf$/);
  // the photo of the response was read from the response itself, then deleted with the PDF made
  assert.deepEqual(reads, [['c8oforms_response_fs', 'resp1', 'photo']]);
  assert.equal(fillCalls[0].entries.photo.file, '/lib/csv/fill_pdf_00001111_img0');
  assert.deepEqual(deleted.sort(), ['/lib/csv/fill_pdf_00001111.pdf', '/lib/csv/fill_pdf_00001111_img0']);
});

test('the settings of the step reach the fill; a second step on the same template gets its own name', () => {
  const first = pdfStep(1, 'Contract', 'contrat.pdf');
  const second = pdfStep(2, 'Copy', 'contrat.pdf');
  const { sandbox, fillCalls } = run({
    currentAction: JSON.stringify(second), __form: form(first, second),
    forms_pdf_display_values: 'true', forms_pdf_flatten: 'true', c8oforms_language: 'fr', pdf_fonts: '/fonts/a.ttf;/fonts/b.ttc',
  }, ok);
  assert.equal(sandbox._use_attname, 'contrat (2).pdf');
  assert.deepEqual(Object.keys(JSON.parse(sandbox._use_json_base).actionsValue), ['contrat (2)']);
  assert.equal(fillCalls[0].display, true);
  assert.equal(fillCalls[0].flatten, true);
  assert.deepEqual(JSON.parse(JSON.stringify(fillCalls[0].fontPaths)), ['/fonts/a.ttf', '/fonts/b.ttc']);
  assert.equal(fillCalls[0].entries.date_visite.text, '13/12/2026');
  const named = run({ currentAction: JSON.stringify(pdfStep(3, 'X', 'contrat.pdf')), forms_pdf_file_name: 'Bon de commande', __form: form() }, ok);
  assert.equal(named.sandbox._use_attname, 'Bon de commande.pdf');
});

test('errors: logged and the flow goes on by default; the flow stops with a readable message when chosen', () => {
  const contract = pdfStep(7, 'Contract', 'contrat.pdf');
  const partial = { filled: 12, errors: [{ field: 'niveau', code: 'option_not_found' }], unmatched: ['champ_inconnu'], skipped: [], fonts: [] };
  const goOn = run({ currentAction: JSON.stringify(contract), __form: form(contract) }, partial);
  assert.equal(goOn.sandbox.stopError, null);
  assert.equal(goOn.sandbox.attachPdf, true);
  assert.ok(goOn.logs.some((l) => /^warn .*fields not written: niveau \(option_not_found\)/.test(l)));
  assert.ok(goOn.logs.some((l) => /^warn .*no component gives a value to: champ_inconnu/.test(l)));
  const stop = run({ currentAction: JSON.stringify(contract), __form: form(contract), forms_pdf_stop_on_error: 'true', c8oforms_language: 'fr' }, partial);
  assert.equal(stop.sandbox.attachPdf, false);
  assert.deepEqual(JSON.parse(JSON.stringify(stop.sandbox.stopError)), {
    code: 'fill_pdf_field_error',
    message: "Le document PDF n'a pas pu être rempli : le champ « niveau » n'a pas pu être écrit (la valeur n'est pas l'une de ses options).",
    details: 'niveau',
  });
  // the PDF made is deleted all the same
  assert.ok(stop.deleted.includes('/lib/csv/fill_pdf_00001111.pdf'));
  for (const code of ['template_missing', 'no_form', 'template_unreadable']) {
    const failed = run({ currentAction: JSON.stringify(contract), __form: form(contract) }, { error: code });
    assert.equal(failed.sandbox.attachPdf, false, code);
    assert.equal(failed.sandbox.stopError, null, code);
    assert.ok(failed.logs.some((l) => l.startsWith('error ') && l.includes(code)), code);
    const stopped = run({ currentAction: JSON.stringify(contract), __form: form(contract), forms_pdf_stop_on_error: 'true', c8oforms_language: 'en' }, { error: code });
    assert.equal(stopped.sandbox.stopError.code, 'fill_pdf_' + code);
  }
  // an engine error inside the step: the flow goes on unless stop, the images read and the PDF begun are deleted
  const thrown = run({ currentAction: JSON.stringify(contract), __form: form(contract), forms_pdf_stop_on_error: 'true' }, () => { throw new Error('boom'); });
  assert.equal(thrown.sandbox.stopError.code, 'fill_pdf_write_failed');
  assert.deepEqual(thrown.deleted.sort(), ['/lib/csv/fill_pdf_00001111.pdf', '/lib/csv/fill_pdf_00001111_img0']);
});

test('no value of the response is written in the log', () => {
  const contract = pdfStep(7, 'Contract', 'contrat.pdf');
  const partial = { filled: 12, errors: [{ field: 'nom', code: 'write_error' }], unmatched: ['champ_inconnu'], skipped: [], fonts: [{ field: 'commentaire', font: 'LiberationSans' }] };
  const { logs } = run({ currentAction: JSON.stringify(contract), __form: form(contract) }, partial);
  const all = logs.join('\n');
  for (const value of ['Camille', 'Exemple', '2026-12-13', 'Wifi', '谢谢', 'base64', 'lyon']) {
    assert.ok(!all.includes(value), value);
  }
});
