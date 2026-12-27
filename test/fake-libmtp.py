"""Runs tools/mtp.py against a folder instead of a watch: fake-libmtp.py <mtp.py> <mtp.py's arguments>.

FAKE_WATCH is the folder. FAKE_SENDS says how each send in turn goes: ok, fail (part of the file stays),
truncate (reported as sent) or stop (SIGTERM arrives while it runs).
"""
import ctypes as C
import itertools
import os
import runpy
import signal
import sys

WATCH = os.environ["FAKE_WATCH"]
sends = os.environ.get("FAKE_SENDS", "").split()
ids = {0xFFFFFFFF: WATCH}
new_ids = itertools.count(1)
real_cdll = C.CDLL


def id_of(path):
    for known, p in ids.items():
        if p == path:
            return known
    item = next(new_ids)
    ids[item] = path
    return item


class Call:
    def __init__(self, run):
        self.run = run

    def __call__(self, *args):
        return self.run(self, *args)


class FakeLibmtp:
    def __init__(self):
        self.LIBMTP_Init = Call(lambda f: None)
        self.LIBMTP_Detect_Raw_Devices = Call(self.detect)
        self.LIBMTP_Open_Raw_Device_Uncached = Call(lambda f, raw: 1)
        self.LIBMTP_Get_Files_And_Folders = Call(self.files)
        self.LIBMTP_Get_File_To_File = Call(self.get)
        self.LIBMTP_Send_File_From_File = Call(self.send)
        self.LIBMTP_Delete_Object = Call(self.delete)
        self.LIBMTP_new_file_t = Call(lambda f: C.pointer(f.restype._type_()))
        self.LIBMTP_Release_Device = Call(lambda f, dev: None)
        self.LIBMTP_Clear_Errorstack = Call(lambda f, dev: None)

    def detect(self, f, raw, n):
        self.device = raw._obj._type_()
        self.device.device_entry.vendor_id = 0x091E
        raw._obj.contents = self.device
        n._obj.value = 1
        return 0

    def files(self, f, dev, storage, parent):
        first = f.restype()
        for name in os.listdir(ids[parent]):
            path = os.path.join(ids[parent], name)
            folder = os.path.isdir(path)
            first = C.pointer(f.restype._type_(id_of(path), parent, storage, name.encode(), 0 if folder else os.path.getsize(path), 0, 0 if folder else 44, first))
        return first

    def get(self, f, dev, item, to, _progress, _data):
        with open(ids[item], "rb") as src, open(to, "wb") as dst:
            dst.write(src.read())
        return 0

    def send(self, f, dev, local, file, _progress, _data):
        how = sends.pop(0) if sends else "ok"
        path = os.path.join(ids[file.contents.parent_id], file.contents.filename.decode())
        with open(local, "rb") as src, open(path, "wb") as dst:
            data = src.read()
            dst.write(data[:3] if how in ("fail", "truncate") else data)
        if how == "stop":
            os.kill(os.getpid(), signal.SIGTERM)
        file.contents.item_id = id_of(path)
        return -1 if how == "fail" else 0

    def delete(self, f, dev, item):
        os.remove(ids.pop(item))
        return 0


os.environ["MJ_LIBMTP"] = "fake"
C.CDLL = lambda name: FakeLibmtp() if name == "fake" else real_cdll(name)
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")
