// Generates the images of the tests (no real data): photo.png, a colored landscape, and signature.png, a stroke.
// java -Djava.awt.headless=true -cp <dependencies jar> org.mozilla.javascript.tools.shell.Main tests/fixtures/make-images.js tests/fixtures
var dir = arguments[0];
var BufferedImage = java.awt.image.BufferedImage;
var photo = new BufferedImage(320, 180, BufferedImage.TYPE_INT_RGB);
var g = photo.createGraphics();
g.setColor(new java.awt.Color(0x6eaae6)); g.fillRect(0, 0, 320, 110);
g.setColor(new java.awt.Color(0x5aa050)); g.fillRect(0, 110, 320, 70);
g.setColor(new java.awt.Color(0xfad23c)); g.fillOval(230, 20, 50, 50);
g.dispose();
javax.imageio.ImageIO.write(photo, "png", new java.io.File(dir + "/photo.png"));
var sign = new BufferedImage(400, 140, BufferedImage.TYPE_INT_ARGB);
g = sign.createGraphics();
g.setRenderingHint(java.awt.RenderingHints.KEY_ANTIALIASING, java.awt.RenderingHints.VALUE_ANTIALIAS_ON);
g.setColor(new java.awt.Color(0x141e78)); g.setStroke(new java.awt.BasicStroke(5));
var path = new java.awt.geom.Path2D.Double();
path.moveTo(20, 100); path.curveTo(80, 10, 120, 130, 180, 60); path.curveTo(220, 20, 260, 120, 380, 40);
g.draw(path); g.dispose();
javax.imageio.ImageIO.write(sign, "png", new java.io.File(dir + "/signature.png"));
