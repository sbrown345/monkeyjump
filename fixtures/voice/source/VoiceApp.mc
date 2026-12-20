import Toybox.Application;
import Toybox.Audio;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class ReplyStream extends Audio.Output.StreamingAudioSource {
    var mBytes as ByteArray;
    var mAt as Number = 0;

    function initialize(bytes as ByteArray) {
        StreamingAudioSource.initialize({:bufferSize => 4000});
        mBytes = bytes;
    }

    function onReadyForData(free as Number) as Void {
        System.println("ready " + free);
        var n = mBytes.size() - mAt;
        if (n > free) { n = free; }
        if (n > 0) {
            mAt += append(mBytes.slice(mAt, mAt + n));
        }
        if (mAt >= mBytes.size()) { end(); }
    }
}

class VoiceApp extends Application.AppBase {
    var mTotal as Number = 0;
    var mReply as ByteArray?;
    var mPlays as Number = 0;
    var mStop as Timer.Timer?;

    function initialize() { AppBase.initialize(); }

    function getInitialView() { return [new WatchUi.View()]; }

    function onStart(state) {
        Audio.Output.registerStateChangeHandler(method(:onState));
        Communications.enableConnection({:type => Communications.CONNECTION_TYPE_LTE, :updateCallback => method(:onLte)});
    }

    function onLte(info as Dictionary) as Void {
        System.println("lte connected=" + info[:connected] + " code=" + info[:errorCode]);
        if (!info[:connected]) { return; }
        var fmt = {:containerFormat => Audio.CONTAINER_WAV, :codec => Audio.CODEC_LPCM, :frequency => Audio.FREQ_8_KHZ, :channels => Audio.CHANNEL_MONO};
        System.println("supported " + Audio.Capture.isFormatSupported(fmt));
        var got = Audio.Capture.initializeAudioCapture(self, {:format => fmt, :windowSize => 8000, :windowFilledBehavior => Audio.Capture.WINDOW_FILLED_CONTINUE});
        System.println("window " + got[:windowSize]);
        Audio.Capture.start();
        System.println("capturing " + (Audio.Capture.getState() == Audio.Capture.CAPTURE_CAPTURING));
        mStop = new Timer.Timer();
        mStop.start(method(:stopCapture), 1200, false);
    }

    function stopCapture() as Void { Audio.Capture.stop(); }

    function onData(bytes as ByteArray) as Void {
        mTotal += bytes.size();
        System.println("data " + bytes.size() + " peak " + peak(bytes) + " riff " + (bytes[0] == 0x52) + " pcm " + bytes.decodeNumber(Lang.NUMBER_FORMAT_UINT32, {:offset => 40, :endianness => Lang.ENDIAN_LITTLE}));
        Communications.makeWebRequest("https://voice.test/up", null,
            {:method => Communications.HTTP_REQUEST_METHOD_POST, :body => bytes, :headers => {"Content-Type" => "application/octet-stream"}, :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON},
            method(:onUp));
    }

    function peak(bytes as ByteArray) as Number {
        var p = 0;
        for (var i = 44; i + 1 < bytes.size(); i += 202) {
            var v = bytes.decodeNumber(Lang.NUMBER_FORMAT_SINT16, {:offset => i, :endianness => Lang.ENDIAN_LITTLE});
            if (v < 0) { v = -v; }
            if (v > p) { p = v; }
        }
        return p;
    }

    function onUp(code as Number, data) as Void { System.println("up " + code); }

    function onError(err) as Void { System.println("capture error " + err); }

    function onComplete() as Void {
        System.println("complete " + mTotal + " state " + Audio.Capture.getState());
        Communications.makeWebRequest("https://voice.test/reply.wav", null,
            {:method => Communications.HTTP_REQUEST_METHOD_GET, :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM},
            method(:onReply));
    }

    function onReply(code as Number, data) as Void {
        if (code != 200) { System.println("reply " + code); return; }
        System.println("reply " + code + " " + data.size());
        mReply = data;
        Audio.Output.play(new ReplyStream(data), null);
    }

    function onState(state as Audio.Output.PlaybackState) as Void {
        System.println("state " + state);
        if (state != Audio.Output.PLAYBACK_STOPPED) { return; }
        mPlays++;
        if (mPlays == 1) {
            var b = new Audio.Output.DynamicAudioSourceBuilder({});
            b.append(mReply);
            Audio.Output.play(b.complete(), null);
        } else {
            System.println("done");
        }
    }
}
