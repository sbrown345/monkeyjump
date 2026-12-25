import Toybox.Ant;
import Toybox.Lang;

const DEVICE_TYPE = 77;
const TRANSMISSION_TYPE = 1;
const FREQUENCY = 66;
const PERIOD_4_HZ = 8192;

const MSG_BOARD = 84;
const MSG_JOIN = 74;
const MSG_MOVE = 77;

// The host opens a master channel and broadcasts the board every period. The
// guest opens a slave channel that pairs with any host, and sends its join and
// moves back as acknowledged messages.
class GameChannel extends Ant.GenericChannel {
    var mView as TicTacToeView;
    var mHost as Boolean;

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
            :radioFrequency => FREQUENCY
        }));
        openChannel();
    }

    function openChannel() as Void {
        mView.log("open " + GenericChannel.open());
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
        var p = msg.getPayload();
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
