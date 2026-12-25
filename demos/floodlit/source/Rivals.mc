import Toybox.Lang;
import Toybox.Math;

const RUNNERS = 8;
const RIVAL_PUSH_S = 1.3;
// Seconds, from the hardest rival to the slowest.
const RIVAL_TIMES = [10.12, 10.4, 10.75, 11.15, 11.6, 12.0, 12.5] as Array<Float>;
// Which of those runs in each lane, from the far one. The player has the near lane.
const RIVAL_LANES = [5, 3, 1, 0, 2, 4, 6] as Array<Number>;

// Seven runners whose whole race is settled at the gun. They take no notice of the player.
class Rivals {
    var at as Array<Float> = new [RUNNERS] as Array<Float>;
    var leg as Array<Float> = new [RUNNERS] as Array<Float>;
    var speed as Array<Float> = new [RUNNERS] as Array<Float>;
    var finish as Array<Number> = new [RUNNERS] as Array<Number>;
    private var mReact as Array<Float> = new [RUNNERS] as Array<Float>;

    function initialize() {
        for (var i = 1; i < RUNNERS; i++) {
            var time = RIVAL_TIMES[RIVAL_LANES[i - 1]] + (Math.rand() % 9 - 4) * 0.01;
            var react = 0.13 + (Math.rand() % 9) * 0.01;
            var ran = time - react;
            finish[i] = (time * 1000).toNumber();
            mReact[i] = react;
            speed[i] = (RACE_M / (ran - RIVAL_PUSH_S * (1 - Math.pow(Math.E, -ran / RIVAL_PUSH_S)))).toFloat();
            at[i] = 0.0;
            leg[i] = 0.0;
        }
    }

    function advance(ms as Number, before as Number) as Void {
        var now = ms * 0.001;
        var dt = (ms - before) * 0.001;
        for (var i = 1; i < RUNNERS; i++) {
            var t = now - mReact[i];
            if (t <= 0) { continue; }
            var rest = Math.pow(Math.E, -t / RIVAL_PUSH_S).toFloat();
            var x = speed[i] * (t - RIVAL_PUSH_S * (1 - rest));
            var pace = 4.8;
            if (x > RACE_M) {
                var past = t - (finish[i] * 0.001 - mReact[i]);
                var slow = 1 - Math.pow(Math.E, -past / 1.6).toFloat();
                x = RACE_M + speed[i] * 1.6 * slow;
                pace = 4.8 * (1 - slow);
            } else if (x < 30) {
                pace = 3.7 + x * 0.037;
            }
            at[i] = x;
            leg[i] += pace * dt;
        }
    }
}
