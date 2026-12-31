import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// When Garmin's simulator runs each module's and class's initialisers, and which member a name finds.
// It loses anything printed before the app's constructor, so the globals here stay quiet.

module Log {
    function mark(name as String) as Number { System.println("  init " + name); return name.length(); }
}
function step(text) as Void { System.println(text); }
function same(value) { return value; }

var counter = 5;
const WORDS = [1];

module Read { var a = Log.mark("Read.a"); const LITERAL = 7; const RUN = Log.mark("Read.RUN"); var b = Log.mark("Read.b"); }
module Written { var a = Log.mark("Written.a"); }
module Called { var a = Log.mark("Called.a"); function f() { return 1; } }
module Asked { var a = Log.mark("Asked.a"); }
module Parent {
    var a = Log.mark("Parent.a");
    module Direct { var a = Log.mark("Parent.Direct.a"); function own() { return a; } function outer() { return counter; } }
}
module Store {
    var total = Log.mark("Store.total");
    module Inner { var a = Log.mark("Store.Inner.a"); module Leaf { function put() { total = 99; } } }
}
module Shadow {
    const EARLY = WORDS;
    const WORDS = [];
    var counter = null;
    function read() { return counter; }
}

class Made { static var s = Log.mark("Made.s"); var i = Log.mark("Made.i"); function initialize() {} function plain() { return i; } function global() { return counter; } }
class Base1 { static var b = Log.mark("Base1.b"); function initialize() {} static function own() { return b; } static function owner() { return self; } }
class Child1 extends Base1 { static var c = Log.mark("Child1.c"); function initialize() { Base1.initialize(); } }
class Base2 { static var b = Log.mark("Base2.b"); function initialize() {} }
class Child2 extends Base2 { static var c = Log.mark("Child2.c"); function initialize() { Base2.initialize(); } function parents() { return b; } }
class Base3 { static var b = Log.mark("Base3.b"); function initialize() {} }
class Child3 extends Base3 { static var c = Log.mark("Child3.c"); function initialize() { Base3.initialize(); } }
class Tally { function initialize() {} static function bump() { counter += 1; } function bumpFromObject() { counter += 1; } }

class Root {
    var value = 11;
    function initialize() {}
    function step() { return 1; }
    function mine() { return value; }
    function peek(o) { return o.value; }
    function call(o) { return o.step(); }
    function poke(o) { o.value = 77; }
}
class Leaf extends Root {
    protected var value = 22;
    function initialize() { Root.initialize(); }
    protected function step() { return 2; }
}
class Sibling extends Root { function initialize() { Root.initialize(); } }
class Stranger { function initialize() {} function peek(o) { return o.value; } function poke(o) { o.value = 88; } }

class Open { var value = same(41); function initialize() {} function mine() { return value; } }
class Fixed extends Open { const value = 42; const TEXT = "text"; function initialize() { Open.initialize(); } }

class Single {
    hidden var secret = 9;
    function initialize() {}
    static function look(o) { return o.secret; }
}
class Quiet { static var b = 3; static function read() { return b; } }
class QuietChild extends Quiet {}
module Constants { const LITERAL = 4; const RUN = same(6); }

// Each of these stops the app with Symbol Not Found in Garmin's simulator.
function putValue(o) { o.value = 50; }
function putLiteral(o) { o.LITERAL = 50; }
function putRun(o) { o.RUN = 50; }
class Plain { const LITERAL = 1; const RUN = same(2); static const SHARED = same(3); function initialize() {} }
function putShared(o) { o.SHARED = 50; }
function writeObjectConst() { putLiteral(new Plain()); }
function writeRunConst() { putRun(new Plain()); }
function writeStaticConst() { putShared(Plain); }
function writeModuleConst() { putRun(Constants); }
function staticReadsHidden() { return Single.look(new Single()); }
function staticReadsParentStatic() { return QuietChild.read(); }

class Fields {
    var number = 7; var float = 1.5f; var flag = true; var letter = 'Q'; var run = same(8); var text = "text"; var long = 4294967297l; var double = 2.5d;
    hidden var secret = 11;
    function initialize() {}
    static function hasOwn() { return self has :number; }
    static function writeOwn() { var c = same(self); c.number = 3; }
}
class FieldsChild extends Fields { function initialize() { Fields.initialize(); } }
function readFieldText() { var c = Fields; step(c.text); }
function readFieldLong() { var c = Fields; step(c.long); }
function readFieldDouble() { var c = Fields; step(c.double); }
function readFieldSecret() { var c = Fields; step(c.secret); }
function writeField() { var c = Fields; c.number = 3; }
function writeFieldFromStatic() { Fields.writeOwn(); }

module Outer {
    class InitApp extends Application.AppBase {
        function initialize() { AppBase.initialize(); }

        function onStart(state) {
            step("read a literal constant"); step(Read.LITERAL);
            step("read a module variable"); step(Read.a);
            step("write one"); Written.a = 3; step(Written.a);
            step("call a module's function"); Called.f();
            step("ask what a module has"); step(Asked has :a);
            step("use a nested module"); step(Parent.Direct.own());
            step("look past it for a global"); step(Parent.Direct.outer());
            step("set an outer module's variable"); Store.Inner.Leaf.put(); step(Store.total);
            step("a null module variable hides a global"); step(Shadow.read()); step(Shadow.EARLY == null);

            step("make an object"); var made = new Made();
            step("call its method"); made.plain();
            step("look for a global from it"); made.global();
            step("read a parent's static through the child"); step(Child1.b);
            step("again"); step(Base1.own());
            step("self in a static"); step(Child1.owner() == Child1.owner()); step(Child1.owner() == Base1.owner()); step(Child1.owner() has :c);
            step("make a child"); var child2 = new Child2();
            step("read a parent's static from a method"); child2.parents();
            step("read the child's own static"); step(Child3.c);
            step("a static function sets a global"); Tally.bump(); step(counter);
            step("so does a method"); new Tally().bumpFromObject(); step(counter);

            var root = new Root(), leaf = new Leaf(), sibling = new Sibling(), stranger = new Stranger();
            step("protected member seen by itself, a parent, a sibling, a stranger");
            step([leaf.mine(), root.peek(leaf), sibling.peek(leaf), stranger.peek(leaf)]);
            step([root.call(leaf), sibling.call(leaf)]);
            root.poke(leaf); stranger.poke(leaf); step([leaf.mine(), stranger.peek(leaf)]);

            step("a constant over a parent's variable"); var fixed = new Fixed(); putValue(fixed); step([fixed.value, fixed.mine()]);
            step("constant Strings of two objects"); step(fixed.TEXT == fixed.TEXT); step(fixed.TEXT == new Fixed().TEXT);
            step("an object's fields through its class"); var fields = Fields, child = FieldsChild;
            step([fields.number, fields.float, fields.flag, fields.letter, fields.run, child.number]);
            step([fields has :number, fields has :run, fields has :text, fields has :secret, child has :number, Fields.hasOwn()]);
        }

        function getInitialView() { return [new WatchUi.View()]; }
    }
}
