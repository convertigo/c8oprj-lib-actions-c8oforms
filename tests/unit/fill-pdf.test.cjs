// node --test tests/unit/fill-pdf.test.cjs
// The rules of the Fill out a PDF document action (js/fill_pdf.js): the values of a response under the names of the
// PDF fields (flatten), what each kind of PDF field gets (plan), the check of a template in the editor (match) and the
// name of the PDF made (documentName). An existing step (no new setting) writes what 1.0.68 wrote where it wrote
// something.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const sandbox = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/fill_pdf.js'), 'utf8') + '\nthis.c8oFillPdf = c8oFillPdf;', sandbox);
const pdf = sandbox.c8oFillPdf;
const plain = (value) => JSON.parse(JSON.stringify(value));
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/response.json'), 'utf8'));

const texts = (entries) => Object.fromEntries(Object.keys(entries).sort().map((key) => [key, entries[key].text]));

test('an existing step writes what 1.0.68 wrote: raw date and time, value of a list, _1 _2 On/Off', () => {
  const { entries, notes } = pdf.flatten(fixture.resp, { form: fixture.form });
  const t = texts(entries);
  assert.equal(t.nom, 'Camille Exemple');
  assert.equal(t.date_visite, '2026-12-13');
  assert.equal(t.heure_visite, '14:30');
  // 1.0.68 wrote the value of a list as JSONObject.getString gave it
  assert.equal(t.ville, 'lyon');
  assert.equal(t.langues, '["fr","zh"]');
  assert.deepEqual([t.options_1, t.options_2, t.options_3], ['On', 'Off', 'On']);
  assert.deepEqual([t.niveau_1, t.niveau_2, t.niveau_3], ['Off', 'On', 'Off']);
  assert.equal(entries.options_1.kind, 'check');
  assert.equal(entries.options_2.checked, false);
  // a component inside a card of a 1.x form
  assert.equal(t.code, 'AB-123');
  // a grid is left out with a note
  assert.equal(entries.tableau, undefined);
  assert.deepEqual(plain(notes), [{ name: 'tableau', code: 'not_supported' }]);
});

test('what 1.0.68 left empty is now written: radio, checkbox, groups, files', () => {
  const { entries } = pdf.flatten(fixture.resp, { form: fixture.form });
  const t = texts(entries);
  assert.equal(t.options, 'Wifi, Breakfast');
  assert.equal(t.niveau, 'confirme');
  assert.deepEqual(plain(entries.niveau.choices), [{ value: 'confirme', label: 'Confirmé' }]);
  assert.equal(t.satisfaction, 'Welcome : Good\nRoom : Very good');
  assert.equal(t.satisfaction_2, 'Very good');
  assert.equal(entries.satisfaction_1.kind, 'choice');
  assert.equal(t.equipements, 'Room : TV\nBathroom : Shower');
  assert.equal(t.equipements_2, 'Shower');
  assert.deepEqual([t.equipements_1_1, t.equipements_1_2, t.equipements_2_1, t.equipements_2_2], ['On', 'Off', 'Off', 'On']);
  assert.equal(t.pieces, 'plan.pdf, notes.txt');
  assert.equal(t.pieces_2, 'notes.txt');
  assert.deepEqual(plain(entries.photo), { kind: 'image', attachment: 'photo', text: '' });
  assert.equal(entries.signature.kind, 'image');
  assert.match(entries.signature.base64, /^data:image\/png;base64,/);
});

test('"as displayed" writes dates as the component shows them and choices by their label', () => {
  const { entries } = pdf.flatten(fixture.resp, { form: fixture.form, display: true, language: 'en' });
  const t = texts(entries);
  assert.equal(t.date_visite, '13/12/2026');
  assert.equal(t.heure_visite, '14:30');
  assert.equal(t.ville, 'Lyon');
  assert.equal(t.langues, 'Français, Chinese');
  assert.equal(t.niveau, 'Confirmé');
  // the same keys as before
  assert.deepEqual(Object.keys(entries).sort(), Object.keys(pdf.flatten(fixture.resp, { form: fixture.form }).entries).sort());
});

test('dates and times follow the format of the component, a text of type date the language', () => {
  assert.equal(pdf.formatDate('2026-03-04', 'MM/DD/YYYY'), '03/04/2026');
  assert.equal(pdf.formatDate('2026-03-04', 'DD/MM/YY'), '04/03/26');
  assert.equal(pdf.formatDate('2026-03-04', 'YYYY/MM/DD'), '2026/03/04');
  assert.equal(pdf.formatDate('2026-03-04T10:00:00.000Z', undefined), '04/03/2026');
  assert.equal(pdf.formatDate('not a date', 'DD/MM/YYYY'), 'not a date');
  assert.equal(pdf.formatTime('14:05', 'hh:mm:A'), '02:05 PM');
  assert.equal(pdf.formatTime('00:30', 'hh:mm:A'), '12:30 AM');
  assert.equal(pdf.formatTime('09:05:07', 'HH:mm:ss'), '09:05:07');
  assert.equal(pdf.formatTextValue('2026-03-04', 'date', 'fr'), '04/03/2026');
  assert.equal(pdf.formatTextValue('2026-03-04', 'date', 'en'), '03/04/2026');
  assert.equal(pdf.formatTextValue('2026-03-04', 'date', 'zh-CN'), '2026/03/04');
  assert.equal(pdf.formatTextValue('2026-03-04T16:20', 'datetime-local', 'it'), '04/03/2026 16:20');
  assert.equal(pdf.formatTextValue('16:20', 'time', 'en'), '04:20 PM');
  const resp = { when: { type: 'text', name: 'when', value: '2026-03-04' } };
  const form = { formulaire: [{ type: 'text', name: 'when', config: { type: 'date' } }] };
  assert.equal(pdf.flatten(resp, { form, display: true, language: 'es' }).entries.when.text, '04/03/2026');
  assert.equal(pdf.flatten(resp, { form, language: 'es' }).entries.when.text, '2026-03-04');
});

test('values of any type keep their 1.0.68 text; arrays from the XML of the engine are read as lists', () => {
  const resp = {
    n: { type: 'slider', name: 'n', value: 12 },
    b: { type: 'text', name: 'b', value: true },
    loc: { type: 'location', name: 'loc', value: { addr: { FormattedAddress: '1 rue Exemple' } } },
    gps: { type: 'location', name: 'gps', value: { gps: { latitude: 45.1, longitude: 4.2 } } },
    cb: { type: 'checkbox', name: 'cb', children: { 0: { value: 'a', selected: 'true' }, 1: { value: 'b', selected: false } } },
  };
  const { entries } = pdf.flatten(resp, {});
  assert.equal(entries.n.text, '12');
  assert.equal(entries.b.text, 'true');
  assert.equal(entries.loc.text, '1 rue Exemple');
  assert.equal(entries.gps.text, '45.1, 4.2');
  assert.deepEqual([entries.cb_1.checked, entries.cb_2.checked], [true, false]);
  assert.equal(entries.cb.text, 'a');
});

test('every choice of a list is written, by its label, whatever its options read last hold', () => {
  const option = (value, displayValue, selected, more) => ({ value, displayValue, selected, ...more });
  const list = (value, ...children) => ({ city: { type: 'select', name: 'city', value, children } });
  const made = (resp, options) => {
    const { entries } = pdf.flatten(resp, { display: true, ...options });
    return { text: entries.city.text, choices: plain(entries.city.choices).map(({ value }) => value), checks: Object.keys(entries).filter((key) => /^city_\d+$/.test(key)).map((key) => entries[key].text) };
  };
  const paris = option('75', 'Paris', true);
  const lyon = option('69', 'Lyon', true);
  assert.deepEqual(made(list(['75', '69'], lyon, paris)), { text: 'Lyon, Paris', choices: ['69', '75'], checks: ['On', 'On'] }, 'chosen without a search');
  // the options hold the last search only: the first choice is not among them, or not selected any more
  assert.deepEqual(made(list(['75', '69'], lyon)), { text: 'Lyon, 75', choices: ['69', '75'], checks: ['On'] });
  assert.deepEqual(made(list(['75', '69'], option('75', 'Paris', false), lyon)), { text: 'Lyon, Paris', choices: ['69', '75'], checks: ['On', 'On'] });
  assert.deepEqual(made(list('75', option('69', 'Lyon', false))), { text: '75', choices: ['75'], checks: ['Off'] });
  // an option selected that the value does not hold is no choice
  assert.deepEqual(made(list('75', option('75', 'Paris', false), lyon)), { text: 'Paris', choices: ['75'], checks: ['On', 'Off'] });
  // the label of an option of the form; never the options a list fed by a source kept there
  const form = (config) => ({ formulaire: [{ type: 'select', name: 'city', config, children: [option('75', 'Paris', false)] }] });
  assert.equal(made(list(['75', '69'], lyon), { form: form({}) }).text, 'Lyon, Paris');
  assert.equal(made(list(['75', '69'], lyon), { form: form({ sourceEnabled: true }) }).text, 'Lyon, 75');
  // an answer without value: its selected options; several choices kept as one text; the text typed in "Other"
  assert.equal(made(list(undefined, lyon, option('75', 'Paris', false))).text, 'Lyon');
  assert.equal(made(list('69, 75', lyon, paris)).text, 'Lyon, Paris');
  assert.equal(made(list(['69', '__c8o__unique_other'], option('typed', '', true, { other: true }), lyon)).text, 'Lyon, typed');
  assert.deepEqual(made(list('', option('69', 'Lyon', false))), { text: '', choices: [], checks: ['Off'] });
  assert.deepEqual(made(list([5, 0], option(0, 'None', true))).text, 'None, 5');
  // without "as displayed", the value of the answer as it is, as before
  assert.equal(pdf.flatten(list(['75', '69'], lyon), {}).entries.city.text, '["75","69"]');
});

const field = (type, more) => Object.assign({ name: 'f', type, onValues: [], options: [], multi: false, editable: false }, more);

test('plan: text, checkbox (On/True/Yes as before), radio, list and combo by value or label', () => {
  const { entries } = pdf.flatten(fixture.resp, { form: fixture.form });
  assert.deepEqual(plain(pdf.plan(field('text'), entries.nom)), { action: 'text', value: 'Camille Exemple' });
  assert.deepEqual(plain(pdf.plan(field('text'), entries.photo)), { action: 'skip', code: 'image_in_text' });
  assert.deepEqual(plain(pdf.plan(field('checkbox', { onValues: ['On'] }), entries.options_1)), { action: 'check', checked: true });
  for (const [value, checked] of [['On', true], ['True', true], ['Yes', true], ['true', false], ['x', false]]) {
    assert.equal(pdf.plan(field('checkbox', { onValues: ['On'] }), { kind: 'text', text: value }).checked, checked, value);
  }
  // a checkbox named as a choice component: its export value names an option, or any choice for a generic box
  assert.equal(pdf.plan(field('checkbox', { onValues: ['Yes'] }), entries.accord).checked, true);
  assert.equal(pdf.plan(field('checkbox', { onValues: ['Parking'] }), entries.options).checked, false);
  assert.equal(pdf.plan(field('checkbox', { onValues: ['Breakfast'] }), entries.options).checked, true);
  const radio = field('radio', { onValues: ['debutant', 'confirme', 'expert'] });
  assert.deepEqual(plain(pdf.plan(radio, entries.niveau)), { action: 'select', indexes: [1], values: ['confirme'] });
  // by label, accents and case aside
  assert.deepEqual(plain(pdf.plan(field('radio', { onValues: ['Debutant', 'CONFIRME'] }), { kind: 'choice', choices: [{ value: '2', label: 'Confirmé' }], text: '2' })).values, ['CONFIRME']);
  assert.deepEqual(plain(pdf.plan(radio, { kind: 'choice', choices: [{ value: 'zz', label: 'ZZ' }], text: 'zz' })), { error: 'option_not_found' });
  assert.deepEqual(plain(pdf.plan(radio, { kind: 'choice', choices: [], text: '' })), { action: 'select', indexes: [], values: [] });
  const languages = field('list', { multi: true, options: [{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }, { value: 'zh', label: 'Chinese' }] });
  assert.deepEqual(plain(pdf.plan(languages, entries.langues)).values, ['fr', 'zh']);
  const city = field('combo', { options: [{ value: 'Paris', label: 'Paris' }, { value: 'Lyon', label: 'Lyon' }] });
  assert.deepEqual(plain(pdf.plan(city, entries.ville)).values, ['Lyon']);
  assert.deepEqual(plain(pdf.plan(city, { kind: 'text', text: 'Nantes' })), { error: 'option_not_found' });
  assert.deepEqual(plain(pdf.plan(Object.assign(city, { editable: true }), { kind: 'text', text: 'Nantes' })), { action: 'text', value: 'Nantes' });
  // a text of the radio group line in a PDF radio
  assert.deepEqual(plain(pdf.plan(field('radio', { onValues: ['Good', 'Very good'] }), pdf.flatten(fixture.resp, {}).entries.satisfaction_2)).values, ['Very good']);
});

test('plan: an image button takes only an image, never a path written in a text', () => {
  const { entries } = pdf.flatten(fixture.resp, { form: fixture.form });
  assert.equal(pdf.plan(field('button'), entries.photo).action, 'image');
  assert.deepEqual(plain(pdf.plan(field('button'), { kind: 'text', text: '/etc/hosts' })), { error: 'not_an_image' });
  assert.deepEqual(plain(pdf.plan(field('button'), { kind: 'text', text: '' })), { action: 'skip', code: 'no_value' });
  assert.deepEqual(plain(pdf.plan(field('signature'), entries.signature)), { action: 'skip', code: 'signature_field' });
  assert.deepEqual(plain(pdf.plan(field('text'), null)), { action: 'skip', code: 'no_value' });
});

test('match: fields of a template against the components of the application', () => {
  const fields = [
    { name: 'nom', type: 'text' }, { name: 'options_2', type: 'checkbox' }, { name: 'equipements_1_2', type: 'checkbox' },
    { name: 'pieces_1', type: 'text' }, { name: 'nom_1', type: 'text' }, { name: 'inconnu', type: 'text' }, { name: 'photo', type: 'button' },
  ];
  const components = [
    { name: 'nom', type: 'text', label: 'Name' }, { name: 'options', type: 'checkbox' }, { name: 'equipements', type: 'checkbox_group' },
    { name: 'pieces', type: 'file' }, { name: 'photo', type: 'img' }, { name: 'ville', type: 'select', label: 'City' },
    { name: 'titre', type: 'html_text' }, { name: 'bouton', type: 'submit' },
  ];
  const result = plain(pdf.match(fields, components));
  assert.deepEqual(result.fields.map((f) => f.component), ['nom', 'options', 'equipements', 'pieces', null, null, 'photo']);
  assert.deepEqual(result.unused, [{ name: 'ville', type: 'select', label: 'City' }]);
});

const step = (id, name, original, fileName) => ({
  id, name, type: 'submit',
  actions: { 'lib_Actions_C8Oforms.forms_fill_PDF': { enabled: true, vars: Object.assign({ forms_input_pdf_path: { from_attachment: true, original_name: original, attchament_name: '1' } }, fileName ? { forms_pdf_file_name: { str: fileName } } : {}) } },
});

test('the name of the PDF: as 1.0.68 for a single step, (2) for a second step on the same template', () => {
  const a = step(1, 'Contract', 'contrat.pdf');
  const b = step(2, 'Copy', 'contrat.pdf');
  const c = step(3, 'Receipt', 'recu');
  const form = { actions: [a, { type: 'submit', name: 'mail', actions: {} }], flows: [{ steps: [b, c] }] };
  assert.deepEqual(plain(pdf.documentName(a, form)), { key: 'contrat.pdf', attachment: 'contrat.pdf' });
  assert.deepEqual(plain(pdf.documentName(b, form)), { key: 'contrat (2)', attachment: 'contrat (2).pdf' });
  assert.deepEqual(plain(pdf.documentName(c, form)), { key: 'recu', attachment: 'recu.pdf' });
  // a step without template name: its name, as before; a form not given (older engine): as before
  assert.deepEqual(plain(pdf.documentName({ name: 'Fill', actions: {} }, null)), { key: 'Fill', attachment: 'Fill.pdf' });
  assert.deepEqual(plain(pdf.documentName(b, null)), { key: 'contrat.pdf', attachment: 'contrat.pdf' });
  // the name the author chose, made a plain file name
  assert.deepEqual(plain(pdf.documentName(step(4, 'X', 'contrat.pdf', '../Bon de commande.pdf'), form)), { key: 'Bon de commande', attachment: 'Bon de commande.pdf' });
  // a disabled step does not count
  const off = step(5, 'Off', 'contrat.pdf');
  off.actions['lib_Actions_C8Oforms.forms_fill_PDF'].enabled = false;
  assert.equal(pdf.documentName(a, { actions: [off, a] }).key, 'contrat.pdf');
});

test('settings and messages', () => {
  assert.equal(pdf.isTrue('true'), true);
  assert.equal(pdf.isTrue({ str: 'true' }), true);
  // a Java string of the engine: an object for Rhino, its text by toString
  const javaString = (text) => ({ toString: () => text });
  assert.equal(pdf.isTrue(javaString('true')), true);
  assert.equal(pdf.setting(javaString('Bon de commande')), 'Bon de commande');
  assert.equal(pdf.language(javaString('fr')), 'fr');
  assert.equal(pdf.setting({ other: 1 }), '');
  for (const value of [undefined, null, '', 'false', 'undefined', { str: '' }]) {
    assert.equal(pdf.isTrue(value), false, String(value));
  }
  assert.equal(pdf.language('zh-CN'), 'zh');
  assert.equal(pdf.language('de'), 'en');
  assert.match(pdf.message('no_form', 'fr'), /aucun champ de formulaire/);
  assert.equal(pdf.message('field_error', 'en', { field: 'niveau', reason: 'option_not_found' }),
    'The PDF document could not be filled: the field « niveau » could not be written (the value is not one of its options).');
  for (const lang of ['fr', 'en', 'es', 'it', 'zh']) {
    for (const code of ['template_missing', 'template_unreadable', 'no_form', 'field_error', 'unmatched_fields', 'write_failed']) {
      assert.doesNotMatch(pdf.message(code, lang, { field: 'x', fields: 'x', reason: 'write_error' }), /\{\w+\}/, code + ' ' + lang);
    }
  }
});
