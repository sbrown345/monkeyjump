"""Stands in for BlueZ in controller-link.test.ts: one adapter, and one watch that connects and sends a packet."""
import dbus
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

ADAPTER, WATCH = "/org/bluez/hci0", "/org/bluez/hci0/dev_00_00_00_00_00_01"
dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.SystemBus()


class Root(dbus.service.Object):
    @dbus.service.method("org.freedesktop.DBus.ObjectManager", out_signature="a{oa{sa{sv}}}")
    def GetManagedObjects(self):
        return {ADAPTER: {"org.bluez.Adapter1": {"Powered": True}, "org.bluez.LEAdvertisingManager1": {"ActiveInstances": 0}}}


class Adapter(dbus.service.Object):
    @dbus.service.method("org.bluez.GattManager1", in_signature="oa{sv}", sender_keyword="sender")
    def RegisterApplication(self, _path, _options, sender):
        self.app = sender

    @dbus.service.method("org.bluez.LEAdvertisingManager1", in_signature="oa{sv}")
    def RegisterAdvertisement(self, _path, _options):
        bus.get_object(self.app, "/mj/link/input").WriteValue(
            dbus.ByteArray(b"\0"), {"device": dbus.ObjectPath(WATCH)}, dbus_interface="org.bluez.GattCharacteristic1",
            reply_handler=lambda: None, error_handler=print)


class Watch(dbus.service.Object):
    @dbus.service.method("org.bluez.Device1")
    def Disconnect(self):
        print("disconnected", flush=True)


name = dbus.service.BusName("org.bluez", bus)
things = [Root(bus, "/"), Adapter(bus, ADAPTER), Watch(bus, WATCH)]
print("running", flush=True)
GLib.MainLoop().run()
