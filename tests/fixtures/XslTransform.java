import java.io.File;
import java.io.StringWriter;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Source;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import javax.xml.transform.stream.StreamSource;

// java -cp "<engine>/WEB-INF/lib/*" tests/fixtures/XslTransform.java <template.xsl> <document.xml>
// Transforms a document with an e-mail template as the SmtpStepSequence step of forms_notify_response_simple_by_mail_simple
// does and prints the HTML of the e-mail: with XMLUtils.getNewTransformer of the engine when its jar is on the classpath,
// otherwise with the TransformerFactory of the classpath set as the engine sets it (no FEATURE_SECURE_PROCESSING: Xalan
// then drops every attribute of the literal elements of a stylesheet). The output properties are the ones of the step.
public class XslTransform {
	public static void main(String[] args) throws Exception {
		Source template = new StreamSource(new File(args[0]));
		Transformer transformer;
		try {
			transformer = (Transformer) Class.forName("com.twinsoft.convertigo.engine.util.XMLUtils")
				.getMethod("getNewTransformer", Source.class).invoke(null, template);
		} catch (ClassNotFoundException e) {
			TransformerFactory factory = TransformerFactory.newInstance();
			try {
				factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
				factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
			} catch (IllegalArgumentException ignored) {
				// not supported by every XSLT implementation
			}
			transformer = factory.newTransformer(template);
		}
		transformer.setOutputProperty(OutputKeys.INDENT, "yes");
		transformer.setOutputProperty("{http://xml.apache.org/xslt}indent-amount", "4");
		transformer.setOutputProperty(OutputKeys.OMIT_XML_DECLARATION, "yes");
		DocumentBuilderFactory builder = DocumentBuilderFactory.newInstance();
		builder.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
		StringWriter out = new StringWriter();
		transformer.transform(new DOMSource(builder.newDocumentBuilder().parse(new File(args[1]))), new StreamResult(out));
		System.out.print(out.toString());
	}
}
