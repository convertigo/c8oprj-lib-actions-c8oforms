// The PDF side of forms_fill_PDF and pdf_template_fields, with the PDFBox 3 of the Convertigo engine (Rhino, ES5).
// js/fill_pdf.js decides what each field gets; this file reads the template, writes the fields and saves the PDF.
// Nothing here logs a value of a response: only names of fields, codes and counts.
var c8oFillPdfBox = (function () {
	var pdfbox = Packages.org.apache.pdfbox;
	var fontbox = Packages.org.apache.fontbox;
	var text = function (value) {
		return value == null ? "" : "" + value;
	};
	var javaMessage = function (e) {
		var error = e != null && e.javaException != null ? e.javaException : e;
		try {
			return text(error.getClass().getSimpleName()) + ": " + text(error.getMessage());
		}
		catch (ignored) {
			return text(error);
		}
	};

	var typeOf = function (field) {
		switch (text(field.getClass().getSimpleName())) {
			case "PDTextField": return "text";
			case "PDCheckBox": return "checkbox";
			case "PDRadioButton": return "radio";
			case "PDListBox": return "list";
			case "PDComboBox": return "combo";
			case "PDPushButton": return "button";
			case "PDSignatureField": return "signature";
			default: return "other";
		}
	};
	var strings = function (collection) {
		var result = [];
		if (collection != null) {
			var it = collection.iterator();
			while (it.hasNext()) {
				result.push(text(it.next()));
			}
		}
		return result;
	};
	// { name, type, onValues, options, multi, editable } of a terminal field, as js/fill_pdf.js plan reads it
	var describe = function (field) {
		var info = { name: text(field.getFullyQualifiedName()), type: typeOf(field), onValues: [], options: [], multi: false, editable: false };
		try {
			if (info.type == "checkbox") {
				info.onValues = [text(field.getOnValue())];
			}
			else if (info.type == "radio") {
				var exports = strings(field.getExportValues());
				info.onValues = exports.length > 0 ? exports : strings(field.getOnValues());
			}
			else if (info.type == "list" || info.type == "combo") {
				var values = strings(field.getOptionsExportValues());
				var labels = strings(field.getOptionsDisplayValues());
				for (var i = 0; i < values.length; i++) {
					info.options.push({ value: values[i], label: labels[i] != null ? labels[i] : values[i] });
				}
				info.multi = field.isMultiSelect() == true;
				info.editable = info.type == "combo" && field.isEdit() == true;
			}
		}
		catch (e) {
			// a field the PDF describes badly keeps no option
		}
		return info;
	};
	var terminalFields = function (form) {
		var result = [];
		var it = form.getFieldTree().iterator();
		while (it.hasNext()) {
			var field = it.next();
			if (field instanceof pdfbox.pdmodel.interactive.form.PDTerminalField) {
				result.push(field);
			}
		}
		return result;
	};

	// { doc, form } of a template, or { error: template_missing | template_unreadable | no_form }
	var open = function (path) {
		var file = new java.io.File(text(path));
		if (text(path) == "" || !file.isFile()) {
			return { error: "template_missing" };
		}
		var doc = null;
		try {
			doc = pdfbox.Loader.loadPDF(file);
		}
		catch (e) {
			return { error: "template_unreadable", detail: javaMessage(e) };
		}
		var form = doc.getDocumentCatalog().getAcroForm();
		if (form == null || terminalFields(form).length == 0) {
			doc.close();
			return { error: "no_form" };
		}
		return { doc: doc, form: form };
	};

	// The fields of a template: { fields: [{ name, type, options, multi }] } or { error }
	var list = function (path) {
		var opened = open(path);
		if (opened.error) {
			return opened;
		}
		try {
			return {
				fields: terminalFields(opened.form).map(function (field) {
					var info = describe(field);
					var options = info.type == "radio" || info.type == "checkbox" ? info.onValues.map(function (value) { return { value: value, label: value }; }) : info.options;
					return { name: info.name, type: info.type, options: options, multi: info.multi };
				})
			};
		}
		finally {
			opened.doc.close();
		}
	};

	// ---------------------------------------------------------------------------------------------- fonts
	// A font that has every character of a text, to write it when the font of the template has not: the fonts the
	// administrator lists in the symbol lib.actions.c8oforms.pdf.fonts, the Liberation Sans PDFBox ships (Latin,
	// Greek, Cyrillic, Hebrew), then the fonts of the server (Noto, Droid... for Chinese or Arabic). Characters no
	// font has are written as "?" with Liberation Sans, so a text never stops the step.
	var Fonts = function (doc, fontPaths, log, systemFonts) {
		this.doc = doc;
		this.fontPaths = fontPaths || [];
		this.log = log;
		this.loaded = [];
		// false: the fonts of the server are not looked for (tests)
		this.systemScanned = systemFonts === false;
	};
	var codePoints = function (value) {
		var result = [];
		var string = new java.lang.String(text(value));
		var i = 0;
		while (i < string.length()) {
			var cp = string.codePointAt(i);
			result.push(cp);
			i += java.lang.Character.charCount(cp);
		}
		return result;
	};
	var IGNORED = [9, 10, 13];
	var covers = function (ttf, points) {
		try {
			var cmap = ttf.getUnicodeCmapLookup();
			if (cmap == null) {
				return false;
			}
			for (var i = 0; i < points.length; i++) {
				if (IGNORED.indexOf(points[i]) == -1 && cmap.getGlyphId(points[i]) <= 0) {
					return false;
				}
			}
			return true;
		}
		catch (e) {
			return false;
		}
	};
	Fonts.prototype.parse = function (file) {
		var name = text(file.getName()).toLowerCase();
		var result = [];
		try {
			if (/\.ttc$/.test(name)) {
				var collection = new fontbox.ttf.TrueTypeCollection(file);
				collection.processAllFonts(new fontbox.ttf.TrueTypeCollection.TrueTypeFontProcessor({
					process: function (ttf) {
						result.push(ttf);
					}
				}));
			}
			else if (/\.(ttf|otf)$/.test(name)) {
				result.push(new fontbox.ttf.TTFParser().parse(new pdfbox.io.RandomAccessReadBufferedFile(file)));
			}
		}
		catch (e) {
			// not a font PDFBox reads
		}
		return result;
	};
	Fonts.prototype.add = function (ttf, label) {
		try {
			if (ttf instanceof fontbox.ttf.OpenTypeFont && ttf.isPostScript()) {
				return;
			}
		}
		catch (e) {
			return;
		}
		this.loaded.push({ ttf: ttf, label: label, font: null });
	};
	Fonts.prototype.init = function () {
		if (this.ready) {
			return;
		}
		this.ready = true;
		for (var i = 0; i < this.fontPaths.length; i++) {
			var file = new java.io.File(text(this.fontPaths[i]).trim());
			if (file.isFile()) {
				var self = this;
				this.parse(file).forEach(function (ttf) { self.add(ttf, "configured"); });
			}
		}
		try {
			var stream = this.doc.getClass().getResourceAsStream("/org/apache/pdfbox/resources/ttf/LiberationSans-Regular.ttf");
			if (stream != null) {
				try {
					this.liberation = new fontbox.ttf.TTFParser().parse(new pdfbox.io.RandomAccessReadBuffer(stream));
					this.add(this.liberation, "LiberationSans");
				}
				finally {
					stream.close();
				}
			}
		}
		catch (e) {
			this.log.debug("[forms_fill_PDF] Liberation Sans not available: " + javaMessage(e));
		}
	};
	Fonts.prototype.scanSystem = function (points) {
		if (this.systemScanned) {
			return null;
		}
		this.systemScanned = true;
		var files = [];
		try {
			var uris = new fontbox.util.autodetect.FontFileFinder().find();
			for (var i = 0; i < uris.size(); i++) {
				files.push(new java.io.File(uris.get(i)));
			}
		}
		catch (e) {
			return null;
		}
		var score = function (file) {
			var name = text(file.getName()).toLowerCase();
			return /noto|droid|unicode|cjk|sourcehan|wqy|wenquanyi|heiti|pingfang|hiragino|ming|song|gothic|dejavu|arial|freesans/.test(name) ? 0 : 1;
		};
		files.sort(function (a, b) { return score(a) - score(b); });
		var self = this;
		for (var f = 0; f < files.length && f < 400; f++) {
			var fonts = this.parse(files[f]);
			for (var t = 0; t < fonts.length; t++) {
				if (covers(fonts[t], points)) {
					var before = this.loaded.length;
					this.add(fonts[t], "system " + text(files[f].getName()));
					if (this.loaded.length > before) {
						return this.loaded[this.loaded.length - 1];
					}
				}
			}
		}
		return null;
	};
	Fonts.prototype.pdFont = function (entry) {
		if (entry.font == null) {
			entry.font = pdfbox.pdmodel.font.PDType0Font.load(this.doc, entry.ttf, true);
		}
		return entry.font;
	};
	// { font, value }: a font for the text (the text unchanged), or Liberation Sans with "?" for what no font has
	Fonts.prototype.forText = function (value) {
		this.init();
		var points = codePoints(value);
		var candidates = this.loaded.slice();
		for (var i = 0; i < candidates.length; i++) {
			if (covers(candidates[i].ttf, points)) {
				return { font: this.pdFont(candidates[i]), value: value, label: candidates[i].label };
			}
		}
		var system = this.scanSystem(points);
		if (system != null) {
			return { font: this.pdFont(system), value: value, label: system.label };
		}
		var fallback = null;
		for (var j = 0; j < this.loaded.length; j++) {
			if (this.loaded[j].ttf === this.liberation) {
				fallback = this.loaded[j];
			}
		}
		if (fallback == null) {
			return null;
		}
		var cmap = fallback.ttf.getUnicodeCmapLookup();
		var kept = "";
		for (var p = 0; p < points.length; p++) {
			var ch = text(new java.lang.String(java.lang.Character.toChars(points[p])));
			kept += IGNORED.indexOf(points[p]) != -1 || cmap.getGlyphId(points[p]) > 0 ? ch : "?";
		}
		return { font: this.pdFont(fallback), value: kept, label: "LiberationSans (characters replaced)" };
	};

	// Writes a text into a text field, a list or a combo box with the font of the template, else with a font that has
	// its characters (Fonts). Returns null, or the label of the font used instead.
	var withFont = function (form, field, fonts, write, value) {
		try {
			write(value);
			return null;
		}
		catch (first) {
			var chosen = fonts.forText(value);
			if (chosen == null) {
				throw first;
			}
			var resources = form.getDefaultResources();
			if (resources == null) {
				resources = new pdfbox.pdmodel.PDResources();
				form.setDefaultResources(resources);
			}
			var fontName = text(resources.add(chosen.font).getName());
			var appearance = text(field.getDefaultAppearance());
			var size = /([\d.]+)\s+Tf/.exec(appearance);
			var rest = appearance.replace(/\/[^\s]+\s+[\d.]+\s+Tf/, "").trim();
			field.setDefaultAppearance("/" + fontName + " " + (size != null ? size[1] : "0") + " Tf " + (rest != "" ? rest : "0 g"));
			write(chosen.value);
			return chosen.label;
		}
	};

	// ---------------------------------------------------------------------------------------------- images
	var readImage = function (doc, entry) {
		if (entry.file != null) {
			return pdfbox.pdmodel.graphics.image.PDImageXObject.createFromFileByContent(new java.io.File(entry.file), doc);
		}
		var data = text(entry.base64);
		var comma = data.indexOf(",");
		if (/^data:/.test(data) && comma != -1) {
			data = data.substring(comma + 1);
		}
		var bytes = java.util.Base64.getMimeDecoder().decode(data);
		var image = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(bytes));
		if (image == null) {
			throw new Error("not an image");
		}
		return pdfbox.pdmodel.graphics.image.LosslessFactory.createFromImage(doc, image);
	};
	// The image as the normal appearance of the first widget of the button, drawn as 1.0.68 (PdfFormStep handleImages)
	// drew it: the height of the field, the width that keeps the ratio, at the corner of the field.
	var drawImage = function (doc, field, image) {
		var widgets = field.getWidgets();
		if (widgets == null || widgets.size() == 0) {
			throw new Error("no widget");
		}
		var widget = widgets.get(0);
		// the rectangle of the field (a field merged with its widget), else of its first widget
		var fieldRect = field.getCOSObject().getDictionaryObject(pdfbox.cos.COSName.RECT);
		var rect = fieldRect instanceof pdfbox.cos.COSArray ? new pdfbox.pdmodel.common.PDRectangle(fieldRect) : widget.getRectangle();
		var ratio = image.getHeight() / image.getWidth();
		var height = rect.getHeight();
		var width = height / ratio;
		var x = rect.getLowerLeftX();
		var y = rect.getLowerLeftY();
		var stream = new pdfbox.pdmodel.interactive.annotation.PDAppearanceStream(doc);
		stream.setResources(new pdfbox.pdmodel.PDResources());
		var content = new pdfbox.pdmodel.PDPageContentStream(doc, stream);
		try {
			content.drawImage(image, x, y, width, height);
		}
		finally {
			content.close();
		}
		stream.setBBox(new pdfbox.pdmodel.common.PDRectangle(x, y, width, height));
		var appearance = widget.getAppearance();
		if (appearance == null) {
			appearance = new pdfbox.pdmodel.interactive.annotation.PDAppearanceDictionary();
			widget.setAppearance(appearance);
		}
		appearance.setNormalAppearance(stream);
	};

	// ---------------------------------------------------------------------------------------------- fill
	// options: { template, target, entries (js/fill_pdf.js flatten, images with .file), display, flatten, fontPaths,
	// systemFonts (false: not looked for), log }. Returns { error: code } when nothing could be made, else { filled,
	// errors: [{ field, code }], unmatched: [names], skipped: [{ field, code }], fonts: [{ field, font }] }; the PDF is
	// saved at target unless error.
	var fill = function (options) {
		var log = options.log;
		var opened = open(options.template);
		if (opened.error) {
			return opened;
		}
		var doc = opened.doc;
		var form = opened.form;
		var result = { filled: 0, errors: [], unmatched: [], skipped: [], fonts: [] };
		try {
			var fonts = new Fonts(doc, options.fontPaths, log, options.systemFonts);
			var fields = terminalFields(form);
			for (var i = 0; i < fields.length; i++) {
				var field = fields[i];
				var info = describe(field);
				var entry = Object.prototype.hasOwnProperty.call(options.entries, info.name) ? options.entries[info.name] : null;
				if (entry == null) {
					result.unmatched.push(info.name);
					continue;
				}
				var decision = c8oFillPdf.plan(info, entry, { display: options.display });
				if (decision.error) {
					result.errors.push({ field: info.name, code: decision.error });
					continue;
				}
				if (decision.action == "skip") {
					result.skipped.push({ field: info.name, code: decision.code });
					continue;
				}
				try {
					if (field.isReadOnly()) {
						field.setReadOnly(false);
					}
					var font = null;
					if (decision.action == "text") {
						font = withFont(form, field, fonts, function (value) { field.setValue(value); }, decision.value);
					}
					else if (decision.action == "check") {
						if (decision.checked) {
							field.check();
						}
						else {
							field.unCheck();
						}
					}
					else if (decision.action == "select") {
						if (info.type == "radio") {
							field.setValue(decision.values.length > 0 ? decision.values[0] : "Off");
						}
						else if (info.type == "list" && info.multi) {
							var values = new java.util.ArrayList();
							decision.values.forEach(function (value) { values.add(value); });
							font = withFont(form, field, fonts, function () { field.setValue(values); }, decision.values.join(" "));
						}
						else {
							font = withFont(form, field, fonts, function (value) { field.setValue(value); }, decision.values.length > 0 ? decision.values[0] : "");
						}
					}
					else if (decision.action == "image") {
						var image;
						try {
							image = readImage(doc, entry);
						}
						catch (e) {
							result.errors.push({ field: info.name, code: "image_unreadable" });
							continue;
						}
						drawImage(doc, field, image);
					}
					if (font != null) {
						result.fonts.push({ field: info.name, font: font });
					}
					// as 1.0.68: a field filled is read-only
					field.setReadOnly(true);
					result.filled++;
				}
				catch (e) {
					log.debug("[forms_fill_PDF] field " + info.name + ": " + javaMessage(e));
					result.errors.push({ field: info.name, code: "write_error" });
				}
			}
			if (options.flatten === true) {
				form.flatten();
			}
			try {
				doc.save(new java.io.File(options.target));
			}
			catch (e) {
				log.error("[forms_fill_PDF] the PDF could not be saved: " + javaMessage(e));
				return { error: "write_failed" };
			}
			return result;
		}
		finally {
			doc.close();
		}
	};

	return {
		list: list,
		fill: fill,
		javaMessage: javaMessage
	};
})();
