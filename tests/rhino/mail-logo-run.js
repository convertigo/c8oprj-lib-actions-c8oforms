// Builds the message of forms_notify_response_simple_by_mail_simple in Rhino with the JavaMail of a Convertigo engine (see
// tests/unit/mail-logo-mime.test.cjs): the attachments as the step SmtpStepSequence adds them, the logo of js/mail_logo.js,
// then the code of the step that sets the content of the message ("//Adding content", read from the sequence as it is).
// The message is written, read back, and described as JSON on the last line: its tree of parts, then its raw text.
// java -cp <dependencies jar> org.mozilla.javascript.tools.shell.Main tests/rhino/mail-logo-run.js <lib dir> <job.json>
var libDir = arguments[0];
var readText = function (path) {
	return "" + new java.lang.String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)), "UTF-8");
};
var job = JSON.parse(readText(arguments[1]));
load(libDir + "/js/mail_logo.js");

// the code of the step that sets the content of the message, as the sequence holds it
var yaml = readText(libDir + "/_c8oProject/sequences/forms_notify_response_simple_by_mail_simple.yaml");
var start = yaml.indexOf("    		//Adding content\n");
var end = yaml.indexOf("    	} catch (e1) {", start);
if (start < 0 || end < 0) {
	throw "the content of the message is no longer set where the test reads it";
}
var block = yaml.substring(start, end).split("\n").map(function (line) {
	return line.substring(4);
}).join("\n").replace(/''/g, "'");
var setContent = new Function("ret", "bodyParts", "sMessageText", "sContentType", "mailLogoContent", block);

// the handlers the thread of the step registers before it builds the message
var mc = javax.activation.CommandMap.getDefaultCommandMap();
mc.addMailcap("text/html;; x-java-content-handler=com.sun.mail.handlers.text_html");
mc.addMailcap("text/xml;; x-java-content-handler=com.sun.mail.handlers.text_xml");
mc.addMailcap("text/plain;; x-java-content-handler=com.sun.mail.handlers.text_plain");
mc.addMailcap("multipart/*;; x-java-content-handler=com.sun.mail.handlers.multipart_mixed");
mc.addMailcap("multipart/mixed;; x-java-content-handler=com.sun.mail.handlers.multipart_mixed");
var session = javax.mail.Session.getInstance(new java.util.Properties());
var message = new javax.mail.internet.MimeMessage(session);
message.setFrom(new javax.mail.internet.InternetAddress("sender@example.com"));
message.addRecipient(javax.mail.Message.RecipientType.TO, new javax.mail.internet.InternetAddress("to@example.com"));
message.setSubject("Visits");

// the attachments, as the step adds them (bodyParts)
var mailFileName = function (name) {
	return "" + javax.mail.internet.MimeUtility.encodeText("" + name, "UTF-8", "B");
};
var bodyParts = new java.util.LinkedList();
for (var i = 0; i < job.attachments.length; i++) {
	var part = new javax.mail.internet.MimeBodyPart();
	part.attachFile(new java.io.File(job.attachments[i].file));
	part.setFileName(mailFileName(job.attachments[i].name));
	bodyParts.add(part);
}
var logo = null;
var mailLogoContent = null;
if (job.logo != null) {
	logo = { bytes: java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(job.logo.file)), type: job.logo.type, name: job.logo.name, cid: job.logo.cid };
	mailLogoContent = c8oMailLogo.content(job.html, job.contentType, c8oMailLogo.imagePart(logo), bodyParts);
}
setContent(message, bodyParts, job.html, job.contentType, mailLogoContent);
message.saveChanges();
var out = new java.io.ByteArrayOutputStream();
message.writeTo(out);
var raw = "" + new java.lang.String(out.toByteArray(), "UTF-8");

var header = function (part, name) {
	var values = part.getHeader(name);
	return values == null ? null : "" + values[0];
};
var describe = function (part) {
	var type = ("" + part.getContentType()).split(";")[0].replace(/\s+/g, "").toLowerCase();
	var node = { type: type, disposition: part.getDisposition() == null ? null : "" + part.getDisposition(), contentId: header(part, "Content-ID"),
		fileName: part.getFileName() == null ? null : "" + javax.mail.internet.MimeUtility.decodeText(part.getFileName()),
		encoding: header(part, "Content-Transfer-Encoding"), contentType: "" + part.getContentType() };
	var content = part.getContent();
	if (content instanceof javax.mail.Multipart) {
		node.parts = [];
		for (var p = 0; p < content.getCount(); p++) {
			node.parts.push(describe(content.getBodyPart(p)));
		}
	}
	else if (type.indexOf("text/") == 0) {
		node.text = "" + content;
	}
	else {
		var input = part.getInputStream();
		var bytes = new java.io.ByteArrayOutputStream();
		var buffer = java.lang.reflect.Array.newInstance(java.lang.Byte.TYPE, 4096);
		var n;
		while ((n = input.read(buffer)) > 0) {
			bytes.write(buffer, 0, n);
		}
		node.size = bytes.size();
		node.base64 = "" + java.util.Base64.getEncoder().encodeToString(bytes.toByteArray());
	}
	return node;
};
var read = new javax.mail.internet.MimeMessage(session, new java.io.ByteArrayInputStream(out.toByteArray()));
print(JSON.stringify({ tree: describe(read), raw: raw }));
