// node --test tests/unit/mail-layout.test.cjs
// convertigo/C8oForms#2206 #2215 #2241 #2242 #2243: the layout settings of the Send an email action (js/mail_layout.js, run in
// the Rhino of a Convertigo engine): a node for each setting given, its value checked, none for a setting left empty (the
// choice of the template), so that a step saved before writes the document of before. See tests/helpers/mail-layout-run.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { run, one, skip } = require('../helpers/mail-layout-run.cjs');

const ALL = {
  forms_mail_logo_show: 'true',
  forms_mail_logo_width: '120',
  forms_mail_logo_height: '48px',
  forms_mail_logo_align: 'Center',
  forms_mail_logo_alt: '  ACME   & co ',
  forms_mail_title_show: 'oui',
  forms_mail_title: 'Visit of {{ name }}',
  forms_mail_title_align: 'right',
  forms_mail_footer_show: '1',
  forms_mail_footer: '<p>Sent by <b>ACME</b></p>',
  forms_mail_footer_align: 'left',
};

test('no setting, or every setting empty: no node, the document of before', { skip: skip() }, () => {
  const empty = Object.fromEntries(Object.keys(ALL).map((name) => [name, '']));
  const [none, blank, nulls] = run([
    { fn: 'nodes', args: [{}] },
    { fn: 'nodes', args: [empty] },
    { fn: 'nodes', args: [Object.fromEntries(Object.keys(ALL).map((name) => [name, null]))] },
  ]);
  assert.deepEqual(none.value, []);
  assert.deepEqual(blank.value, []);
  assert.deepEqual(nulls.value, []);
  assert.deepEqual([none.warnings, blank.warnings, nulls.warnings], [[], [], []]);
});

test('every setting: its node, in the order of the e-mail, its value checked', { skip: skip() }, () => {
  const { value, warnings } = one('nodes', [ALL]);
  assert.deepEqual(value, [
    ['emailShowLogo', 'true'],
    ['emailLogoWidth', '120'],
    ['emailLogoHeight', '48'],
    ['emailLogoAlign', 'center'],
    ['emailLogoAlt', 'ACME & co'],
    ['emailShowTitle', 'true'],
    ['emailTitle', 'Visit of {{ name }}'],
    ['emailTitleAlign', 'right'],
    ['emailShowFooter', 'true'],
    ['emailFooter', '<p>Sent by <b>ACME</b></p>'],
    ['emailFooterAlign', 'left'],
  ]);
  assert.deepEqual(warnings, []);
});

test('each setting alone gives its node alone', { skip: skip() }, () => {
  const names = Object.keys(ALL);
  const results = run(names.map((name) => ({ fn: 'nodes', args: [{ [name]: ALL[name] }] })));
  results.forEach((result, i) => {
    assert.equal(result.value.length, 1, names[i]);
  });
  assert.deepEqual(results.map((result) => result.value[0][0]), ['emailShowLogo', 'emailLogoWidth', 'emailLogoHeight', 'emailLogoAlign',
    'emailLogoAlt', 'emailShowTitle', 'emailTitle', 'emailTitleAlign', 'emailShowFooter', 'emailFooter', 'emailFooterAlign']);
});

test('a display: true or false (yes/no, oui/non, 1/0), any other value is the choice of the template', { skip: skip() }, () => {
  const values = ['true', 'TRUE', 'yes', 'Oui', '1', 'false', 'no', 'NON', '0', ' false ', 'maybe', '2', 'vrai', ''];
  const results = run(values.map((value) => ({ fn: 'display', args: [value, 'forms_mail_title_show'] })));
  assert.deepEqual(results.map((result) => result.value),
    ['true', 'true', 'true', 'true', 'true', 'false', 'false', 'false', 'false', 'false', '', '', '', '']);
  assert.match(results[10].warnings[0], /forms_mail_title_show: not a display/);
});

test('an alignment: left, center or right, any other value is the choice of the template', { skip: skip() }, () => {
  const values = ['left', 'CENTER', ' right ', 'justify', 'gauche', 'middle', '<b>', ''];
  const results = run(values.map((value) => ({ fn: 'align', args: [value, 'forms_mail_footer_align'] })));
  assert.deepEqual(results.map((result) => result.value), ['left', 'center', 'right', '', '', '', '', '']);
  assert.match(results[3].warnings[0], /forms_mail_footer_align: not an alignment/);
});

test('a size: an integer of pixels from 1 to 600, "px" accepted; anything else is dropped with a warning', { skip: skip() }, () => {
  const values = ['1', '40', '600', ' 120 px', '120PX', '007', '0', '601', '-5', '12.5', '1e2', '50%', 'auto', '99999', '40;x', ''];
  const results = run(values.map((value) => ({ fn: 'size', args: [value, 'forms_mail_logo_width'] })));
  assert.deepEqual(results.map((result) => result.value),
    ['1', '40', '600', '120', '120', '7', '', '', '', '', '', '', '', '', '', '']);
  assert.equal(results[6].warnings.length, 1);
  assert.match(results[6].warnings[0], /forms_mail_logo_width: not a size of 1 to 600 pixels/);
});

test('a plain text (title, alternative text) on one line, without control characters, 500 characters at most', { skip: skip() }, () => {
  const results = run([
    { fn: 'plain', args: ['  Line 1\n\tLine\u00072 <b>&amp;</b>  '] },
    { fn: 'plain', args: ['x'.repeat(800)] },
  ]);
  // escaped by the template, not here: kept as written
  assert.equal(results[0].value, 'Line 1 Line2 <b>&amp;</b>');
  assert.equal(results[1].value.length, 500);
});

test('a logo hidden by the step: false only', { skip: skip() }, () => {
  const results = run(['false', 'non', '0', 'true', '', 'x'].map((value) => ({ fn: 'logoHidden', args: [value] })));
  assert.deepEqual(results.map((result) => result.value), [true, true, true, false, false, false]);
});

test('the nodes are written under the root of the document, after the nodes of before; none without setting', { skip: skip() }, () => {
  const before = '<document><emailBodyPrefix>Hi</emailBodyPrefix><emailBodyTitle/><formName>Visits</formName></document>';
  const [plain, set] = run([
    { fn: 'document', args: [before, {}] },
    { fn: 'document', args: [before, { forms_mail_title: 'Tom & <Jerry>', forms_mail_footer_show: 'false' }] },
  ]);
  assert.equal(plain.value, before);
  assert.equal(set.value, '<document><emailBodyPrefix>Hi</emailBodyPrefix><emailBodyTitle/><formName>Visits</formName>'
    + '<emailTitle>Tom &amp; &lt;Jerry&gt;</emailTitle><emailShowFooter>false</emailShowFooter></document>');
});

// the sequence (static): the variables of the settings, read and checked in CheckMailLogo before anything is written or sent,
// written into the document only for a template, right before it transforms the document
const fs = require('node:fs');
const path = require('node:path');
const yaml = fs.readFileSync(path.join(__dirname, '../../_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml'), 'utf8');
test('the sequence declares the settings, empty by default, the sub-settings next to their entry', () => {
  const declared = [...yaml.matchAll(/^↓(forms_mail_[a-z_]+) \[variables\.RequestableVariable-\d+\]: \n/gm)].map((match) => match[1]);
  assert.deepEqual(declared, ['forms_mail_recipients_to', 'forms_mail_recipients_cc', 'forms_mail_recipients_bcc', 'forms_mail_sender_alias',
    'forms_mail_subject', 'forms_mail_body', 'forms_mail_logo', 'forms_mail_logo_show', 'forms_mail_logo_width', 'forms_mail_logo_height',
    'forms_mail_logo_align', 'forms_mail_logo_alt', 'forms_mail_title', 'forms_mail_title_show', 'forms_mail_title_align',
    'forms_mail_body_title', 'forms_mail_summary', 'forms_mail_attachments', 'forms_mail_footer', 'forms_mail_footer_show',
    'forms_mail_footer_align']);
  const variable = (name) => yaml.slice(yaml.indexOf(`↓${name} [`), yaml.indexOf('\n↓', yaml.indexOf(`↓${name} [`) + 1));
  const types = { mail_display: ['logo_show', 'title_show', 'footer_show'], mail_align: ['logo_align', 'title_align', 'footer_align'],
    mail_size: ['logo_width', 'logo_height'], html: ['footer'] };
  for (const [type, names] of Object.entries(types)) {
    for (const name of names) {
      assert.match(variable(`forms_mail_${name}`), new RegExp(`\\n  description: ${type}\\n`), name);
    }
  }
  for (const name of ['logo_show', 'logo_width', 'logo_height', 'logo_align', 'logo_alt', 'title', 'title_show', 'title_align', 'body_title',
    'footer', 'footer_show', 'footer_align']) {
    const text = variable(`forms_mail_${name}`);
    assert.match(text, /\n  value: \n?$/, name);
    // its label and help in the five languages of C8Oforms
    const json = JSON.parse(text.slice(text.indexOf("'{") + 1, text.lastIndexOf("}'") + 1).replace(/\n {4}/g, '\n').replace(/''/g, "'"));
    assert.deepEqual(Object.keys(json), ['en', 'fr', 'es', 'it', 'zh'], name);
    for (const lang of Object.values(json)) {
      assert.ok(lang.displayName.length > 0 && lang.comment.length > 0, name);
      assert.doesNotMatch(lang.displayName + lang.comment, /xsl/i, name);
    }
  }
});
test('the sequence checks the settings with the logo, before the files, and writes them for a template only', () => {
  const at = (header) => yaml.indexOf(header);
  const check = yaml.slice(at('↓CheckMailLogo ['), at('↓CheckMailFiles ['));
  assert.match(check, /include\("js\/mail_layout\.js"\);\n    var mailLayoutNodes = c8oMailLayout\.nodes\(\{/);
  for (const name of ['logo_show', 'logo_width', 'logo_height', 'logo_align', 'logo_alt', 'title_show', 'title', 'title_align', 'footer_show',
    'footer', 'footer_align']) {
    assert.match(check, new RegExp(`forms_mail_${name}: typeof forms_mail_${name} == "undefined" \\? null : forms_mail_${name},?\\n`), name);
  }
  assert.match(check, /if \(mailLogo != null && c8oMailLayout\.logoHidden\(typeof forms_mail_logo_show == "undefined" \? null : forms_mail_logo_show\)\) \{\n    \tmailLogo = null;/);
  const smtp = yaml.slice(at('↓SmtpStepSequence ['));
  const write = smtp.indexOf('c8oMailLayout.write(context.outputDocument, mailLayoutNodes);');
  assert.ok(write > 0 && write < smtp.indexOf('var transformer = fileXSL != null'));
  assert.match(smtp, /if \(fileXSL != null && typeof mailLayoutNodes != "undefined"\) \{\n    \tc8oMailLayout\.write/);
  // the subtitle: the node of before, now from a variable of the step
  assert.match(yaml, /nodeName: emailBodyTitle\n[\s\S]*?↑value: \.\/forms_mail_body_title\/text\(\)/);
});
