// Runs the JavaScript steps of forms_notify_response_simple_by_mail_simple in Rhino with the JavaMail of a Convertigo engine,
// in their order (see tests/unit/mail-flow.test.cjs): computeEmails, CheckMailFiles, SmtpStepSequence, and every step that
// answers an error (an If holding an XMLErrorStep), read from the sequence as they are. The steps that make the table of the
// answers and the logo are left out. For each job { step, vars, files } (files: names written in the folder of the sequence and
// attached), one line of JSON: the error step reached or null, the log, the files left, the time.
// java -cp <dependencies jar> org.mozilla.javascript.tools.shell.Main tests/rhino/mail-flow-run.js <lib dir> <jobs.json> <smtp port>
var libDir = arguments[0];
var port = arguments[2];
var readText = function (path) {
	return "" + new java.lang.String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)), "UTF-8");
};
var jobs = JSON.parse(readText(arguments[1]));
var yaml = readText(libDir + "/_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml");
var RUN = ["computeEmails", "CheckMailFiles", "SmtpStepSequence"];
var body = "";
var found = [];
yaml.split(/\n(?=↓)/).forEach(function (block) {
	var header = /^↓(\w+) \[steps\.(\w+)-/.exec(block);
	if (header == null) {
		return;
	}
	if (header[2] == "IfStep" && block.indexOf("[steps.XMLErrorStep-") != -1) {
		body += "\nif (" + /\n  condition: ([^\n]+)/.exec(block)[1] + ") { return \"" + header[1] + "\"; }\n";
	}
	else if (header[2] == "SimpleStep" && RUN.indexOf(header[1]) != -1) {
		found.push(header[1]);
		body += "\n" + /\n  expression: \|\n    '([\s\S]*)'(?:\n|$)/.exec(block)[1].replace(/\n {4}/g, "\n").replace(/''/g, "'") + "\n";
	}
});
if (found.join() != RUN.join()) {
	throw "the steps are no longer where the test reads them: " + found.join();
}

var folder = java.nio.file.Files.createTempDirectory("mail-flow-").toFile();
var results = jobs.map(function (job) {
	var logs = [];
	var add = function (level) { return function (text) { logs.push(level + " " + text); }; };
	var scope = {
		log: { debug: function () {}, info: function () {}, warn: add("warn"), error: add("error") },
		// what the engine gives to the steps
		context: { getProjectDirectory: function () { return libDir; }, outputDocument: javax.xml.parsers.DocumentBuilderFactory.newInstance().newDocumentBuilder().newDocument() },
		com: { twinsoft: { convertigo: { engine: {
			Engine: { theApp: { filePropertyManager: { getFilepathFromProperty: function (path) { return path; } },
				databaseObjectsManager: { getOriginalProjectByName: function (name) { return { getName: function () { return name; } }; } } } },
			util: { XMLUtils: { getNewTransformer: function () { return javax.xml.transform.TransformerFactory.newInstance().newTransformer(); } } }
		} } } },
		// what the steps left out give
		signatures: [], attachmentsArray: (job.files || []).map(function (name) { return { name: name }; }), attachPath: folder + "/",
		jEmailSubject: "Visits", mailLogo: null,
		// the settings of the server
		xslFilepath: "", smtpServer: "127.0.0.1", smtpPort: port, smtpAuthType: "None", smtpUsername: "", smtpPassword: "", sslProtocols: "TLSv1.2",
		sSender: "studio@example.com", forms_mail_sender_alias: ""
	};
	(job.files || []).forEach(function (name) {
		java.nio.file.Files.write(new java.io.File(folder, name).toPath(), new java.lang.String("content").getBytes("UTF-8"));
	});
	if (job.step !== undefined) {
		scope.currentAction = JSON.stringify({ type: "submit", name: job.step });
	}
	for (var name in job.vars) {
		scope[name] = job.vars[name];
	}
	var names = Object.keys(scope);
	var start = java.lang.System.currentTimeMillis();
	var error = new Function(names, body + "\nreturn null;").apply(null, names.map(function (name) { return scope[name]; }));
	var time = java.lang.System.currentTimeMillis() - start;
	return { error: error, logs: logs, time: time };
});
// the e-mails leave in their own threads
var threads = java.lang.Thread.getAllStackTraces().keySet().toArray();
for (var i = 0; i < threads.length; i++) {
	if (threads[i] !== java.lang.Thread.currentThread() && !threads[i].isDaemon() && /^Thread-/.test("" + threads[i].getName())) {
		threads[i].join(20000);
	}
}
var left = folder.list().map(function (name) { return "" + name; });
folder.listFiles().forEach(function (file) { file["delete"](); });
folder["delete"]();
print(JSON.stringify({ results: results, left: left }));
