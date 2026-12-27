import Toybox.BluetoothLowEnergy;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// src/device/controller.ts reads these numbers.
enum { SCREEN = 0, PRESS = 1, RELEASE = 2, LAND = 3, MOVE = 4, LIFT = 5 }

// Sends input to the computer. A packet is a counter byte, then up to three events of six bytes:
// kind, milliseconds (16 bits, low byte first), then two 12-bit numbers.
class Radio extends BluetoothLowEnergy.BleDelegate {
    // Connect IQ refuses a write over 20 bytes.
    private const EVENTS_A_PACKET = 3;
    private const RECONNECT_WITHIN_MS = 10000;

    var status as String = "Starting";
    private var mService as BluetoothLowEnergy.Uuid = BluetoothLowEnergy.stringToUuid("6d6a0001-6c69-4e6b-8000-00805f9b34fb");
    private var mInputId as BluetoothLowEnergy.Uuid = BluetoothLowEnergy.stringToUuid("6d6a0002-6c69-4e6b-8000-00805f9b34fb");
    private var mInput as BluetoothLowEnergy.Characteristic?;
    private var mDevice as BluetoothLowEnergy.Device?;
    private var mScreen as [Number, Number] = [0, 0];
    private var mWaiting as Array<Array<Number>> = [] as Array<Array<Number>>;
    private var mSending as Array<Array<Number>> = [] as Array<Array<Number>>;
    private var mCount as Number = 0;
    private var mRetry as Timer.Timer = new Timer.Timer();

    function initialize() { BleDelegate.initialize(); }

    function setScreen(w as Number, h as Number) as Void { mScreen = [w, h]; }

    function open() as Void {
        BluetoothLowEnergy.setDelegate(self);
        BluetoothLowEnergy.registerProfile({ :uuid => mService, :characteristics => [{ :uuid => mInputId }] });
    }

    function close() as Void {
        mRetry.stop();
        BluetoothLowEnergy.setScanState(BluetoothLowEnergy.SCAN_STATE_OFF);
        forget();
    }

    function send(kind as Number, a as Number, b as Number) as Void {
        if (mInput == null) { return; }
        var event = [kind, System.getTimer(), a, b], last = mWaiting.size() - 1;
        // Only the finger's newest place matters if the radio falls behind.
        if (kind == MOVE && last >= 0 && mWaiting[last][0] == MOVE) { mWaiting[last] = event; }
        else { mWaiting.add(event); }
        flush();
    }

    private function flush() as Void {
        var input = mInput;
        if (input == null || mSending.size() > 0 || mWaiting.size() == 0) { return; }
        mSending = mWaiting.slice(0, EVENTS_A_PACKET);
        mWaiting = mWaiting.slice(EVENTS_A_PACKET, null);
        write(input);
    }

    private function write(input as BluetoothLowEnergy.Characteristic) as Void {
        var packet = [mCount]b;
        for (var i = 0; i < mSending.size(); i++) {
            var e = mSending[i], a = e[2], b = e[3];
            packet.addAll([e[0], e[1] & 0xFF, (e[1] >> 8) & 0xFF, a & 0xFF, ((a >> 8) & 0x0F) | ((b & 0x0F) << 4), (b >> 4) & 0xFF]b);
        }
        input.requestWrite(packet, { :writeType => BluetoothLowEnergy.WRITE_TYPE_DEFAULT });
    }

    function onCharacteristicWrite(c as BluetoothLowEnergy.Characteristic, result as BluetoothLowEnergy.Status) as Void {
        var input = mInput;
        if (input == null) { return; }
        if (result != BluetoothLowEnergy.STATUS_SUCCESS) { write(input); return; }
        mCount = (mCount + 1) & 0xFF;
        mSending = [] as Array<Array<Number>>;
        flush();
    }

    function onProfileRegister(uuid as BluetoothLowEnergy.Uuid, result as BluetoothLowEnergy.Status) as Void {
        if (result == BluetoothLowEnergy.STATUS_SUCCESS) { scan(); } else { say("Bluetooth error " + result); }
    }

    private function scan() as Void {
        say("Looking for mj");
        BluetoothLowEnergy.setScanState(BluetoothLowEnergy.SCAN_STATE_SCANNING);
    }

    function onScanResults(results as BluetoothLowEnergy.Iterator) as Void {
        for (var r = results.next() as BluetoothLowEnergy.ScanResult?; r != null; r = results.next() as BluetoothLowEnergy.ScanResult?) {
            var ids = r.getServiceUuids();
            for (var id = ids.next(); id != null; id = ids.next()) {
                if (!id.equals(mService)) { continue; }
                BluetoothLowEnergy.setScanState(BluetoothLowEnergy.SCAN_STATE_OFF);
                say("Connecting");
                mDevice = BluetoothLowEnergy.pairDevice(r);
                mRetry.start(method(:startOver), RECONNECT_WITHIN_MS, false);
                return;
            }
        }
    }

    function onConnectedStateChanged(device as BluetoothLowEnergy.Device, state as BluetoothLowEnergy.ConnectionState) as Void {
        mInput = null;
        mWaiting = [] as Array<Array<Number>>;
        mSending = [] as Array<Array<Number>>;
        // After a dropped link the watch has reported "connected" with no device.
        var given = device as BluetoothLowEnergy.Device?;
        if (state != BluetoothLowEnergy.CONNECTION_STATE_CONNECTED || given == null) {
            say("Reconnecting");
            mRetry.start(method(:startOver), RECONNECT_WITHIN_MS, false);
            return;
        }
        mDevice = given;
        var service = given.getService(mService);
        var input = service == null ? null : service.getCharacteristic(mInputId);
        if (input == null) { return; }
        mRetry.stop();
        mInput = input;
        say("Connected");
        send(SCREEN, mScreen[0], mScreen[1]);
    }

    function startOver() as Void {
        forget();
        scan();
    }

    private function forget() as Void {
        var device = mDevice;
        mDevice = null;
        mInput = null;
        if (device == null) { return; }
        try { BluetoothLowEnergy.unpairDevice(device); }
        catch (e) { System.println("unpair: " + e.getErrorMessage()); }
    }

    private function say(s as String) as Void {
        status = s;
        WatchUi.requestUpdate();
    }
}
