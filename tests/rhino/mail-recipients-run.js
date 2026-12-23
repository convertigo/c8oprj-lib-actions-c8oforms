// Runs who receives the e-mail of forms_notify_response_simple_by_mail_simple in Rhino with the JavaMail of a Convertigo
// engine (see tests/unit/mail-recipients.test.cjs): the step computeEmails and the function buildMail of SmtpStepSequence,
// read from the sequence as they are. For each job { to, cc, bcc, sender, owner, language } (a setting left out is not
// declared), one JSON line: the recipients by type, the headers written, the error answered, the log, the processor time.
// java -cp <dependencies jar> org.mozilla.javascript.tools.shell.Main tests/rhino/mail-recipients-run.js <lib dir> <jobs.json>
var libDir = arguments[0];
var readText = function (path) {
	return "" + new java.lang.String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)), "UTF-8");
};
var jobs = JSON.parse(readText(arguments[1]));
var yaml = readText(libDir + "/_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml");
var between = function (start, end, what) {
	var from = yaml.indexOf(start);
	var to = yaml.indexOf(end, from);
	if (from < 0 || to < 0) {
		throw what + " is no longer where the test reads it";
	}
	return yaml.substring(from + (start.charAt(start.length - 1) == "'" ? start.length : 0), to).split("\n").map(function (line) {
		return line.replace(/^ {4}/, "");
	}).join("\n").replace(/''/g, "'");
};
var computeEmails = between("↓computeEmails [steps.SimpleStep-1599570999655]: \n  expression: |\n    '", "'\n↓", "computeEmails");
var buildMailCode = between("    var buildMail = (message, log)=>{", "\n    }\n", "buildMail") + "\n}";
var condition = /↓IfNoMailRecipient [^\n]*\n  condition: ([^\n]+)\n/.exec(yaml)[1];

var SETTINGS = { to: "forms_mail_recipients_to", cc: "forms_mail_recipients_cc", bcc: "forms_mail_recipients_bcc", sender: "forms_mail_ADsender", owner: "forms_mail_owner", language: "c8oforms_language" };
var threads = java.lang.management.ManagementFactory.getThreadMXBean();
var run = function (job) {
	var logs = [];
	var log = { debug: function () {}, info: function () {}, warn: function (text) { logs.push("" + text); }, error: function (text) { logs.push("" + text); } };
	var names = ["log"];
	var values = [log];
	for (var key in SETTINGS) {
		if (job[key] !== undefined) {
			names.push(SETTINGS[key]);
			// the engine may hand over a Java string
			values.push(job.java ? new java.lang.String(job[key]) : job[key]);
		}
	}
	var before = threads.getCurrentThreadCpuTime();
	var computed = new Function(names, computeEmails + "\nreturn { recipients: jEmailRecipients, message: mailRecipientsMessage, stops: " + condition + " };").apply(null, values);
	var result = { stops: computed.stops, message: computed.message, logs: logs };
	if (!computed.stops) {
		var buildMail = new Function("sRecipients", "senderAddressObject", "sSubject", "sMessageText", "sContentType", "mailLogoContent", "bodyParts", buildMailCode + "\nreturn buildMail;")(
			computed.recipients, new javax.mail.internet.InternetAddress("studio@example.com"), "Visits", "<p>Hello</p>", "text/html; charset=UTF-8", null, new java.util.LinkedList());
		var message = buildMail(new javax.mail.internet.MimeMessage(javax.mail.Session.getInstance(new java.util.Properties())), log);
		["TO", "CC", "BCC"].forEach(function (type) {
			var list = message.getRecipients(javax.mail.Message.RecipientType[type]);
			result[type.toLowerCase()] = list == null ? [] : list.map(function (address) { return "" + address.getAddress(); });
		});
		result.names = message.getAllRecipients().map(function (address) { return address.getPersonal() == null ? null : "" + address.getPersonal(); });
		// what a mail server receives: every header but Bcc
		message.saveChanges();
		var out = new java.io.ByteArrayOutputStream();
		message.writeTo(out, ["Bcc", "Content-Length"]);
		result.headers = ("" + out.toString("UTF-8")).split("\r\n\r\n")[0];
	}
	result.cpu = Math.round((threads.getCurrentThreadCpuTime() - before) / 1e6);
	return result;
};
print(JSON.stringify(jobs.map(run)));
