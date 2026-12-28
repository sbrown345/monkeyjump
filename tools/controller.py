#!/usr/bin/python3
"""The computer's end of MJ Link, used by src/device/controller.ts on Linux.

A Bluetooth LE accessory made with BlueZ, because a watch app can only connect out to one. It prints one
JSON object a line: {"packet": hex} for what the watch sends, or {"news": ...}. It stops when stdin closes, and lets go of the watch.

  controller.py <path of controller-fast>
"""
import json
import os
import signal
import subprocess
import sys

SERVICE = "6d6a0001-6c69-4e6b-8000-00805f9b34fb"
INPUT = "6d6a0002-6c69-4e6b-8000-00805f9b34fb"
PROPERTIES = "org.freedesktop.DBus.Properties"
# The watch settles at its slow rate about 0.6 s after connecting. Only a request after that one counts.
ASK_AFTER_MS = (2000, 5000)


def say(**what):
    print(json.dumps(what), flush=True)


def fail(why):
    say(news="failed", why=why)
    sys.exit(1)


try:
    import dbus
    import dbus.mainloop.glib
    import dbus.service
    from gi.repository import GLib
except ImportError as e:
    fail(f"{e}. Install Python's D-Bus and GObject packages (Arch: python-dbus python-gobject, Debian: python3-dbus python3-gi)")


class Thing(dbus.service.Object):
    def __init__(self, bus, path, interface, properties):
        self.path, self.interface, self.properties = path, interface, properties
        super().__init__(bus, path)

    @dbus.service.method(PROPERTIES, in_signature="s", out_signature="a{sv}")
    def GetAll(self, _interface):
        return self.properties


class Input(Thing):
    device = None
    write = None

    @dbus.service.method("org.bluez.GattCharacteristic1", in_signature="aya{sv}")
    def WriteValue(self, value, options):
        self.write(value, options)


class Advert(Thing):
    @dbus.service.method("org.bluez.LEAdvertisement1")
    def Release(self):
        pass


class App(dbus.service.Object):
    def __init__(self, bus, things):
        self.things = things
        super().__init__(bus, "/mj")

    @dbus.service.method("org.freedesktop.DBus.ObjectManager", out_signature="a{oa{sa{sv}}}")
    def GetManagedObjects(self):
        return {dbus.ObjectPath(t.path): {t.interface: t.properties} for t in self.things}


def main(fast):
    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
    bus = dbus.SystemBus()
    try:
        objects = dbus.Interface(bus.get_object("org.bluez", "/"), "org.freedesktop.DBus.ObjectManager").GetManagedObjects()
    except dbus.DBusException as e:
        fail(f"Bluetooth isn't running ({e.get_dbus_message()}). Try: systemctl start bluetooth")
    adapters = sorted(p for p, i in objects.items() if "org.bluez.LEAdvertisingManager1" in i)
    if not adapters:
        fail("This computer has no Bluetooth adapter that a watch can connect to")
    path = next((p for p in adapters if objects[p]["org.bluez.Adapter1"]["Powered"]), None)
    if not path:
        fail("Bluetooth is off. Turn it on: rfkill unblock bluetooth && bluetoothctl power on")

    strings = lambda *s: dbus.Array(s, signature="s")
    service = Thing(bus, "/mj/link", "org.bluez.GattService1", {"UUID": SERVICE, "Primary": True})
    entry = Input(bus, "/mj/link/input", "org.bluez.GattCharacteristic1", {"UUID": INPUT, "Service": dbus.ObjectPath("/mj/link"), "Flags": strings("write", "write-without-response")})
    app = App(bus, [service, entry])
    advert = Advert(bus, "/mj/advert", "org.bluez.LEAdvertisement1", {
        "Type": "peripheral", "ServiceUUIDs": strings(SERVICE), "LocalName": "mj", "MinInterval": dbus.UInt32(40), "MaxInterval": dbus.UInt32(60)})
    loop = GLib.MainLoop()
    failed = []

    def stop(what):
        def on_error(e):
            failed.append(f"Bluetooth refused to {what}: {e.get_dbus_message()}")
            loop.quit()
        return on_error

    adapter = bus.get_object("org.bluez", path)

    def advertise(news):
        dbus.Interface(adapter, "org.bluez.LEAdvertisingManager1").RegisterAdvertisement(
            advert.path, {}, reply_handler=lambda: news and say(news=news), error_handler=stop("announce mj"))

    def ask_for_speed(device, last):
        if entry.device != device:
            return
        address = device.rsplit("dev_", 1)[1].replace("_", ":")
        if not os.path.exists(fast):
            why = "the fast link isn't set up"
        else:
            asked = subprocess.run([fast, path.rsplit("hci", 1)[1], address], capture_output=True, text=True)
            why = asked.stderr.strip()
        if why and last:
            say(news="slow", why=why)

    def connected(device):
        entry.device = device
        say(news="connected")
        for i, ms in enumerate(ASK_AFTER_MS):
            GLib.timeout_add(ms, lambda last=i == len(ASK_AFTER_MS) - 1: ask_for_speed(device, last) and False)

    def lost():
        entry.device = None
        say(news="lost")
        # BlueZ has kept saying it was announcing mj when the watch could no longer find it. Starting again works.
        dbus.Interface(adapter, "org.bluez.LEAdvertisingManager1").UnregisterAdvertisement(advert.path, reply_handler=lambda: advertise(None), error_handler=lambda e: advertise(None))

    def changed(interface, properties, _gone, path=None):
        if interface == "org.bluez.Device1" and properties.get("Connected") == False and path == entry.device:
            lost()

    bus.add_signal_receiver(changed, "PropertiesChanged", PROPERTIES, "org.bluez", path_keyword="path")

    def write(value, options):
        device = options.get("device")
        if entry.device is None:
            connected(device)
        if device == entry.device:
            say(packet=bytes(value).hex())

    entry.write = write
    dbus.Interface(adapter, "org.bluez.GattManager1").RegisterApplication("/mj", {}, reply_handler=lambda: advertise("ready"), error_handler=stop("offer mj's service"))
    GLib.io_add_watch(sys.stdin, GLib.IO_HUP | GLib.IO_IN, lambda *_: loop.quit())
    for stop_signal in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(stop_signal, lambda *_: loop.quit())
    loop.run()
    # BlueZ keeps the watch connected after this program ends. MJ Link would then go on sending to it, and never find the next mj serve.
    if entry.device:
        try:
            bus.get_object("org.bluez", entry.device).Disconnect(dbus_interface="org.bluez.Device1", timeout=3)
        except dbus.DBusException:
            pass
    if failed:
        fail(failed[0])


if __name__ == "__main__":
    main(sys.argv[1])
