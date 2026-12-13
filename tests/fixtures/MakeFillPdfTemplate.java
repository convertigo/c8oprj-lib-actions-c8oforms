// Generates tests/fixtures/fill_pdf_template.pdf, the AcroForm template of the tests of forms_fill_PDF: text, date,
// radio group, checkboxes (_1, _2 as the action names them), a single checkbox, a list (multiple choice), a combo
// box, two image buttons (photo and signature), a text field for non-Latin text and a field that matches no
// component. Fields use Helvetica (not embedded), the usual font of a LibreOffice template. No real data.
//
// java -cp <Convertigo dependencies jar holding PDFBox 3> tests/fixtures/MakeFillPdfTemplate.java tests/fixtures/fill_pdf_template.pdf
import java.io.File;
import java.util.Arrays;
import java.util.List;

import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotationWidget;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAppearanceCharacteristicsDictionary;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAppearanceDictionary;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAppearanceEntry;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAppearanceStream;
import org.apache.pdfbox.pdmodel.interactive.form.PDAcroForm;
import org.apache.pdfbox.pdmodel.interactive.form.PDCheckBox;
import org.apache.pdfbox.pdmodel.interactive.form.PDComboBox;
import org.apache.pdfbox.pdmodel.interactive.form.PDListBox;
import org.apache.pdfbox.pdmodel.interactive.form.PDPushButton;
import org.apache.pdfbox.pdmodel.interactive.form.PDRadioButton;
import org.apache.pdfbox.pdmodel.interactive.form.PDTextField;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceRGB;
import org.apache.pdfbox.cos.COSDictionary;

public class MakeFillPdfTemplate {
	static PDDocument doc;
	static PDPage page;
	static PDAcroForm form;
	static PDType1Font helv = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
	static float y = 790;

	public static void main(String[] args) throws Exception {
		doc = new PDDocument();
		page = new PDPage(PDRectangle.A4);
		doc.addPage(page);
		form = new PDAcroForm(doc);
		doc.getDocumentCatalog().setAcroForm(form);
		PDResources dr = new PDResources();
		dr.put(COSName.getPDFName("Helv"), helv);
		form.setDefaultResources(dr);
		form.setDefaultAppearance("/Helv 10 Tf 0 g");

		text("nom", "Name (text)");
		text("date_visite", "Visit date (date)");
		text("heure_visite", "Visit time (time)");
		radio("niveau", "Level (radio group)", Arrays.asList("debutant", "confirme", "expert"));
		checkbox("options_1", "Options, 1st choice (checkbox _1)", "On");
		checkbox("options_2", "Options, 2nd choice (checkbox _2)", "On");
		checkbox("options_3", "Options, 3rd choice (checkbox _3)", "On");
		checkbox("accord", "Agreement (single checkbox)", "Yes");
		list("langues", "Languages (list, several choices)", Arrays.asList("fr", "en", "zh"), Arrays.asList("Français", "English", "Chinese"));
		combo("ville", "City (combo box)", Arrays.asList("Paris", "Lyon", "Nantes"));
		text("options", "Options as a text (checkbox labels)");
		text("commentaire", "Comment (non-Latin text)");
		text("champ_inconnu", "Matches no component");
		button("photo", "Photo (image button)", 160, 90);
		button("signature", "Signature (image button)", 200, 70);

		try (PDPageContentStream cs = new PDPageContentStream(doc, page, PDPageContentStream.AppendMode.PREPEND, true)) {
			cs.beginText();
			cs.setFont(helv, 14);
			cs.newLineAtOffset(40, 810);
			cs.showText("forms_fill_PDF test template (generated, no real data)");
			cs.endText();
		}
		form.refreshAppearances();
		doc.save(new File(args[0]));
		doc.close();
	}

	static void label(String text, float at) throws Exception {
		try (PDPageContentStream cs = new PDPageContentStream(doc, page, PDPageContentStream.AppendMode.APPEND, true)) {
			cs.beginText();
			cs.setFont(helv, 9);
			cs.newLineAtOffset(40, at + 4);
			cs.showText(text);
			cs.endText();
		}
	}

	// the widget merged with its field (one dictionary, as LibreOffice and Acrobat write a field with one widget), or a
	// new one (the options of a radio group)
	static PDAnnotationWidget widget(PDRectangle rect) throws Exception {
		return widget(new PDAnnotationWidget(), rect);
	}

	static PDAnnotationWidget widget(PDAnnotationWidget w, PDRectangle rect) throws Exception {
		w.setRectangle(rect);
		w.setPage(page);
		w.setPrinted(true);
		PDAppearanceCharacteristicsDictionary mk = new PDAppearanceCharacteristicsDictionary(new COSDictionary());
		mk.setBorderColour(new org.apache.pdfbox.pdmodel.graphics.color.PDColor(new float[] { 0.5f, 0.5f, 0.5f }, PDDeviceRGB.INSTANCE));
		w.setAppearanceCharacteristics(mk);
		page.getAnnotations().add(w);
		return w;
	}

	static void text(String name, String caption) throws Exception {
		y -= 34;
		label(caption, y + 18);
		PDTextField f = new PDTextField(form);
		f.setPartialName(name);
		f.setDefaultAppearance("/Helv 10 Tf 0 g");
		form.getFields().add(f);
		widget(f.getWidgets().get(0), new PDRectangle(260, y, 290, 18));
		f.setValue("");
	}

	// an /On (or export name) and /Off appearance: a box, filled when on
	static PDAppearanceDictionary onOff(String onName, float size, boolean round) throws Exception {
		PDAppearanceDictionary ap = new PDAppearanceDictionary();
		COSDictionary n = new COSDictionary();
		n.setItem(COSName.getPDFName(onName), state(size, true, round).getCOSObject());
		n.setItem(COSName.Off, state(size, false, round).getCOSObject());
		ap.getCOSObject().setItem(COSName.N, n);
		return ap;
	}

	static PDAppearanceStream state(float size, boolean on, boolean round) throws Exception {
		PDAppearanceStream s = new PDAppearanceStream(doc);
		s.setBBox(new PDRectangle(size, size));
		s.setResources(new PDResources());
		try (PDPageContentStream cs = new PDPageContentStream(doc, s)) {
			cs.setStrokingColor(0.3f, 0.3f, 0.3f);
			cs.addRect(0.5f, 0.5f, size - 1, size - 1);
			cs.stroke();
			if (on) {
				cs.setNonStrokingColor(0.1f, 0.1f, 0.1f);
				float m = round ? size / 3 : size / 4;
				cs.addRect(m, m, size - 2 * m, size - 2 * m);
				cs.fill();
			}
		}
		return s;
	}

	static void checkbox(String name, String caption, String onName) throws Exception {
		y -= 26;
		label(caption, y + 2);
		PDCheckBox f = new PDCheckBox(form);
		f.setPartialName(name);
		form.getFields().add(f);
		PDAnnotationWidget w = widget(f.getWidgets().get(0), new PDRectangle(260, y, 14, 14));
		w.setAppearance(onOff(onName, 14, false));
		w.getCOSObject().setItem(COSName.AS, COSName.Off);
	}

	static void radio(String name, String caption, List<String> values) throws Exception {
		y -= 26;
		label(caption, y + 2);
		PDRadioButton f = new PDRadioButton(form);
		f.setPartialName(name);
		form.getFields().add(f);
		java.util.ArrayList<PDAnnotationWidget> ws = new java.util.ArrayList<>();
		float x = 260;
		for (String v : values) {
			PDAnnotationWidget w = widget(new PDRectangle(x, y, 14, 14));
			w.setAppearance(onOff(v, 14, true));
			w.getCOSObject().setItem(COSName.AS, COSName.Off);
			ws.add(w);
			try (PDPageContentStream cs = new PDPageContentStream(doc, page, PDPageContentStream.AppendMode.APPEND, true)) {
				cs.beginText();
				cs.setFont(helv, 8);
				cs.newLineAtOffset(x + 17, y + 3);
				cs.showText(v);
				cs.endText();
			}
			x += 90;
		}
		f.setWidgets(ws);
		f.getCOSObject().setItem(COSName.V, COSName.Off);
	}

	static void list(String name, String caption, List<String> exports, List<String> displays) throws Exception {
		y -= 50;
		label(caption, y + 34);
		PDListBox f = new PDListBox(form);
		f.setPartialName(name);
		f.setMultiSelect(true);
		f.setDefaultAppearance("/Helv 9 Tf 0 g");
		form.getFields().add(f);
		f.setOptions(exports, displays);
		widget(f.getWidgets().get(0), new PDRectangle(260, y, 160, 38));
	}

	static void combo(String name, String caption, List<String> values) throws Exception {
		y -= 30;
		label(caption, y + 14);
		PDComboBox f = new PDComboBox(form);
		f.setPartialName(name);
		f.setDefaultAppearance("/Helv 10 Tf 0 g");
		form.getFields().add(f);
		f.setOptions(values);
		widget(f.getWidgets().get(0), new PDRectangle(260, y, 160, 18));
	}

	static void button(String name, String caption, float width, float height) throws Exception {
		y -= height + 12;
		label(caption, y + height - 10);
		PDPushButton f = new PDPushButton(form);
		f.setPartialName(name);
		form.getFields().add(f);
		PDAnnotationWidget w = widget(f.getWidgets().get(0), new PDRectangle(260, y, width, height));
		// an empty frame until an image is set
		PDAppearanceStream s = new PDAppearanceStream(doc);
		s.setBBox(new PDRectangle(width, height));
		s.setResources(new PDResources());
		try (PDPageContentStream cs = new PDPageContentStream(doc, s)) {
			cs.setStrokingColor(0.6f, 0.6f, 0.6f);
			cs.addRect(0.5f, 0.5f, width - 1, height - 1);
			cs.stroke();
		}
		PDAppearanceDictionary ap = new PDAppearanceDictionary();
		ap.setNormalAppearance(s);
		w.setAppearance(ap);
	}
}
