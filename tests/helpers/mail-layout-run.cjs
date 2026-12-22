// Runs tests/rhino/mail-layout-run.js (js/mail_layout.js in the Rhino of a Convertigo engine) for the tests of the layout
// settings of the Send an email action. The jars: the dependencies jar of an engine (C8O_DEPENDENCIES_JAR, found in
// ~/convertigo-headless otherwise) and a jsoup: "engine" (the jsoup of the engine, 1.22.1 on 8.5: Safelist), "old" (a jsoup
// before 1.14, Whitelist: C8O_JSOUP_OLD, else the jsoup-1.13.1.jar C8Oforms brings in its libs folder, found in a
// ~/convertigo-headless instance), "none", or "mixed": the jsoup of the engine, and use() serving each class from the first of
// two jars that holds it, the old jsoup then the one of the engine (as on an 8.5 engine where the libs of C8Oforms hold jsoup
// 1.13.1: Jsoup comes from it, Safelist, which it lacks, from another jsoup).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '../..');
const lib = path.join(os.homedir(), 'convertigo-headless/runtime/engine/war/WEB-INF/lib');
const inLib = (pattern) => (fs.existsSync(lib) ? fs.readdirSync(lib).find((name) => pattern.test(name)) : null);
const dependencies = process.env.C8O_DEPENDENCIES_JAR || (inLib(/^dependencies-.*\.jar$/) ? path.join(lib, inLib(/^dependencies-.*\.jar$/)) : null);
const engineJsoup = process.env.C8O_JSOUP_JAR || (inLib(/^jsoup-.*\.jar$/) ? path.join(lib, inLib(/^jsoup-.*\.jar$/)) : null);
const oldJsoup = (() => {
  if (process.env.C8O_JSOUP_OLD) {
    return process.env.C8O_JSOUP_OLD;
  }
  const instances = path.join(os.homedir(), 'convertigo-headless/instances');
  if (!fs.existsSync(instances)) {
    return null;
  }
  for (const name of fs.readdirSync(instances)) {
    const jar = path.join(instances, name, 'workspace/projects/C8Oforms/libs/jsoup-1.13.1.jar');
    if (fs.existsSync(jar)) {
      return jar;
    }
  }
  return null;
})();
const headlessJava = path.join(os.homedir(), 'convertigo-headless/runtime/jre/bin/java');
const java = process.env.C8O_JAVA || (fs.existsSync(headlessJava) ? headlessJava : 'java');
const jars = { engine: engineJsoup, old: oldJsoup, none: '', mixed: engineJsoup };
const skip = (jsoup = 'engine') => {
  if (dependencies == null || !fs.existsSync(dependencies)) {
    return 'no Convertigo dependencies jar (C8O_DEPENDENCIES_JAR)';
  }
  if (jsoup != 'none' && (jars[jsoup] == null || !fs.existsSync(jars[jsoup]))) {
    return `no ${jsoup} jsoup jar`;
  }
  if (jsoup == 'mixed' && (oldJsoup == null || !fs.existsSync(oldJsoup))) {
    return 'no old jsoup jar';
  }
  return false;
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-layout-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
let count = 0;
// the results of the calls [{fn, args}] in Rhino: [{value, warnings}]
const run = (calls, jsoup = 'engine') => {
  const file = path.join(tmp, `job${++count}.json`);
  fs.writeFileSync(file, JSON.stringify({ calls, useJars: jsoup == 'mixed' ? [oldJsoup, engineJsoup] : null }));
  const classpath = [dependencies, jars[jsoup]].filter(Boolean).join(path.delimiter);
  const out = execFileSync(java, ['-Djava.awt.headless=true', '-cp', classpath, 'org.mozilla.javascript.tools.shell.Main',
    path.join(root, 'tests/rhino/mail-layout-run.js'), root, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const lines = out.trim().split('\n');
  return JSON.parse(lines[lines.length - 1]);
};
const one = (fn, args, jsoup) => run([{ fn, args }], jsoup)[0];

module.exports = { run, one, skip };
