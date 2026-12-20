import Toybox.Application;
import Toybox.Lang;
import Toybox.System;

const IN_UP = 0;
const IN_DOWN = 1;
const IN_START = 2;
const IN_BACK = 3;
const IN_TAPL = 4;
const IN_TAPM = 5;
const IN_TAPR = 6;
const NINPUTS = 7;
const INPUT_NAME = ["UP", "DOWN", "START", "BACK", "Tap left", "Tap middle", "Tap right"];

const A_NONE = 0;
const A_FWD = 1;
const A_BACK = 2;
const A_LEFT = 3;
const A_RIGHT = 4;
const A_STRIKE = 5;
const A_PAUSE = 6;
const NACTIONS = 7;
const ACTION_NAME = ["-", "Forward", "Back", "Turn left", "Turn right", "Strike", "Pause"];

const PRESET_NAME = ["Buttons", "Touch"];
const PRESET_MAP = [
    [A_FWD, A_BACK, A_RIGHT, A_LEFT, A_LEFT, A_STRIKE, A_RIGHT],
    [A_FWD, A_BACK, A_STRIKE, A_PAUSE, A_LEFT, A_STRIKE, A_RIGHT]
];
const PRESET_AUTO = [true, false];
const STEP_DEG = [15, 22, 30, 45, 90];

const ROW_PRESET = 0;
const ROW_STEP = NINPUTS + 1;
const ROW_AUTO = NINPUTS + 2;
const ROW_DRAG = NINPUTS + 3;
const ROW_DONE = NINPUTS + 4;
const NROWS = NINPUTS + 5;

const STORE_KEY = "controls1";

class Controls {
    var mMap = new [NINPUTS];
    var mStep = 2;
    var mAuto = true;
    var mDrag = true;
    var mPreset = 0;

    function initialize() {
        var saved = null;
        try { saved = Application.Storage.getValue(STORE_KEY); } catch (e) { saved = null; }
        if (saved instanceof Array && saved.size() == NINPUTS + 4) {
            for (var i = 0; i < NINPUTS; i++) { mMap[i] = saved[i]; }
            mStep = saved[NINPUTS];
            mAuto = saved[NINPUTS + 1];
            mDrag = saved[NINPUTS + 2];
            mPreset = saved[NINPUTS + 3];
        } else {
            applyPreset(System.getDeviceSettings().isTouchScreen ? 1 : 0);
        }
    }

    function applyPreset(p) {
        mPreset = p;
        for (var i = 0; i < NINPUTS; i++) { mMap[i] = PRESET_MAP[p][i]; }
        mAuto = PRESET_AUTO[p];
    }

    function save() {
        var a = new [NINPUTS + 4];
        for (var i = 0; i < NINPUTS; i++) { a[i] = mMap[i]; }
        a[NINPUTS] = mStep;
        a[NINPUTS + 1] = mAuto;
        a[NINPUTS + 2] = mDrag;
        a[NINPUTS + 3] = mPreset;
        try { Application.Storage.setValue(STORE_KEY, a); } catch (e) {}
    }

    function stepRad() {
        return STEP_DEG[mStep] * 0.0174533;
    }

    function change(row) {
        if (row == ROW_PRESET) { applyPreset((mPreset + 1) % PRESET_NAME.size()); }
        else if (row <= NINPUTS) { mMap[row - 1] = (mMap[row - 1] + 1) % NACTIONS; }
        else if (row == ROW_STEP) { mStep = (mStep + 1) % STEP_DEG.size(); }
        else if (row == ROW_AUTO) { mAuto = !mAuto; }
        else if (row == ROW_DRAG) { mDrag = !mDrag; }
    }

    function rowText(row) {
        if (row == ROW_PRESET) { return "Preset: " + PRESET_NAME[mPreset]; }
        if (row <= NINPUTS) { return INPUT_NAME[row - 1] + ": " + ACTION_NAME[mMap[row - 1]]; }
        if (row == ROW_STEP) { return "Turn step: " + STEP_DEG[mStep] + " deg"; }
        if (row == ROW_AUTO) { return "Auto-strike: " + (mAuto ? "On" : "Off"); }
        if (row == ROW_DRAG) { return "Drag to turn: " + (mDrag ? "On" : "Off"); }
        return "Done";
    }

    function inputsFor(action) {
        var s = "";
        for (var i = 0; i < NINPUTS; i++) {
            if (mMap[i] == action) { s = s + (s.length() > 0 ? ", " : "") + INPUT_NAME[i]; }
        }
        return s;
    }
}
