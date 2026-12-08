// Gentle, unified grade for the «كنيستنا اليوم» photos (Stage 02). Originals are opened read-only and never saved over.
#target photoshop
app.displayDialogs = DialogModes.NO;
app.preferences.rulerUnits = Units.PIXELS;
var SRC = "F:/New folder/2026_12_06/";
var OUT = "C:/Users/menaz/AppData/Local/Temp/claude/s/589397956424/scratchpad/ps/out/";
new Folder(OUT).create();
var ids = ["4L9A7915","4L9A7910","4L9A7912","4L9A7916","4L9A7919","4L9A7921"];
var log = [];
for (var i = 0; i < ids.length; i++) {
  var doc = app.open(new File(SRC + ids[i] + ".JPG"));
  doc.flatten();
  // long edge 2400 px (the site's largest use is 1600 css px wide on desktop lightbox at 1.5x)
  if (doc.width.as("px") >= doc.height.as("px")) doc.resizeImage(UnitValue(2400, "px"), null, null, ResampleMethod.BICUBICSHARPER);
  else doc.resizeImage(null, UnitValue(2400, "px"), null, ResampleMethod.BICUBICSHARPER);
  var L = doc.activeLayer;
  // 1. levels: a soft black point and a lifted mid (the shots are a little flat)
  L.adjustLevels(6, 250, 1.04, 0, 255);
  // 2. a gentle S-curve for depth
  L.adjustCurves([[0,0],[64,58],[128,130],[192,200],[255,255]]);
  // 3. warmth in the mids and highlights (the page is warm ivory, gold and wine), shadows kept neutral
  L.adjustColorBalance([0,0,0],[4,0,-6],[3,0,-5], true);
  // 4. a little more colour, not more
  var d = new ActionDescriptor(); var l = new ActionList(); var e = new ActionDescriptor();
  e.putInteger(charIDToTypeID("H   "), 0); e.putInteger(charIDToTypeID("Strt"), 8); e.putInteger(charIDToTypeID("Lght"), 0);
  l.putObject(charIDToTypeID("Hst2"), e);
  d.putBoolean(charIDToTypeID("Clrz"), false); d.putList(charIDToTypeID("Adjs"), l);
  executeAction(charIDToTypeID("HStr"), d, DialogModes.NO);
  // 5. light sharpening after the downscale
  L.applyUnSharpMask(60, 0.8, 2);
  var o = new JPEGSaveOptions(); o.quality = 11; o.embedColorProfile = true;
  doc.convertProfile("sRGB IEC61966-2.1", Intent.PERCEPTUAL, true, false);
  doc.saveAs(new File(OUT + ids[i] + "-graded.jpg"), o, true, Extension.LOWERCASE);
  doc.close(SaveOptions.DONOTSAVECHANGES);
  log.push(ids[i]);
}
log.join(",");
