// node --test tests/security/mail-layout-footer.test.cjs
// convertigo/C8oForms#2243: the footer of a Send an email step is rich text the templates write as it is (as the body), so
// the sequence cleans it first (js/mail_layout.js) with the allowlist of C8Oforms.SanitizeEmailHtml: the tags, attributes,
// styles and addresses of an e-mail only. Whatever reaches the sequence (a value of the step, a value a respondent typed, a
// call that does not come from the viewer), the e-mail never holds a script, an event handler, a javascript:/data: address
// or a form. With the jsoup of the engine (Safelist), with a jsoup before 1.14 (Whitelist, the one C8Oforms brings on an
// engine without jsoup) and without any jsoup: then the footer is escaped text. Then through the template of the e-mail.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { run, skip } = require('../helpers/mail-layout-run.cjs');

const ATTACKS = [
  '<script>alert(1)</script><p>after</p>',
  '<img src=x onerror=alert(1)>',
  '<img src="https://example.com/a.png" onload="alert(1)">',
  '<a href="javascript:alert(1)">link</a>',
  '<a href=" JaVaScRiPt:alert(1)">link</a>',
  '<a href="java&#x09;script:alert(1)">link</a>',
  '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">link</a>',
  '<img src="data:image/svg+xml;base64,PHN2Zy8+">',
  '<p style="background-image: url(javascript:alert(1))">x</p>',
  '<p style="width: expression(alert(1))">x</p>',
  '<p style="behavior: url(x.htc); color: red">x</p>',
  '<svg onload=alert(1)><circle/></svg>',
  '<iframe src="https://example.com"></iframe>',
  '<object data="x.swf"></object><embed src="x.swf">',
  '<form action="https://evil.example"><input name="password"><button>Send</button></form>',
  '<style>body{display:none}</style><p>x</p>',
  '<meta http-equiv="refresh" content="0;url=https://evil.example">',
  '<base href="https://evil.example/">',
  '<p title="a" onclick="alert(1)">x</p>',
  '"><script>alert(1)</script>',
  '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
  '<div style="position: fixed; top: 0">over</div>',
];
const unsafe = (html) => {
  const found = [];
  if (/<\s*(script|iframe|object|embed|form|input|button|svg|math|style|meta|base|link)\b/i.test(html)) found.push('tag');
  if (/\son[a-z]+\s*=/i.test(html)) found.push('handler');
  if (/(javascript|vbscript|data)\s*:/i.test(html)) found.push('scheme');
  if (/expression\s*\(|url\s*\(|behavior|position/i.test(html)) found.push('css');
  return found;
};

// mixed: an 8.5 engine whose use() serves the jsoup 1.13.1 of the libs of C8Oforms (the footer was sent as text, the
// classes of two jsoup mixed in one call)
for (const jsoup of ['engine', 'old', 'mixed']) {
  test(`the footer is cleaned (${jsoup} jsoup): nothing that runs, loads or posts is left`, { skip: skip(jsoup) }, () => {
    const results = run(ATTACKS.map((html) => ({ fn: 'footer', args: [html] })), jsoup);
    results.forEach((result, i) => {
      assert.deepEqual(unsafe(result.value), [], `${ATTACKS[i]} -> ${result.value}`);
    });
    assert.equal(results[0].value, '<p>after</p>');
    assert.equal(results[2].value, '<img src="https://example.com/a.png">');
    assert.equal(results[10].value, '<p style="color: red">x</p>');
    // title is allowed on a and img only, as in C8Oforms.SanitizeEmailHtml
    assert.equal(results[18].value, '<p>x</p>');
  });

  test(`the footer of an e-mail keeps its formatting (${jsoup} jsoup)`, { skip: skip(jsoup) }, () => {
    const html = '<p style="text-align: center; color: #333333; font-size: 12px">Sent by <strong>ACME</strong> &amp; co<br>'
      + '<a href="https://example.com/privacy" target="_blank">Privacy</a> · <a href="mailto:help@example.com">Help</a></p>'
      + '<table width="100%"><tbody><tr><td style="padding: 4px">A</td></tr></tbody></table>';
    const [{ value }] = run([{ fn: 'footer', args: [html] }], jsoup);
    assert.equal(value, '<p style="text-align: center; color: #333333; font-size: 12px">Sent by <strong>ACME</strong> &amp; co<br>'
      + '<a href="https://example.com/privacy" target="_blank" rel="noopener noreferrer">Privacy</a> · '
      + '<a href="mailto:help@example.com" rel="noopener noreferrer">Help</a></p>'
      + '<table width="100%"><tbody><tr><td style="padding: 4px">A</td></tr></tbody></table>');
  });

  test(`a footer with nothing left to show gives no node (${jsoup} jsoup)`, { skip: skip(jsoup) }, () => {
    const results = run([
      { fn: 'nodes', args: [{ forms_mail_footer: '<script>alert(1)</script>' }] },
      { fn: 'nodes', args: [{ forms_mail_footer: '<p>&nbsp;</p><p> </p>' }] },
    ], jsoup);
    assert.deepEqual(results.map((result) => result.value), [[], []]);
  });
}

test('without jsoup the footer is escaped text, never the HTML sent', { skip: skip('none') }, () => {
  const results = run([
    ...ATTACKS.map((html) => ({ fn: 'footer', args: [html] })),
    { fn: 'footer', args: ['<p>Sent by <b>ACME</b> &amp; co</p><p>Line 2 <i>x</i> < 3</p>'] },
  ], 'none');
  results.slice(0, ATTACKS.length).forEach((result, i) => {
    assert.doesNotMatch(result.value, /<(?!br>)/, `${ATTACKS[i]} -> ${result.value}`);
  });
  assert.equal(results[ATTACKS.length].value, 'Sent by ACME &amp; co<br>Line 2 x &lt; 3');
  assert.match(results[ATTACKS.length].warnings[0], /no jsoup/);
});

test('a footer longer than 20000 characters is cut before it is cleaned', { skip: skip() }, () => {
  const [{ value, warnings }] = run([{ fn: 'footer', args: ['<p>' + 'a'.repeat(30000) + '</p>'] }]);
  assert.equal(value, '<p>' + 'a'.repeat(19997) + '</p>');
  assert.match(warnings[0], /longer than 20000/);
});

// through the template of the e-mail (emails/responseMail2.xsl, Xalan of the engine), as the sequence sends it
const root = path.join(__dirname, '../..');
const engineLib = process.env.C8O_ENGINE_LIB || path.join(os.homedir(), 'convertigo-headless/runtime/engine/war/WEB-INF/lib');
const hasEngine = fs.existsSync(engineLib) && fs.readdirSync(engineLib).some((name) => /^convertigo-engine-.*\.jar$/.test(name));
const headlessJava = path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java');
const java = process.env.C8O_JAVA || (fs.existsSync(headlessJava) ? headlessJava : 'java');
test('in the e-mail, the footer of an attacker shows no active content', { skip: skip() || (hasEngine ? false : 'no engine') }, () => {
  const results = run(ATTACKS.map((html) => ({
    fn: 'document',
    args: ['<document><emailBodyPrefix/><emailBodyTitle/><formName>Visits</formName><emailLogo/><tableBody/></document>', { forms_mail_footer: '<p>Footer</p>' + html }],
  })));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-footer-'));
  try {
    results.forEach((result, i) => {
      const file = path.join(tmp, `doc${i}.xml`);
      fs.writeFileSync(file, result.value);
      const html = execFileSync(java, ['-cp', path.join(engineLib, '*'), path.join(root, 'tests/fixtures/XslTransform.java'),
        path.join(root, 'emails/responseMail2.xsl'), file], { encoding: 'utf8' });
      const footer = html.slice(html.indexOf('class="footer"'));
      assert.match(footer, /<p>Footer<\/p>/);
      assert.deepEqual(unsafe(footer.replace(/<style>[\s\S]*?<\/style>/, '')), [], `${ATTACKS[i]} -> ${footer}`);
      assert.doesNotMatch(html, /<script|onerror|onload=|javascript:/i);
    });
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
