import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Test;
import Toybox.Time;

function ex(e) {
  if (e instanceof Toybox.Lang.InvalidValueException) { return "InvalidValueException"; }
  if (e instanceof Toybox.Lang.UnexpectedTypeException) { return "UnexpectedTypeException"; }
  if (e instanceof Toybox.Lang.ValueOutOfBoundsException) { return "ValueOutOfBoundsException"; }
  if (e instanceof Toybox.Lang.InvalidOptionsException) { return "InvalidOptionsException"; }
  if (e instanceof Toybox.Lang.SerializationException) { return "SerializationException"; }
  if (e instanceof Toybox.Lang.StorageFullException) { return "StorageFullException"; }
  if (e instanceof Toybox.Lang.OperationNotAllowedException) { return "OperationNotAllowedException"; }
  if (e instanceof Toybox.Lang.SymbolNotAllowedException) { return "SymbolNotAllowedException"; }
  if (e instanceof Toybox.Graphics.InvalidPaletteException) { return "InvalidPaletteException"; }
  if (e instanceof Toybox.Graphics.InvalidBitmapResourceException) { return "InvalidBitmapResourceException"; }
  if (e instanceof Toybox.Graphics.OutOfGraphicsMemoryException) { return "OutOfGraphicsMemoryException"; }
  if (e instanceof Toybox.StringUtil.InvalidHexStringException) { return "InvalidHexStringException"; }
  if (e instanceof Toybox.Cryptography.InvalidBlockSizeException) { return "InvalidBlockSizeException"; }
  if (e instanceof Toybox.WatchUi.InvalidSelectableStateException) { return "InvalidSelectableStateException"; }
  if (e instanceof Toybox.Background.InvalidBackgroundTimeException) { return "InvalidBackgroundTimeException"; }
  if (e instanceof Toybox.Background.ExitDataSizeLimitException) { return "ExitDataSizeLimitException"; }
  if (e instanceof Toybox.Test.AssertException) { return "AssertException"; }
  return "Exception";
}
function d(v) { return dd(v, 0); }
function dd(v, deep) {
  if (v == null) { return "null"; }
  if (v instanceof Lang.Number) { return v + "N"; } if (v instanceof Lang.Long) { return v + "L"; }
  if (v instanceof Lang.Float) { return v.format("%.7g") + "F"; } if (v instanceof Lang.Double) { return v.format("%.14g") + "D"; }
  if (v instanceof Lang.Boolean) { return v + "B"; } if (v instanceof Lang.Char) { return "'" + v + "'"; } if (v instanceof Lang.Symbol) { return ":sym"; }
  if (v instanceof Lang.String) { return "<" + v + ">"; }
  if (deep > 4) { return "..."; }
  if (v instanceof Lang.Array || v instanceof Lang.ByteArray) { var s = v instanceof Lang.Array ? "[" : "b["; for (var i = 0; i < v.size() && i < 40; i++) { s += (i > 0 ? "," : "") + (v instanceof Lang.Array ? dd(v[i], deep + 1) : v[i]); } return s + "]" + (v.size() > 40 ? v.size() : ""); }
  if (v instanceof Lang.Dictionary) { var s = "{", k = v.keys(); for (var i = 0; i < k.size(); i++) { s += dd(k[i], deep + 1) + "=>" + dd(v.get(k[i]), deep + 1) + ";"; } return s + "}"; }
  if (v instanceof Time.Moment) { return "Moment(" + v.value() + ")"; } if (v instanceof Time.Duration) { return "Duration(" + v.value() + ")"; }
  if (v instanceof Lang.Method) { return "Method"; } if (v instanceof Lang.WeakReference) { return "Weak"; }
  return "obj";
}
function k(v) { if (v == null) { return "null"; } if (v instanceof Lang.Number) { return "N"; } if (v instanceof Lang.Float) { return "F"; } if (v instanceof Lang.Long) { return "L"; } if (v instanceof Lang.Double) { return "D"; } if (v instanceof Lang.Boolean) { return "B"; } if (v instanceof Lang.String) { return "S"; } if (v instanceof Lang.Array) { return "A" + (v.size() > 0 ? k(v[0]) : ""); } if (v instanceof Lang.Symbol) { return "sym"; } if (v instanceof Lang.Dictionary) { return "dict"; } return dd(v, 5).substring(0, 3); }
