import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildAsync } from "../build/build.ts";
import { Session } from "../session.ts";
import type { AppCrash } from "../device/mtp.ts";
import { type Cost, DEFAULT_DEVICE } from "../sim/profile.ts";
import { manifest, ROOT } from "./gen.ts";

export const CALLS_APP_DIR = join(ROOT, "out", "lab", "calls-app");
export const CALLS_LOG = "MJCALLS";

export interface TimedCall { key: string; sizes?: readonly number[]; setup?: string; op: string; checkOnly?: string; includes?: readonly string[] }

const TEXT = [10, 100, 1000, 8000], BYTES = [16, 1000, 8000, 40000], LIST = [10, 100, 1000];
const text = "var s = text(n);", bytes = "var b = bytes(n);", list = "var a = list(n);", dict = "var d = dict(n);";
const place = "var p = new Position.Location({:latitude=>51.5, :longitude=>-0.1, :format=>:degrees});";
const each = (keys: string[], call: Omit<TimedCall, "key" | "op">, op: (name: string) => string): TimedCall[] =>
  keys.map((key) => ({ key, ...call, op: op(key.slice(key.lastIndexOf(".") + 1)) }));
const convert = (key: string, sizes: readonly number[], setup: string, from: string, to: string): TimedCall =>
  ({ key: `StringUtil.convertEncodedString.${key}`, sizes, setup: `${setup} var o = {:fromRepresentation=>StringUtil.REPRESENTATION_${from}, :toRepresentation=>StringUtil.REPRESENTATION_${to}};`, op: "x = StringUtil.convertEncodedString(b, o);" });
const cipher = (bits: 128 | 256, mode: "ECB" | "CBC") => (["encrypt", "decrypt"] as const).map((way): TimedCall => ({
  key: `Cryptography.Cipher.${way}.aes-${bits}-${mode.toLowerCase()}`, sizes: [16, 1024, 8192],
  setup: `${bytes} var c = new Cryptography.Cipher({:algorithm=>Cryptography.CIPHER_AES${bits}, :mode=>Cryptography.MODE_${mode}, :key=>new [${bits / 8}]b, :iv=>new [16]b});`, op: `x = c.${way}(b);`,
}));

export const TIMED_CALLS: readonly TimedCall[] = [
  { key: "loop", op: "" },
  ...each(["String.toUpper", "String.toLower", "String.toCharArray", "String.toUtf8Array", "String.hashCode", "String.length", "String.toString"], { sizes: TEXT, setup: text }, (f) => `x = s.${f}();`),
  { key: "String.substring", sizes: TEXT, setup: "var s = text(8010);", op: "x = s.substring(5, 5 + n);" },
  { key: "String.substring.start", sizes: TEXT, setup: "var s = text(8010);", op: "x = s.substring(n, n + 10);", includes: ["String.substring"] },
  { key: "String.find", sizes: TEXT, setup: text, op: 'x = s.find("zz");' },
  { key: "String.equals", sizes: TEXT, setup: `${text} var q = text(n);`, op: "x = s.equals(q);" },
  { key: "String.compareTo", sizes: TEXT, setup: `${text} var q = text(n);`, op: "x = s.compareTo(q);" },
  { key: "String.split", sizes: [16, 160, 1600], setup: text, op: 'x = s.split(",", null);' },
  { key: "op.strConcat", sizes: TEXT, setup: "var s = text(n / 2);", op: "x = s + s;" },
  { key: "String.toNumber", setup: 'var s = "12345";', op: "x = s.toNumber();" },
  { key: "String.toFloat", setup: 'var s = "123.45";', op: "x = s.toFloat();" },
  { key: "String.toLong", setup: 'var s = "12345678901";', op: "x = s.toLong();" },
  { key: "String.toDouble", setup: 'var s = "123.456789";', op: "x = s.toDouble();" },
  { key: "String.toNumberWithBase", setup: 'var s = "ff00";', op: "x = s.toNumberWithBase(16);" },
  { key: "Number.toString", setup: "var v = 12345;", op: "x = v.toString();" },
  { key: "Float.toString", setup: "var v = 123.45;", op: "x = v.toString();" },
  { key: "Double.toString", setup: "var v = 123.456789d;", op: "x = v.toString();" },
  { key: "Long.toString", setup: "var v = 12345678901l;", op: "x = v.toString();" },
  { key: "Float.format", setup: "var v = 123.45;", op: 'x = v.format("%.2f");' },
  { key: "Double.format", setup: "var v = 123.456789d;", op: 'x = v.format("%.4f");' },
  { key: "Long.format", setup: "var v = 12345678901l;", op: 'x = v.format("%d");' },
  { key: "Char.toString", setup: "var v = 'a';", op: "x = v.toString();" },
  { key: "Lang.format", setup: "var v = [12, 34.5, \"abc\"];", op: 'x = Lang.format("$1$:$2$ $3$", v);' },
  { key: "StringUtil.utf8ArrayToString", sizes: LIST, setup: "var a = text(n).toUtf8Array();", op: "x = StringUtil.utf8ArrayToString(a);" },
  { key: "StringUtil.charArrayToString", sizes: LIST, setup: "var a = text(n).toCharArray();", op: "x = StringUtil.charArrayToString(a);" },
  { key: "StringUtil.encodeBase64", sizes: TEXT, setup: text, op: "x = StringUtil.encodeBase64(s);" },
  convert("bytesToBase64", BYTES, bytes, "BYTE_ARRAY", "STRING_BASE64"),
  convert("bytesToHex", BYTES.slice(0, 3), bytes, "BYTE_ARRAY", "STRING_HEX"),
  convert("bytesToText", BYTES.slice(0, 3), bytes, "BYTE_ARRAY", "STRING_PLAIN_TEXT"),
  convert("base64ToBytes", BYTES.slice(0, 3), "var b = StringUtil.encodeBase64(text(n * 3 / 4));", "STRING_BASE64", "BYTE_ARRAY"),
  convert("hexToBytes", BYTES.slice(0, 3), "var b = StringUtil.convertEncodedString(bytes(n / 2), {:fromRepresentation=>StringUtil.REPRESENTATION_BYTE_ARRAY, :toRepresentation=>StringUtil.REPRESENTATION_STRING_HEX});", "STRING_HEX", "BYTE_ARRAY"),
  convert("textToBytes", BYTES.slice(0, 3), "var b = text(n);", "STRING_PLAIN_TEXT", "BYTE_ARRAY"),
  { key: "op.newBytes", sizes: BYTES, op: "x = new [n]b;" },
  { key: "op.newArray", sizes: LIST, op: "x = new [n];" },
  { key: "ByteArray.addAll", sizes: BYTES, setup: bytes, op: "x = []b; x.addAll(b);", includes: ["op.newBytes"] },
  { key: "ByteArray.addAll.held", sizes: BYTES, setup: `${bytes} var small = [1]b;`, op: "x = b.slice(0, n); x.addAll(small);", includes: ["ByteArray.addAll", "ByteArray.slice"] },
  { key: "ByteArray.add", sizes: BYTES, setup: bytes, op: "x = b.slice(0, n); x.add(1);", includes: ["ByteArray.slice"] },
  { key: "ByteArray.slice", sizes: BYTES, setup: bytes, op: "x = b.slice(0, n);" },
  { key: "ByteArray.reverse", sizes: BYTES, setup: bytes, op: "x = b.reverse();" },
  { key: "ByteArray.indexOf", sizes: BYTES, setup: bytes, op: "x = b.indexOf(7);" },
  { key: "ByteArray.removeAll", sizes: BYTES, setup: bytes, op: "x = b.removeAll(7);" },
  { key: "ByteArray.equals", sizes: BYTES, setup: `${bytes} var q = bytes(n);`, op: "x = b.equals(q);" },
  { key: "ByteArray.toString", sizes: LIST, setup: bytes, op: "x = b.toString();" },
  { key: "ByteArray.decodeNumber", setup: "var b = bytes(16); var o = {:offset=>4, :endianness=>Lang.ENDIAN_BIG};", op: "x = b.decodeNumber(Lang.NUMBER_FORMAT_UINT32, o);" },
  { key: "ByteArray.encodeNumber", setup: "var b = bytes(16); var o = {:offset=>4, :endianness=>Lang.ENDIAN_BIG};", op: "b.encodeNumber(7, Lang.NUMBER_FORMAT_UINT32, o);" },
  { key: "Array.indexOf", sizes: LIST, setup: list, op: "x = a.indexOf(-1);" },
  { key: "Array.removeAll", sizes: LIST, setup: list, op: "x = a.removeAll(-1);" },
  { key: "Array.remove", sizes: LIST, setup: list, op: "x = a.remove(-1);" },
  { key: "Array.toString", sizes: LIST, setup: list, op: "x = a.toString();" },
  { key: "Array.addAll", sizes: LIST, setup: list, op: "x = []; x.addAll(a);", checkOnly: "priced by MJ Palettes" },
  { key: "Array.slice", sizes: LIST, setup: list, op: "x = a.slice(0, n);", checkOnly: "priced by MJ Palettes" },
  { key: "Dictionary.get", sizes: LIST, setup: dict, op: "x = d.get(n - 1);" },
  { key: "Dictionary.put", sizes: LIST, setup: dict, op: "d.put(n - 1, k);" },
  { key: "Dictionary.hasKey", sizes: LIST, setup: dict, op: "x = d.hasKey(n - 1);" },
  { key: "Dictionary.size", setup: "var d = dict(n);", op: "x = d.size();" },
  { key: "ByteArray.size", setup: "var b = bytes(16);", op: "x = b.size();" },
  { key: "Dictionary.keys", sizes: LIST, setup: dict, op: "x = d.keys();" },
  { key: "Dictionary.values", sizes: LIST, setup: dict, op: "x = d.values();" },
  { key: "Dictionary.toString", sizes: LIST, setup: dict, op: "x = d.toString();" },
  { key: "ByteArray.remove", sizes: LIST, setup: bytes, op: "x = b.remove(7);" },
  { key: "ByteArray.hashCode", sizes: LIST, setup: bytes, op: "x = b.hashCode();" },
  { key: "Dictionary.remove", sizes: LIST, setup: dict, op: "d.remove(-1);" },
  { key: "Array.hashCode", sizes: LIST, setup: list, op: "x = a.hashCode();" },
  { key: "Object.toString", op: "x = self.toString();" },
  { key: "Object.hashCode", op: "x = self.hashCode();" },
  { key: "Object.equals", op: "x = self.equals(k);" },
  { key: "Symbol.toString", setup: "var v = :never;", op: "x = v.toString();" },
  { key: "String.join", sizes: LIST, setup: `${list} var s = ", ";`, op: "x = s.join(a);" },
  { key: "String.toLongWithBase", setup: 'var s = "ff00";', op: "x = s.toLongWithBase(16);" },
  { key: "op.throwCatch", op: "try { throw mError; } catch (e) { x = e; }" },
  ...each(["Math.sin", "Math.cos", "Math.tan", "Math.asin", "Math.acos", "Math.atan", "Math.sqrt", "Math.ln", "Math.floor", "Math.ceil", "Math.round", "Math.toRadians", "Math.toDegrees"], { setup: "var v = 0.61;" }, (f) => `x = Math.${f}(v);`),
  { key: "Math.log", op: "x = Math.log(12.5, 10);" },
  { key: "Math.pow", op: "x = Math.pow(1.7, 2.3);" },
  { key: "Math.atan2", op: "x = Math.atan2(0.3, 0.7);" },
  { key: "Math.max", op: "x = Math.max(1, 2);" },
  { key: "Math.min", op: "x = Math.min(1, 2);" },
  { key: "Math.abs", op: "x = Math.abs(-2);" },
  { key: "Math.srand", op: "Math.srand(7);" },
  { key: "IirFilter.initialize", setup: "var o = {:coefficients_a=>[1.0, -0.5, 0.1], :coefficients_b=>[0.2, 0.3, 0.1], :gain=>1.0};", op: "x = new Math.IirFilter(o);" },
  { key: "Math.rand", op: "x = Math.rand();" },
  { key: "Math.mean", sizes: LIST, setup: list, op: "x = Math.mean(a);" },
  { key: "Math.mode", sizes: LIST, setup: `${list} a[1] = a[0];`, op: "x = Math.mode(a);" },
  ...each(["Math.variance", "Math.stdev"], { sizes: LIST, setup: list }, (f) => `x = Math.${f}(a, null);`),
  { key: "Time.now", op: "x = Time.now();" },
  { key: "Time.today", op: "x = Time.today();" },
  { key: "Gregorian.info", setup: "var m = Time.now();", op: "x = Time.Gregorian.info(m, Time.FORMAT_SHORT);" },
  { key: "Gregorian.info.words", setup: "var m = Time.now();", op: "x = Time.Gregorian.info(m, Time.FORMAT_MEDIUM);" },
  { key: "Gregorian.utcInfo", setup: "var m = Time.now();", op: "x = Time.Gregorian.utcInfo(m, Time.FORMAT_SHORT);" },
  { key: "Gregorian.moment", setup: "var o = {:year=>2026, :month=>12, :day=>28, :hour=>12};", op: "x = Time.Gregorian.moment(o);" },
  { key: "Moment.add", setup: "var m = Time.now(); var o = new Time.Duration(60);", op: "x = m.add(o);" },
  { key: "Moment.subtract", setup: "var m = Time.now(); var o = new Time.Duration(60);", op: "x = m.subtract(o);" },
  { key: "Moment.value", setup: "var m = Time.now();", op: "x = m.value();" },
  { key: "Moment.compare", setup: "var m = Time.now();", op: "x = m.compare(m);" },
  { key: "Duration.multiply", setup: "var o = new Time.Duration(60);", op: "x = o.multiply(2);" },
  { key: "Gregorian.duration", setup: "var o = {:hours=>1, :minutes=>5};", op: "x = Time.Gregorian.duration(o);" },
  { key: "Gregorian.localMoment", setup: `${place} var m = Time.now();`, op: "x = Time.Gregorian.localMoment(p, m);" },
  { key: "Location.toDegrees", setup: place, op: "x = p.toDegrees();" },
  { key: "Location.toRadians", setup: place, op: "x = p.toRadians();" },
  { key: "Location.toGeoString", setup: place, op: "x = p.toGeoString(Position.GEO_DM);" },
  { key: "Location.getProjectedLocation", setup: place, op: "x = p.getProjectedLocation(1.0, 500);" },
  { key: "Weather.getSunrise", setup: `${place} var m = Time.now();`, op: "x = Weather.getSunrise(p, m);" },
  { key: "Weather.getSunset", setup: `${place} var m = Time.now();`, op: "x = Weather.getSunset(p, m);" },
  { key: "Storage.setValue", sizes: [10, 1000, 8000, 30000], setup: bytes, op: 'Application.Storage.setValue("v", b);' },
  { key: "Storage.getValue", sizes: [10, 1000, 8000, 30000], setup: `${bytes} Application.Storage.setValue("v", b);`, op: 'x = Application.Storage.getValue("v");' },
  { key: "Storage.getValue.missing", op: 'x = Application.Storage.getValue("none");' },
  { key: "Storage.deleteValue", op: 'Application.Storage.deleteValue("none");' },
  { key: "WatchUi.loadResource.string", op: "x = WatchUi.loadResource(Rez.Strings.AppName);" },
  { key: "Properties.getValue", op: 'x = Application.Properties.getValue("P");' },
  { key: "Properties.setValue", op: 'Application.Properties.setValue("P", 1);' },
  { key: "Application.getApp", op: "x = Application.getApp();" },
  { key: "ActivityMonitor.getInfo", op: "x = ActivityMonitor.getInfo();" },
  { key: "ActivityMonitor.getHistory", op: "x = ActivityMonitor.getHistory();" },
  { key: "ActivityMonitor.getHeartRateHistory", op: "x = ActivityMonitor.getHeartRateHistory(10, true);" },
  { key: "UserProfile.getProfile", op: "x = UserProfile.getProfile();" },
  { key: "UserProfile.getHeartRateZones", op: "x = UserProfile.getHeartRateZones(UserProfile.HR_ZONE_SPORT_GENERIC);" },
  { key: "SensorHistory.getHeartRateHistory", op: "x = SensorHistory.getHeartRateHistory({:period=>10});" },
  ...each(["SensorHistory.getStressHistory", "SensorHistory.getBodyBatteryHistory", "SensorHistory.getTemperatureHistory", "SensorHistory.getElevationHistory", "SensorHistory.getPressureHistory", "SensorHistory.getOxygenSaturationHistory"], {}, (f) => `x = SensorHistory.${f}({:period=>10});`),
  { key: "HeartRateIterator.getMax", setup: "var it = ActivityMonitor.getHeartRateHistory(null, true);", op: "x = it.getMax();" },
  { key: "SensorHistoryIterator.getMax", setup: "var it = SensorHistory.getHeartRateHistory({});", op: "x = it.getMax();" },
  { key: "UserProfile.getUserActivityHistory", op: "x = UserProfile.getUserActivityHistory();" },
  { key: "UserProfile.getCurrentSport", op: "x = UserProfile.getCurrentSport();" },
  { key: "Activity.getProfileInfo", op: "x = Activity.getProfileInfo();" },
  { key: "HeartRateIterator.next", setup: "var it = ActivityMonitor.getHeartRateHistory(null, true);", op: "x = it.next(); if (x == null) { break; }" },
  { key: "UserActivityHistoryIterator.next", setup: "var it = UserProfile.getUserActivityHistory();", op: "x = it.next(); if (x == null) { break; }", checkOnly: "mj has no past activities" },
  { key: "SensorHistoryIterator.next", setup: "var it = SensorHistory.getHeartRateHistory({});", op: "x = it.next(); if (x == null) { break; }" },
  { key: "Weather.getCurrentConditions", op: "x = Weather.getCurrentConditions();" },
  { key: "Weather.getHourlyForecast", op: "x = Weather.getHourlyForecast();" },
  { key: "Weather.getDailyForecast", op: "x = Weather.getDailyForecast();" },
  { key: "Position.getInfo", op: "x = Position.getInfo();" },
  { key: "System.getDisplayMode", op: "x = System.getDisplayMode();" },
  { key: "Attention.backlight", op: "Attention.backlight(false);" },
  { key: "Graphics.getFontHeight", op: "x = Graphics.getFontHeight(Graphics.FONT_SMALL);" },
  { key: "Graphics.getVectorFont", op: 'x = Graphics.getVectorFont({:face=>"RobotoRegular", :size=>40});' },
  { key: "Dc.getTextDimensions", sizes: LIST, setup: text, op: "x = mDc.getTextDimensions(s, Graphics.FONT_SMALL);" },
  { key: "Dc.getTextWidthInPixels", sizes: LIST, setup: text, op: "x = mDc.getTextWidthInPixels(s, Graphics.FONT_SMALL);" },
  { key: "Graphics.fitTextToArea", sizes: LIST, setup: text, op: "x = Graphics.fitTextToArea(s, Graphics.FONT_SMALL, 200, 100, true);" },
  { key: "Graphics.getFontAscent", op: "x = Graphics.getFontAscent(Graphics.FONT_SMALL);" },
  { key: "BufferedBitmapReference.get", setup: "var o = Graphics.createBufferedBitmap({:width=>20, :height=>20});", op: "x = o.get();" },
  { key: "Dc.getWidth", op: "x = mDc.getWidth();" },
  { key: "Dc.clearClip", op: "mDc.clearClip();" },
  { key: "Dc.setAntiAlias", op: "mDc.setAntiAlias(false);" },
  { key: "Dc.setBlendMode", op: "mDc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);" },
  { key: "BoundingBox.addPoints", sizes: [4, 40, 400], setup: "var o = new Graphics.BoundingBox(); var a = new [n]; for (var i = 0; i < n; i++) { a[i] = [i, i]; }", op: "o.addPoints(a);" },
  { key: "BoundingBox.addPoint", setup: "var o = new Graphics.BoundingBox();", op: "o.addPoint(5, 5);" },
  { key: "Text.initialize", op: 'x = new WatchUi.Text({:text=>"Hello", :color=>Graphics.COLOR_WHITE, :font=>Graphics.FONT_SMALL});' },
  { key: "Text.draw", setup: 'var o = new WatchUi.Text({:text=>"Hello", :color=>Graphics.COLOR_WHITE, :font=>Graphics.FONT_SMALL});', op: "o.draw(mDc);" },
  { key: "TextArea.initialize", op: 'x = new WatchUi.TextArea({:text=>"Hello", :color=>Graphics.COLOR_WHITE, :font=>Graphics.FONT_SMALL, :width=>200, :height=>100});' },
  { key: "TextArea.draw", setup: 'var o = new WatchUi.TextArea({:text=>"The quick brown fox jumps over the lazy dog", :color=>Graphics.COLOR_WHITE, :font=>Graphics.FONT_SMALL, :width=>200, :height=>100});', op: "o.draw(mDc);" },
  { key: "Bitmap.initialize", op: "x = new WatchUi.Bitmap({:rezId=>Rez.Drawables.LauncherIcon});" },
  { key: "WatchUi.getCurrentView", op: "x = WatchUi.getCurrentView();" },
  { key: "Menu2.initialize", op: 'x = new WatchUi.Menu2({:title=>"Menu"});' },
  { key: "Menu2.addItem", setup: 'var o = new WatchUi.Menu2({:title=>"Menu"}); var i = new WatchUi.MenuItem("One", "two", 1, null);', op: "o.addItem(i);" },
  { key: "Menu2.findItemById", sizes: [5, 50], setup: 'var o = new WatchUi.Menu2({:title=>"Menu"}); for (var i = 0; i < n; i++) { o.addItem(new WatchUi.MenuItem("One", "two", i, null)); }', op: "x = o.findItemById(n - 1);" },
  { key: "MenuItem.setLabel", setup: 'var o = new WatchUi.MenuItem("One", "two", 1, null);', op: 'o.setLabel("Two");' },
  { key: "MenuItem.initialize", op: 'x = new WatchUi.MenuItem("One", "two", 1, null);' },
  { key: "Timer.start", setup: "var o = new Timer.Timer();", op: "o.start(method(:never), 60000, false); o.stop();", includes: ["Object.method"] },
  { key: "Object.method", op: "x = method(:never);" },
  { key: "Object.weak", op: "x = self.weak();" },
  { key: "WeakReference.get", setup: "var o = self.weak();", op: "x = o.get();" },
  { key: "Communications.encodeURL", sizes: LIST, setup: text, op: "x = Communications.encodeURL(s);" },
  ...(["SHA1", "MD5", "SHA256"] as const).map((algorithm): TimedCall => ({ key: `Cryptography.Hash.update.${algorithm.toLowerCase()}`, sizes: [16, 1024, 8192], setup: `${bytes} var h = new Cryptography.Hash({:algorithm=>Cryptography.HASH_${algorithm}});`, op: "h.update(b);" })),
  { key: "Hash.digest", setup: "var b = bytes(16);", op: "x = new Cryptography.Hash({:algorithm=>Cryptography.HASH_SHA256}); x.update(b); x = x.digest();", includes: ["Cryptography.Hash.update.sha256"] },
  ...cipher(128, "ECB"), ...cipher(128, "CBC"), ...cipher(256, "ECB"), ...cipher(256, "CBC"),
  { key: "Buf.fillRectangle", sizes: [16, 200], op: "mDc.fillRectangle(0, 0, n, n);", checkOnly: "MJ Probe's loops and frames disagree" },
  { key: "Buf.fillCircle", sizes: [32, 100], op: "mDc.fillCircle(100, 100, n);", checkOnly: "MJ Probe's loops and frames disagree" },
  { key: "Buf.drawText", op: 'mDc.drawText(100, 100, Graphics.FONT_SMALL, "Score 99", Graphics.TEXT_JUSTIFY_CENTER);', checkOnly: "MJ Probe's loops and frames disagree" },
];

const RUNS_FOR_MS = 50;
const MOST_PASSES = 2500;
const TICK_MS = 50;
const ROWS_A_LINE = 10;
const BUILD = "BUILD_ID";
const BATCHES_FOR_MS = 30_500;
interface Row { call: TimedCall; size: number }
const ROWS: readonly Row[] = TIMED_CALLS.flatMap((call) => (call.sizes ?? [1]).map((size) => ({ call, size })));

const NOT_HERE = "not on this watch";

const sourceText = (lacking: ReadonlySet<TimedCall>) => `import Toybox.Activity; import Toybox.ActivityMonitor; import Toybox.Application; import Toybox.Attention; import Toybox.Communications; import Toybox.Cryptography; import Toybox.Graphics; import Toybox.Lang; import Toybox.Math; import Toybox.Position; import Toybox.Sensor; import Toybox.SensorHistory; import Toybox.StringUtil; import Toybox.System; import Toybox.Time; import Toybox.Timer; import Toybox.UserProfile; import Toybox.WatchUi; import Toybox.Weather;

var gSaid = ""; var gFrom = [0, 0]; var gHeld = 0;
function say() { if (gHeld > 0) { System.println("#K " + gFrom[0] + " " + gFrom[1] + gSaid); } gSaid = ""; gHeld = 0; }

class CallsApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new CallsView()]; }
    function onStop(state) { say(); System.println("#K onStop"); }
}

class CallsView extends WatchUi.View {
    var mTimer = null; var mRow = 0; var mPass = 0; var mDc = null; var mBuffer = null; var mError = new Lang.Exception(); var mFromUpdate = false; var mBatches = null; var mBegan = 0;
    var mSizes = [${ROWS.map((r) => r.size).join(",")}];
    function initialize() { View.initialize(); }
    function onShow() as Void {
        if (mTimer != null) { return; }
        var at = Application.Storage.getValue("at");
        if (at != null) { mPass = at[0]; mRow = at[1]; System.println("#K closed " + mPass + " " + mRow); next(); }
        System.println("#K launch at=" + Time.now().value() + " fw=" + System.getDeviceSettings().firmwareVersion + " build=${BUILD} rows=" + mSizes.size() + " pass=" + mPass + " row=" + mRow);
        mBuffer = Graphics.createBufferedBitmap({:width=>200, :height=>200}).get();
        mDc = mBuffer.getDc();
        mDc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        mTimer = new Timer.Timer();
        mTimer.start(method(:tick), ${TICK_MS}, true);
    }
    function next() { mRow++; if (mRow >= mSizes.size()) { mRow = 0; mPass++; } }
    function onBatch(data as Sensor.SensorData) as Void { mBatches += " " + (System.getTimer() - mBegan); }
    function never() as Void {}
    function tick() as Void {
        if (mPass >= 2) {
            if (mBatches == null) {
                mBatches = "";
                mBegan = System.getTimer();
                Application.Storage.deleteValue("at");
                Application.Storage.deleteValue("v");
                Sensor.registerSensorDataListener(method(:onBatch), {:period=>1, :accelerometer=>{:enabled=>true, :sampleRate=>25}});
                WatchUi.requestUpdate();
            }
            if (System.getTimer() - mBegan > ${BATCHES_FOR_MS}) {
                mTimer.stop();
                Sensor.unregisterSensorDataListener();
                System.println("#K batches" + mBatches);
                System.println("#K done");
                System.exit();
            }
            return;
        }
        if (mPass == 0) { step(); } else { mFromUpdate = true; }
        if (mPass == 1 || mRow % 10 == 0) { WatchUi.requestUpdate(); }
    }
    function step() {
        Application.Storage.setValue("at", [mPass, mRow]);
        if (gHeld == 0) { gFrom = [mPass, mRow]; }
        try {
            var got = run(mRow, mSizes[mRow]);
            gSaid += " " + got[0] + ":" + got[1];
            gHeld++;
        } catch (e) {
            say();
            System.println("#K " + mPass + " " + mRow + " threw " + e.getErrorMessage());
        }
        if (gHeld == ${ROWS_A_LINE} || mRow == mSizes.size() - 1) { say(); }
        next();
    }
    function onUpdate(dc) as Void {
        if (mFromUpdate) { mFromUpdate = false; if (mPass == 1) { step(); } }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(dc.getWidth() / 2, dc.getHeight() * 0.3, Graphics.FONT_MEDIUM, "MJ Calls", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() * 0.5, Graphics.FONT_XTINY, "wait about 3 minutes\\nwhen it closes by itself\\nplug the watch in", Graphics.TEXT_JUSTIFY_CENTER);
    }
    function text(n) { var s = "abcd efgh ijkl,"; while (s.length() < n) { s += s; } return s.substring(0, n); }
    function bytes(n) { return new [n]b; }
    function list(n) { var a = new [n]; for (var i = 0; i < n; i++) { a[i] = i; } return a; }
    function dict(n) { var d = {}; for (var i = 0; i < n; i++) { d.put(i, i); } return d; }

    function run(row, n) { switch (row) {
${ROWS.map(({ call }, i) => `        case ${i}: ${lacking.has(call) ? `throw new Lang.InvalidValueException("${NOT_HERE}")` : `return c${TIMED_CALLS.indexOf(call)}(n)`};`).join("\n")}
    } return null; }
${TIMED_CALLS.map((c, i) => lacking.has(c) ? "" : `    function c${i}(n) { var x = null; ${c.setup ?? ""} var k = 0; var t0 = System.getTimer(); var t = t0; while (t - t0 < ${RUNS_FOR_MS} && k < ${MOST_PASSES}) { ${c.op} k++; t = System.getTimer(); } return [k, t - t0]; }`).join("\n")}
}
`;

const idOf = (source: string) => Bun.hash(source).toString(16).slice(0, 8);

function writeCallsApp(device: string, lacking: ReadonlySet<TimedCall>): string {
  const source = sourceText(lacking), build = idOf(source);
  for (const d of ["source", "resources"]) mkdirSync(join(CALLS_APP_DIR, d), { recursive: true });
  writeFileSync(join(CALLS_APP_DIR, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(CALLS_APP_DIR, "manifest.xml"), manifest("7b1f0d3a9c2e4f5688d1a4c07e93b2f6", "CallsApp", ["Communications", "Positioning", "Sensor", "SensorHistory", "UserProfile"], device));
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(CALLS_APP_DIR, "resources", "icon.png"));
  writeFileSync(join(CALLS_APP_DIR, "resources", "resources.xml"), `<resources>\n    <strings><string id="AppName">MJ Calls</string></strings>\n    <properties><property id="P" type="number">1</property></properties>\n    <drawables><bitmap id="LauncherIcon" filename="icon.png"/></drawables>\n</resources>\n`);
  writeFileSync(join(CALLS_APP_DIR, "source", "Calls.mc"), source.replace(BUILD, build));
  return build;
}

function callsLackingOn(prg: string, device: string): Set<TimedCall> {
  const { sim } = new Session(prg, { deviceId: device, logFile: false }).start(), lacking = new Set<TimedCall>();
  sim.runFor(TICK_MS / 2);
  const { view } = sim.views.at(-1)!;
  TIMED_CALLS.forEach((call, i) => {
    sim.callback("trying", () => sim.invoke(view, `c${i}`, [call.sizes?.[0] ?? 1]));
    if (sim.crash?.kind === "Symbol Not Found Error") lacking.add(call);
    sim.crash = null;
  });
  return lacking;
}

export interface CallsApp { prg: string; build: string; lacking: string[] }

export async function buildCallsApp(device: string = DEFAULT_DEVICE): Promise<CallsApp> {
  const prg = join(CALLS_APP_DIR, "bin", "MJCalls.prg");
  const compiled = async (lacking: ReadonlySet<TimedCall>) => {
    const build = writeCallsApp(device, lacking), b = await buildAsync(CALLS_APP_DIR, { device, out: prg, release: true, tryDevice: true });
    if (!b.ok) throw new Error(`MJ Calls didn't compile for ${device}: ${b.errors.map((e) => e.message).join("; ") || b.raw}`);
    return build;
  };
  const whole = await compiled(new Set()), lacking = callsLackingOn(prg, device);
  const build = lacking.size ? await compiled(lacking) : whole;
  const { ended } = readCalls(mjCallsRun(prg, device));
  if (ended !== FINISHED) throw new Error(`MJ Calls doesn't get to its end on mj's ${device}: ${ended}`);
  return { prg, build, lacking: [...lacking].map((c) => c.key) };
}

export function mjCallsRun(prg: string, device: string, priced: Record<string, Cost> = {}): string {
  const s = new Session(prg, { deviceId: device, logFile: false });
  s.sim.profile = { ...s.sim.profile, costs: { ...s.sim.profile.costs, ...priced } };
  const lines: string[] = [];
  s.sim.onPrint = ({ text: line }) => lines.push(line);
  s.start();
  s.sim.runUntil(s.sim.clock + 600e6, () => lines.includes("#K onStop"));
  if (s.sim.crash) throw new Error(`MJ Calls crashed in mj after ${lines.at(-1)}: ${s.sim.crash.kind} ${s.sim.crash.detail}`);
  return lines.join("\n");
}

const FINISHED = "it finished and closed itself";

export interface CallsRun { usPerCall: (row: number, pass?: number) => number; threw: Map<number, string>; closed: number[]; batches: number[]; firmware?: string; build?: string; ranOn: string; whole: boolean; ended: string }

export function readCalls(log: string, crashes: AppCrash[] = []): CallsRun {
  const all = log.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("#K "));
  const lines = all.slice(Math.max(0, all.findLastIndex((l) => / pass=0 row=0$/.test(l))));
  const us = [new Map<number, number>(), new Map<number, number>()], threw = new Map<number, string>(), closed: number[] = [];
  for (const l of lines) {
    const timed = /^#K (\d) (\d+)((?: \d+:\d+)+)$/.exec(l), failed = /^#K \d (\d+) threw (.*)/.exec(l), shut = /^#K closed \d (\d+)/.exec(l);
    timed?.[3]!.trim().split(" ").forEach((cell, i) => {
      const [n, ms] = cell.split(":").map(Number) as [number, number], row = Number(timed[2]) + i;
      if (n) us[Number(timed[1])]!.set(row, (ms * 1000) / n);
      else threw.set(row, "had nothing to read");
    });
    if (failed) threw.set(Number(failed[1]), failed[2]!);
    if (shut) closed.push(Number(shut[1]));
  }
  const launch = lines.findLast((l) => l.startsWith("#K launch")), startedAt = Number(/ at=(\d+)/.exec(launch ?? "")?.[1] ?? NaN) * 1000;
  const crash = crashes.findLast((c) => c.file.toUpperCase() === CALLS_LOG && Date.parse(c.time) >= startedAt);
  const next = us[0]!.size + us[1]!.size + threw.size;
  const unread = ROWS.filter((_, row) => !(us[0]!.has(row) && us[1]!.has(row)) && !threw.has(row) && !closed.includes(row)).length;
  const ended = !lines.length ? "nothing in the log: MJ Calls hasn't been opened"
    : !launch ? "the log's start is gone: the watch keeps only the end of a long log"
    : crash ? `it crashed after ${next} rows: ${crash.error}, ${crash.time}`
    : lines.includes("#K done") ? FINISHED
    : lines.at(-1) === "#K onStop" ? `closed early after ${next} rows, without a crash`
    : `the log stops after ${next} rows, with no crash in the watch's crash log`;
  const fw = /fw=\[(\d+), (\d+)\]/.exec(launch ?? "");
  return {
    usPerCall: (row, pass) => {
      const [timer, update] = us.map((m) => m.get(row) ?? NaN) as [number, number];
      if (pass !== undefined) return [timer, update][pass]!;
      return Number.isNaN(timer) ? update : Number.isNaN(update) ? timer : (timer + update) / 2;
    },
    threw, closed, ended, whole: !!launch && lines.includes("#K done") && !unread, build: / build=(\w+)/.exec(launch ?? "")?.[1], ranOn: startedAt ? new Date(startedAt).toISOString().slice(0, 10) : "",
    batches: (lines.findLast((l) => l.startsWith("#K batches")) ?? "").split(" ").slice(2).map(Number),
    firmware: fw ? `${fw[1]}.${fw[2]!.padStart(2, "0")}` : undefined,
  };
}

const sizeField = (key: string) => (key.startsWith("Cryptography.") ? "perByte" : "perItem");
const OFF_BY = 0.25, FAR_OFF = 0.5;

interface Point { size: number; us: number; whole: number }
const missed = (curve: readonly number[], points: readonly Point[]) => points.map(({ size, us, whole }) => (curve.reduce((sum, c, power) => sum + c * size ** power, 0) - us) / whole);
const badness = (curve: readonly number[], points: readonly Point[]) => missed(curve, points).reduce((sum, off) => sum + off * off, 0);

function solve(powers: readonly number[], points: readonly Point[]): number[] | null {
  const rows = powers.map((p) => [...powers.map((q) => points.reduce((sum, { size, whole }) => sum + size ** (p + q) / whole ** 2, 0)), points.reduce((sum, { size, us, whole }) => sum + (us * size ** p) / whole ** 2, 0)]);
  for (let i = 0; i < rows.length; i++) {
    const pivot = rows[i]![i]!;
    if (!(Math.abs(pivot) > 0)) return null;
    for (let k = 0; k < rows.length; k++) {
      if (k === i) continue;
      const by = rows[k]![i]! / pivot;
      rows[k] = rows[k]!.map((x, col) => x - by * rows[i]![col]!);
    }
  }
  const curve = [0, 0, 0];
  powers.forEach((p, i) => { curve[p] = rows[i]!.at(-1)! / rows[i]![i]!; });
  return curve.every((x) => x >= 0) ? curve : null;
}

function curveThrough(points: readonly Point[]): number[] {
  const best = (choices: number[][]) => choices.flatMap((powers) => {
    const curve = solve(powers, points);
    return curve ? [curve] : [];
  }).sort((a, b) => badness(a, points) - badness(b, points))[0] ?? [0, 0, 0];
  const line = best([[0, 1], [0], [1]]);
  const bends = points.length > 2 && missed(line, points).some((off) => Math.abs(off) > FAR_OFF);
  const curve = bends ? best([[0, 1, 2], [1, 2], [0, 2], [2]]) : line;
  return badness(curve, points) < badness(line, points) ? curve : line;
}

export function fitCalls(prg: string, device: string, watch: CallsRun, note: string): { costs: Record<string, Cost>; report: string[] } {
  const priced = TIMED_CALLS.filter((c) => c.op && !c.checkOnly), costs: Record<string, Cost> = {}, loop = ROWS.findIndex((r) => !r.call.op);
  const free = (calls: readonly TimedCall[]) => Object.fromEntries(calls.map(({ key }) => [key, { us: 0, source: "watch" } satisfies Cost]));
  const fit = (calls: readonly TimedCall[], unfitted: readonly TimedCall[]) => {
    const mj = readCalls(mjCallsRun(prg, device, { ...free(unfitted), ...costs }));
    for (const call of calls) {
      const points = ROWS.flatMap((r, row) => {
        const us = watch.usPerCall(row) - watch.usPerCall(loop) - (mj.usPerCall(row) - mj.usPerCall(loop));
        return r.call === call && !Number.isNaN(us) ? [{ size: call.sizes ? r.size : 0, us, whole: watch.usPerCall(row) }] : [];
      });
      if (!points.length) continue;
      const [us, each, squared] = (call.sizes ? curveThrough(points) : [Math.max(0, points[0]!.us), 0, 0]) as [number, number, number];
      costs[call.key] = {
        us: Math.round(us * 100) / 100,
        ...(each > 0 ? { [sizeField(call.key)]: Number(each.toPrecision(4)) } : {}),
        ...(squared > 0 ? { perItemSquared: Number(squared.toPrecision(4)), timedToItems: Math.max(...points.map((p) => p.size)) } : {}),
        source: "watch",
        note: `${call.sizes ? `${points.map((p) => p.size).join(", ")} items; ` : ""}${note}`,
      };
    }
  };
  for (let left = priced; left.length; ) {
    const ready = left.filter((c) => !left.some((other) => c.includes?.includes(other.key)));
    fit(ready, left);
    left = left.filter((c) => !ready.includes(c));
  }
  return { costs, report: compareCalls(watch, readCalls(mjCallsRun(prg, device, costs))) };
}

export function compareCalls(watch: CallsRun, mj: CallsRun): string[] {
  const name = (row: number) => `${ROWS[row]!.call.key}${ROWS[row]!.call.sizes ? ` ${ROWS[row]!.size}` : ""}`;
  const off = ROWS.flatMap((r, row) => {
    const [w, m] = [watch.usPerCall(row), mj.usPerCall(row)];
    return Number.isNaN(w) || Number.isNaN(m) || Math.abs(Math.log(m / w)) < Math.log(1 + OFF_BY) ? [] : [`  ${name(row).padEnd(52)} ${w.toFixed(1).padStart(9)} ${m.toFixed(1).padStart(9)}  ${(m / w).toFixed(2)}${r.call.checkOnly ? `  (not fitted: ${r.call.checkOnly})` : ""}`];
  });
  const moved = ROWS.flatMap((_, row) => {
    const [timer, update] = [watch.usPerCall(row, 0), watch.usPerCall(row, 1)];
    return Math.abs(Math.log(timer / update)) > Math.log(1 + OFF_BY) ? [`  ${name(row).padEnd(52)} ${timer.toFixed(1).padStart(9)} ${update.toFixed(1).padStart(9)}`] : [];
  });
  const refused = (run: CallsRun, other: CallsRun) => [...run.threw].filter(([row, why]) => other.threw.get(row) !== why).map(([row, why]) => `${name(row)}: ${why}`);
  const missing = ROWS.flatMap((_, row) => (Number.isNaN(watch.usPerCall(row)) && !watch.threw.has(row) ? [name(row)] : []));
  const list = (title: string, rows: string[]) => (rows.length ? [title, ...rows] : []);
  return [
    `${ROWS.length - missing.length} of ${ROWS.length} rows timed or refused on the watch${missing.length ? `. Missing: ${missing.join(", ")}` : ""}`,
    ...list(`Rows more than ${OFF_BY * 100}% apart (microseconds a pass: watch, mj, mj/watch):`, off),
    ...list("Rows whose time depends on the callback on the watch (timer, onUpdate):", moved),
    ...list("Refused on the watch, not the same in mj:", refused(watch, mj).map((l) => `  ${l}`)),
    ...list("Refused in mj, not the same on the watch:", refused(mj, watch).map((l) => `  ${l}`)),
    ...list("Closed the app on the watch:", watch.closed.map((row) => `  ${name(row)}`)),
    `Sensor batches at (ms): watch ${watch.batches.join(" ") || "none"}, mj ${mj.batches.join(" ") || "none"}`,
  ];
}
