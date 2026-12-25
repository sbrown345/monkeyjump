import Toybox.Ant;
import Toybox.Lang;
import Toybox.System;

const DEVICE_TYPE = 77;
const TRANSMISSION_TYPE = 1;
const FREQUENCY = 66;
const PERIOD_4_HZ = 8192;
const SEARCH_10_S = 4;
const HOST_SILENCE_MS = 2000;
const GUEST_SILENCE_MS = 13000;

const MSG_BOARD = 84;
const MSG_JOIN = 74;
const MSG_MOVE = 77;

// The host opens a master channel and broadcasts the board every period. The
// guest opens a slave channel that pairs with any host, and sends its join and
// moves back as acknowledged messages.
class GameChannel extends Ant.GenericChannel {
    var mView as TicTacToeView;
    var mHost as Boolean;
    var mOpenedMs as Number = 0;
    var mHeard as Number = 0;
    var mStopped as Boolean = false;

    function initialize(view as TicTacToeView, host as Boolean, deviceNumber as Number) {
        mView = view;
        mHost = host;
        var assign = new Ant.ChannelAssignment(host ? Ant.CHANNEL_TYPE_TX_NOT_RX : Ant.CHANNEL_TYPE_RX_NOT_TX, Ant.NETWORK_PUBLIC);
        GenericChannel.initialize(method(:onMessage), assign);
        GenericChannel.setDeviceConfig(new Ant.DeviceConfig({
            :deviceNumber => host ? deviceNumber : 0,
            :deviceType => DEVICE_TYPE,
            :transmissionType => TRANSMISSION_TYPE,
            :messagePeriod => PERIOD_4_HZ,
            :radioFrequency => FREQUENCY,
            :searchTimeoutLowPriority => SEARCH_10_S,
            :searchTimeoutHighPriority => 0
        }));
        openChannel();
    }

    function openChannel() as Void {
        mOpenedMs = System.getTimer();
        mView.log("open " + GenericChannel.open());
    }

    // In airplane mode a fenix 9 Pro (firmware 8.26) still returns true from
    // open(), then reports nothing: no sent broadcast and no search timeout.
    function isSilent() as Boolean {
        return mHeard == 0 && System.getTimer() - mOpenedMs > (mHost ? HOST_SILENCE_MS : GUEST_SILENCE_MS);
    }

    function stop() as Void {
        mStopped = true;
        GenericChannel.release();
    }

    function send(payload as Array<Number>, acknowledged as Boolean) as Void {
        var msg = new Ant.Message();
        msg.setPayload(payload);
        if (acknowledged) {
            GenericChannel.sendAcknowledge(msg);
        } else {
            GenericChannel.sendBroadcast(msg);
        }
    }

    function onMessage(msg as Ant.Message) as Void {
        if (mStopped) {
            return;
        }
        var p = msg.getPayload();
        mHeard++;
        if (mHeard <= 3) {
            mView.log("heard id " + msg.messageId + " " + p);
        }
        if (msg.messageId == Ant.MSG_ID_CHANNEL_RESPONSE_EVENT) {
            if (p[0] == Ant.MSG_ID_RF_EVENT) {
                mView.onRadioEvent(p[1]);
            }
            return;
        }
        if (msg.messageId == Ant.MSG_ID_BROADCAST_DATA || msg.messageId == Ant.MSG_ID_ACKNOWLEDGED_DATA) {
            mView.onPacket(p);
        }
    }
}
