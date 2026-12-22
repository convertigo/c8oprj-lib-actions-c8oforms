// convertigo/C8oForms#2240 The logo of the header of a "Send an email" action (forms_notify_response_simple_by_mail_simple)
// given as an image file of the application, embedded in the e-mail: no mail client has to download it.
//
// The caller (C8Oforms) reads the file from the attachments of the application and hands it over in mail_logo_file, a JSON
// {"path", "name"}, inside the folder it made for this e-mail (mail_files_dir: <java.io.tmpdir>/c8o-mail-files-<random
// UUID>), as it does for mail_files. The sequence never reads a path or an address from anywhere else, and never downloads
// the URL of forms_mail_logo.
// - read(): the file accepted, read and deleted at once (it is the caller's copy), or null with a warning in the log: a
//   file outside that folder, larger than MAX_BYTES, or that is not a PNG, JPEG or GIF image (told by its first bytes,
//   never by its name) gives no logo; the e-mail is sent without it.
// - cite(): <emailLogo> of the document the template transforms holds "cid:<Content-ID>", so a template that reads
//   <emailLogo> (the standard one, or one of a customer) shows the embedded image.
// - content(): the body of the message, multipart/related { HTML, image } alone, or inside multipart/mixed before the
//   attachments: the image is an inline part with its Content-ID, never one of the attachments.
// Without mail_logo_file nothing here runs: the e-mail is built as before. Plain ES5 for the engine (Rhino); the node tests
// (tests/unit/mail-logo.test.cjs) and the Rhino test (tests/rhino/mail-logo-run.js) run this same file.
var c8oMailLogo = (function () {
	var MAX_BYTES = 1048576;
	var FOLDER = /^c8o-mail-files-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
	// the formats mail clients show; never SVG nor WebP
	var FORMATS = [
		{ type: "image/png", extension: "png", magic: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] },
		{ type: "image/jpeg", extension: "jpg", magic: [0xFF, 0xD8, 0xFF] },
		{ type: "image/gif", extension: "gif", magic: [0x47, 0x49, 0x46, 0x38] }
	];
	var PREFIX = "[forms_notify_response_simple_by_mail_simple] ";

	var text = function (value) {
		return value == null ? "" : ("" + value);
	};

	// The format of an image from its first bytes (a list of numbers 0-255 or a Java byte[]), or null.
	var sniff = function (bytes) {
		if (bytes == null) {
			return null;
		}
		for (var f = 0; f < FORMATS.length; f++) {
			var magic = FORMATS[f].magic;
			if (bytes.length < magic.length) {
				continue;
			}
			var same = true;
			for (var i = 0; i < magic.length && same; i++) {
				same = ((bytes[i] + 256) % 256) == magic[i];
			}
			if (same) {
				return FORMATS[f];
			}
		}
		return null;
	};

	// The name of the image in the e-mail: the name the author gave, without a path nor control characters, with the
	// extension of its real format; "logo.<extension>" when nothing is left.
	var fileName = function (name, format) {
		var value = text(name);
		value = value.substring(Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\")) + 1);
		value = value.replace(/[\u0000-\u001f\u007f"\\\/:*?<>|]/g, " ");
		value = value.replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "");
		var dot = value.lastIndexOf(".");
		var base = (dot > 0 ? value.substring(0, dot) : value).replace(/\s+$/, "");
		if (base.length > 100) {
			base = base.substring(0, 100);
		}
		return (base == "" ? "logo" : base) + "." + format.extension;
	};

	// The value of mail_logo_file read: { path, name } or null (empty, or not a JSON object with a path).
	var parse = function (value) {
		var raw = text(value).replace(/^\s+|\s+$/g, "");
		if (raw == "" || raw == "null" || raw == "undefined") {
			return { empty: true };
		}
		var entry = null;
		try {
			entry = JSON.parse(raw);
		}
		catch (e) {
			entry = null;
		}
		if (entry == null || typeof entry != "object" || entry instanceof Array || text(entry.path) == "") {
			return { invalid: true };
		}
		return { path: text(entry.path), name: text(entry.name) };
	};

	// The canonical folder of this e-mail (mail_files_dir), or null.
	var folderOf = function (value, tmp) {
		try {
			var given = text(value).replace(/^\s+|\s+$/g, "");
			if (given == "") {
				return null;
			}
			var folder = new java.io.File(given);
			if (!folder.isAbsolute()) {
				return null;
			}
			folder = folder.getCanonicalFile();
			return folder.isDirectory() && FOLDER.test(text(folder.getName())) && tmp.equals(folder.getParentFile()) ? folder : null;
		}
		catch (e) {
			return null;
		}
	};

	// The logo handed over in mail_logo_file: { bytes, type, name, cid } or null, the file deleted once read; the folder of
	// the e-mail deleted too when nothing else is left in it (no mail_files). A file the sequence refuses is never deleted.
	// readBytes(file) (a Java byte[] in the engine) and uuid() are given by the tests; the engine uses java.nio and
	// java.util.UUID.
	var read = function (value, dirValue, log, io) {
		var entry = parse(value);
		if (entry.empty) {
			return null;
		}
		var warn = function (message) {
			if (log != null) {
				log.warn(PREFIX + message + ": the e-mail is sent without its logo");
			}
			return null;
		};
		if (entry.invalid) {
			return warn("the logo file is not given as {path, name}");
		}
		io = io || {};
		var file = null;
		var folder = null;
		try {
			var tmp = new java.io.File(java.lang.System.getProperty("java.io.tmpdir")).getCanonicalFile();
			folder = folderOf(dirValue, tmp);
			var given = new java.io.File(entry.path);
			if (folder != null && given.isAbsolute()) {
				given = given.getCanonicalFile();
				if (given.isFile() && folder.equals(given.getParentFile())) {
					file = given;
				}
			}
		}
		catch (e) {
			file = null;
		}
		if (file == null) {
			return warn("the logo file is not in the folder of this e-mail");
		}
		var bytes = null;
		var size = +file.length();
		try {
			if (size > 0 && size <= MAX_BYTES) {
				bytes = io.readBytes != null ? io.readBytes(file) : java.nio.file.Files.readAllBytes(file.toPath());
			}
		}
		catch (e) {
			bytes = null;
		}
		finally {
			// the caller's copy, taken over: deleted whether it is used or not, then its folder if it is empty
			try {
				file["delete"]();
			}
			catch (e) {
			}
			try {
				folder["delete"]();
			}
			catch (e) {
			}
		}
		if (size > MAX_BYTES) {
			return warn("the logo file weighs " + size + " bytes, " + MAX_BYTES + " at most");
		}
		if (bytes == null || bytes.length == 0) {
			return warn("the logo file cannot be read");
		}
		var format = sniff(bytes);
		if (format == null) {
			return warn("the logo file is not a PNG, JPEG or GIF image");
		}
		var id = io.uuid != null ? io.uuid() : text(java.util.UUID.randomUUID().toString());
		return { bytes: bytes, type: format.type, name: fileName(entry.name, format), cid: "c8o-mail-logo-" + id + "@c8oforms" };
	};

	// <emailLogo> of the document the template reads holds the address of the embedded image.
	var cite = function (document, logo) {
		var list = document.getElementsByTagName("emailLogo");
		var count = list.getLength();
		for (var i = 0; i < count; i++) {
			list.item(i).setTextContent("cid:" + logo.cid);
		}
		return count;
	};

	// The inline part of the image, built before the HTML so that a failure leaves the e-mail as it was.
	var imagePart = function (logo) {
		var part = new javax.mail.internet.MimeBodyPart();
		part.setDataHandler(new javax.activation.DataHandler(new javax.mail.util.ByteArrayDataSource(logo.bytes, logo.type)));
		part.setContentID("<" + logo.cid + ">");
		part.setDisposition("inline");
		// encoded as the names of the attachments (RFC 2047): JavaMail 1.4 of the engine writes a name as it is
		part.setFileName("" + javax.mail.internet.MimeUtility.encodeText(logo.name, "UTF-8", "B"));
		part.setHeader("Content-Transfer-Encoding", "base64");
		return part;
	};

	// The content of the message: multipart/related { the HTML, the image }, inside multipart/mixed before the attachments
	// (bodyParts, a java.util.List of MimeBodyPart) when there are some.
	var content = function (html, contentType, image, bodyParts) {
		// its root is the HTML: type="text/html" (RFC 2387), with the boundary JavaMail adds
		var related = new javax.mail.internet.MimeMultipart("related; type=\"text/html\"");
		var htmlPart = new javax.mail.internet.MimeBodyPart();
		htmlPart.setContent(html, contentType);
		related.addBodyPart(htmlPart);
		related.addBodyPart(image);
		if (bodyParts == null || bodyParts.size() == 0) {
			return related;
		}
		var mixed = new javax.mail.internet.MimeMultipart();
		var holder = new javax.mail.internet.MimeBodyPart();
		holder.setContent(related);
		mixed.addBodyPart(holder);
		for (var i = 0; i < bodyParts.size(); i++) {
			mixed.addBodyPart(bodyParts.get(i));
		}
		return mixed;
	};

	return {
		MAX_BYTES: MAX_BYTES,
		sniff: sniff,
		fileName: fileName,
		parse: parse,
		read: read,
		cite: cite,
		imagePart: imagePart,
		content: content
	};
})();
