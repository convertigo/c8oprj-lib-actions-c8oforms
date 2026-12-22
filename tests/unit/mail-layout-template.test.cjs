// node --test tests/unit/mail-layout-template.test.cjs
// convertigo/C8oForms#2206 #2215 #2241 #2242 #2243: the standard template of the Send an email action (emails/responseMail2.xsl)
// reads the layout settings of the step, the nodes the sequence writes for the ones given (js/mail_layout.js):
//   emailShowLogo, emailLogoWidth, emailLogoHeight, emailLogoAlign, emailLogoAlt, emailShowTitle, emailTitle, emailTitleAlign,
//   emailBodyTitle (the subtitle), emailShowFooter, emailFooter, emailFooterAlign.
// Without any of them, or with each at the value the template takes by default, the e-mail is the one of before byte for byte:
// the HTML the template of 2.4.0 (tests/fixtures/responseMail2-before-layout.xsl, the file as it was) writes for the same
// document. Run with the XMLUtils/Xalan of an engine (tests/fixtures/XslTransform.java), as the sequence sends it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '../..');
const template = path.join(root, 'emails/responseMail2.xsl');
const before = path.join(root, 'tests/fixtures/responseMail2-before-layout.xsl');
const neutral = path.join(root, 'tests/fixtures/layout-nodes.xsl');
const transformer = path.join(root, 'tests/fixtures/XslTransform.java');
const engineLib = process.env.C8O_ENGINE_LIB || path.join(os.homedir(), 'convertigo-headless/runtime/engine/war/WEB-INF/lib');
const hasEngine = fs.existsSync(engineLib) && fs.readdirSync(engineLib).some((name) => /^convertigo-engine-.*\.jar$/.test(name));
const headlessJava = path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java');
const java = process.env.C8O_JAVA || (fs.existsSync(headlessJava) ? headlessJava : 'java');
// the byte for byte comparison needs the transformer of an engine: the XSLT of the JDK writes attributes in another order
const skip = hasEngine ? false : 'no Convertigo engine (C8O_ENGINE_LIB)';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-layout-template-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let count = 0;
// the HTML of the e-mail for a document as the sequence builds it: its nodes of before, then the settings given
const render = (nodes, xsl = template) => {
  const body = Object.entries(nodes).filter(([, v]) => v !== undefined).map(([k, v]) => `<${k}>${xml(v)}</${k}>`).join('');
  const file = path.join(tmp, `doc${++count}.xml`);
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?><document>${body}</document>`);
  return execFileSync(java, ['-cp', path.join(engineLib, '*'), transformer, xsl, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
};
const flat = (html) => html.replace(/>\s+</g, '><').replace(/\s+/g, ' ');
const header = (html) => flat(html).replace(/^.*?class="wrapper">/, '').replace(/<p>New response.*$/, '');
const footer = (html) => {
  const text = flat(html);
  const start = text.indexOf('<br><br><br>');
  return start == -1 ? '' : text.slice(start);
};
const imgs = (html) => html.match(/<img\b[^>]*>/g) || [];
const logoImg = (html) => imgs(html).find((tag) => !/convertigo\.com/.test(tag));

const BODY = '<p>New response in your application:</p><p>Name: <b>Ada &amp; Bob</b></p>';
const SUMMARY = '<table><tr><td>Name</td><td>Ada</td></tr></table>';
// documents of before: no logo, a logo URL, a logo file (cid:), an empty body, a name with characters to escape
const CASES = {
  'no logo': { emailBodyPrefix: BODY, emailBodyTitle: '', formName: 'Visits', emailLogo: '', tableBody: SUMMARY },
  'a logo URL': { emailBodyPrefix: BODY, emailBodyTitle: '', formName: 'Visits', emailLogo: 'https://example.com/logo.png?a=1&b="2"', tableBody: SUMMARY },
  'a logo file': { emailBodyPrefix: BODY, emailBodyTitle: '', formName: 'Visits', emailLogo: 'cid:c8o-mail-logo-1@c8oforms', tableBody: '' },
  'an empty body': { emailBodyPrefix: '', emailBodyTitle: '', formName: 'Visits', emailLogo: ' ', tableBody: '' },
  'a name to escape': { emailBodyPrefix: BODY, emailBodyTitle: '', formName: 'R&D <Visits> "2026"', emailLogo: 'https://example.com/l.png', tableBody: SUMMARY },
  'no subtitle node': { emailBodyPrefix: BODY, formName: 'Visits', emailLogo: 'https://example.com/l.png', tableBody: SUMMARY },
};

for (const [name, nodes] of Object.entries(CASES)) {
  test(`without settings, the e-mail of before byte for byte: ${name}`, { skip }, () => {
    assert.equal(render(nodes), render(nodes, before));
  });
}

test('each setting at the value the template takes by default: the e-mail of before byte for byte', { skip }, () => {
  const defaults = { emailShowLogo: 'true', emailShowTitle: 'true', emailShowFooter: 'true', emailFooterAlign: 'center' };
  for (const nodes of [CASES['no logo'], CASES['a logo URL'], CASES['a logo file']]) {
    assert.equal(render({ ...nodes, ...defaults }), render(nodes, before));
  }
  // the title centered next to the logo, as before
  assert.equal(render({ ...CASES['a logo URL'], emailTitleAlign: 'center' }), render(CASES['a logo URL'], before));
});

const LOGO = CASES['a logo URL'];
test('emailShowLogo false: no logo, the header of an e-mail without logo', { skip }, () => {
  const html = render({ ...LOGO, emailShowLogo: 'false' });
  assert.equal(logoImg(html), undefined);
  assert.equal(header(html), header(render({ ...LOGO, emailLogo: '' }, before)));
});

test('emailLogoWidth alone: a width attribute, the height follows the image', { skip }, () => {
  const img = logoImg(render({ ...LOGO, emailLogoWidth: '120' }));
  assert.match(img, /\swidth="120"/);
  assert.doesNotMatch(img, /\sheight=/);
  assert.match(img, /style="display: block; width: 120px; height: auto; max-width: 100%;/);
});

test('emailLogoHeight alone: a height attribute, the width follows the image', { skip }, () => {
  const img = logoImg(render({ ...LOGO, emailLogoHeight: '64' }));
  assert.match(img, /\sheight="64"/);
  assert.doesNotMatch(img, /\swidth=/);
  assert.match(img, /style="display: block; height: 64px; width: auto;/);
});

test('both sizes: both attributes, for Outlook, and both in CSS', { skip }, () => {
  const img = logoImg(render({ ...LOGO, emailLogoWidth: '200', emailLogoHeight: '50' }));
  assert.match(img, /\swidth="200"/);
  assert.match(img, /\sheight="50"/);
  assert.match(img, /width: 200px; height: 50px;/);
});

test('a size that is not an integer of 1 to 600 pixels is the choice of the template (40 px high)', { skip }, () => {
  for (const value of ['0', '601', 'abc', '12.5', '-3', '1e2']) {
    const img = logoImg(render({ ...LOGO, emailLogoWidth: value, emailLogoHeight: value }));
    assert.match(img, /\sheight="40"/, value);
    assert.doesNotMatch(img, /\swidth=/, value);
  }
});

test('emailLogoAlt: the alternative text of the logo, escaped', { skip }, () => {
  const html = flat(render({ ...LOGO, emailLogoAlt: 'ACME & "co" <b>' }));
  // the HTML output escapes & and " in an attribute; < and > cannot end a quoted value
  assert.match(html, /alt="ACME &amp; &quot;co&quot; <b>" height="40" src="https:\/\/example\.com\/logo\.png/);
});

test('emailLogoAlign: the logo on its own line, aligned, the title under it', { skip }, () => {
  for (const align of ['left', 'center', 'right']) {
    const h = header(render({ ...LOGO, emailLogoAlign: align }));
    assert.match(h, new RegExp(`<tr><td style="vertical-align: middle; text-align: ${align};" align="${align}"><img style="display: inline-block; height: 40px;`));
    assert.match(h, /<\/td><\/tr><tr><td style="vertical-align: middle; text-align: center;" align="center"><h1 style="text-align: center;">Visits<\/h1>/);
    assert.doesNotMatch(h, /display:\s*flex/);
  }
});

test('emailShowTitle false: no title; the logo alone keeps its place', { skip }, () => {
  const withLogo = header(render({ ...LOGO, emailShowTitle: 'false' }));
  assert.doesNotMatch(withLogo, /<h1/);
  assert.match(withLogo, /<td style="vertical-align: middle; text-align: left;" align="left"><img /);
  const without = header(render({ ...CASES['no logo'], emailShowTitle: 'false' }));
  assert.doesNotMatch(without, /<h1|<img/);
});

test('emailTitle: the title instead of the name of the application, escaped', { skip }, () => {
  const html = render({ ...LOGO, emailTitle: 'Visit of <Ada> & Bob' });
  assert.match(header(html), /<h1>Visit of &lt;Ada&gt; &amp; Bob<\/h1>/);
  assert.doesNotMatch(html, /<h1>Visits/);
  const noLogo = header(render({ ...CASES['no logo'], emailTitle: 'Visit' }));
  assert.match(noLogo, /<td style="vertical-align: middle; text-align: center;" align="center"><h1 style="text-align: center;">Visit<\/h1>/);
  assert.doesNotMatch(noLogo, /display:\s*flex/);
});

test('emailTitleAlign: the title aligned, next to the logo or alone', { skip }, () => {
  assert.match(header(render({ ...LOGO, emailTitleAlign: 'right' })), /<td style="vertical-align: middle; text-align: right; width: 100%;"><h1>Visits<\/h1>/);
  assert.match(header(render({ ...CASES['no logo'], emailTitleAlign: 'left' })), /align="left"><h1 style="text-align: left;">Visits<\/h1>/);
});

test('emailBodyTitle: a subtitle under the title, escaped, aligned as the title; none when empty', { skip }, () => {
  const h = header(render({ ...LOGO, emailBodyTitle: 'Visit #12 <of> Ada', emailTitleAlign: 'right' }));
  assert.match(h, /<\/table><h2 style="text-align: right;">Visit #12 &lt;of&gt; Ada<\/h2>/);
  assert.doesNotMatch(header(render({ ...LOGO, emailBodyTitle: '   ' })), /<h2/);
});

test('emailShowFooter false: no footer at all', { skip }, () => {
  const html = render({ ...LOGO, emailShowFooter: 'false' });
  assert.doesNotMatch(html, /class="footer"|convertigo\.com|<br>/);
});

test('emailFooter: the footer of the step instead of the one of Convertigo, its HTML as the sequence cleaned it', { skip }, () => {
  const html = render({ ...LOGO, emailFooter: '<p>Sent by <b>ACME</b> &amp; co</p>' });
  assert.doesNotMatch(html, /convertigo\.com/);
  assert.match(footer(html), /<td style="font-family: sans-serif; font-size: 12px; line-height: 1.4; color: #666666; text-align: center; padding: 10px;" align="center"><p>Sent by <b>ACME<\/b> &amp; co<\/p><\/td>/);
});

test('emailFooterAlign: the footer aligned, the one of the step or the one of Convertigo', { skip }, () => {
  assert.match(footer(render({ ...LOGO, emailFooter: '<p>x</p>', emailFooterAlign: 'left' })), /text-align: left; padding: 10px;" align="left"><p>x<\/p>/);
  const convertigo = footer(render({ ...LOGO, emailFooterAlign: 'right' }));
  assert.match(convertigo, /convertigo\.com/);
  assert.equal((convertigo.match(/text-align: right;/g) || []).length, 4);
  assert.doesNotMatch(convertigo, /text-align: center;/);
});

test('an alignment that is not left, center or right is the choice of the template', { skip }, () => {
  assert.equal(render({ ...LOGO, emailFooterAlign: 'justify', emailTitleAlign: 'middle' }), render(LOGO, before));
});

test('every setting together', { skip }, () => {
  const html = render({
    ...CASES['a logo file'], emailBodyPrefix: BODY, emailBodyTitle: 'Subtitle',
    emailShowLogo: 'true', emailLogoWidth: '96', emailLogoHeight: '32', emailLogoAlign: 'center', emailLogoAlt: 'ACME',
    emailShowTitle: 'true', emailTitle: 'Report', emailTitleAlign: 'left',
    emailShowFooter: 'true', emailFooter: '<p>Footer</p>', emailFooterAlign: 'right',
  });
  const h = header(html);
  assert.match(h, /align="center"><img style="display: inline-block; width: 96px; height: 32px; max-width: 100%; border: 0; outline: none; text-decoration: none;" alt="ACME" height="32" width="96" src="cid:c8o-mail-logo-1@c8oforms"><\/td><\/tr><tr><td style="vertical-align: middle; text-align: left;" align="left"><h1 style="text-align: left;">Report<\/h1><\/td><\/tr><\/tbody><\/table><h2 style="text-align: left;">Subtitle<\/h2>/);
  assert.match(footer(html), /text-align: right; padding: 10px;" align="right"><p>Footer<\/p>/);
  assert.doesNotMatch(html, /convertigo\.com|display:\s*flex/);
});

test('the neutral template of the tests reads the same nodes as a custom template', { skip }, () => {
  const html = flat(render({ ...LOGO, emailLogoWidth: '96', emailTitle: 'Report', emailFooter: '<p>Footer</p>' }, neutral));
  assert.match(html, /<li>emailLogoWidth=96<\/li>/);
  assert.match(html, /<li>emailTitle=Report<\/li>/);
  assert.match(html, /<li>emailShowLogo=\(none\)<\/li>/);
  assert.match(html, /<li>emailBodyTitle=<\/li>/);
  assert.match(html, /<div id="layout-footer"><p>Footer<\/p><\/div>/);
});
