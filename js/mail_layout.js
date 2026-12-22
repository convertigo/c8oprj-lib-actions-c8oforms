// convertigo/C8oForms#2206, #2215, #2241, #2242, #2243 The layout settings of the e-mail of a Send an email step, as nodes
// of the document its XSL template reads (forms_notify_response_simple_by_mail_simple, emails/responseMail2.xsl):
//   emailShowLogo, emailLogoWidth, emailLogoHeight, emailLogoAlign, emailLogoAlt   the logo of the header
//   emailShowTitle, emailTitle, emailTitleAlign                                     the title (the name of the application)
//   emailFooter, emailFooterAlign, emailShowFooter                                  the footer
// (emailBodyTitle, the subtitle, is the node the sequence always wrote, now read from forms_mail_body_title.)
// An empty setting is the choice of the template: no node at all, so that a step saved before writes the document of
// before, and a template keeps its own default. A value the settings do not allow is dropped with a warning, never sent:
//   a display: true or false (yes/no, oui/non, 1/0 read as such);
//   an alignment: left, center or right;
//   a size: an integer of pixels from 1 to 600 ("px" accepted);
//   a text (title, alternative text): plain text, the template escapes it;
//   the footer: rich text the templates write as it is (disable-output-escaping, as the body), so it is cleaned here first
//   with the same allowlist as C8Oforms.SanitizeEmailHtml (jsoup): tags, attributes, styles and addresses of an e-mail only.
// Plain ES5 for the Rhino of the engine (8.3 on).
var c8oMailLayout = (function () {
	var MAX_SIZE = 600;
	var MAX_TEXT = 500;
	var MAX_FOOTER = 20000;

	var text = function (value) {
		return value == null ? "" : ("" + value);
	};
	var trim = function (value) {
		return text(value).replace(/^\s+|\s+$/g, "");
	};
	var warn = function (log, message) {
		try {
			if (log != null) {
				log.warn("[forms_notify_response_simple_by_mail_simple] " + message);
			}
		}
		catch (e) {
		}
	};

	// "true", "false" or "" (the choice of the template)
	var display = function (value, name, log) {
		var v = trim(value).toLowerCase();
		if (v == "") {
			return "";
		}
		if (v == "true" || v == "yes" || v == "oui" || v == "1") {
			return "true";
		}
		if (v == "false" || v == "no" || v == "non" || v == "0") {
			return "false";
		}
		warn(log, name + ": not a display (true or false), the template chooses");
		return "";
	};
	// "left", "center", "right" or ""
	var align = function (value, name, log) {
		var v = trim(value).toLowerCase();
		if (v == "") {
			return "";
		}
		if (v == "left" || v == "center" || v == "right") {
			return v;
		}
		warn(log, name + ": not an alignment (left, center or right), the template chooses");
		return "";
	};
	// an integer of pixels from 1 to 600 as text, or ""
	var size = function (value, name, log) {
		var v = trim(value).toLowerCase();
		if (v == "") {
			return "";
		}
		var match = /^(\d{1,4})(\s*px)?$/.exec(v);
		var n = match != null ? parseInt(match[1], 10) : NaN;
		if (isNaN(n) || n < 1 || n > MAX_SIZE) {
			warn(log, name + ": not a size of 1 to " + MAX_SIZE + " pixels, the template chooses");
			return "";
		}
		return "" + n;
	};
	// a plain text on one line (the template escapes it)
	var plain = function (value) {
		var v = trim(text(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+/g, " "));
		return v.length > MAX_TEXT ? v.substring(0, MAX_TEXT) : v;
	};

	// ---- the footer: rich text, cleaned as C8Oforms.SanitizeEmailHtml cleans the HTML of an e-mail ----
	var STYLES = ["background-color", "border", "border-bottom", "border-bottom-color", "border-bottom-style", "border-bottom-width",
		"border-collapse", "border-color", "border-left", "border-left-color", "border-left-style", "border-left-width", "border-radius",
		"border-right", "border-right-color", "border-right-style", "border-right-width", "border-spacing", "border-style", "border-top",
		"border-top-color", "border-top-style", "border-top-width", "border-width", "color", "direction", "display", "float", "font-family",
		"font-size", "font-style", "font-weight", "height", "letter-spacing", "line-height", "list-style-position", "list-style-type",
		"margin", "margin-bottom", "margin-left", "margin-right", "margin-top", "max-height", "max-width", "min-height", "min-width",
		"padding", "padding-bottom", "padding-left", "padding-right", "padding-top", "text-align", "text-decoration", "text-indent",
		"text-transform", "vertical-align", "white-space", "width", "word-break"];
	var FORBIDDEN_CSS = ["/*", "*/", "url(", "expression(", "@import", "javascript:", "vbscript:", "data:", "-moz-binding", "behavior:"];
	var hasControl = function (value) {
		for (var i = 0; i < value.length; i++) {
			var code = value.charCodeAt(i);
			if (code < 32 || code == 127) {
				return true;
			}
		}
		return false;
	};
	var compactLower = function (value) {
		return value.toLowerCase().replace(/[\u0000-\u0020\u007f]/g, "");
	};
	var cssValue = function (value) {
		var v = trim(value);
		if (v.length == 0 || hasControl(v) || v.indexOf("\\") != -1) {
			return null;
		}
		var compact = compactLower(v);
		for (var i = 0; i < FORBIDDEN_CSS.length; i++) {
			if (compact.indexOf(FORBIDDEN_CSS[i]) != -1) {
				return null;
			}
		}
		return v;
	};
	var style = function (value) {
		var declarations = text(value).split(";");
		var kept = [];
		for (var i = 0; i < declarations.length; i++) {
			var colon = declarations[i].indexOf(":");
			if (colon <= 0) {
				continue;
			}
			var property = trim(declarations[i].substring(0, colon)).toLowerCase();
			if (STYLES.indexOf(property) == -1) {
				continue;
			}
			var safe = cssValue(declarations[i].substring(colon + 1));
			if (safe != null) {
				kept.push(property + ": " + safe);
			}
		}
		return kept.join("; ");
	};
	var scheme = function (value, schemes, fragment) {
		var v = trim(value);
		if (v.length == 0 || hasControl(v) || v.indexOf("\\") != -1) {
			return false;
		}
		if (fragment && v.charAt(0) == "#") {
			return true;
		}
		var colon = v.indexOf(":");
		return colon > 0 && schemes.indexOf(trim(v.substring(0, colon)).toLowerCase()) != -1;
	};
	// a class of jsoup from one source: use() (the jars of the libs folders of the projects: C8Oforms brings jsoup 1.13.1 on
	// an engine without it, 8.4) or the engine (Packages: jsoup 1.22.1 on 8.5); null when that source has none
	var fromUse = function (name) {
		try {
			var type = typeof use == "function" ? use(name) : null;
			return type != null && typeof type == "function" ? type : null;
		}
		catch (e) {
			return null;
		}
	};
	var fromEngine = function (name) {
		try {
			var parts = name.split(".");
			var type = Packages;
			for (var i = 0; i < parts.length && type != null; i++) {
				type = type[parts[i]];
			}
			return type != null && typeof type == "function" ? type : null;
		}
		catch (e) {
			return null;
		}
	};
	// Jsoup.clean, an empty allowlist and output settings of the very types that clean takes: an engine may hold several jsoup
	// (8.5: its own 1.22.1, 1.13.1 in the libs of C8Oforms, 1.19.1 in those of lib_ConvertigoAssistant) and a class loader of
	// use() may find Jsoup in one and Safelist in another (the method is then not found). The allowlist is the type of the
	// third argument of clean (Whitelist before jsoup 1.14, Safelist after). null when no source has jsoup.
	var jsoup = function () {
		var sources = [fromUse, fromEngine];
		for (var i = 0; i < sources.length; i++) {
			var Jsoup = sources[i]("org.jsoup.Jsoup");
			if (Jsoup == null) {
				continue;
			}
			try {
				var probe = Jsoup.parseBodyFragment("", "");
				var type = java.lang.Class.forName("org.jsoup.Jsoup", false, probe.getClass().getClassLoader());
				var methods = type.getMethods();
				var clean = null;
				for (var m = 0; m < methods.length && clean == null; m++) {
					var params = methods[m].getParameterTypes();
					if (methods[m].getName() == "clean" && params.length == 4 && params[0] == java.lang.String && params[1] == java.lang.String &&
							params[3].isInstance(probe.outputSettings())) {
						clean = methods[m];
					}
				}
				if (clean == null) {
					continue;
				}
				var noArgs = java.lang.reflect.Array.newInstance(java.lang.Object, 0);
				var list = clean.getParameterTypes()[2].getMethod("none", java.lang.reflect.Array.newInstance(java.lang.Class, 0)).invoke(null, noArgs);
				return {
					list: list,
					settings: probe.outputSettings(),
					parse: function (html) { return Jsoup.parseBodyFragment(html, ""); },
					clean: function (html, cleanList, settings) {
						var args = java.lang.reflect.Array.newInstance(java.lang.Object, 4);
						args[0] = new java.lang.String(html);
						args[1] = new java.lang.String("");
						args[2] = cleanList;
						args[3] = settings;
						return clean.invoke(null, args);
					}
				};
			}
			catch (e) {
				continue;
			}
		}
		return null;
	};
	// the allowlist of C8Oforms.SanitizeEmailHtml
	var allowlist = function (list) {
		list.addTags("a", "abbr", "address", "b", "blockquote", "br", "caption", "cite", "code", "col", "colgroup", "dd", "del", "div",
			"dl", "dt", "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "li", "mark", "ol", "p", "pre",
			"q", "s", "small", "span", "strike", "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul");
		list.addProtocols("a", "href", "http", "https", "mailto", "#");
		list.addProtocols("img", "src", "http", "https");
		list.addProtocols("blockquote", "cite", "http", "https");
		list.addProtocols("q", "cite", "http", "https");
		list.addAttributes(":all", "class", "dir", "lang", "style");
		list.addAttributes("a", "href", "name", "rel", "target", "title");
		list.addAttributes("blockquote", "cite");
		list.addAttributes("col", "span", "width");
		list.addAttributes("colgroup", "span", "width");
		list.addAttributes("img", "alt", "height", "src", "title", "width");
		list.addAttributes("li", "value");
		list.addAttributes("ol", "start", "type");
		list.addAttributes("q", "cite");
		list.addAttributes("table", "border", "cellpadding", "cellspacing", "summary", "width");
		list.addAttributes("td", "colspan", "headers", "height", "rowspan", "scope", "width");
		list.addAttributes("th", "colspan", "headers", "height", "rowspan", "scope", "width");
		list.addAttributes("ul", "type");
		list.addEnforcedAttribute("a", "rel", "noopener noreferrer");
		return list;
	};
	// Without jsoup, the footer as text: its tags removed (a line break for a paragraph, a line, a cell), its characters
	// escaped. Never the HTML as it was sent.
	var escapeHtml = function (value) {
		return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
	};
	var asText = function (source) {
		var t = source.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
			.replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6]|table|ul|ol|blockquote)\s*>/gi, "\n")
			.replace(/<[^>]*>/g, "")
			.replace(/&nbsp;|&#160;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, "\"")
			.replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, "&");
		var lines = t.split("\n");
		var kept = [];
		for (var i = 0; i < lines.length; i++) {
			var line = trim(lines[i].replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " "));
			if (line.length > 0) {
				kept.push(escapeHtml(line));
			}
		}
		return kept.join("<br>");
	};
	// The HTML of the footer as an e-mail may show it: cleaned as C8Oforms.SanitizeEmailHtml cleans HTML, as escaped text
	// when jsoup cannot be found or fails; "" when nothing is left. Never the HTML as it was sent.
	var footer = function (value, log) {
		var source = text(value);
		if (trim(source) == "") {
			return "";
		}
		if (source.length > MAX_FOOTER) {
			warn(log, "the footer is longer than " + MAX_FOOTER + " characters: it is cut");
			source = source.substring(0, MAX_FOOTER);
		}
		var classes = jsoup();
		if (classes == null) {
			warn(log, "the footer cannot be cleaned as HTML on this server (no jsoup): it is sent as text");
			return asText(source);
		}
		try {
			var list = allowlist(classes.list);
			var document = classes.parse(source);
			document.outputSettings().prettyPrint(false);
			var elements = document.body().getAllElements().iterator();
			while (elements.hasNext()) {
				var element = elements.next();
				if (element.hasAttr("style")) {
					var safe = style(element.attr("style"));
					if (safe.length == 0) {
						element.removeAttr("style");
					}
					else {
						element.attr("style", safe);
					}
				}
				if (element.hasAttr("href") && !scheme(element.attr("href"), ["http", "https", "mailto"], true)) {
					element.removeAttr("href");
				}
				if (element.hasAttr("src") && !scheme(element.attr("src"), ["http", "https"], false)) {
					element.removeAttr("src");
				}
				if (element.hasAttr("cite") && !scheme(element.attr("cite"), ["http", "https"], false)) {
					element.removeAttr("cite");
				}
			}
			var settings = classes.settings;
			settings.prettyPrint(false);
			settings.charset(java.nio.charset.StandardCharsets.UTF_8);
			var cleaned = text(classes.clean(document.body().html(), list, settings));
			return trim(cleaned.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/g, "")) == "" && !/<img\b/i.test(cleaned) ? "" : cleaned;
		}
		catch (e) {
			warn(log, "the footer cannot be cleaned as HTML (" + e + "): it is sent as text");
			return asText(source);
		}
	};

	// The nodes for the settings of a step: [[name, value]] in the order of the e-mail, the empty ones left out.
	// settings: the variables of the sequence (forms_mail_logo_show...), undefined when the caller has none.
	var nodes = function (settings, log) {
		var s = settings || {};
		var out = [
			["emailShowLogo", display(s.forms_mail_logo_show, "forms_mail_logo_show", log)],
			["emailLogoWidth", size(s.forms_mail_logo_width, "forms_mail_logo_width", log)],
			["emailLogoHeight", size(s.forms_mail_logo_height, "forms_mail_logo_height", log)],
			["emailLogoAlign", align(s.forms_mail_logo_align, "forms_mail_logo_align", log)],
			["emailLogoAlt", plain(s.forms_mail_logo_alt)],
			["emailShowTitle", display(s.forms_mail_title_show, "forms_mail_title_show", log)],
			["emailTitle", plain(s.forms_mail_title)],
			["emailTitleAlign", align(s.forms_mail_title_align, "forms_mail_title_align", log)],
			["emailShowFooter", display(s.forms_mail_footer_show, "forms_mail_footer_show", log)],
			["emailFooter", footer(s.forms_mail_footer, log)],
			["emailFooterAlign", align(s.forms_mail_footer_align, "forms_mail_footer_align", log)]
		];
		var kept = [];
		for (var i = 0; i < out.length; i++) {
			if (out[i][1] !== "") {
				kept.push(out[i]);
			}
		}
		return kept;
	};
	// Appends the nodes under the root of the document the template transforms (after the nodes of before).
	var write = function (document, list) {
		if (document == null || list == null || list.length == 0) {
			return;
		}
		var root = document.getDocumentElement();
		for (var i = 0; i < list.length; i++) {
			var element = document.createElement(list[i][0]);
			element.setTextContent(list[i][1]);
			root.appendChild(element);
		}
	};
	// Whether the logo of the header is hidden by the step (then a logo file is not embedded either).
	var logoHidden = function (value) {
		return display(value, "forms_mail_logo_show", null) == "false";
	};

	return {
		MAX_SIZE: MAX_SIZE,
		display: display,
		align: align,
		size: size,
		plain: plain,
		footer: footer,
		footerText: asText,
		nodes: nodes,
		write: write,
		logoHidden: logoHidden
	};
})();
