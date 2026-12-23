// The "Fill out a PDF document" action (forms_fill_PDF) and the listing of the fields of a template
// (pdf_template_fields): the rules that need no engine object, plain ES5 so that the engine (Rhino) and the
// node tests (tests/unit/fill-pdf.test.cjs) run the same code.
//
// - flatten(resp, form, options): the values of a response under the names of the PDF fields they fill
//   (entries), as 1.0.68 named them: a component by its technical name, each choice of a checkbox or a radio
//   <name>_1, <name>_2...
// - plan(field, entry, options): what to write into one field of the template (a text, a box checked, the option
//   of a radio, a list or a combo box, an image), or why it cannot be written.
// - match(fields, components): the fields of a template against the components of an application, for the check
//   of the editor.
// - documentName(...): the name of the PDF attached to the response and of its entry in actionsValue.
var c8oFillPdf = (function () {
	var hasOwn = function (object, key) {
		return object != null && Object.prototype.hasOwnProperty.call(object, key);
	};
	var isObject = function (value) {
		return value != null && typeof value == "object" && !(value instanceof Array);
	};
	var isList = function (value) {
		return value instanceof Array;
	};
	var text = function (value) {
		return value == null ? "" : "" + value;
	};
	// the value of a variable of the step: a text (a Java string in the engine, an object for Rhino), or { str } as the
	// editor stores it
	var setting = function (value) {
		if (value != null && typeof value == "object" && !(value instanceof Array)) {
			if (value.str !== undefined) {
				value = value.str;
			}
			else {
				var string = "" + value;
				value = string.indexOf("[object") == 0 ? null : string;
			}
		}
		var result = text(value).trim();
		return result == "undefined" || result == "null" ? "" : result;
	};
	var isTrue = function (value) {
		return value === true || /^(true|on|yes|1)$/i.test(setting(value));
	};
	var listOf = function (value) {
		if (value == null || value === "") {
			return [];
		}
		if (isList(value)) {
			return value;
		}
		if (isObject(value)) {
			// an array the XML of the engine turned into an object keyed 0, 1...
			var keys = Object.keys(value);
			if (keys.length > 0 && keys.every(function (key) { return /^\d+$/.test(key); })) {
				return keys.sort(function (a, b) { return a - b; }).map(function (key) { return value[key]; });
			}
			return [value];
		}
		return [value];
	};
	var stripHtml = function (value) {
		return text(value).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
			.replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
	};

	// ---------------------------------------------------------------------------------------------- languages
	var LANGUAGES = ["fr", "en", "es", "it", "zh"];
	var language = function (value) {
		var code = setting(value).toLowerCase().substring(0, 2);
		return LANGUAGES.indexOf(code) != -1 ? code : "en";
	};
	// what the respondent reads when the author chose to stop the flow (a toast of the viewer), and the server log
	var MESSAGES = {
		template_missing: {
			en: "The PDF document could not be created: its template file is missing.",
			fr: "Le document PDF n'a pas pu être créé : son fichier modèle est introuvable.",
			es: "No se pudo crear el documento PDF: falta su archivo de plantilla.",
			it: "Impossibile creare il documento PDF: il file modello è mancante.",
			zh: "无法创建 PDF 文档：缺少模板文件。"
		},
		template_unreadable: {
			en: "The PDF document could not be created: its template file cannot be read as a PDF.",
			fr: "Le document PDF n'a pas pu être créé : son fichier modèle n'est pas un PDF lisible.",
			es: "No se pudo crear el documento PDF: su archivo de plantilla no se puede leer como PDF.",
			it: "Impossibile creare il documento PDF: il file modello non è un PDF leggibile.",
			zh: "无法创建 PDF 文档：模板文件不是可读取的 PDF。"
		},
		no_form: {
			en: "The PDF document could not be created: its template has no form field to fill.",
			fr: "Le document PDF n'a pas pu être créé : son modèle n'a aucun champ de formulaire à remplir.",
			es: "No se pudo crear el documento PDF: su plantilla no tiene ningún campo de formulario que rellenar.",
			it: "Impossibile creare il documento PDF: il modello non ha alcun campo modulo da compilare.",
			zh: "无法创建 PDF 文档：模板中没有可填写的表单字段。"
		},
		field_error: {
			en: "The PDF document could not be filled: the field « {field} » could not be written ({reason}).",
			fr: "Le document PDF n'a pas pu être rempli : le champ « {field} » n'a pas pu être écrit ({reason}).",
			es: "No se pudo rellenar el documento PDF: no se pudo escribir el campo « {field} » ({reason}).",
			it: "Impossibile compilare il documento PDF: il campo « {field} » non è stato scritto ({reason}).",
			zh: "无法填写 PDF 文档：无法写入字段「{field}」（{reason}）。"
		},
		unmatched_fields: {
			en: "The PDF document could not be filled: no component of the application gives a value to the fields {fields}.",
			fr: "Le document PDF n'a pas pu être rempli : aucun composant de l'application ne donne de valeur aux champs {fields}.",
			es: "No se pudo rellenar el documento PDF: ningún componente de la aplicación da un valor a los campos {fields}.",
			it: "Impossibile compilare il documento PDF: nessun componente dell'applicazione dà un valore ai campi {fields}.",
			zh: "无法填写 PDF 文档：应用中没有组件为字段 {fields} 提供值。"
		},
		write_failed: {
			en: "The PDF document could not be saved.",
			fr: "Le document PDF n'a pas pu être enregistré.",
			es: "No se pudo guardar el documento PDF.",
			it: "Impossibile salvare il documento PDF.",
			zh: "无法保存 PDF 文档。"
		},
		// the reasons of field_error
		option_not_found: { en: "the value is not one of its options", fr: "la valeur n'est pas l'une de ses options", es: "el valor no es una de sus opciones", it: "il valore non è una delle sue opzioni", zh: "该值不是其选项之一" },
		image_unreadable: { en: "the image cannot be read", fr: "l'image est illisible", es: "la imagen no se puede leer", it: "l'immagine non è leggibile", zh: "无法读取图像" },
		not_an_image: { en: "this field only takes an image", fr: "ce champ n'accepte qu'une image", es: "este campo solo admite una imagen", it: "questo campo accetta solo un'immagine", zh: "该字段只接受图像" },
		write_error: { en: "the value cannot be written", fr: "la valeur ne peut pas être écrite", es: "el valor no se puede escribir", it: "il valore non può essere scritto", zh: "无法写入该值" }
	};
	var message = function (code, lang, params) {
		var texts = MESSAGES[code] || MESSAGES.write_error;
		var result = texts[language(lang)] || texts.en;
		params = params || {};
		return result.replace(/\{(\w+)\}/g, function (all, key) {
			if (key == "reason") {
				var reason = MESSAGES[params.reason] || MESSAGES.write_error;
				return reason[language(lang)] || reason.en;
			}
			return hasOwn(params, key) ? text(params[key]) : all;
		});
	};

	// ---------------------------------------------------------------------------------------------- dates
	var pad = function (value) {
		return value < 10 ? "0" + value : "" + value;
	};
	// "YYYY-MM-DD" (or a full ISO date) as the date component shows it (itemDateTimeViewver formatCanonicalDate)
	var formatDate = function (value, displayFormat) {
		var match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(text(value).trim());
		if (match == null) {
			return text(value);
		}
		var year = match[1], month = match[2], day = match[3];
		switch (displayFormat) {
			case "MM/DD/YY": return month + "/" + day + "/" + year.substring(2);
			case "DD/MM/YY": return day + "/" + month + "/" + year.substring(2);
			case "MM/DD/YYYY": return month + "/" + day + "/" + year;
			case "YYYY/MM/DD": return year + "/" + month + "/" + day;
			default: return day + "/" + month + "/" + year;
		}
	};
	// "HH:mm" or "HH:mm:ss" as the time component shows it (display_format HH:mm, HH:mm:ss, hh:mm:A, hh:mm:ss:A)
	var formatTime = function (value, displayFormat) {
		var match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text(value).trim());
		if (match == null) {
			return text(value);
		}
		var hours = +match[1], minutes = match[2], seconds = match[3] || "00";
		var format = text(displayFormat);
		var withSeconds = /ss/.test(format);
		if (/^hh/.test(format)) {
			var suffix = hours < 12 ? "AM" : "PM";
			var twelve = hours % 12 == 0 ? 12 : hours % 12;
			return pad(twelve) + ":" + minutes + (withSeconds ? ":" + seconds : "") + " " + suffix;
		}
		return pad(hours) + ":" + minutes + (withSeconds ? ":" + seconds : "");
	};
	// the order of the parts of a date in the language of the respondent, for a text field of type date
	var DATE_FORMATS = { fr: "DD/MM/YYYY", es: "DD/MM/YYYY", it: "DD/MM/YYYY", en: "MM/DD/YYYY", zh: "YYYY/MM/DD" };
	var formatTextValue = function (value, inputType, lang) {
		var raw = text(value).trim();
		var dateFormat = DATE_FORMATS[language(lang)];
		var timeFormat = language(lang) == "en" ? "hh:mm:A" : "HH:mm";
		if (inputType == "date") {
			return formatDate(raw, dateFormat);
		}
		if (inputType == "time") {
			return formatTime(raw, timeFormat);
		}
		if (inputType == "datetime-local" || inputType == "datetime") {
			var match = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}:\d{2}(?::\d{2})?)/.exec(raw);
			return match == null ? raw : formatDate(match[1], dateFormat) + " " + formatTime(match[2], timeFormat);
		}
		return raw;
	};

	// ---------------------------------------------------------------------------------------------- the form
	// The components of a stored form by technical name: { type, config, children } (the display format of a date, the options
	// of a list...).
	var components = function (form) {
		var found = Object.create(null);
		var walk = function (node, depth) {
			if (node == null || typeof node != "object" || depth > 40) {
				return;
			}
			if (isList(node)) {
				for (var i = 0; i < node.length; i++) {
					walk(node[i], depth + 1);
				}
				return;
			}
			if (typeof node.name == "string" && node.name != "" && typeof node.type == "string" && !hasOwn(found, node.name)) {
				found[node.name] = { type: node.type, config: isObject(node.config) ? node.config : {}, children: node.children, label: stripHtml(isObject(node.config) ? node.config.html : "") };
			}
			for (var key in node) {
				if (hasOwn(node, key) && key != "_attachments" && key != "actions" && key != "flows" && node[key] != null && typeof node[key] == "object") {
					walk(node[key], depth + 1);
				}
			}
		};
		walk(isObject(form) && form.formulaire != null ? form.formulaire : null, 0);
		return found;
	};

	// ---------------------------------------------------------------------------------------------- flatten
	// The text 1.0.68 wrote for a value (PdfFormStep read it with JSONObject.getString): a text as it is, a number or
	// a boolean as its text, an object or a list as its JSON.
	var legacyText = function (value) {
		if (value == null) {
			return "";
		}
		return typeof value == "object" ? JSON.stringify(value) : text(value);
	};
	// the name of a file of a file field ("<response>_C80C80_<name>_C80C80_<n>"), as the e-mail shows it
	var fileName = function (attachment) {
		var value = text(attachment);
		var first = value.indexOf("_C80C80_");
		var second = first == -1 ? -1 : value.indexOf("_C80C80_", first + 8);
		return second == -1 ? value : value.substring(first + 8, second);
	};
	var choiceLabel = function (child) {
		if (!isObject(child)) {
			return text(child);
		}
		var label = child.displayValue != null && typeof child.displayValue != "object" && text(child.displayValue) != "" ? child.displayValue : child.value;
		return typeof label == "object" ? legacyText(label) : text(label);
	};
	var locationText = function (value) {
		if (!isObject(value)) {
			return text(value);
		}
		if (isObject(value.addr) && text(value.addr.FormattedAddress) != "") {
			return text(value.addr.FormattedAddress);
		}
		if (isObject(value.gps) && value.gps.latitude != null) {
			return text(value.gps.latitude) + ", " + text(value.gps.longitude);
		}
		return "";
	};
	var LEAVES = ["text", "datetime", "time", "slider", "barcode", "checkbox", "radio", "select", "radio_group", "checkbox_group",
		"location", "img", "signature", "file", "grid", "gallery", "chart", "map"];
	var isItem = function (value) {
		return isObject(value) && typeof value.type == "string" && value.name != null;
	};

	// options: { display: true to write the values as the response shows them (dates formatted, choices by label),
	// false (the default) to write them as 1.0.68 did; language: the language of the respondent; form: the stored form }
	// Returns { entries: { <field name>: entry }, notes: [{ name, code }] }. An entry is
	//   { kind: "text", text }                          a text field gets text
	//   { kind: "check", checked, text }                a choice of a checkbox or a radio (<name>_1...): text On or Off
	//   { kind: "choice", choices: [{ value, label }], text }   the choices made (a radio, a list, a combo, a text)
	//   { kind: "image", attachment | base64, text }    a photo or a signature, for an image button
	var flatten = function (resp, options) {
		options = options || {};
		var display = options.display === true;
		var lang = options.language;
		var byName = components(options.form);
		var entries = Object.create(null);
		var notes = [];
		var put = function (key, entry) {
			if (text(key) != "") {
				entries[key] = entry;
			}
		};
		var configOf = function (item) {
			var component = byName[item.name];
			return component != null ? component.config : {};
		};
		var isSelected = function (child) {
			return isObject(child) && (child.selected === true || child.selected === "true");
		};
		// choices: the choices of a list (listChoices), an option among them is made even when it is not marked as selected
		var checks = function (name, children, choices) {
			listOf(children).forEach(function (child, index) {
				var checked = choices == null ? isSelected(child) : isObject(child) && choices.some(function (choice) { return choice.value === legacyText(child.value); });
				put(name + "_" + (index + 1), { kind: "check", checked: checked, text: checked ? "On" : "Off" });
			});
		};
		var choiceOf = function (child) {
			return { value: legacyText(child.value), label: choiceLabel(child) };
		};
		var chosen = function (children) {
			return listOf(children).filter(isSelected).map(choiceOf);
		};
		// The choices of a list (Select). The answer holds them all in "value" (a text, or a list of texts for several choices),
		// when "children" holds the options of the last reading of the list only: a choice made before a search is not among
		// them, or not selected any more. The selected options come first, in their order ("Other" last), then the choices they
		// do not hold, with the label of their option when the answer or the form still has it. An option selected but not in
		// "value" is no choice; the ones of an answer without value are its choices.
		// KEEP as listChoices of js/response_sheet.js in C8Oforms.
		var listChoices = function (item) {
			var options = listOf(item.children).filter(isObject);
			var selected = options.filter(function (child) { return isSelected(child) && child.other !== true; })
				.concat(options.filter(function (child) { return isSelected(child) && child.other === true; }));
			var stored = listOf(item.value).filter(function (value) { return value != null && value !== ""; });
			// several choices kept as one text ("a, b") are the selected options
			var plainList = function (value) { return value.split(",").map(function (part) { return part.trim(); }).join(","); };
			var joined = !isList(item.value) && selected.length > 1 && plainList(legacyText(item.value)) == plainList(selected.map(function (child) { return legacyText(child.value); }).join(","));
			if (stored.length == 0 || joined || stored.some(function (value) { return typeof value == "object"; })) {
				return stored.length == 0 || selected.length > 0 ? selected.map(choiceOf)
					: stored.map(function (value) { return { value: legacyText(value), label: legacyText(value) }; });
			}
			var values = stored.map(text);
			var written = Object.create(null);
			var choices = [];
			selected.forEach(function (child) {
				var choice = choiceOf(child);
				var key = values.indexOf(choice.value) != -1 ? choice.value : values.indexOf(choice.label) != -1 ? choice.label : null;
				if ((key != null || child.other === true) && choice.value != "") {
					choices.push(choice);
				}
				if (key != null) {
					written[key] = true;
				}
			});
			var component = byName[item.name];
			// the options kept in the form of a list fed by a source are not the ones of the source
			var local = component != null && component.config.sourceEnabled !== true && component.config.sourceEnabled !== "true";
			options = options.concat(listOf(local ? component.children : null).filter(isObject));
			values.forEach(function (value) {
				// the mark of "Other" is not its text
				if (written[value] !== true && value != "__c8o__unique_other") {
					var option = options.filter(function (child) { return child.other !== true && legacyText(child.value) === value; })[0];
					choices.push({ value: value, label: option != null ? choiceLabel(option) : value });
					written[value] = true;
				}
			});
			return choices;
		};
		var joined = function (choices, useLabel) {
			return choices.map(function (choice) { return useLabel ? choice.label : choice.value; }).join(", ");
		};
		var walk = function (items, depth) {
			if (items == null || typeof items != "object" || depth > 40) {
				return;
			}
			for (var property in items) {
				if (!hasOwn(items, property) || !isItem(items[property])) {
					continue;
				}
				var item = items[property];
				var name = text(item.name);
				var type = item.type;
				try {
					if (type == "ion-card" || (LEAVES.indexOf(type) == -1 && isObject(item.children) && Object.keys(item.children).some(function (k) { return isItem(item.children[k]); }))) {
						// a card of a 1.x form or a group that keeps its components inside it
						walk(item.children, depth + 1);
					}
					else if (type == "checkbox" || type == "radio" || type == "select") {
						var choices = type == "select" ? listChoices(item) : chosen(item.children);
						checks(name, item.children, type == "select" ? choices : null);
						if (type == "radio" && choices.length == 0 && item.value != null && text(item.value) != "") {
							// a radio of a source keeps its value without a child selected
							choices = [{ value: legacyText(item.value), label: legacyText(item.value) }];
						}
						// 1.0.68 wrote the value of a list as it is, and nothing for the component of a radio or a checkbox
						var stored = type == "select" ? legacyText(item.value) : joined(choices, false);
						put(name, { kind: "choice", choices: choices, text: display ? joined(choices, true) : stored });
					}
					else if (type == "radio_group") {
						var lines = isObject(item.children) ? item.children : {};
						var summary = [];
						Object.keys(lines).forEach(function (line, index) {
							var value = lines[line] == null ? "" : legacyText(lines[line]);
							put(name + "_" + (index + 1), { kind: "choice", choices: value == "" ? [] : [{ value: value, label: value }], text: value });
							summary.push(line + " : " + value);
						});
						put(name, { kind: "text", text: summary.join("\n") });
					}
					else if (type == "checkbox_group") {
						var rows = isObject(item.children) ? item.children : {};
						var all = [];
						Object.keys(rows).forEach(function (line, index) {
							var key = name + "_" + (index + 1);
							checks(key, rows[line]);
							var lineChoices = chosen(rows[line]);
							put(key, { kind: "choice", choices: lineChoices, text: joined(lineChoices, true) });
							all.push(line + " : " + joined(lineChoices, true));
						});
						put(name, { kind: "text", text: all.join("\n") });
					}
					else if (type == "img" || type == "signature") {
						if (item.att_type === true || item.att_type === "true") {
							put(name, text(item.value) == "" ? { kind: "text", text: "" } : { kind: "image", attachment: text(item.value), text: "" });
						}
						else {
							put(name, text(item.value) == "" ? { kind: "text", text: "" } : { kind: "image", base64: text(item.value), text: "" });
						}
					}
					else if (type == "file") {
						var files = listOf(item.value).map(fileName).filter(function (file) { return file != ""; });
						files.forEach(function (file, index) {
							put(name + "_" + (index + 1), { kind: "text", text: file });
						});
						put(name, { kind: "text", text: files.join(", ") });
					}
					else if (type == "grid" || type == "gallery" || type == "chart" || type == "map") {
						notes.push({ name: name, code: "not_supported" });
					}
					else if (type == "location") {
						put(name, { kind: "text", text: locationText(item.value) });
					}
					else if (type == "datetime") {
						put(name, { kind: "text", text: display ? formatDate(item.value, configOf(item).display_format) : legacyText(item.value) });
					}
					else if (type == "time") {
						put(name, { kind: "text", text: display ? formatTime(item.value, configOf(item).display_format || "HH:mm") : legacyText(item.value) });
					}
					else if (type == "text" && display && typeof item.value != "object") {
						put(name, { kind: "text", text: formatTextValue(item.value, text(configOf(item).type), lang) });
					}
					else {
						put(name, { kind: "text", text: legacyText(item.value) });
					}
				}
				catch (e) {
					notes.push({ name: name, code: "unreadable" });
				}
			}
		};
		walk(resp, 0);
		return { entries: entries, notes: notes };
	};

	// ---------------------------------------------------------------------------------------------- plan
	var fold = function (value) {
		var result = text(value).trim().toLowerCase();
		if (typeof result.normalize == "function") {
			result = result.normalize("NFD").replace(/[̀-ͯ]/g, "");
		}
		return result.replace(/[\s_-]+/g, " ");
	};
	// the option (an index in the list given) that one of the wanted texts names: exactly, then case and accents aside
	var findOption = function (options, wanted) {
		for (var pass = 0; pass < 2; pass++) {
			for (var w = 0; w < wanted.length; w++) {
				for (var o = 0; o < options.length; o++) {
					var option = options[o];
					var names = [option.value, option.label];
					for (var n = 0; n < names.length; n++) {
						if (names[n] == null || text(names[n]) == "") {
							continue;
						}
						if (pass == 0 ? text(names[n]) === text(wanted[w]) : fold(names[n]) === fold(wanted[w])) {
							return o;
						}
					}
				}
			}
		}
		return -1;
	};
	var wantedTexts = function (entry, display) {
		if (entry.kind == "choice") {
			var result = [];
			entry.choices.forEach(function (choice) {
				result.push(display ? choice.label : choice.value);
				result.push(display ? choice.value : choice.label);
			});
			return result;
		}
		return text(entry.text) == "" ? [] : [entry.text];
	};
	var GENERIC_ON = ["on", "yes", "oui", "true", "1", "x", "si", "sì", "是"];
	// field: { name, type: text|checkbox|radio|list|combo|button|signature|other, onValues: [], options: [{ value, label }],
	// multi, editable }. Returns { action: "text", value } | { action: "check", checked } | { action: "select", indexes,
	// values } | { action: "image", entry } | { action: "skip", code } | { error: code }.
	var plan = function (field, entry, options) {
		options = options || {};
		var display = options.display === true;
		if (entry == null) {
			return { action: "skip", code: "no_value" };
		}
		switch (field.type) {
			case "text":
				if (entry.kind == "image") {
					return { action: "skip", code: "image_in_text" };
				}
				return { action: "text", value: text(entry.text) };
			case "checkbox":
				if (entry.kind == "check") {
					return { action: "check", checked: entry.checked === true };
				}
				if (entry.kind == "choice") {
					var on = listOf(field.onValues).map(text);
					var generic = on.length == 0 || on.some(function (value) { return GENERIC_ON.indexOf(fold(value)) != -1; });
					var named = findOption(on.map(function (value) { return { value: value }; }), wantedTexts(entry, display)) != -1;
					return { action: "check", checked: named || (generic && entry.choices.length > 0) };
				}
				// as 1.0.68: On, True or Yes check the box, any other text clears it
				return { action: "check", checked: ["On", "True", "Yes"].indexOf(text(entry.text)) != -1 };
			case "radio":
			case "list":
			case "combo":
				if (entry.kind == "image") {
					return { error: "option_not_found" };
				}
				var list = field.type == "radio" ? listOf(field.onValues).map(function (value) { return { value: text(value) }; }) : listOf(field.options);
				var wanted = entry.kind == "check" ? (entry.checked ? ["On"] : []) : wantedTexts(entry, display);
				if (wanted.length == 0 || (entry.kind == "check" && !entry.checked)) {
					return { action: "select", indexes: [], values: [] };
				}
				var indexes = [];
				if (entry.kind == "choice" && (field.multi === true || field.type == "list")) {
					entry.choices.forEach(function (choice) {
						var index = findOption(list, display ? [choice.label, choice.value] : [choice.value, choice.label]);
						if (index != -1 && indexes.indexOf(index) == -1) {
							indexes.push(index);
						}
					});
					if (field.multi !== true) {
						indexes = indexes.slice(0, 1);
					}
				}
				else {
					var found = findOption(list, wanted);
					if (found != -1) {
						indexes.push(found);
					}
				}
				if (indexes.length == 0) {
					if (field.type == "combo" && field.editable === true) {
						return { action: "text", value: text(entry.text) };
					}
					return { error: "option_not_found" };
				}
				return { action: "select", indexes: indexes, values: indexes.map(function (index) { return text(list[index].value); }) };
			case "button":
				if (entry.kind == "image") {
					return { action: "image", entry: entry };
				}
				if (text(entry.text) == "") {
					return { action: "skip", code: "no_value" };
				}
				return { error: "not_an_image" };
			case "signature":
				return { action: "skip", code: "signature_field" };
			default:
				return { action: "skip", code: "unknown_type" };
		}
	};

	// ---------------------------------------------------------------------------------------------- the editor check
	var VALUE_TYPES = ["text", "datetime", "time", "slider", "barcode", "checkbox", "radio", "select", "radio_group",
		"checkbox_group", "location", "img", "signature", "file"];
	var NUMBERED = ["checkbox", "radio", "select", "radio_group", "checkbox_group", "file"];
	// fields: [{ name, type }] of a template; list: [{ name, type, label }] the components of an application.
	// Returns { fields: [{ name, type, component }], unused: [{ name, type, label }] }: the component each field takes
	// its value from (null: none), and the components that give a value to no field.
	var match = function (fields, list) {
		var known = Object.create(null);
		listOf(list).forEach(function (component) {
			if (isObject(component) && text(component.name) != "" && VALUE_TYPES.indexOf(component.type) != -1) {
				known[text(component.name)] = component;
			}
		});
		var used = Object.create(null);
		var result = listOf(fields).map(function (field) {
			var name = text(field.name);
			var component = hasOwn(known, name) ? name : null;
			if (component == null) {
				var numbered = /^(.+?)((?:_\d+){1,2})$/.exec(name);
				// <name>_1 a choice of a checkbox, <name>_2_3 a box of a line of a checkbox group, <name>_1 a file...
				for (var cut = numbered != null ? numbered[1] : null; cut != null && component == null;) {
					if (hasOwn(known, cut) && NUMBERED.indexOf(known[cut].type) != -1) {
						component = cut;
					}
					var shorter = /^(.+)_\d+$/.exec(cut);
					cut = shorter != null ? shorter[1] : null;
				}
			}
			if (component != null) {
				used[component] = true;
			}
			return { name: name, type: text(field.type), component: component };
		});
		var unused = Object.keys(known).filter(function (name) { return used[name] !== true; }).map(function (name) {
			return { name: name, type: known[name].type, label: text(known[name].label) };
		});
		return { fields: result, unused: unused };
	};

	// ---------------------------------------------------------------------------------------------- document name
	var STEP_KEY = "lib_Actions_C8Oforms.forms_fill_PDF";
	var enabled = function (value) {
		return value === true || value === "true";
	};
	// the name a step gives to its PDF, as 1.0.68: the name of the template file, else the name of the step
	var baseName = function (step) {
		var base = text(step != null ? step.name : "");
		var actions = step != null && isObject(step.actions) ? step.actions : {};
		var fileSetting = "";
		for (var key in actions) {
			if (hasOwn(actions, key) && isObject(actions[key]) && enabled(actions[key].enabled)) {
				var vars = isObject(actions[key].vars) ? actions[key].vars : {};
				try {
					if (vars.forms_input_pdf_path != null && vars.forms_input_pdf_path.original_name != null) {
						base = text(vars.forms_input_pdf_path.original_name);
					}
				}
				catch (e) {
					// keeps the name of the step
				}
				fileSetting = setting(vars.forms_pdf_file_name);
				break;
			}
		}
		return { base: base, chosen: fileSetting };
	};
	// a plain file name: no folder, no control character, 150 characters at most
	var safeName = function (name) {
		var value = text(name).replace(/[\u0000-\u001f\u007f]/g, "");
		value = value.substring(Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\")) + 1).trim();
		if (value == "" || value == "." || value == "..") {
			value = "document";
		}
		return value.length > 150 ? value.substring(0, 150) : value;
	};
	var withPdf = function (name) {
		// as 1.0.68: ".pdf" added unless the name ends with it
		return name + (name.indexOf(".pdf") != -1 && name.indexOf(".pdf") == (name.length - 4) ? "" : ".pdf");
	};
	// The fill PDF steps of a stored form, in the order of the form (actions, then flows).
	var steps = function (form) {
		var found = [];
		var seen = Object.create(null);
		var walk = function (node, depth) {
			if (node == null || typeof node != "object" || depth > 40) {
				return;
			}
			if (isList(node)) {
				node.forEach(function (child) { walk(child, depth + 1); });
				return;
			}
			if (node.type == "submit" && isObject(node.actions) && isObject(node.actions[STEP_KEY]) && enabled(node.actions[STEP_KEY].enabled)) {
				var id = node.id != null ? "id:" + text(node.id) : "name:" + text(node.name);
				if (seen[id] !== true) {
					seen[id] = true;
					found.push(node);
				}
			}
			for (var key in node) {
				if (hasOwn(node, key) && key != "_attachments" && key != "formulaire" && node[key] != null && typeof node[key] == "object") {
					walk(node[key], depth + 1);
				}
			}
		};
		if (isObject(form)) {
			walk(form.actions, 0);
			walk(form.flows, 0);
		}
		return found;
	};
	// { key, attachment }: the entry of actionsValue and the attachment of the response. As 1.0.68 (the template name,
	// else the step name, ".pdf" added), or the name the author chose (forms_pdf_file_name). When another fill PDF
	// step of the form, before this one, gives the same name, this one adds " (2)", " (3)"...: 1.0.68 overwrote the
	// first PDF; a form with a single step keeps its name.
	var documentName = function (currentAction, form, chosenName) {
		var own = baseName(currentAction);
		var chosen = setting(chosenName) != "" ? setting(chosenName) : own.chosen;
		var key = chosen != "" ? safeName(chosen.replace(/\.pdf$/i, "")) : own.base;
		var ownId = currentAction != null && currentAction.id != null ? "id:" + text(currentAction.id) : "name:" + text(currentAction != null ? currentAction.name : "");
		var rank = 0;
		var all = steps(form);
		for (var i = 0; i < all.length; i++) {
			var id = all[i].id != null ? "id:" + text(all[i].id) : "name:" + text(all[i].name);
			if (id == ownId) {
				break;
			}
			var other = baseName(all[i]);
			var otherKey = other.chosen != "" ? safeName(other.chosen.replace(/\.pdf$/i, "")) : other.base;
			if (fold(withPdf(otherKey)) == fold(withPdf(key))) {
				rank++;
			}
		}
		if (rank > 0) {
			key = key.replace(/\.pdf$/, "") + " (" + (rank + 1) + ")";
		}
		return { key: key, attachment: safeName(withPdf(key)) };
	};

	return {
		setting: setting,
		isTrue: isTrue,
		language: language,
		message: message,
		formatDate: formatDate,
		formatTime: formatTime,
		formatTextValue: formatTextValue,
		fileName: fileName,
		components: components,
		flatten: flatten,
		plan: plan,
		match: match,
		documentName: documentName,
		safeName: safeName
	};
})();
