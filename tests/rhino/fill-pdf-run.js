// Runs js/fill_pdf.js and js/fill_pdf_pdfbox.js in Rhino with the PDFBox 3 of a Convertigo engine (see
// tests/unit/fill-pdf-pdfbox.test.cjs): fills a template from a response given as JSON and prints the result, then
// the fields of the PDF made, read back, as JSON on the last line.
// java -cp <dependencies jar> org.mozilla.javascript.tools.shell.Main tests/rhino/fill-pdf-run.js <lib dir> <job.json>
var libDir = arguments[0];
var job = JSON.parse("" + new java.lang.String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(arguments[1])), "UTF-8"));
load(libDir + "/js/fill_pdf.js");
load(libDir + "/js/fill_pdf_pdfbox.js");
var log = { debug: function () {}, info: function () {}, warn: function () {}, error: function (m) { print("ERROR " + m); } };
var out = {};
if (job.list) {
	out.list = c8oFillPdfBox.list(job.template);
}
else {
	var flat = c8oFillPdf.flatten(job.resp, { display: job.display === true, language: job.language, form: job.form });
	for (var key in job.files || {}) {
		flat.entries[key].file = job.files[key];
	}
	out.fill = c8oFillPdfBox.fill({ template: job.template, target: job.target, entries: flat.entries, display: job.display === true, flatten: job.flatten === true, fontPaths: job.fontPaths || [], systemFonts: job.systemFonts, log: log });
	out.notes = flat.notes;
	if (!out.fill.error) {
		var doc = Packages.org.apache.pdfbox.Loader.loadPDF(new java.io.File(job.target));
		var form = doc.getDocumentCatalog().getAcroForm();
		out.read = {};
		out.readOnly = {};
		if (form != null) {
			var it = form.getFieldTree().iterator();
			while (it.hasNext()) {
				var f = it.next();
				out.read["" + f.getFullyQualifiedName()] = "" + f.getValueAsString();
				out.readOnly["" + f.getFullyQualifiedName()] = f.isReadOnly() == true;
			}
		}
		out.fieldCount = form == null ? 0 : form.getFields().size();
		doc.close();
	}
}
print(JSON.stringify(out));
