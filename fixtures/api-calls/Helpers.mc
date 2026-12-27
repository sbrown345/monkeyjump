function WC(f,a,b) { var dc=DC(); var s=""; for (var i=a;i<b;i++) { s += dc.getTextWidthInPixels(i.toChar().toString(), f) + " "; } return s; }
function WP(f,ps) { var dc=DC(); var s=""; for (var i=0;i<ps.size();i++) { s += dc.getTextWidthInPixels(ps[i], f) + " "; } return s; }
module IX { var v = 3; const K = 4; function f() { return 1; } function t(n) { if (n == 0) { return d(v); } if (n == 1) { return d(K); } return d(IX has :v); } }
class IY { public var p = 1; private var q = 2; public const c = 3; static var s = 4; function initialize() {} function own() { return d(self[:q]); } function ownWrite() { self[:q] = 9; return d(q); } }
class HP extends WatchUi.View { public var pub = 1; protected var pro = 2; private var pri = 3; protected function fpro() {} function initialize() { View.initialize(); }
 function a() { return d([self has :pub, self has :pro, self has :pri, self has :fpro]); } function b() { return d(self has :drawLayout); } function c() { return d(self has :mLayout); } function e() { return d(self has :setActionMenuIndicator); } function x() { setActionMenuIndicator({}); return "ok"; } }
class Cmp { var m; function initialize(x) { m = x; } function compare(a, b) { return m * (a - b); } }
class CmpF { function initialize() {} function compare(a, b) { return a[0] - b[0]; } }
class CmpBad { var m; function initialize(x) { m = x; } function compare(a, b) { return m; } }
class Tr { var s = ""; function initialize() {} function compare(a, b) { s += "(" + a + "," + b + ")"; return a - b; } }
class Lay extends WatchUi.View { function initialize() { View.initialize(); drawLayout($.DC()); } }
function M(x) { return new Time.Moment(x); } function D(x) { return new Time.Duration(x); }
function inf(i) { return d([i.year,i.month,i.day,i.day_of_week,i.hour,i.min,i.sec]); }
function BB() { return Graphics.createBufferedBitmap({:width=>30,:height=>20}).get(); }
function DC() { if ($.gBuf == null) { $.gBuf = Graphics.createBufferedBitmap({:width=>200,:height=>200}).get(); } var x = $.gBuf.getDc(); x.clearClip(); x.setPenWidth(1); x.setColor(1, 0); return x; }
function VF() { return Graphics.getVectorFont({:face=>"RobotoRegular",:size=>20}); }
function VP() { return new Attention.VibeProfile(50, 50); }
function AT(n) { var a = new Graphics.AffineTransform(); if (n == 1) { a.setMatrix([1.0,2.0,3.0,4.0,5.0,7.0]); } if (n == 2) { a.setMatrix([2.0,0.5,1.0,0.25,3.0,2.0]); } if (n == 3) { a.setMatrix([1.0,2.0,3.0,2.0,4.0,6.0]); } return a; }
function V() { return new WatchUi.View(); } function T() { return new WatchUi.Text({:identifier=>"t",:text=>"hi",:font=>1,:locX=>3,:locY=>4}); }
function dr(o) { return dv(new WatchUi.Drawable(o)); }
function dv(x) { return d([x has :identifier ? x.identifier : 0, x has :locX ? x.locX : 0, x has :locY ? x.locY : 0, x has :width ? x.width : 0, x has :height ? x.height : 0, x has :isVisible ? x.isVisible : 0]); }
function LY() { return new WatchUi.Layer({:locX=>5,:locY=>6,:width=>20,:height=>10,:identifier=>"L"}); }
function S() { return ActivityRecording.createSession({:name=>"n",:sport=>Activity.SPORT_GENERIC}); }
function BU(s) { return BluetoothLowEnergy.stringToUuid(s).toString(); }
function DCF() { return new Ant.DeviceConfig({:deviceNumber=>1,:deviceType=>120,:transmissionType=>0,:messagePeriod=>8070,:radioFrequency=>57,:searchTimeoutLowPriority=>10,:searchThreshold=>0}); }
function CH() { return new Ant.GenericChannel($.CB1(), new Ant.ChannelAssignment(Ant.CHANNEL_TYPE_RX_NOT_TX, Ant.NETWORK_PLUS)); }
function CI(n) { return new Complications.Id(n); }
function tc() { var t = WatchUi.getTouchEventsConfiguration(); return d(t.keys().size()); }
function sh(o, names) { if (o == null) { return "null"; } var r = ""; for (var i = 0; i < names.size(); i++) { r += (o has names[i]) ? " " + k(o[names[i]]) : " -"; } return r; }
function its(it) { if (it == null) { return "null"; } var s = it.next(); return k(it.getMax()) + k(it.getMin()) + k(it.getNewestSampleTime()) + k(it.getOldestSampleTime()) + (s == null ? "null" : k(s.data) + k(s.when)); }
function shAll(o, w) { return sh(o, w == 0 ? [:currentHeartRate,:elapsedTime,:timerTime,:timerState,:elapsedDistance,:currentSpeed,:altitude,:currentCadence,:currentPower,:calories,:averageHeartRate,:maxHeartRate,:averageSpeed,:maxSpeed,:startTime,:startLocation,:currentLocation,:currentLocationAccuracy,:currentHeading,:ambientPressure,:rawAmbientPressure,:meanSeaLevelPressure,:totalAscent,:totalDescent,:trainingEffect,:track,:bearing,:energyExpenditure,:currentOxygenSaturation,:swimStrokeType,:frontDerailleurIndex] : [:name,:sport,:subSport,:uniqueIdentifier]); }
function one(a) as Void {} function two(a, b) as Void {}
function CB1() { return new Lang.Method($, :one); } function CB2() { return new Lang.Method($, :two); }
class HL extends WatchUi.View { function initialize() { View.initialize(); }
 function a() { return d(self has :mLayout); } function b() { return d(mLayout); } function c() { setLayout([T()]); return d(mLayout); } function e() { mLayout = 5; return d(mLayout); } function f() { mLayout = [T()]; drawLayout($.DC()); return d(mLayout); } function g() { return d(self[:mLayout]); } function h() { setLayout([]); return d(mLayout); } function i() { mLayout = [T(), T()]; return d(findDrawableById("t") != null); } }
class HM extends WatchUi.WatchFace { function initialize() { WatchFace.initialize(); } function a() { return d(self has :mLayout); } function b() { return d(mLayout); } }
class HI extends WatchUi.View { var mLayout = 7; function initialize() { View.initialize(); } function a() { setLayout([T()]); return d(mLayout) + d(findDrawableById("t") != null); } }
