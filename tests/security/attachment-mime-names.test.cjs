// node --test tests/security/attachment-mime-names.test.cjs
// The name of each file attached by Send an email (forms_notify_response_simple_by_mail_simple) goes through mailFileName,
// which encodes a name with other characters than ASCII in UTF-8 (RFC 2047). JavaMail 1.4 of the engine writes a file
// name as it is otherwise: "Capture d’écran 2026-11-26 à 16.37.12.png" became the bytes 0x19 (a control character), 0xE9
// and 0xE0 in the header of the attachment, and mail clients showed the file under a garbled name or not at all.
// The second test runs mailFileName in a real Rhino engine with JavaMail 1.4.7, as the engine does: jars from JAVAMAIL_JARS
// and RHINO_JARS (classpaths) or the Gradle caches; skipped when java, Rhino or JavaMail is not available.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const yaml = fs.readFileSync(path.join(__dirname, '../../_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml'), 'utf8');
// without the commented-out code of the sequence
const code = yaml.split('\n').filter((line) => !/^\s*\/\//.test(line)).join('\n');
const helper = code.match(/var mailFileName = function \(name\) \{[\s\S]*?\n\s*\};/);

test('every attached file of the mail action is named through mailFileName', () => {
  assert.ok(helper, 'mailFileName is defined in the SMTP step');
  assert.match(helper[0], /javax\.mail\.internet\.MimeUtility\.encodeText\("" \+ name, "UTF-8", "B"\)/);
  const calls = [...code.matchAll(/\.setFileName\(([^;\n]*)\);/g)].map((m) => m[1]);
  assert.ok(calls.length >= 1, 'the SMTP step names its attachments');
  for (const argument of calls) {
    assert.match(argument, /^mailFileName\(/, `a file name is set without mailFileName: ${argument}`);
  }
});

function findJars(root, patterns) {
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 8 || found.length === patterns.length) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else {
        const index = patterns.findIndex((pattern) => pattern.test(entry.name));
        if (index >= 0 && found[index] == null) found[index] = full;
      }
    }
  };
  walk(root, 0);
  return found.filter(Boolean).length === patterns.length ? found.join(path.delimiter) : null;
}

function classpath() {
  const gradle = path.join(os.homedir(), '.gradle/caches/modules-2/files-2.1');
  const rhino = process.env.RHINO_JARS || findJars(path.join(gradle, 'org.mozilla'), [/^rhino-1\.[0-9.]+\.jar$/, /^rhino-tools-1\.[0-9.]+\.jar$/]);
  // JavaMail 1.4.7, the version of the engine, and the activation framework it needs on Java 11 and later
  const mail = process.env.JAVAMAIL_JARS || findJars(path.join(gradle, 'javax.mail/mail/1.4.7'), [/^mail-1\.4\.7\.jar$/]);
  const activation = process.env.JAVAMAIL_JARS ? '' : findJars(path.join(gradle, 'javax.activation/activation'), [/^activation-1\.1(\.1)?\.jar$/]);
  return rhino && mail && activation != null ? [rhino, mail, activation].filter(Boolean).join(path.delimiter) : null;
}

const javaAvailable = spawnSync('java', ['-version']).status === 0;
const jars = javaAvailable ? classpath() : null;

// the filename of each part, as a mail client reads it: unfolded, RFC 2047 encoded words decoded
function filenames(eml) {
  const decode = (value) => value.replace(/=\?UTF-8\?B\?([A-Za-z0-9+/=]*)\?=\s*/gi, (_, b64) => `\u0000${b64}\u0000`)
    .replace(/(?:\u0000[A-Za-z0-9+/=]*\u0000)+/g, (run) => Buffer.concat(run.split('\u0000').filter(Boolean)
      .map((b64) => Buffer.from(b64, 'base64'))).toString('utf8')).trim();
  const headers = eml.replace(/\r\n[ \t]+/g, ' ');
  return [...headers.matchAll(/Content-Disposition: attachment;\s*filename="?([^"\r\n]*)"?/g)].map((m) => decode(m[1]));
}

test('a real JavaMail 1.4.7 in Rhino writes the names in ASCII and a mail client reads them back', { skip: jars == null && 'java, Rhino or JavaMail 1.4.7 is not available' }, () => {
  const names = ['agenda-test.csv', 'Capture d’écran 2026-11-26 à 16.37.12.png', 'été_2026 (copie).pdf',
    'Relevé de compte très long, avec des accents éàüç et assez de texte pour plier la ligne.pdf', '合同.pdf'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-names-'));
  try {
    const script = path.join(dir, 'names.js');
    fs.writeFileSync(script, `${helper[0]}
var names = ${JSON.stringify(names)};
var write = function (encode) {
  var message = new javax.mail.internet.MimeMessage(javax.mail.Session.getInstance(new java.util.Properties()));
  var multipart = new javax.mail.internet.MimeMultipart();
  for (var i = 0; i < names.length; i++) {
    var part = new javax.mail.internet.MimeBodyPart();
    part.setText("x");
    part.setDisposition("attachment");
    part.setFileName(encode ? mailFileName(names[i]) : names[i]);
    multipart.addBodyPart(part);
  }
  message.setContent(multipart);
  message.saveChanges();
  var out = new java.io.ByteArrayOutputStream();
  message.writeTo(out);
  return java.util.Base64.getEncoder().encodeToString(out.toByteArray());
};
print(write(true));
print(write(false));
`, 'utf8');
    const run = spawnSync('java', ['-Dfile.encoding=UTF-8', '-cp', jars, 'org.mozilla.javascript.tools.shell.Main', '-encoding', 'UTF-8', script], { encoding: 'utf8', timeout: 60_000 });
    assert.equal(run.status, 0, run.stderr);
    const [encoded, raw] = run.stdout.trim().split(/\s+/).map((b64) => Buffer.from(b64, 'base64'));
    // with mailFileName: only printable ASCII, and every name read back as it was
    assert.ok(![...encoded].some((byte) => byte > 0x7e || (byte < 0x20 && byte !== 0x0d && byte !== 0x0a && byte !== 0x09)),
      'the message holds bytes outside printable ASCII');
    assert.deepEqual(filenames(encoded.toString('latin1')), names);
    // an ASCII name is unchanged
    assert.match(encoded.toString('latin1'), /filename=agenda-test\.csv/);
    // without it (as before): the name of the screenshot holds a control character and bytes that are not UTF-8
    assert.ok(raw.includes(Buffer.from([0x64, 0x19, 0xe9, 0x63])), 'JavaMail 1.4.7 writes the raw name (d, 0x19, 0xE9, c)');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
