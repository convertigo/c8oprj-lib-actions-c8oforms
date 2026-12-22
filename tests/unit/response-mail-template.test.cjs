// node --test tests/unit/response-mail-template.test.cjs
// convertigo/C8oForms#2204: the standard template of the Send an email action (emails/responseMail2.xsl) shows the logo
// of the « Email header logo » setting (<emailLogo>) next to the name of the application, in a table and with an height
// attribute: Outlook ignores the size given in CSS and the display:flex the header had, so the logo came at its own size
// above the title. Without a logo the header is the one of before. The template runs in a java, transformed by the
// XMLUtils of an engine when its jars are there (C8O_ENGINE_LIB, its WEB-INF/lib, found in ~/convertigo-headless
// otherwise), as the engine sends the e-mail; with the XSLT of the JDK otherwise. Skipped without java (C8O_JAVA, else java).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '../..');
const template = path.join(root, 'emails/responseMail2.xsl');
const transformer = path.join(root, 'tests/fixtures/XslTransform.java');

// The jars of an engine (WEB-INF/lib): XMLUtils, Xalan and what they load.
const engineLib = process.env.C8O_ENGINE_LIB || path.join(os.homedir(), 'convertigo-headless/runtime/engine/war/WEB-INF/lib');
const hasEngine = fs.existsSync(engineLib) && fs.readdirSync(engineLib).some((name) => /^convertigo-engine-.*\.jar$/.test(name));
const classpath = hasEngine ? path.join(engineLib, '*') : null;
const headlessJava = path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java');
const java = process.env.C8O_JAVA || (fs.existsSync(headlessJava) ? headlessJava : 'java');
const hasJava = (() => {
  try {
    execFileSync(java, ['-version'], { stdio: 'ignore' });
    return true;
  } catch (e) {
    return false;
  }
})();
const skip = hasJava ? false : 'no java (C8O_JAVA)';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'response-mail-test-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let count = 0;
// The HTML of the e-mail for a document as forms_notify_response_simple_by_mail_simple builds it (a node left out when
// its value is undefined).
const render = (nodes, xsl = template) => {
  const body = Object.entries(nodes).filter(([, v]) => v !== undefined).map(([k, v]) => `<${k}>${xml(v)}</${k}>`).join('');
  const file = path.join(tmp, `doc${++count}.xml`);
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?><document>${body}</document>`);
  const args = classpath ? ['-cp', classpath, transformer, xsl, file] : [transformer, xsl, file];
  return execFileSync(java, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
};
const flat = (html) => html.replace(/>\s+</g, '><').replace(/\s+/g, ' ');
const base = {
  emailBodyPrefix: '<p>New response in your application:</p>',
  emailBodyTitle: '',
  formName: 'Visits',
  tableBody: '<table><tr><td>Name</td><td>Ada</td></tr></table>',
};
const LOGO = 'https://example.com/logo.png?size=1&v="2"';
const imgs = (html) => html.match(/<img\b[^>]*>/g) || [];
const headerImg = (html) => imgs(html).find((tag) => !/convertigo\.com/.test(tag));

test('the logo of the setting is in the header, with an height attribute for Outlook and a width that follows', { skip }, () => {
  const html = render({ ...base, emailLogo: LOGO });
  const img = headerImg(html);
  assert.ok(img, 'an image in the header');
  // the html output of Xalan writes a quote of an URL attribute as %22, the one of the JDK as &quot;
  assert.match(img, /src="https:\/\/example\.com\/logo\.png\?size=1&amp;v=(&quot;|%22)2(&quot;|%22)"/, 'the URL of the setting, escaped');
  assert.match(img, /\sheight="40"/, 'the height as an attribute: Outlook ignores it in CSS');
  assert.doesNotMatch(img, /\swidth="/, 'no width attribute: the width follows the height');
  const style = (img.match(/style="([^"]*)"/) || [])[1] || '';
  assert.match(style, /(^|;)\s*height:\s*40px/, 'the height in CSS too');
  assert.match(style, /(^|;)\s*width:\s*auto/, 'a proportional width');
  assert.match(style, /(^|;)\s*display:\s*block/);
  assert.match(style, /(^|;)\s*border:\s*0/);
});

test('the logo and the name of the application are side by side in a row of a table, not in a flex box', { skip }, () => {
  const html = flat(render({ ...base, emailLogo: LOGO }));
  assert.doesNotMatch(html, /display:\s*flex/, 'Outlook ignores display:flex');
  const row = html.match(/<tr\b[^>]*>(?:(?!<\/tr>).)*example\.com\/logo\.png(?:(?!<\/tr>).)*<\/tr>/);
  assert.ok(row, 'the logo in a row of a table');
  assert.match(row[0], /<td\b[^>]*>\s*<img\b[^>]*example\.com\/logo\.png[^>]*>\s*<\/td>\s*<td\b[^>]*>\s*<h1>Visits<\/h1>\s*<\/td>/, 'the logo, then the name');
  assert.ok(html.indexOf('example.com/logo.png') < html.indexOf('New response in your application'), 'the header before the body');
});

test('without a logo the header is the one of before', { skip }, () => {
  for (const emailLogo of [undefined, '', '   ']) {
    const html = flat(render({ ...base, emailLogo }));
    assert.equal(headerImg(html), undefined, `no image in the header (${JSON.stringify(emailLogo)})`);
    assert.equal(imgs(html).length, 1, 'only the logo of the footer');
    assert.match(html, /<div style="display:flex; align-items: center;"><div style="margin: 0 auto; flex-grow: 1; text-align: center;"><h1>Visits<\/h1><\/div><\/div><p>New response in your application:<\/p><table><tr><td>Name<\/td><td>Ada<\/td><\/tr><\/table>/);
  }
});

test('the body and the summary of the response are written as HTML, with or without a logo', { skip }, () => {
  for (const emailLogo of [LOGO, '']) {
    const html = render({ ...base, emailLogo });
    assert.match(html, /<p>New response in your application:<\/p>/);
    assert.match(html, /<table><tr><td>Name<\/td><td>Ada<\/td><\/tr><\/table>/);
  }
});

// convertigo/C8oForms#2240: a logo given as a file is embedded; <emailLogo> then holds its address cid:<Content-ID>, which
// the standard template (and the older responseMail.xsl, as a template of a customer that reads <emailLogo>) writes as is
test('a logo file embedded: the image of the header names it by cid:, in both templates', { skip }, () => {
  const cid = 'cid:c8o-mail-logo-0b5f6a52-3c1e-4b1a-9d1e-2f6e8a7c4d10@c8oforms';
  const img = headerImg(render({ ...base, emailLogo: cid }));
  assert.match(img, new RegExp(`src="${cid.replace(/[.]/g, '\\.')}"`));
  assert.match(img, /\sheight="40"/, 'the size attributes of #2204 stay');
  const older = render({ ...base, emailLogo: cid, emailBodyTitle: 'Title' }, path.join(root, 'emails/responseMail.xsl'));
  assert.ok(imgs(older).some((tag) => tag.includes(`src="${cid}"`)), 'responseMail.xsl');
});
