// Runs js/mail_layout.js in Rhino with the jars given (the dependencies jar of a Convertigo engine, a jsoup or none) and
// prints, as JSON on the last line, the result of each call of the job: [{fn: "nodes" | "footer" | ..., args: [...]}].
// The warnings it writes are returned too. See tests/unit/mail-layout.test.cjs.
// java -cp <jars> org.mozilla.javascript.tools.shell.Main tests/rhino/mail-layout-run.js <lib dir> <job.json>
var libDir = arguments[0];
var readText = function (path) {
	return "" + new java.lang.String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)), "UTF-8");
};
var job = JSON.parse(readText(arguments[1]));
if (job.useJars) {
	// use() of a Convertigo engine: a class loader over the jars of the libs of the projects, each class from the first jar that
	// holds it (8.5: Jsoup from the jsoup 1.13.1 of C8Oforms, Safelist, which 1.13.1 lacks, from another jsoup)
	var scope = this;
	var urls = java.lang.reflect.Array.newInstance(java.net.URL, job.useJars.length);
	for (var u = 0; u < job.useJars.length; u++) {
		urls[u] = new java.io.File(job.useJars[u]).toURI().toURL();
	}
	var loader = new java.net.URLClassLoader(urls, null);
	use = function (name) {
		return new org.mozilla.javascript.NativeJavaClass(scope, java.lang.Class.forName(name, true, loader));
	};
}
load(libDir + "/js/mail_layout.js");
var warnings = [];
var log = { warn: function (message) { warnings.push("" + message); } };
var results = [];
for (var i = 0; i < job.calls.length; i++) {
	var call = job.calls[i];
	warnings = [];
	var value;
	if (call.fn == "document") {
		// the nodes written under the root of a document, as the sequence does before the template
		var factory = javax.xml.parsers.DocumentBuilderFactory.newInstance();
		var document = factory.newDocumentBuilder().parse(new org.xml.sax.InputSource(new java.io.StringReader(call.args[0])));
		c8oMailLayout.write(document, c8oMailLayout.nodes(call.args[1], log));
		var transformer = javax.xml.transform.TransformerFactory.newInstance().newTransformer();
		transformer.setOutputProperty(javax.xml.transform.OutputKeys.OMIT_XML_DECLARATION, "yes");
		var sw = new java.io.StringWriter();
		transformer.transform(new javax.xml.transform.dom.DOMSource(document), new javax.xml.transform.stream.StreamResult(sw));
		value = "" + sw.toString();
	}
	else {
		var args = call.args.slice();
		if (call.fn == "nodes" || call.fn == "footer" || call.fn == "size" || call.fn == "align" || call.fn == "display") {
			args.push(log);
		}
		value = c8oMailLayout[call.fn].apply(null, args);
	}
	results.push({ value: value, warnings: warnings });
}
print(JSON.stringify(results));
