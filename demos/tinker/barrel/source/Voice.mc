import Toybox.Lang;

module Tinker {
    // companion/voice.ts has the same rules, for the compiler and the tests.
    class Speech {
        const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"] as Array<String>;
        const MOST_SAID = 24;
        const MOST_NUMBER = 999999;
        var words as Array<String> = [] as Array<String>;
        var wrong as String?;

        function initialize(values as Array) {
            for (var i = 0; i < values.size() && wrong == null; i++) { add(values[i]); }
            if (wrong == null && words.size() > MOST_SAID) { wrong = "speak() says " + MOST_SAID + " words at a time at most"; }
        }

        private function add(v as Object?) as Void {
            if (v instanceof Lang.String) { words.add(v); }
            else if (v instanceof Lang.Number || v instanceof Lang.Float) { number(v); }
            else if (v instanceof Lang.Dictionary && v["seconds"] instanceof Lang.Number) {
                var s = v["seconds"] as Number;
                if (s < 0 || s > 359999) { wrong = "speak() takes { seconds } as a whole number from 0 to 359999"; return; }
                var h = s / 3600, m = s / 60 % 60;
                if (h > 0) { many(h, "hour"); }
                if (m > 0) { many(m, "minute"); }
                if (s % 60 > 0 || s == 0) { many(s % 60, "second"); }
            } else if (v instanceof Lang.Dictionary && v["clock"] instanceof Lang.Number) {
                var at = v["clock"] as Number, m = at % 60;
                if (at < 0 || at > 1439) { wrong = "speak() takes { clock }, in minutes after midnight, as a whole number from 0 to 1439"; return; }
                words.add(NUMBERS[(at / 60 + 11) % 12 + 1]);
                if (m == 0) { words.add("o'clock"); return; }
                if (m < 10) { words.add("oh"); }
                below(m);
            } else { wrong = "speak() takes texts, numbers, { seconds } and { clock }"; }
        }

        private function many(n as Number, one as String) as Void {
            whole(n);
            words.add(n == 1 ? one : one + "s");
        }

        private function number(v as Number or Float) as Void {
            if (v > MOST_NUMBER || v < -MOST_NUMBER || v != v) { wrong = "speak() says numbers up to " + MOST_NUMBER; return; }
            var size = v.abs(), tenths = size instanceof Lang.Number ? size * 10 : (size * 10 + 0.5).toNumber();
            if (v < 0 && tenths > 0) { words.add("minus"); }
            whole(tenths / 10);
            if (tenths % 10 > 0) {
                words.add("point");
                words.add(NUMBERS[tenths % 10]);
            }
        }

        private function whole(n as Number) as Void {
            if (n >= 1000) {
                below(n / 1000);
                words.add("thousand");
                n %= 1000;
                if (n == 0) { return; }
                if (n < 100) { words.add("and"); }
            }
            below(n);
        }

        private function below(n as Number) as Void {
            if (n >= 100) {
                words.add(NUMBERS[n / 100]);
                n %= 100;
                words.add(n == 0 ? "hundred" : "hundred and");
                if (n == 0) { return; }
            }
            if (n <= 20) { words.add(NUMBERS[n]); return; }
            words.add(NUMBERS[18 + n / 10]);
            if (n % 10 > 0) { words.add(NUMBERS[n % 10]); }
        }
    }
}
