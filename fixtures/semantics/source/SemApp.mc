import Toybox.Activity;
import Toybox.Application;
import Toybox.Cryptography;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Position;
import Toybox.ScanCode;
import Toybox.StringUtil;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Weather;
import Toybox.WatchUi;

// Edge cases from the Connect IQ docs, printed one per line so mj diff can
// compare this VM with Garmin's simulator. Each test runs inside try/catch
// and prints the exception class, so a throw is a result, not a crash.

class SemApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new SemView()]; }
}

function exName(e) as String {
    if (e instanceof Lang.InvalidValueException) { return "InvalidValueException"; }
    if (e instanceof Lang.UnexpectedTypeException) { return "UnexpectedTypeException"; }
    if (e instanceof Lang.ValueOutOfBoundsException) { return "ValueOutOfBoundsException"; }
    if (e instanceof Lang.InvalidOptionsException) { return "InvalidOptionsException"; }
    if (e instanceof Lang.SerializationException) { return "SerializationException"; }
    if (e instanceof Lang.StorageFullException) { return "StorageFullException"; }
    if (e instanceof Cryptography.InvalidBlockSizeException) { return "InvalidBlockSizeException"; }
    return "Exception";
}

function u(x) { return x; }

function utcOf(secs) as String {
    var i = Gregorian.utcInfo(new Time.Moment(secs), Time.FORMAT_SHORT);
    return i.year + "/" + i.month + "/" + i.day + " " + i.hour + ":" + i.min + ":" + i.sec;
}

class Compares {
    var pairs as String = "";
    function initialize() {}
    function compare(a, b) { pairs += "(" + a + "," + b + ")"; return a - b; }
}

function hex(b as ByteArray) as String {
    return StringUtil.convertEncodedString(b, { :fromRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY, :toRepresentation => StringUtil.REPRESENTATION_STRING_HEX }) as String;
}

function bytesOf(s as String) as ByteArray {
    return StringUtil.convertEncodedString(s, { :fromRepresentation => StringUtil.REPRESENTATION_STRING_PLAIN_TEXT, :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY }) as ByteArray;
}

function hexBytes(s as String) as ByteArray {
    return StringUtil.convertEncodedString(s, { :fromRepresentation => StringUtil.REPRESENTATION_STRING_HEX, :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY }) as ByteArray;
}

function ty(v) as String {
    if (v instanceof Lang.Number) { return v + "N"; }
    if (v instanceof Lang.Float) { return v + "F"; }
    if (v instanceof Lang.Long) { return v + "L"; }
    if (v instanceof Lang.Double) { return v + "D"; }
    return "" + v;
}

// Garmin's simulator makes up new weather values, so only their types are pinned.
function kind(v) as String {
    if (v instanceof Lang.Number) { return "N"; }
    if (v instanceof Lang.Float) { return "F"; }
    return ty(v);
}

function deg(loc) as String {
    var d = loc.toDegrees();
    return d[0].format("%.9f") + "," + d[1].format("%.9f");
}

var sx = "global";

module ScopeMod {
    var sx = "module";
    class ScopeC {
        var sx = "class";
        function initialize() {}
        function bare() { return sx; }
        function global() { return $.sx; }
    }
}

function box(b as Graphics.BoundingBox) as String {
    return b.valid() + " " + ty(b.x) + " " + ty(b.y) + " " + ty(b.width) + " " + ty(b.height);
}

function lmLine(name as String, loc, m) as Void {
    try {
        var l = Gregorian.localMoment(loc, m);
        var i = Gregorian.info(l, Time.FORMAT_SHORT);
        p(name, ty(l.value()) + " off=" + ty(l.getOffset()) + " tz=" + ty(l.getTimeZoneOffset()) + " dst=" + ty(l.getDaylightSavingsTimeOffset()) + " isDst=" + l.isDaylightSavingsTime() + " toM=" + l.toMoment().value() + " info=" + i.year + "-" + i.month + "-" + i.day + " " + i.hour + ":" + i.min);
    } catch (e) { p(name, exName(e)); }
}

function sunDay(name as String, loc, m) as Void {
    try {
        var r = Weather.getSunrise(loc, m), s = Weather.getSunset(loc, m);
        var day0 = m.value() - m.value() % 86400;
        p(name, (r.value() - day0 >= 0 && r.value() - day0 < 86400) + " " + (s.value() - day0 >= 0 && s.value() - day0 < 86400));
    } catch (e) { p(name, exName(e)); }
}

function samples(v) as String {
    var s = "[";
    for (var i = 0; i < v.size(); i++) {
        var x = v[i];
        s += (i > 0 ? " " : "") + (x instanceof Lang.Float ? x.format("%.6f") + "F" : ty(x));
    }
    return s + "]";
}

function filtered(name as String, f, batches as Array) as Void {
    var s = "";
    for (var i = 0; i < batches.size(); i++) { s += (i > 0 ? " | " : "") + samples(f.apply(batches[i])); }
    p(name, s);
}

function filterOpts(name as String, fir as Boolean, opts) as Void {
    try { p(name, (fir ? new Math.FirFilter(opts) : new Math.IirFilter(opts)) != null); } catch (e) { p(name, exName(e) + " " + e.getErrorMessage()); }
}

function escFit(s as String or Null) as String {
    if (s == null) { return "null"; }
    var out = "";
    var chars = s.toCharArray();
    for (var i = 0; i < chars.size(); i++) {
        var code = chars[i].toNumber();
        out += code == 10 ? "|" : code == 8230 ? "..." : chars[i].toString();
    }
    return out;
}

function mkDict(keys as Array) as Dictionary {
    var d = {};
    for (var i = 0; i < keys.size(); i++) { d.put(keys[i], i); }
    return d;
}

class AlwaysEqual { function initialize() {} function equals(o) { return true; } }

function side() { System.println("  right side ran"); return true; }

function orRuns(name as String, v) as Void {
    p(name, "");
    if (v || side()) { p(name, "true"); }
    if (v) { p(name + ".if", "true"); }
}

class Linked { var other; function initialize() {} function hi() { return 1; } }

function newWeak() { return new Linked().weak(); }

function expiring() as Void {
    var a = new Linked(), w = a.weak(), again = w.weak();
    p("weak.ofWeak", (again == w) + " " + w.get().equals(a));
    a = null;
    p("weak.dropped", w.stillAlive() + " " + again.stillAlive() + " " + w.get() + " " + newWeak().stillAlive());
    var b = new Linked(), c = new Linked(), inCircle = b.weak();
    b.other = c; c.other = b; b = null; c = null;
    p("weak.circle", inCircle.stillAlive());
    inCircle.get().other = null;
    p("weak.circleBroken", inCircle.stillAlive());
    var d = new Linked(), dw = d.weak(), held = d.method(:hi);
    d = null;
    p("weak.method", dw.stillAlive());
    held = { "list" => [dw.get()] };
    p("weak.container", dw.stillAlive());
    held["list"][0] = null;
    p("weak.containerEmptied", dw.stillAlive());
    var bytes = [1, 2]b, bw = bytes.weak();
    bytes = null;
    p("weak.bytes", bw.stillAlive() + " " + new Lang.WeakReference().stillAlive());
}

function hashes() as Void {
    var x = u(5l), y = u(5l), z = x;
    p("hash.long", (x.hashCode() == z.hashCode()) + " " + (x.hashCode() == y.hashCode()));
    var e = u(1.5d), f = u(1.5d);
    p("hash.double", e.hashCode() == f.hashCode());
    var one = [1], two = [1];
    p("hash.array", (one.hashCode() == one.hashCode()) + " " + (one.hashCode() == two.hashCode()));
    p("toFloat.text", ["0x1F".toFloat(), "0x1.8p3".toFloat(), "-0x10".toFloat(), "0x".toFloat(), "inf".toFloat(), "1e40".toFloat(), "1e".toFloat()]);
    p("toDouble.text", ["0X1F".toDouble(), "infinity".toDouble(), "-inf".toDouble(), "nan(1)".toDouble(), "1e400".toDouble(), "0x1.g".toDouble()]);
}

function matching() as Void {
    orRuns("or.true", u(true)); orRuns("or.number", u(2)); orRuns("or.long", u(2l)); orRuns("or.zero", u(0));
    orRuns("or.float", u(2.0)); orRuns("or.char", u('x')); orRuns("or.symbol", u(:x)); orRuns("or.dict", u({ 1 => 1 }));
    p("eq.charNumber", (u('A') == u(65)) + " " + (u(65.0) == u('A')) + " " + (u('A') == u(66l)) + " " + u('A').equals(65) + " " + u(65).equals('A'));
    p("char.longWraps", u('A') + u(4294967297l));
    var o = new AlwaysEqual(), m = o.method(:equals);
    p("eq.method", (m == m) + " " + (m == o.method(:equals)) + " " + m.equals(o.method(:equals)) + " " + [m].indexOf(o.method(:equals)));
    var a = [1];
    p("eq.weak", (a.weak() == a.weak()) + " " + [a.weak()].indexOf(a.weak()));
    p("weak.small", u('A').weak() + " " + u(:a).weak().equals(:a));
    var mixed = ["x", 1, 'c', 2l, 1.5, null, :s, true];
    p("indexOf.kinds", [mixed.indexOf("x"), mixed.indexOf('c'), mixed.indexOf(2l), mixed.indexOf(2), mixed.indexOf(1.5), mixed.indexOf(1.5d), mixed.indexOf(null), mixed.indexOf(:s), mixed.indexOf(true)]);
    p("indexOf.equals", [new AlwaysEqual()].indexOf(3) + " " + [3].indexOf(new AlwaysEqual()) + " " + [[0], new AlwaysEqual()].removeAll(new AlwaysEqual()) + " " + [[1]].indexOf([1]) + " " + [[1]b].indexOf([1]b));
    var ones = [1.0, 1, 1l, 1];
    p("removeAll.kinds", ones.removeAll(1) + " " + ones + " " + ones.remove(1.0d));
    p("dict.numberKinds", { 1 => 1, 1l => 2, 1.0 => 3, 1.0d => 4 }.size() + " " + { 0.0 => 1, -0.0 => 2 }.size());
    var b = [1, 2, 1, 255, 65]b;
    p("bytes.find", [b.indexOf('A'), b.indexOf(-1), b.removeAll(1), b.removeAll(9), b]);
    try { p("bytes.indexOfBig", b.indexOf(258)); } catch (e) { p("bytes.indexOfBig", exName(e)); }
    try { p("bytes.removeLong", b.removeAll(u(2l))); } catch (e) { p("bytes.removeLong", exName(e)); }
    var h = [1, 2]b, before = h.hashCode();
    h[0] = 5;
    p("bytes.hash", (before == [1, 2]b.hashCode()) + " " + (h.hashCode() == before));
    p("compareTo.string", ["ab".compareTo("a"), "a".compareTo("ab"), "ab".compareTo("az"), "é".compareTo("e"), "ab".compareTo("ab")]);
    p("compareTo.small", [u(true).compareTo(false), u(true).compareTo(1), u('A').compareTo(66), u('C').compareTo('A'), u(false).compareTo('A')]);
    p("symbol.toNumber", u(:f).toNumber() == u(:f).hashCode());
    p("toLong.big", ["9223372036854775807".toLong(), "9223372036854775808".toLong(), "-9223372036854775809".toLong()]);
    p("toLongWithBase", ["100000000".toLongWithBase(16), "0x100000000".toLongWithBase(0), "017".toLongWithBase(0), "z".toLongWithBase(36), "bad".toLongWithBase(2), "ffffffffffffffff".toLongWithBase(16)]);
    var plain = new Lang.Object();
    plain.initialize();
    p("object.new", plain.equals(plain) + " " + plain.equals(new Lang.Object()));
}

function p(name as String, v) as Void {
    System.println(name + " = " + v);
}

class SemView extends WatchUi.View {
    var mDone = false;
    function initialize() { View.initialize(); }

    function lang() as Void {
        // && and || operand values
        p("and.0_5", u(0) && u(5));
        p("and.3_5", u(3) && u(5));
        p("or.3_0", u(3) || u(0));
        p("or.0_7", u(0) || u(7));
        p("or.false_true", u(false) || u(true));
        p("not.5", !5);
        p("tilde.5", ~5);
        p("not.true", !true);
        // integers
        p("int.overflow", 0x7fffffff + 1);
        p("int.mulOverflow", 65536 * 65536);
        p("int.div", -7 / 2);
        p("int.mod", -7 % 2);
        p("int.shr", -16 >> 2);
        p("int.prec", 1 + 2 << 3);
        p("long.big", 0x7fffffffl + 1);
        p("num.equalsFloat", (1).equals(1.0));
        p("num.eqFloat", 1 == 1.0);
        p("float.toNumber", (6.8).toNumber() + "," + (-5.7).toNumber());
        p("round", Math.round(2.5) + "," + Math.round(-2.5) + "," + Math.round(2.4));
        p("char.plus", 'a' + 1);
        p("char.toNumber", 'A'.toNumber());
        // strings
        p("sub.neg", "hello".substring(-3, null));
        p("sub.negEnd", "hello".substring(1, -1));
        p("sub.null", "hello".substring(null, 2));
        p("sub.bad", "hello".substring(3, 1));
        p("sub.past", "hello".substring(2, 9));
        p("find.none", "hello".find("z"));
        p("toNumber.lead", "1200 E. 151st".toNumber());
        p("toNumber.float", "3.14".toNumber());
        p("toNumber.bad", "abc".toNumber());
        p("toNumber.over", "99999999999".toNumber());
        p("toNumber.plus", "+42".toNumber());
        p("toNumber.space", " 42".toNumber());
        p("toLong.over", "99999999999".toLong());
        p("toFloat.ip", "192.168.0.1".toFloat());
        p("base.0x", "0x1F".toNumberWithBase(0));
        p("base.36", "z".toNumberWithBase(36));
        p("base.16", "ff".toNumberWithBase(16));
        p("base.2", "101".toNumberWithBase(2));
        p("fmt.plus0", (42).format("%+05d"));
        p("fmt.x", (255).format("%x") + "," + (255).format("%X") + "," + (-1).format("%x"));
        p("fmt.o", (8).format("%o"));
        p("fmt.e", (12345.678).format("%e"));
        p("fmt.u", (-1).format("%u"));
        p("fmt.f2", (2.345).format("%.2f"));
        p("fmt.width", (3).format("%4d") + "|");
        p("lang.format", Lang.format("$1$-$2$-$1$", ["a", 7]));
        p("str.concatNull", "x" + null);
        p("str.concatNum", 1 + "2");
        p("str.compare", "a".compareTo("b") + "," + "b".compareTo("a") + "," + "a".compareTo("a"));
        // arrays and dictionaries
        var a = [1, 2, 3, 4];
        p("slice.neg", a.slice(-2, null));
        p("slice.past", a.slice(1, 10));
        p("slice.negStart", a.slice(-10, 2));
        p("indexOf.none", a.indexOf(9));
        var b = [3, 1, 2, 1];
        b.remove(1);
        p("remove.first", b);
        var s = [2, 1, 3.0f, 0.0d];
        try { s.sort(null); p("sort.mixed", s); } catch (e) { p("sort.mixed", exName(e)); }
        try { var m = ["1", 1]; m.sort(null); p("sort.bad", m); } catch (e) { p("sort.bad", exName(e)); }
        var arr = new [3];
        p("newArray", arr);
        var d = {"k" => 1};
        p("dict.missing", d.get("nope"));
        p("weak.num", (5).weak());
        p("weak.str", "s".weak());
        var ba = [1, 2, 3]b;
        try { ba.add(300); p("ba.add300", ba); } catch (e) { p("ba.add300", exName(e)); }
        try { ba.add("x"); p("ba.addStr", ba); } catch (e) { p("ba.addStr", exName(e)); }
        var self2 = [1, 2]b;
        self2.addAll(self2);
        p("ba.addAllSelf", self2);
        var grow = []b;
        grow.addAll(new [70000]b);
        p("ba.addAllBig", grow.size());
        var bc = []b;
        bc.add('A');
        p("ba.addChar", bc);
        try { bc.add('\u00e9'); p("ba.addCharHigh", "ok"); } catch (e) { p("ba.addCharHigh", exName(e)); }
        var longs = [9007199254740993l, 9007199254740992l];
        longs.sort(null);
        p("sort.longs", longs[0] + " " + longs[1]);
        var bom = StringUtil.convertEncodedString("\ufeffA", {:fromRepresentation => StringUtil.REPRESENTATION_STRING_PLAIN_TEXT, :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY});
        p("utf8.bom", StringUtil.convertEncodedString(bom, {:fromRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY, :toRepresentation => StringUtil.REPRESENTATION_STRING_PLAIN_TEXT}).length());
        // transforms
        var t = new Graphics.AffineTransform();
        t.scale(0.0, 0.0);
        try { t.invert(); p("xf.invertSingular", "ok"); } catch (e) { p("xf.invertSingular", exName(e)); }
        try { t.setMatrix([1, 2, 3]); p("xf.setMatrix3", "ok"); } catch (e) { p("xf.setMatrix3", exName(e)); }
        // storage
        try { Application.Storage.setValue(:sym, 1); p("storage.symKey", "ok"); } catch (e) { p("storage.symKey", exName(e)); }
        var bad = [:sym, [:sym]];
        for (var i = 0; i < bad.size(); i++) { try { Application.Storage.setValue(i, bad[i]); p("storage.symValue" + i, "ok"); } catch (e) { p("storage.symValue" + i, e.getErrorMessage()); } }
        var big = new [4000];
        for (var i = 0; i < big.size(); i++) { big[i] = i; }
        try { Application.Storage.setValue("big", big); p("storage.big", "ok"); } catch (e) { p("storage.big", exName(e)); }
        Application.Storage.deleteValue("big");
        var kept = [1, 200]b;
        try { Application.Storage.setValue("bytes", kept); kept[0] = 9; p("storage.bytes", Application.Storage.getValue("bytes")); } catch (e) { p("storage.bytes", exName(e)); }
        Application.Storage.deleteValue("bytes");
        try { Application.Storage.setValue("numbers", [1.5, 2.5d, 3l, 'c']); p("storage.numbers", Application.Storage.getValue("numbers")); } catch (e) { p("storage.numbers", exName(e)); }
        Application.Storage.deleteValue("numbers");
    }

    function facts() as Void {
        var sc = new ScopeMod.ScopeC();
        p("scope.bare", sc.bare());
        p("scope.global", sc.global());
        var m = Graphics;
        p("const.dyn", m.COLOR_RED);
        p("fmt.dBigFloat", u(1.0e10).format("%d"));
        p("fmt.oNegFloat", u(-2.0).format("%o"));
        p("fmt.nan", Math.acos(2.0).format("%f"));
        p("base.0oct", "010".toNumberWithBase(0));
        p("toNumber.dot", ".5".toNumber());
        p("weak.bool", u(true).weak() != null);
        var n = Math.acos(2.0);
        p("nan.equals", n.equals(n) + "," + (n == n));
        p("nan.lte", Math.sqrt(-1.0) <= 1.0);
        p("float.hashNegInf", (u(-1.0e38) * u(1.0e38)).hashCode());
        p("char.upperSz", u('\u00df').toUpper());
        var s = u("ab");
        p("str.toStringSame", s.toString() == s);
        p("str.hashCode", u("hello").hashCode());
        p("str.eqLiteral", "ab" == "ab");
        p("str.eqRef", u("a") + u("b") == "ab");
        var words = ["ab", "ab", ["ab", "ab"], ["ab"]];
        p("str.sameArray", words[0] == words[1]); p("str.nestedArray", words[2][0] == words[2][1]);
        p("str.outerAndNested", words[0] == words[2][0]); p("str.twoNested", words[2][0] == words[3][0]);
        var d2 = {};
        for (var i = 0; i < 6; i++) { d2.put(i * 5, i); }
        p("dict.growOrder", d2.keys());
        p("dict.literalOrder", {12 => 0, 1 => 0, 23 => 0, 2 => 0, 34 => 0}.keys());
        p("str.hashNonAscii", u("Jos\u00e9").hashCode() + "," + u("\u674e\u534e").hashCode());
        var d3 = {};
        var k3 = [0, 1, 5, 6, 7, 8];
        for (var i = 0; i < k3.size(); i++) { d3.put(k3[i], i); }
        d3.remove(7);
        d3.remove(8);
        d3.remove(0);
        d3.put(10, 0);
        p("dict.shrinkThenRemove", d3.keys());
        var d4 = mkDict([1, 0, 11, 22, 33, 2, 13]);
        d4.remove(0);
        d4.put(44, 0);
        d4.remove(22);
        p("dict.removeMovesChain", d4.keys());
        var d5 = mkDict([0, 16, 32, 8, 24]);
        d5.put(24, 1);
        p("dict.putExistingGrows", d5.keys());
        var d6 = mkDict([0, 16, 32, 8, 24, 40]);
        d6.remove(40);
        d6.remove(24);
        p("dict.beforeMissing", d6.keys());
        d6.remove(-1);
        p("dict.removeMissingShrinks", d6.keys());
        p("float.print", u(1.5));
        p("double.printTie", u(123456.7890625d));
        for (var i = 0; i < 2; i++) { var c = [0]; c[0] += 1; p("const.fresh" + i, c[0]); }
        p("and.longFalse", u(1l) & u(false));
        p("char.plusChar", u('a') + u('a'));
        p("long.plusFloat", (u(1l) + u(0.5)) instanceof Lang.Double);
        p("isa.numObject", u(5) instanceof Lang.Object);
        p("has.sysPhoneConnected", System has :getPhoneConnected);
        var xf = new Graphics.AffineTransform();
        p("has.xfSetToIdentity", xf has :setToIdentity);
        p("has.xfSetToScale", xf has :setToScale);
        var menu = new WatchUi.Menu2({ :title => "t" });
        p("has.menu2GetFocus", menu has :getFocus);
        var view = u(self);
        p("has.viewEnterSleep", view has :onEnterSleep);
        p("has.viewExitSleep", view has :onExitSleep);
        var bref = Graphics.createBufferedBitmap({ :width => 4, :height => 4 });
        p("has.bbrefIsCached", bref has :isCached);
        var bb = bref.get();
        p("has.bbIsCached", bb has :isCached);
        var fh = Graphics.getFontHeight(Graphics.FONT_SMALL);
        p("fit.gap", (Graphics.fitTextToArea("a\nb", Graphics.FONT_SMALL, 300, fh * 2 + 2, false) == null) + "," + (Graphics.fitTextToArea("a\nb", Graphics.FONT_SMALL, 300, fh * 2 + 3, false) != null));
        p("fit.wrap", escFit(Graphics.fitTextToArea("alpha beta gamma", Graphics.FONT_SMALL, 210, fh * 4, false)));
        p("fit.trunc", escFit(Graphics.fitTextToArea("alpha beta gamma delta", Graphics.FONT_SMALL, 216, fh * 2 + 3, true)));
        p("fit.hyphen", escFit(Graphics.fitTextToArea("supercalifragilistic", Graphics.FONT_SMALL, 115, fh * 5, false)));
        p("fit.nofit", escFit(Graphics.fitTextToArea("alpha beta gamma", Graphics.FONT_SMALL, 120, fh, false)));
    }

    function crypto() as Void {
        var h = new Cryptography.Hash({ :algorithm => Cryptography.HASH_SHA256 });
        h.update(bytesOf("abc"));
        p("sha256.abc", hex(h.digest()));
        p("sha256.afterDigest", hex(h.digest()));
        h.update(bytesOf("a"));
        h.update(bytesOf("bc"));
        p("sha256.twoUpdates", hex(h.digest()));
        var m = new Cryptography.HashBasedMessageAuthenticationCode({ :algorithm => Cryptography.HASH_SHA256, :key => bytesOf("key") });
        m.update(bytesOf("The quick brown fox jumps over the lazy dog"));
        p("hmac.sha256", hex(m.digest()));
        var key = hexBytes("000102030405060708090a0b0c0d0e0f");
        var block = hexBytes("00112233445566778899aabbccddeeff");
        var ecb = new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES128, :mode => Cryptography.MODE_ECB, :key => key });
        p("aes.ecb128", hex(ecb.encrypt(block)));
        var iv = hexBytes("0f0e0d0c0b0a09080706050403020100");
        var cbc = new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES128, :mode => Cryptography.MODE_CBC, :key => key, :iv => iv });
        var c1 = cbc.encrypt(block);
        p("aes.cbc1", hex(c1));
        p("aes.cbc2", hex(cbc.encrypt(block)));
        var back = new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES128, :mode => Cryptography.MODE_CBC, :key => key, :iv => iv });
        p("aes.cbcBack", hex(back.decrypt(c1)));
        try { ecb.encrypt(hexBytes("00112233")); p("aes.shortBlock", "ok"); } catch (e) { p("aes.shortBlock", exName(e)); }
        try { new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES256, :mode => Cryptography.MODE_ECB, :key => key }); p("aes.shortKey", "ok"); } catch (e) { p("aes.shortKey", exName(e)); }
        p("random.size", Cryptography.randomBytes(5).size());
        var d1 = hexBytes("0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20");
        var d2 = hexBytes("2122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f40");
        var k1 = new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1, :privateKey => d1 });
        var k2 = new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1, :privateKey => d2 });
        p("ecdh.priv", hex(k1.getPrivateKey().getBytes()));
        p("ecdh.pub1", hex(k1.getPublicKey().getBytes()));
        p("ecdh.pub2", hex(k2.getPublicKey().getBytes()));
        var ag = new Cryptography.KeyAgreement({ :protocol => Cryptography.KEY_AGREEMENT_ECDH, :privateKey => k1.getPrivateKey() });
        ag.addKey(Cryptography.createPublicKey(Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1, k2.getPublicKey().getBytes()));
        p("ecdh.secret", hex(ag.generateSecret()));
        var fresh = new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1 });
        p("ecdh.freshSizes", fresh.getPrivateKey().getBytes().size() + "," + fresh.getPublicKey().getBytes().size());
        try { Cryptography.createPublicKey(Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1, hexBytes("0102")); p("ecdh.shortPub", "ok"); } catch (e) { p("ecdh.shortPub", exName(e)); }
        try { new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1, :privateKey => hexBytes("0102") }); p("ecdh.shortPriv", "ok"); } catch (e) { p("ecdh.shortPriv", exName(e)); }
        p("qr.width", ScanCode.createQrCodeImage("hi", ScanCode.QR_CODE_ECC_LOW, 100, null).getWidth());
        try { ScanCode.createQrCodeImage("hi", ScanCode.QR_CODE_ECC_LOW, 10, null); p("qr.tooSmall", "ok"); } catch (e) { p("qr.tooSmall", exName(e)); }
    }

    function toybox() as Void {
        try { p("max.3_5", ty(Math.max(3, 5))); } catch (e) { p("max.3_5", exName(e)); }
        try { p("max.5_3", ty(Math.max(5, 3))); } catch (e) { p("max.5_3", exName(e)); }
        try { p("max.3_5.5", ty(Math.max(3, 5.5))); } catch (e) { p("max.3_5.5", exName(e)); }
        try { p("max.6_5.5", ty(Math.max(6, 5.5))); } catch (e) { p("max.6_5.5", exName(e)); }
        try { p("max.2l_3", ty(Math.max(2l, 3))); } catch (e) { p("max.2l_3", exName(e)); }
        try { p("max.4l_3", ty(Math.max(4l, 3))); } catch (e) { p("max.4l_3", exName(e)); }
        try { p("max.2.5d_1", ty(Math.max(2.5d, 1))); } catch (e) { p("max.2.5d_1", exName(e)); }
        try { p("max.eq", ty(Math.max(3, 3.0))); } catch (e) { p("max.eq", exName(e)); }
        try { p("min.3_5", ty(Math.min(3, 5))); } catch (e) { p("min.3_5", exName(e)); }
        try { p("min.3_2.5", ty(Math.min(3, 2.5))); } catch (e) { p("min.3_2.5", exName(e)); }
        try { p("min.2l_3", ty(Math.min(2l, 3))); } catch (e) { p("min.2l_3", exName(e)); }
        try { p("min.eq", ty(Math.min(3.0, 3))); } catch (e) { p("min.eq", exName(e)); }
        try { p("max.str", ty(Math.max("a", 1))); } catch (e) { p("max.str", exName(e)); }
        try { p("max.null", ty(Math.max(null, 1))); } catch (e) { p("max.null", exName(e)); }
        try { p("abs.n", ty(Math.abs(-3))); } catch (e) { p("abs.n", exName(e)); }
        try { p("abs.f", ty(Math.abs(-3.5))); } catch (e) { p("abs.f", exName(e)); }
        try { p("abs.l", ty(Math.abs(-3l))); } catch (e) { p("abs.l", exName(e)); }
        try { p("abs.d", ty(Math.abs(-3.5d))); } catch (e) { p("abs.d", exName(e)); }
        try { p("abs.pos", ty(Math.abs(4))); } catch (e) { p("abs.pos", exName(e)); }
        try { p("abs.minInt", ty(Math.abs(-2147483648))); } catch (e) { p("abs.minInt", exName(e)); }
        try { p("abs.str", ty(Math.abs("x"))); } catch (e) { p("abs.str", exName(e)); }
        try { p("mode.1223", ty(Math.mode([1, 2, 2, 3]))); } catch (e) { p("mode.1223", exName(e)); }
        try { p("mode.tie", ty(Math.mode([3, 1, 1, 3]))); } catch (e) { p("mode.tie", exName(e)); }
        try { p("mode.one", ty(Math.mode([7]))); } catch (e) { p("mode.one", exName(e)); }
        try { p("mode.str", Math.mode(["a", "b", "b"])); } catch (e) { p("mode.str", exName(e)); }
        try { p("mode.mixed", ty(Math.mode([1, 1.0, 1.0]))); } catch (e) { p("mode.mixed", exName(e)); }
        try { p("mode.empty", Math.mode([])); } catch (e) { p("mode.empty", exName(e)); }
        try { p("split.basic", "a,b,c".split(",", null)); } catch (e) { p("split.basic", exName(e)); }
        try { p("split.empty", "a,,b,".split(",", null)); } catch (e) { p("split.empty", exName(e)); }
        try { p("split.lead", ",a".split(",", null).size()); } catch (e) { p("split.lead", exName(e)); }
        try { p("split.none", "abc".split(",", null)); } catch (e) { p("split.none", exName(e)); }
        try { p("split.blank", "".split(",", null).size()); } catch (e) { p("split.blank", exName(e)); }
        try { p("split.multi", "a--b--c".split("--", null)); } catch (e) { p("split.multi", exName(e)); }
        try { p("split.char", "a b c".split(' ', null)); } catch (e) { p("split.char", exName(e)); }
        try { p("split.max1", "a,b,c".split(",", 1)); } catch (e) { p("split.max1", exName(e)); }
        try { p("split.max0", "a,b,c".split(",", 0)); } catch (e) { p("split.max0", exName(e)); }
        try { p("split.maxNeg", "a,b,c".split(",", -1)); } catch (e) { p("split.maxNeg", exName(e)); }
        try { p("join.basic", ",".join(["a", "b", "c"])); } catch (e) { p("join.basic", exName(e)); }
        try { p("join.mixed", "-".join([1, 2.5, null, true])); } catch (e) { p("join.mixed", exName(e)); }
        try { p("join.empty", ",".join([]).length()); } catch (e) { p("join.empty", exName(e)); }
        try { p("join.one", ",".join(["x"])); } catch (e) { p("join.one", exName(e)); }
        try { p("join.multi", ", ".join(["a", "b"])); } catch (e) { p("join.multi", exName(e)); }
        try { p("join.dict", ",".join({ "k" => 1 })); } catch (e) { p("join.dict", exName(e)); }
        var ba = [1, 2, 3, 2]b;
        try { p("ba.remove", ba.remove(2) + " " + ba); } catch (e) { p("ba.remove", exName(e)); }
        try { p("ba.removeMissing", ba.remove(9) + " " + ba); } catch (e) { p("ba.removeMissing", exName(e)); }
        var loc = new Position.Location({ :latitude => 51.5, :longitude => -0.12, :format => :degrees });
        try { p("loc.deg", deg(loc)); } catch (e) { p("loc.deg", exName(e)); }
        var r = loc.toRadians();
        try { p("loc.rad", r[0].format("%.9f") + "," + r[1].format("%.9f")); } catch (e) { p("loc.rad", exName(e)); }
        try { p("loc.degType", ty(loc.toDegrees()[0]).substring(-1, null)); } catch (e) { p("loc.degType", exName(e)); }
        try { p("loc.fromRad", deg(new Position.Location({ :latitude => 0.5, :longitude => -1.0, :format => :radians }))); } catch (e) { p("loc.fromRad", exName(e)); }
        try { p("loc.fromSemi", deg(new Position.Location({ :latitude => 613566757, :longitude => -1431655765, :format => :semicircles }))); } catch (e) { p("loc.fromSemi", exName(e)); }
        try { p("loc.lat100", deg(new Position.Location({ :latitude => 100, :longitude => 2, :format => :degrees }))); } catch (e) { p("loc.lat100", exName(e)); }
        try { p("loc.lon200", deg(new Position.Location({ :latitude => 10, :longitude => 200, :format => :degrees }))); } catch (e) { p("loc.lon200", exName(e)); }
        try { p("geo.deg", loc.toGeoString(Position.GEO_DEG)); } catch (e) { p("geo.deg", exName(e)); }
        try { p("geo.dm", loc.toGeoString(Position.GEO_DM)); } catch (e) { p("geo.dm", exName(e)); }
        try { p("geo.dms", loc.toGeoString(Position.GEO_DMS)); } catch (e) { p("geo.dms", exName(e)); }
        try { p("geo.mgrs", loc.toGeoString(Position.GEO_MGRS)); } catch (e) { p("geo.mgrs", exName(e)); }
        var south = new Position.Location({ :latitude => -33.8568, :longitude => 151.2153, :format => :degrees });
        try { p("geo.south.deg", south.toGeoString(Position.GEO_DEG)); } catch (e) { p("geo.south.deg", exName(e)); }
        try { p("geo.south.dms", south.toGeoString(Position.GEO_DMS)); } catch (e) { p("geo.south.dms", exName(e)); }
        try { p("geo.south.mgrs", south.toGeoString(Position.GEO_MGRS)); } catch (e) { p("geo.south.mgrs", exName(e)); }
        try { p("proj.north1km", deg(loc.getProjectedLocation(0, 1000))); } catch (e) { p("proj.north1km", exName(e)); }
        try { p("proj.east1km", deg(loc.getProjectedLocation(Math.PI / 2, 1000))); } catch (e) { p("proj.east1km", exName(e)); }
        try { p("proj.sw100km", deg(loc.getProjectedLocation(-3 * Math.PI / 4, 100000))); } catch (e) { p("proj.sw100km", exName(e)); }
        try { p("proj.south.n", deg(south.getProjectedLocation(1.0, 5000.5))); } catch (e) { p("proj.south.n", exName(e)); }
        var m = Gregorian.moment({ :year => 2026, :month => 11, :day => 19, :hour => 12 });
        var lg = Gregorian.info(m, Time.FORMAT_LONG);
        var md = Gregorian.info(m, Time.FORMAT_MEDIUM);
        try { p("date.long", lg.day_of_week + " " + lg.month + " " + lg.day + " " + lg.year); } catch (e) { p("date.long", exName(e)); }
        try { p("date.medium", md.day_of_week + " " + md.month); } catch (e) { p("date.medium", exName(e)); }
        var lg2 = Gregorian.info(Gregorian.moment({ :year => 2026, :month => 9, :day => 2, :hour => 12 }), Time.FORMAT_LONG);
        try { p("date.long2", lg2.day_of_week + " " + lg2.month); } catch (e) { p("date.long2", exName(e)); }
    }

    function times() as Void {
        var london = new Position.Location({ :latitude => 51.5, :longitude => -0.12, :format => :degrees });
        var sydney = new Position.Location({ :latitude => -33.8568, :longitude => 151.2153, :format => :degrees });
        var ny = new Position.Location({ :latitude => 40.71, :longitude => -74.0, :format => :degrees });
        var tokyo = new Position.Location({ :latitude => 35.68, :longitude => 139.69, :format => :degrees });
        var delhi = new Position.Location({ :latitude => 28.61, :longitude => 77.21, :format => :degrees });
        var ocean = new Position.Location({ :latitude => 0.0, :longitude => -140.0, :format => :degrees });
        var pole = new Position.Location({ :latitude => 89.9, :longitude => 0.0, :format => :degrees });
        var jan = Gregorian.moment({ :year => 2026, :month => 1, :day => 15, :hour => 12 });
        var jul = Gregorian.moment({ :year => 2026, :month => 7, :day => 15, :hour => 12 });
        lmLine("lm.london.jan", london, jan);
        lmLine("lm.london.jul", london, jul);
        lmLine("lm.london.dstStart.before", london, Gregorian.moment({ :year => 2026, :month => 3, :day => 29, :hour => 0, :minute => 59 }));
        lmLine("lm.london.dstStart.after", london, Gregorian.moment({ :year => 2026, :month => 3, :day => 29, :hour => 1, :minute => 0 }));
        lmLine("lm.sydney.jan", sydney, jan);
        lmLine("lm.sydney.jul", sydney, jul);
        lmLine("lm.ny.jan", ny, jan);
        lmLine("lm.ny.jul", ny, jul);
        lmLine("lm.tokyo.jan", tokyo, jan);
        lmLine("lm.delhi.jan", delhi, jan);
        lmLine("lm.ocean.jan", ocean, jan);
        lmLine("lm.pole.jan", pole, jan);
        try {
            var a = Gregorian.localMoment(london, jul);
            var b = Gregorian.localMoment(ny, jul);
            p("lm.add", ty(a.add(new Time.Duration(3600)).value()));
            var d = a.subtract(b);
            p("lm.subLm", (d instanceof Time.Duration) + " " + ty(d.value()));
            var e = a.subtract(new Time.Duration(60));
            p("lm.subDur", (e instanceof Time.LocalMoment) + " " + ty(e.value()));
            p("lm.compare", ty(a.compare(b)) + " " + a.lessThan(b) + " " + a.greaterThan(b));
            p("lm.isMoment", (a instanceof Time.Moment) + " " + (a instanceof Time.LocalMoment));
        } catch (e) { p("lm.ops", exName(e)); }
        sunDay("sun.london.jan", london, jan);
        sunDay("sun.sydney.jan", sydney, jan);
        sunDay("sun.tokyo.jul", tokyo, jul);
        sunDay("sun.ocean.jan", ocean, jan);
        try { p("sun.pole", ty(Weather.getSunrise(pole, jan)) + " " + ty(Weather.getSunset(pole, jan)) + " " + ty(Weather.getSunrise(pole, jul)) + " " + ty(Weather.getSunset(pole, jul))); } catch (e) { p("sun.pole", exName(e)); }
        try {
            var early = Weather.getSunrise(tokyo, Gregorian.moment({ :year => 2026, :month => 4, :day => 10, :hour => 0, :minute => 1 }));
            var late = Weather.getSunrise(tokyo, Gregorian.moment({ :year => 2026, :month => 4, :day => 10, :hour => 23, :minute => 59 }));
            p("sun.sameUtcDay", early.value() == late.value());
        } catch (e) { p("sun.sameUtcDay", exName(e)); }
        try { p("sun.2040wraps", Weather.getSunrise(london, Gregorian.moment({ :year => 2040, :month => 9, :day => 9, :hour => 12 })).value() < 0); } catch (e) { p("sun.2040wraps", exName(e)); }
    }

    function weather() as Void {
        var c = Weather.getCurrentConditions();
        p("wx.cur", kind(c.temperature) + " " + kind(c.feelsLikeTemperature) + " " + kind(c.highTemperature) + " " + kind(c.lowTemperature) + " " + kind(c.condition) + " " + kind(c.windBearing) + " " + kind(c.windSpeed));
        p("wx.cur2", kind(c.relativeHumidity) + " " + kind(c.precipitationChance) + " " + kind(c.cloudCover) + " " + kind(c.dewPoint) + " " + kind(c.uvIndex) + " " + kind(c.visibility) + " " + kind(c.pressure));
        p("wx.cur.obs", (c.observationTime.value() % 900) + " " + c.observationLocationName + " " + (c.observationLocationPosition instanceof Position.Location));
        p("wx.cur.obsPosWithoutPermission", c.observationLocationPosition == null);
        var h = Weather.getHourlyForecast();
        p("wx.hourly.size", h.size());
        p("wx.hourly.first", (h[0].forecastTime.value() % 3600) + " " + (h[0].forecastTime.value() - c.observationTime.value() > 0) + " " + (h[0].forecastTime.value() - c.observationTime.value() <= 3600) + " " + (h[1].forecastTime.value() - h[0].forecastTime.value()));
        for (var i = 0; i < h.size(); i++) {
            var f = h[i];
            p("wx.hourly." + i, kind(f.temperature) + " " + kind(f.condition) + " " + kind(f.precipitationChance) + " " + kind(f.windSpeed) + " " + kind(f.windBearing) + " " + kind(f.relativeHumidity) + " " + kind(f.cloudCover) + " " + kind(f.uvIndex) + " " + kind(f.dewPoint));
        }
        var d = Weather.getDailyForecast();
        p("wx.daily.size", d.size());
        p("wx.daily.first", (d[0].forecastTime.value() % 86400) + " " + (d[1].forecastTime.value() - d[0].forecastTime.value()));
        for (var i = 0; i < d.size(); i++) {
            var f = d[i];
            p("wx.daily." + i, kind(f.highTemperature) + " " + kind(f.lowTemperature) + " " + kind(f.condition) + " " + kind(f.precipitationChance));
        }
    }

    function boxes() as Void {
        var b = new Graphics.BoundingBox();
        p("bb.new", box(b));
        b.addPoint(10, 20); p("bb.pt", box(b));
        b.addPoint(5, 30); p("bb.pt2", box(b));
        p("bb.inc", b.includesPoint(5, 20) + " " + b.includesPoint(10, 30) + " " + b.includesPoint(11, 20) + " " + b.includesPoint(4, 25) + " " + b.includesPoint(7, 31));
        b.addRectangle(0, 0, 4, 4); p("bb.rect", box(b));
        b.addCircle(50, 50, 10); p("bb.circle", box(b));
        b.addEllipse(100, 100, 10, 5); p("bb.ellipse", box(b));
        b.expand(2, 3); p("bb.expand", box(b));
        b.expand(-1, -1); p("bb.shrink", box(b));
        var c = new Graphics.BoundingBox();
        c.addPoints([[1, 2], [-3, 4], [7, -8]]); p("bb.points", box(c));
        b.addBoundingBox(c); p("bb.union", box(b));
        var e = new Graphics.BoundingBox();
        b.addBoundingBox(e); p("bb.unionEmpty", box(b));
        e.addBoundingBox(c); p("bb.emptyUnion", box(e));
        b.reset(); p("bb.reset", box(b));
        var n = new Graphics.BoundingBox();
        n.x = 10; n.y = 10; n.width = -5; n.height = -3;
        p("bb.neg", box(n));
        n.normalize(); p("bb.norm", box(n));
        var z = new Graphics.BoundingBox();
        p("bb.emptyInc", z.includesPoint(0, 0));
        z.expand(5, 5); p("bb.emptyExpand", box(z));
        try { new Graphics.BoundingBox().addPoint(1.7, 2.2); p("bb.floatPt", "ok"); } catch (ex) { p("bb.floatPt", exName(ex)); }
        var g = new Graphics.BoundingBox();
        g.addRectangle(10, 10, 0, 0); p("bb.zeroRect", box(g));
        var h = new Graphics.BoundingBox();
        h.addRectangle(10, 10, -4, -4); p("bb.negRect", box(h));
        var k = new Graphics.BoundingBox();
        k.addCircle(0, 0, 0); p("bb.zeroCircle", box(k) + " " + k.includesPoint(0, 0));
    }

    function filters() as Void {
        filtered("fir.taps", new Math.FirFilter({ :coefficients => [1.0, 2.0, 3.0], :gain => 1.0 }), [[1, 0, 0, 0, 5]]);
        filtered("fir.stream", new Math.FirFilter({ :coefficients => [1.0, 2.0, 3.0], :gain => 1.0 }), [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10]]);
        filtered("fir.firstShort", new Math.FirFilter({ :coefficients => [1.0, 2.0, 3.0], :gain => 1.0 }), [[1, 2], [3], [4]]);
        filtered("fir.gain", new Math.FirFilter({ :coefficients => [0.5, 0.5], :gain => 2.0 }), [[10, 20, 30], [40]]);
        filtered("fir.numbers", new Math.FirFilter({ :coefficients => [1, 2], :gain => 1 }), [[1, 2, 3]]);
        filtered("fir.resource", new Math.FirFilter({ :coefficients => Rez.JsonData.firTaps, :gain => 1.0 }), [[4, 8, 12, 16]]);
        filtered("fir.f32", new Math.FirFilter({ :coefficients => [0.1, 0.2, 0.3], :gain => 0.7 }), [[1, 2, 3, 4, 5]]);
        filtered("fir.oneTap", new Math.FirFilter({ :coefficients => [2.0], :gain => 1.0 }), [[16777217, 3]]);
        filtered("fir.empty", new Math.FirFilter({ :coefficients => [1.0], :gain => 1.0 }), [[]]);
        var input = [1, 0, 0];
        var out = new Math.FirFilter({ :coefficients => [1.0, 1.0], :gain => 1.0 }).apply(input);
        p("fir.newArray", (out == input) + " " + samples(input));
        try { new Math.FirFilter({ :coefficients => [1.0], :gain => 1.0 }).apply(3); } catch (e) { p("fir.notArray", exName(e)); }
        filterOpts("fir.badResource", true, { :coefficients => Rez.JsonData.notAnArray, :gain => 1.0 });
        filterOpts("fir.noGain", true, { :coefficients => [1.0] });
        filterOpts("fir.noTaps", true, { :gain => 1.0 });
        filtered("iir.impulse", new Math.IirFilter({ :coefficients_a => [1.0, -0.5], :coefficients_b => [1.0], :gain => 1.0 }), [[1, 0, 0, 0]]);
        filtered("iir.stream", new Math.IirFilter({ :coefficients_a => [1.0, -0.5], :coefficients_b => [1.0, 0.5], :gain => 1.0 }), [[1, 2, 3], [4, 5]]);
        filtered("iir.a0", new Math.IirFilter({ :coefficients_a => [2.0, -0.5], :coefficients_b => [1.0, 1.0], :gain => 1.0 }), [[1, 0, 0, 0]]);
        filtered("iir.gain", new Math.IirFilter({ :coefficients_a => [1.0, -0.5], :coefficients_b => [1.0, 1.0], :gain => 2.0 }), [[1, 0, 0]]);
        filtered("iir.order2", new Math.IirFilter({ :coefficients_a => [1.0, 0.1, 0.2], :coefficients_b => [0.3, 0.4, 0.5], :gain => 1.0 }), [[1, 2, 3, 4, 5], [6]]);
        filtered("iir.longA", new Math.IirFilter({ :coefficients_a => [1.0, 0.1, 0.2, 0.3], :coefficients_b => [0.5], :gain => 1.0 }), [[1, 2, 3, 4, 5]]);
        filtered("iir.firstShort", new Math.IirFilter({ :coefficients_a => [1.0, 0.5], :coefficients_b => [1.0, 0.5], :gain => 1.0 }), [[1], [2, 3]]);
        filterOpts("iir.noA", false, { :coefficients_b => [1.0], :gain => 1.0 });
        filterOpts("iir.noB", false, { :coefficients_a => [1.0], :gain => 1.0 });
        filterOpts("iir.noGain", false, { :coefficients_a => [1.0], :coefficients_b => [1.0] });
        try { new Math.Filter({}).apply([1]); } catch (e) { p("filter.base", e instanceof Lang.SymbolNotAllowedException); }
        p("stats.mean", Math.mean([1, 2, 4]).format("%.9f") + " " + (Math.mean([1.5, 2.5f, 3l]) instanceof Lang.Double));
        p("stats.variance", Math.variance([1, 2, 4], null).format("%.9f") + " " + Math.variance([1, 2, 4], 0).format("%.9f") + " " + Math.variance([1, 2, 4], 2.5).format("%.9f"));
        p("stats.stdev", Math.stdev([1, 2, 4], null).format("%.9f") + " " + Math.stdev([1, 2, 4], 2.0d).format("%.9f") + " " + (Math.stdev([1, 2], null) instanceof Lang.Double));
        try { Math.mean([]); } catch (e) { p("stats.meanEmpty", exName(e)); }
        try { Math.variance([1], null); } catch (e) { p("stats.varianceOne", exName(e)); }
        try { Math.stdev([1], null); } catch (e) { p("stats.stdevOne", exName(e)); }
    }

    function layers() as Void {
        var l = new WatchUi.Layer({ :locX => 10, :locY => 20, :width => 30, :height => 40, :identifier => "L1" });
        p("ly.pos", ty(l.getX()) + " " + ty(l.getY()) + " " + l.getId() + " " + l.isVisible());
        p("ly.dc", l.getDc().getWidth() + "x" + l.getDc().getHeight());
        l.setX(5.5); p("ly.setX", ty(l.getX()));
        l.setLocation(7, 8); p("ly.setLoc", ty(l.getX()) + " " + ty(l.getY()));
        l.setVisible(false); p("ly.vis", l.isVisible());
        l.setVisible(true);
        p("ly.none", getLayers());
        addLayer(l);
        p("ly.add", getLayers().size() + " " + getLayerIndex(l));
        var l2 = new WatchUi.Layer({ :locX => 0, :locY => 0, :width => 10, :height => 10 });
        p("ly.id2", l2.getId() + " " + l2.isVisible());
        p("ly.idx.notAdded", ty(getLayerIndex(l2)));
        insertLayer(l2, 0);
        p("ly.insert", getLayerIndex(l2) + " " + getLayerIndex(l) + " " + getLayers().size());
        p("ly.remove", removeLayer(l2) + " " + removeLayer(l2) + " " + getLayers().size());
        addLayer(l); p("ly.addTwice", getLayers().size());
        clearLayers();
        p("ly.clear", getLayers());
        var full = new WatchUi.Layer(null);
        p("ly.null", full.getDc().getWidth() + "x" + full.getDc().getHeight() + " " + ty(full.getX()));
        p("ly.empty", new WatchUi.Layer({}).getDc().getWidth());
        p("ly.hidden", new WatchUi.Layer({ :width => 10, :height => 10, :visibility => false }).isVisible());
        p("ly.neg", ty(new WatchUi.Layer({ :locX => -10, :locY => -10, :width => 20, :height => 20 }).getX()));
        insertLayer(l, 5); p("ly.insertFar", getLayerIndex(l));
        clearLayers();
        p("ly.dcAfterClear", ty(l.getDc().getWidth()));
    }

    function encoded(name, value, format, options) as Void {
        try { p(name, [0, 0, 0, 0, 0, 0]b.encodeNumber(value, format, options)); } catch (e) { p(name, exName(e) + " " + e.getErrorMessage()); }
    }

    function decoded(name, bytes, format, options) as Void {
        try { p(name, bytes.decodeNumber(format, options)); } catch (e) { p(name, exName(e) + " " + e.getErrorMessage()); }
    }

    function byteArrays() as Void {
        encoded("enc.u32.long", u(9223372036854775807l), Lang.NUMBER_FORMAT_UINT32, null);
        encoded("enc.u32.neg", u(-1), Lang.NUMBER_FORMAT_UINT32, null);
        encoded("enc.s16.long", u(-4294967297l), Lang.NUMBER_FORMAT_SINT16, null);
        encoded("enc.u8.float", u(300.7), Lang.NUMBER_FORMAT_UINT8, null);
        encoded("enc.u8.true", u(true), Lang.NUMBER_FORMAT_UINT8, null);
        encoded("enc.u8.char", u('a'), Lang.NUMBER_FORMAT_UINT8, null);
        encoded("enc.u8.null", u(null), Lang.NUMBER_FORMAT_UINT8, null);
        encoded("enc.big", u(258), Lang.NUMBER_FORMAT_UINT16, { :offset => 1, :endianness => Lang.ENDIAN_BIG });
        encoded("enc.offFloat", u(7), Lang.NUMBER_FORMAT_UINT8, { :offset => 1.9 });
        encoded("enc.offNeg", u(7), Lang.NUMBER_FORMAT_UINT8, { :offset => -1 });
        encoded("enc.offPast", u(7), Lang.NUMBER_FORMAT_UINT16, { :offset => 5 });
        encoded("enc.offNull", u(7), Lang.NUMBER_FORMAT_UINT8, { :offset => null });
        encoded("enc.endian", u(7), Lang.NUMBER_FORMAT_UINT8, { :offset => -1, :endianness => 9 });
        encoded("enc.format", u(7), u(99), null);
        decoded("dec.small", [1, 2]b, Lang.NUMBER_FORMAT_UINT32, { :offset => -1 });
        decoded("dec.u32", [255, 255, 255, 255]b, Lang.NUMBER_FORMAT_UINT32, null);
        p("ba.hash", [200, 1]b.hashCode());
        var b = [1, 2, 3, 4]b;
        p("ba.sliceFloat", b.slice(u(1.5), u(3)));
        p("slice.float", [1, 2, 3, 4].slice(u(1.5), u(3)));
        var bad = [256, -129, 1.5, 1l, null, "a"];
        for (var i = 0; i < bad.size(); i++) { try { b.add(bad[i]); p("ba.add" + i, b); } catch (e) { p("ba.add" + i, exName(e) + " " + e.getErrorMessage()); } }
        try { b.addAll(u([300])); p("ba.addAll300", b); } catch (e) { p("ba.addAll300", exName(e) + " " + e.getErrorMessage()); }
        try { b.addAll(u(5)); p("ba.addAllNumber", b); } catch (e) { p("ba.addAllNumber", exName(e) + " " + e.getErrorMessage()); }
    }

    function sorting() as Void {
        var orders = [[2, 1], [1, 2, 3], [4, 3, 2, 1], [5, 1, 4, 2, 3], [1, 1, 1], [3, 9, 1, 12, 5, 7, 2, 11, 4, 10, 6, 8], [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]];
        for (var i = 0; i < orders.size(); i++) {
            var c = new Compares();
            orders[i].sort(c as Lang.Comparator);
            p("sort.trace" + i, orders[i] + " " + c.pairs);
        }
        var nan = Math.acos(u(2.0));
        var lists = [[2.0, nan, 1.0], [2, 1.5, 'a', true, 0l, 0.5d], ["b", "a", 1], [1, "a"], [null, 2, 1], [{}]];
        for (var i = 0; i < lists.size(); i++) {
            try { (lists[i] as Array<Object>).sort(null); p("sort.list" + i, lists[i]); } catch (e) { p("sort.list" + i, exName(e) + " " + e.getErrorMessage()); }
        }
        p("cmp.nan", nan.compareTo(1.0) + " " + (1.0).compareTo(nan) + " " + nan.compareTo(nan));
        p("char.bad", (-1).toChar().toString().toUtf8Array() + " " + (55296).toChar().toUpper().toNumber() + " " + (u(2147483647) + u(' ')).toNumber());
        p("cmp.true", true.compareTo(u(false)));
        p("cmp.floatEqual", (16777217).compareTo(16777216.0) + " " + (16777217).compareTo(16777216.0d));
        try { p("cmp.null", (1).compareTo(u(null))); } catch (e) { p("cmp.null", exName(e) + " " + e.getErrorMessage()); }
        try { p("cmp.str", "a".compareTo(u(1))); } catch (e) { p("cmp.str", exName(e) + " " + e.getErrorMessage()); }
    }

    function converted(name, text, from, to) as Void {
        try { p(name, StringUtil.convertEncodedString(text, { :fromRepresentation => from, :toRepresentation => to })); } catch (e) { p(name, exName(e) + " " + e.getErrorMessage()); }
    }

    function texts() as Void {
        var b64 = StringUtil.REPRESENTATION_STRING_BASE64, hex = StringUtil.REPRESENTATION_STRING_HEX, plain = StringUtil.REPRESENTATION_STRING_PLAIN_TEXT, bytes = StringUtil.REPRESENTATION_BYTE_ARRAY;
        converted("conv.b64.partial", "ab", b64, bytes);
        converted("conv.b64.unpadded", "SGVsbG8", b64, plain);
        converted("conv.b64.space", "SGVs bG8=", b64, plain);
        converted("conv.b64.url", "_-8=", b64, hex);
        converted("conv.b64.empty", "", b64, bytes);
        converted("conv.hex.odd", "abc", hex, bytes);
        converted("conv.hex.utf8", "ff", hex, plain);
        converted("conv.nul", [65, 0, 66]b, bytes, plain);
        converted("conv.same", "abc", plain, plain);
        converted("conv.array", [1], bytes, hex);
        try { p("utf8.cut", StringUtil.utf8ArrayToString([195])); } catch (e) { p("utf8.cut", exName(e) + " " + e.getErrorMessage()); }
        p("utf8.nul", StringUtil.utf8ArrayToString([65, 0, 66]));
        p("num.0x", "0x".toNumberWithBase(16) + " " + "0x.8".toLongWithBase(0) + " " + "0x".toNumberWithBase(10));
        var x = 1234.5, big = -2147483648;
        p("fmt.e", x.format("%+012.3e") + " " + x.format("%.0E") + " " + x.format("%.e") + " " + (2.5).format("%.0f"));
        p("fmt.g", x.format("%g") + " " + (0.00001234).format("%.2g") + " " + (100000.0).format("%G") + " " + (1.0e10).format("%012g"));
        p("fmt.whole", big.format("%x") + " " + big.format("%.12d") + " " + (0).format("%.0d") + "| " + (7).format("%+05i") + " " + (255).format("%+08X") + " " + (-7).format("%o"));
        p("fmt.long63", (1).format("%080d").length());
    }

    function maths() as Void {
        var xs = [3, 3l, 0.5, 0.5d];
        for (var i = 0; i < xs.size(); i++) {
            var x = xs[i];
            p("math.types" + i, ty(Math.floor(x)) + " " + ty(Math.ceil(x)) + " " + ty(Math.round(x)) + " " + ty(Math.sqrt(x)) + " " + ty(Math.atan2(x, 2)) + " " + ty(Math.pow(2, x)) + " " + ty(Math.log(x, 2)));
        }
        p("math.floorBig", Math.floor(u(2147483647)) + " " + Math.round(u(5000000000l)));
        p("math.roundNegHalf", Math.round(u(-0.5)));
        p("atan2", Math.atan2(u(-2147483648.0), u(-1.0)).hashCode() + " " + Math.atan2(u(123456.789), u(-1.0)).hashCode() + " " + Math.atan2(u(0.09626), u(260.798587)).hashCode());
        p("atan", Math.atan(u(5.926316)).hashCode() + " " + Math.atan(u(-3.990246)).hashCode());
    }

    function calendars() as Void {
        p("utc.neg", utcOf(-1));
        p("utc.long", utcOf(5000000000l));
        p("greg.2038", Gregorian.moment({ :year => 2038, :month => 1, :day => 20, :hour => 0, :minute => 0, :second => 0 }).value());
        p("greg.floats", Gregorian.duration({ :hours => 1.5 }).value() + " " + Gregorian.duration({ :seconds => 2.5d }).value() + " " + Gregorian.duration({ :days => 2l }).value());
        p("greg.years", Gregorian.duration({ :years => 1 }).value());
        p("greg.none", Gregorian.duration({}).value() + " " + Gregorian.duration({ :minutes => null }).value());
        p("greg.wraps", Gregorian.duration({ :days => 30000 }).value());
        try { p("greg.str", Gregorian.duration({ :minutes => u("1") }).value()); } catch (e) { p("greg.str", exName(e) + " " + e.getErrorMessage()); }
        p("moment.float", new Time.Moment(1.5).value());
        p("moment.order", new Time.Moment(3).subtract(new Time.Moment(5)).value() + " " + new Time.Moment(3).compare(new Time.Moment(5)));
        p("duration.order", new Time.Duration(3).subtract(new Time.Duration(5)).value());
        p("moment.wraps", new Time.Moment(-2147483647).compare(new Time.Moment(2147483647)));
        p("duration.scale", new Time.Duration(-7).multiply(0.5).value() + " " + new Time.Duration(3600).divide(1.9).value());
    }

    function draw(dc as Dc) as Void {
        var bmp = Graphics.createBufferedBitmap({ :width => 20, :height => 20 }).get();
        try { dc.drawBitmap2(10, 10, bmp, { :bitmapX => 15, :bitmapY => 0, :bitmapWidth => 10, :bitmapHeight => 10 }); p("dbm2.sliceOutside", "ok"); } catch (e) { p("dbm2.sliceOutside", exName(e)); }
        try { dc.drawBitmap2(10, 10, bmp, { :bitmapX => -1, :bitmapY => 0, :bitmapWidth => 5, :bitmapHeight => 5 }); p("dbm2.sliceNeg", "ok"); } catch (e) { p("dbm2.sliceNeg", exName(e)); }
        var pal = Graphics.createBufferedBitmap({ :width => 20, :height => 20, :palette => [Graphics.COLOR_BLACK, Graphics.COLOR_RED] }).get();
        try { dc.drawBitmap2(10, 10, pal, null); p("dbm2.palNull", "ok"); } catch (e) { p("dbm2.palNull", exName(e)); }
        try { dc.drawBitmap2(10, 10, pal, {}); p("dbm2.palEmpty", "ok"); } catch (e) { p("dbm2.palEmpty", exName(e)); }
        var offs = [0, 19, 20, -1];
        for (var i = 0; i < offs.size(); i++) {
            try { new Graphics.BitmapTexture({ :bitmap => bmp, :offsetX => offs[i] }); p("tex.offsetX" + offs[i], "ok"); } catch (e) { p("tex.offsetX" + offs[i], exName(e) + " " + e.getErrorMessage()); }
            try { new Graphics.BitmapTexture({ :bitmap => bmp, :offsetY => offs[i] }); p("tex.offsetY" + offs[i], "ok"); } catch (e) { p("tex.offsetY" + offs[i], exName(e) + " " + e.getErrorMessage()); }
            try { new Graphics.BitmapTexture({ :bitmap => bmp }).setOffset(offs[i], offs[i]); p("tex.setOffset" + offs[i], "ok"); } catch (e) { p("tex.setOffset" + offs[i], exName(e)); }
        }
        var pts = [];
        for (var i = 0; i < 65; i++) { pts.add([233 + 100 * Math.cos(i * 0.0966), 233 + 100 * Math.sin(i * 0.0966)]); }
        try { dc.fillPolygon(pts); p("poly.65", "ok"); } catch (e) { p("poly.65", exName(e)); }
        var dims = dc.getTextDimensions("ab\ncd", Graphics.FONT_SMALL);
        p("textDims.lines", dims[1] > dc.getFontHeight(Graphics.FONT_SMALL));
        var sel = new WatchUi.Selectable({ :locX => 0, :locY => 0, :width => 10, :height => 10 });
        try { sel.setState(:bogus); p("sel.badState", "ok"); } catch (e) { p("sel.badState", exName(e)); }
        p("res.sameName", (WatchUi.loadResource(Rez.JsonData.LauncherIcon) instanceof Dictionary) + " " + (WatchUi.loadResource(Rez.Drawables.LauncherIcon) instanceof Dictionary));
        var shades = WatchUi.loadResource(Rez.Fonts.Shades);
        p("font.get", shades has :get);
        shades = shades.get();
        var few = Graphics.createBufferedBitmap({ :width => 16, :height => 16, :palette => [0x000000, 0xFFFFFF] }).get().getDc();
        try { few.drawText(0, 0, shades, "A", Graphics.TEXT_JUSTIFY_LEFT); p("font.aaPaletted", "ok"); } catch (e) { p("font.aaPaletted", exName(e) + " " + e.getErrorMessage()); }
        p("font.lines", dc.getTextDimensions("A\nA", shades)[1]);
        p("enum.hex", HEX_FIRST + " " + HEX_NEXT);
        p("enum.octal", OCTAL_FIRST + " " + OCTAL_NEXT);
        p("enum.minus", MINUS_FIRST + " " + MINUS_NEXT);
        p("enum.sum", SUM_FIRST + " " + SUM_NEXT + " " + SUM_THIRD);
        p("enum.folded", FOLDED_FIRST + " " + FOLDED_NEXT);
        p("enum.named", NAMED_FIRST + " " + NAMED_NEXT);
        p("enum.bracketed", BRACKETED_FIRST + " " + BRACKETED_NEXT);
        p("enum.cast", CAST_FIRST + " " + CAST_NEXT);
        p("enum.late", LATE_FIRST + " " + LATE_SUM + " " + LATE_NEXT);
        p("done", 1);
    }

    // Not in onUpdate: Garmin's simulator stops with a System Error after too many throws in one callback.
    function onShow() as Void {
        try { slices(); } catch (e) { p("slices.crash", exName(e) + " " + e.getErrorMessage()); }
        try { keyBuffers(); } catch (e) { p("keyBuffers.crash", exName(e) + " " + e.getErrorMessage()); }
        try { addingAll(); } catch (e) { p("addingAll.crash", exName(e) + " " + e.getErrorMessage()); }
        try { letterCases(); } catch (e) { p("letterCases.crash", exName(e) + " " + e.getErrorMessage()); }
        try { rounding(); } catch (e) { p("rounding.crash", exName(e) + " " + e.getErrorMessage()); }
        try { constantsLookedUp(); } catch (e) { p("constantsLookedUp.crash", exName(e) + " " + e.getErrorMessage()); }
        try { booleansAsNumbers(); } catch (e) { p("booleansAsNumbers.crash", exName(e) + " " + e.getErrorMessage()); }
        try { byteElements(); } catch (e) { p("byteElements.crash", exName(e) + " " + e.getErrorMessage()); }
        try { wrongTypes(); } catch (e) { p("wrongTypes.crash", exName(e) + " " + e.getErrorMessage()); }
        try { membersByIndex(); } catch (e) { p("membersByIndex.crash", exName(e) + " " + e.getErrorMessage()); }
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (!mDone) {
            mDone = true;
            try { lang(); } catch (e) { p("lang.crash", exName(e) + " " + e.getErrorMessage()); }
            try { expiring(); } catch (e) { p("expiring.crash", exName(e) + " " + e.getErrorMessage()); }
            try { hashes(); } catch (e) { p("hashes.crash", exName(e) + " " + e.getErrorMessage()); }
            try { matching(); } catch (e) { p("matching.crash", exName(e) + " " + e.getErrorMessage()); }
            try { facts(); } catch (e) { p("facts.crash", exName(e) + " " + e.getErrorMessage()); }
            try { crypto(); } catch (e) { p("crypto.crash", exName(e) + " " + e.getErrorMessage()); }
            try { toybox(); } catch (e) { p("toybox.crash", exName(e) + " " + e.getErrorMessage()); }
            try { times(); } catch (e) { p("times.crash", exName(e) + " " + e.getErrorMessage()); }
            try { weather(); } catch (e) { p("weather.crash", exName(e) + " " + e.getErrorMessage()); }
            try { boxes(); } catch (e) { p("boxes.crash", exName(e) + " " + e.getErrorMessage()); }
            try { layers(); } catch (e) { p("layers.crash", exName(e) + " " + e.getErrorMessage()); }
            try { filters(); } catch (e) { p("filters.crash", exName(e) + " " + e.getErrorMessage()); }
            try { var pi = Activity.getProfileInfo(); p("profile", ty(pi.sport) + " " + ty(pi.subSport) + " " + pi.name + " " + ty(pi.uniqueIdentifier)); } catch (e) { p("profile", exName(e)); }
            try { byteArrays(); } catch (e) { p("byteArrays.crash", exName(e) + " " + e.getErrorMessage()); }
            try { sorting(); } catch (e) { p("sorting.crash", exName(e) + " " + e.getErrorMessage()); }
            try { texts(); } catch (e) { p("texts.crash", exName(e) + " " + e.getErrorMessage()); }
            try { maths(); } catch (e) { p("maths.crash", exName(e) + " " + e.getErrorMessage()); }
            try { calendars(); } catch (e) { p("calendars.crash", exName(e) + " " + e.getErrorMessage()); }
            try { longFields(); } catch (e) { p("longFields.crash", exName(e) + " " + e.getErrorMessage()); }
            try { comparators(); } catch (e) { p("comparators.crash", exName(e) + " " + e.getErrorMessage()); }
            try { ownKeys(); } catch (e) { p("ownKeys.crash", exName(e) + " " + e.getErrorMessage()); }
            try { mixedMaths(); } catch (e) { p("mixedMaths.crash", exName(e) + " " + e.getErrorMessage()); }
            try { paletteTargets(); } catch (e) { p("paletteTargets.crash", exName(e) + " " + e.getErrorMessage()); }
            try { draw(dc); } catch (e) { p("draw.crash", exName(e) + " " + e.getErrorMessage()); }
        }
    }
}

var longFive = 5l;
var longMinus = -5l;
var longOver32 = 4294967301l;
const LONG_MINUS = -5l;
const SIX = 6;
enum { HEX_FIRST = 0x10, HEX_NEXT }
enum { OCTAL_FIRST = 010, OCTAL_NEXT }
enum { MINUS_FIRST = -5, MINUS_NEXT }
enum { SUM_FIRST = SIX * 4, SUM_NEXT, SUM_THIRD }
enum { FOLDED_FIRST = 6 * 4, FOLDED_NEXT }
enum { NAMED_FIRST = SIX, NAMED_NEXT }
enum { BRACKETED_FIRST = (4), BRACKETED_NEXT }
enum { CAST_FIRST = 7 as Number, CAST_NEXT }
enum { LATE_FIRST = 5, LATE_SUM = LATE_FIRST + 3, LATE_NEXT }

module LongFields {
    var zero = 0l;
    var top = -2147483648l;
}

class LongHolder {
    var seven = 7l;
    var minus = -7l;
    var over32 = -4294967301l;
    static var shared = 11l;
    static const SHARED_MINUS = -12l;
    function initialize() {}
    function count() as String { seven += 1; return ty(seven) + " " + ty(minus) + " " + ty(over32) + " " + ty(shared) + " " + ty(SHARED_MINUS); }
}

function longFields() as Void {
    p("long.fields", ty(longFive) + " " + ty(longMinus) + " " + ty(longOver32) + " " + ty(LONG_MINUS));
    p("long.module", ty(LongFields.zero) + " " + ty(LongFields.top));
    p("long.class", new LongHolder().count());
}

class Answers {
    var answer;
    function initialize(a) { answer = a; }
    function compare(a, b) { return answer; }
}

class Nearest {
    function initialize() {}
    function compare(a, b) { return a - b; }
}

class Weighed {
    var weight;
    function initialize(w) { weight = w; }
    function compareTo(o) { return weight - o.weight; }
    function toString() { return "" + weight; }
}

function comparators() as Void {
    var answers = [-0.9, -1.0, 0.9, -0.9d, -1.5d, -1l, -4294967296l, -4294967297l, 4294967295l, true, null, "-1", 'a', :a];
    for (var i = 0; i < answers.size(); i++) {
        var a = [1, 2, 3];
        try { a.sort(new Answers(answers[i]) as Lang.Comparator); p("sort.answer" + i, a); } catch (e) { p("sort.answer" + i, exName(e) + " " + e.getErrorMessage()); }
    }
    var floats = [1.9, 1.2, 1.5, 1.1, 3.0, 0.2];
    floats.sort(new Nearest() as Lang.Comparator);
    p("sort.floats", floats);
    var weighed = [new Weighed(1.9), new Weighed(1.2), new Weighed(1.5), new Weighed(1.1)];
    (weighed as Array<Object>).sort(null);
    p("sort.compareTo", weighed);
}

var asked = "";

class Key {
    var k, hash;
    function initialize(key, h) { k = key; hash = h; }
    function hashCode() { asked += "h" + k + " "; return hash; }
    function equals(o) { asked += "e" + k + (o instanceof Key ? o.k : "?") + " "; return o instanceof Key && o.k == k; }
    function toString() { return "K" + k; }
}

class SubKey extends Key { function initialize(key, h) { Key.initialize(key, h); } }
class EqualsOnly { function initialize() {} function equals(o) { return true; } }
class HashOnly {
    var hash;
    function initialize(h) { hash = h; }
    function hashCode() { return hash; }
    function toString() { return "H" + hash; }
}
class PrivateEquals { function initialize() {} private function equals(o) { return true; } function hashCode() { return 1; } }
class PrivateHash { function initialize() {} function equals(o) { return true; } private function hashCode() { return 1; } }
class NeverEqual { function initialize() {} function equals(o) { return false; } function hashCode() { return 1; } function toString() { return "never"; } }
class AnyHash { var hash; function initialize(h) { hash = h; } function equals(o) { return true; } function hashCode() { return hash; } }

function keyed(count as Number, step as Number) as Dictionary {
    var d = {};
    for (var i = 0; i < count; i++) { d.put(new Key(i, i * step), i); }
    asked = "";
    return d;
}

function told(name as String, v) as Void {
    var calls = asked;
    p(name, v + " " + calls);
    asked = "";
}

function twice(a, b) as Number {
    var d = {};
    d.put(a, 1);
    d.put(b, 2);
    return d.size();
}

function ownKeys() as Void {
    var d = keyed(3, 1);
    told("key.get", d.get(new Key(1, 1)));
    told("key.index", d[new Key(2, 2)]);
    told("key.hasKey", d.hasKey(new Key(2, 2)) + " " + d.hasKey(new Key(9, 9)));
    told("key.otherHash", d.get(new Key(1, 2)) + " " + d.get(new Key(1, 6)));
    told("key.subclass", d.get(new SubKey(1, 1)));
    var second = new Key(1, 1);
    d.put(second, 10);
    d[new Key(2, 2)] = 20;
    told("key.put", d + " " + (d.keys()[1] == second));
    d.remove(new Key(0, 0));
    d.remove(new Key(9, 1));
    told("key.remove", d);
    told("key.literal", { new Key(3, 3) => 1, new Key(3, 3) => 2, new Key(4, 4) => 3 });

    d = keyed(4, 0);
    told("key.clash", [d.get(new Key(0, 0)), d.get(new Key(2, 0)), d.get(new Key(7, 0))]);
    d.remove(new Key(0, 0));
    d.remove(new Key(2, 0));
    told("key.clashRemove", d);

    d = keyed(4, 7);
    d.put(new Key(4, 28), 4);
    d.put(new Key(5, 35), 5);
    told("key.grow", d);
    d.remove(new Key(0, 0));
    d.remove(new Key(1, 7));
    d.remove(new Key(2, 14));
    told("key.shrink", d);
    told("key.many", keyed(20, 7));

    var moving = new Key(1, 1);
    d = { moving => 1, new Key(4, 4) => 4 };
    moving.hash = 2;
    told("key.changed", d + " " + d.values() + " " + d.get(moving));
    d.put(moving, 2);
    told("key.changedTwice", d + " " + d.values());

    d = { 1 => "n", "a" => "s" };
    asked = "";
    told("key.besideNumber", d.get(new Key(1, 1)) + " " + d.get(new Key(1, "a".hashCode())));
    d.put(new Key(1, 1), "k");
    told("key.numberKept", d.get(1));

    var equalsOnly = new EqualsOnly(), never = new NeverEqual();
    p("key.oneMethod", [twice(new EqualsOnly(), new EqualsOnly()), twice(equalsOnly, equalsOnly), twice(new HashOnly(1), new HashOnly(1)), twice(new PrivateEquals(), new PrivateEquals()), twice(new PrivateHash(), new PrivateHash())]);
    p("key.hashOrder", { new HashOnly(3) => 1, new HashOnly(1) => 2, new HashOnly(2) => 3 });
    d = {};
    d.put(never, 1);
    d.put(never, 2);
    d.remove(never);
    p("key.neverEqual", d + " " + d.values() + " " + d.hasKey(never));
    var hashes = [1.9, 1l, 1.5d, true, 4294967297l, null, "1", '1'];
    for (var i = 0; i < hashes.size(); i++) {
        try { p("key.hash" + i, twice(new AnyHash(1), new AnyHash(hashes[i]))); } catch (e) { p("key.hash" + i, exName(e) + " " + e.getErrorMessage()); }
    }
}

function mixed(name as String, a, b) as Void {
    p(name, ty(a + b) + " " + ty(a - b) + " " + ty(a * b) + " " + (a / b).format("%.9g") + " " + (a < b) + (a <= b) + (a > b) + (a >= b) + (a == b) + (a != b) + " " + a.compareTo(b) + b.compareTo(a));
}

function mixedMaths() as Void {
    mixed("mix.numberFloat", u(16777217), u(16777216.0));
    mixed("mix.floatNumber", u(16777216.0), u(16777217));
    mixed("mix.epoch", u(1766839999), u(1766839936.0));
    mixed("mix.floatEpoch", u(1766839936.0), u(1766839999));
    mixed("mix.roundsUp", u(-16777219), u(3.0));
    mixed("mix.floatRoundsUp", u(3.0), u(-16777219));
    mixed("mix.longFloat", u(16777217l), u(16777216.0));
    mixed("mix.floatLong", u(16777216.0), u(16777217l));
    mixed("mix.longFloatFar", u(9007199254740993l), u(9007199254740992.0));
    mixed("mix.numberDouble", u(16777217), u(16777216.0d));
    mixed("mix.doubleLong", u(9007199254740992.0d), u(9007199254740993l));
    var n = u(16777217), a = [16777217l, 16777216.0];
    n += 1.0;
    a.sort(null);
    p("mix.compound", ty(n) + " " + a);
}

function slices() as Void {
    var a = [1, 2, 3, 4], b = [1, 2, 3, 4]b;
    p("slice.farStart", [a.slice(-6, null), a.slice(-5, null), a.slice(-6, 2), b.slice(-6, null)]);
    p("slice.farEnd", [a.slice(0, -6), a.slice(-9, -9), a.slice(3, 1), b.slice(0, -6)]);
}

function keyBuffers() as Void {
    var key = [1]b, one = [1]b, block = new [16]b, iv = new [16]b, aesKey = new [16]b;
    var h = new Cryptography.HashBasedMessageAuthenticationCode({ :algorithm => Cryptography.HASH_SHA256, :key => key });
    key[0] = 9;
    h.update(one);
    h.digest();
    h.update(one);
    p("hmac.keyWiped", hex(h.digest()));
    var c = new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES128, :mode => Cryptography.MODE_CBC, :key => aesKey, :iv => iv });
    iv[0] = 7;
    aesKey[0] = 9;
    p("aes.buffersWiped", hex(c.encrypt(block)));
    var kinds = [Cryptography.HASH_SHA1, Cryptography.HASH_MD5];
    for (var i = 0; i < kinds.size(); i++) {
        try { new Cryptography.HashBasedMessageAuthenticationCode({ :algorithm => kinds[i], :key => key }); p("hmac.other" + i, "ok"); } catch (e) { p("hmac.other" + i, exName(e)); }
    }
}

function addingAll() as Void {
    var given = [null, 5, {}, [1, 2]b, "a"], a = [1, 2];
    for (var i = 0; i < given.size(); i++) {
        try { p("addAll.wrong" + i, [1].addAll(given[i])); } catch (e) { p("addAll.wrong" + i, exName(e) + " " + e.getErrorMessage()); }
    }
    p("addAll.self", a.addAll(a));
}

function letterCases() as Void {
    p("case.upper", "stra\u00dfe \ufb01x \u01f0 \u0149 \u0390\u1f80\u1fb3 \u01c5 \u10d0 \ud801\udc28".toUpper());
    p("case.lower", "\u0130I \u039f\u03a3 \u1e9e \u01c5 \u10a0 \ud801\udc00".toLower());
    p("case.char", u('\u1f80').toUpper() + " " + u('\u10d0').toUpper() + " " + u('\u0130').toLower());
}

function rounding() as Void {
    var x = [8388609.0, 8388611.0, -8388609.0, 16777215.0, 0.49999997, 4194304.5, -0.3, -0.5, -1.5, -2.5, 2.5, 1.0e10], out = "";
    for (var i = 0; i < x.size(); i++) { out += " " + Math.round(x[i]); }
    p("round.float", out);
    p("round.double", Math.round(u(4503599627370497.0d)) + " " + Math.round(u(0.49999999999999994d)) + " " + Math.round(u(-2.5d)) + " " + Math.round(u(-0.2d)));
}

function constantsLookedUp() as Void {
    var m = u(Math), g = u(Gregorian);
    p("const.math", ty(m.PI) + " " + ty(m.E));
    p("const.gregorian", ty(g.SECONDS_PER_DAY) + " " + g.SECONDS_PER_HOUR + " " + g.SECONDS_PER_MINUTE + " " + g.SECONDS_PER_YEAR);
}

function booleansAsNumbers() as Void {
    var given = [1, 0, 2, 1l, 0l, 1.0, 0.0, 1.0d, 0.0d, '\u0001', null, "true"], out = "";
    for (var i = 0; i < given.size(); i++) { out += " " + (u(true) == given[i]) + "," + (given[i] == u(false)); }
    p("bool.eq", out);
    p("bool.notEqual", u(true) != u(1));
    p("bool.equals", u(true).equals(1) + " " + u(1).equals(true) + " " + [true].indexOf(1) + " " + [1].indexOf(true));
}

function byteElements() as Void {
    var values = [300, -129, 3.7, 5l, true, null, "a", '\u0080', 255, -128, 'a'], b = [250, 2]b;
    for (var i = 0; i < values.size(); i++) {
        try { b[0] = values[i]; p("byte.set" + i, b); } catch (e) { p("byte.set" + i, exName(e) + " " + e.getErrorMessage()); }
    }
    b[0] = 250;
    try { b[0] += 10; p("byte.plus", b); } catch (e) { p("byte.plus", exName(e)); }
    try { b[u(9)] = u("a"); p("byte.valueFirst", b); } catch (e) { p("byte.valueFirst", exName(e)); }
}

function wrongType(n, x) {
    switch (n) {
        case 0: return [1, 2, 3][x];
        case 1: return [1, 2]b[x];
        case 2: return x[0];
        case 3: x[0] = 1; return x;
        case 4: { var a = [1]; a[x] = 5; return a; }
        case 5: { var b = [1]b; b[x] = 5; return b; }
        case 6: return !x;
        case 7: return new x();
        case 8: return new [x];
        default: return new [x]b;
    }
}

function wrongTypes() as Void {
    var tries = [[0, null], [0, 1.0], [1, 1l], [2, null], [2, "a"], [3, null], [4, 1.0], [5, 'a'], [6, null], [6, "a"], [6, 5l], [7, null], [7, Math], [8, null], [8, 2.9d], [8, true], [9, "2"], [9, 2l]];
    for (var i = 0; i < tries.size(); i++) {
        try { p("wrong" + i, wrongType(tries[i][0], tries[i][1])); } catch (e) { p("wrong" + i, exName(e) + " " + e.getErrorMessage()); }
    }
    p("size.cut", new [u(-0.5)].size() + " " + new [u(4294967298l)].size() + " " + new [u(2.5)]b.size());
}

class IndexedObject {
    var a = 1;
    var bound;
    hidden var secret = 2;
    static var shared = 3;
    function initialize() { bound = method(:five); }
    function five() { return 5; }
    function ownSecret() { return self[:secret]; }
}

module IndexedModule {
    var z = 4;
}

function membersByIndex() as Void {
    var o = u(new IndexedObject()), m = u(IndexedModule);
    p("index.object", o[:a] + " " + o[:shared] + " " + o[:bound].invoke() + " " + o.ownSecret());
    p("index.module", m[:z]);
    var wrong = [[o, 0], [o, "a"], [o, null], [m, 0], [IndexedObject, :shared], [o.method(:five), 0]];
    for (var i = 0; i < wrong.size(); i++) {
        try { p("index.wrong" + i, wrong[i][0][wrong[i][1]]); } catch (e) { p("index.wrong" + i, exName(e) + " " + e.getErrorMessage()); }
    }
}

function paletteBuffer(colours) as Graphics.BufferedBitmap {
    var options = { :width => 16, :height => 16 };
    if (colours != null) { options[:palette] = colours; }
    return Graphics.createBufferedBitmap(options).get() as Graphics.BufferedBitmap;
}

function drawnInto(colours, how as Number, bitmap) as String {
    var on = paletteBuffer(colours).getDc();
    try {
        if (how == 0) { on.drawBitmap(0, 0, bitmap); }
        else if (how == 1) { on.drawBitmap(100, 100, bitmap); }
        else if (how == 2) { on.drawScaledBitmap(0, 0, 8, 8, bitmap); }
        else if (how == 3) { on.drawOffsetBitmap(0, 0, 0, 0, 8, 8, bitmap); }
        else { on.drawBitmap2(0, 0, bitmap, {}); }
        return "ok";
    } catch (e) {
        return (e instanceof Graphics.InvalidPaletteException ? "InvalidPaletteException" : exName(e)) + " " + e.getErrorMessage();
    }
}

function paletteTargets() as Void {
    var same = [0x000000, 0x202040, 0x602000, 0xE0E0C0], more = [0xFF0000, 0x00FF00, 0xE0E0C0, 0x602000, 0x202040, 0x000000];
    var other = [0x000000, 0x202040, 0x602000, 0xFF00FF], fewer = [0x000000, 0xE0E0C0];
    var full = [];
    for (var i = 0; i < 256; i++) { full.add(i < 4 ? same[i] : i); }
    var from = [WatchUi.loadResource(Rez.Drawables.FourPlain), WatchUi.loadResource(Rez.Drawables.FourPng), WatchUi.loadResource(Rez.Drawables.FourListed), paletteBuffer(null), paletteBuffer(same)];
    var fromNames = ["plain", "png", "listed", "buffer", "paletteBuffer"], to = [same, more, other, fewer, full], toNames = ["same", "more", "other", "fewer", "256"];
    var ways = ["draw", "drawOutside", "scaled", "offset", "draw2"];
    for (var b = 0; b < from.size(); b++) {
        for (var t = 0; t < to.size(); t++) {
            for (var how = 0; how < ways.size(); how++) { p("palette." + fromNames[b] + "." + toNames[t] + "." + ways[how], drawnInto(to[t], how, from[b])); }
        }
    }
    var whites = [WatchUi.loadResource(Rez.Drawables.WhiteListed), WatchUi.loadResource(Rez.Drawables.NearWhiteListed), paletteBuffer([0x000000, 0xFFFFFF]), paletteBuffer([0x000000, 0xF8F8F8])];
    var whiteNames = ["white", "nearWhite", "whiteBuffer", "nearWhiteBuffer"], into = [0xFFFFFF, 0xF8F8F8, 0xF8FCF8, 0xF8F4F8, 0xF0FCF8], intoNames = ["white", "nearWhite", "white565", "lessGreen", "lessRed"];
    for (var b = 0; b < whites.size(); b++) {
        for (var t = 0; t < into.size(); t++) { p("palette." + whiteNames[b] + ".in." + intoNames[t], drawnInto([0x000000, into[t]], 0, whites[b])); }
    }
}
