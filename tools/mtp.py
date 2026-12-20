#!/usr/bin/python3
"""libmtp front end for Garmin watches, used by `mj device`.

Paths are resolved by name on every connection (folder ids shift between
connections). Output is one JSON object on stdout.

  mtp.py probe
  mtp.py ls <path>                    e.g. GARMIN/Apps/LOGS
  mtp.py get <path> <local>
  mtp.py put <local> <dirpath> [name] replaces an existing file, then reads it back to verify
  mtp.py del <path>                   one file; never a folder
  mtp.py touch <dirpath> <name>       create an empty file (e.g. a LOGS/<APP>.TXT to catch println); keeps an existing one
"""
import ctypes as C
import ctypes.util
import glob
import hashlib
import json
import os
import sys
import tempfile

GARMIN_VENDOR_ID = 0x091E


def find_libmtp():
    if os.environ.get("MJ_LIBMTP"):
        return os.environ["MJ_LIBMTP"]
    nix = sorted(glob.glob("/nix/store/*-libmtp-*/lib/libmtp.9.dylib") + glob.glob("/nix/store/*-libmtp-*/lib/libmtp.so.9"))
    if nix:
        return nix[-1]
    brew = [p for p in ("/opt/homebrew/lib/libmtp.9.dylib", "/usr/local/lib/libmtp.9.dylib") if os.path.exists(p)]
    if brew:
        return brew[0]
    found = ctypes.util.find_library("mtp")
    if found or not sys.platform.startswith("linux"):
        return found
    linux = sorted(glob.glob("/usr/lib*/libmtp.so.9") + glob.glob("/usr/lib/*-linux-gnu/libmtp.so.9"))
    return linux[-1] if linux else None


LIB = find_libmtp()
if not LIB:
    hint = "install libmtp (pacman -S libmtp, apt install libmtp9)" if sys.platform.startswith("linux") else "brew install libmtp, or run  nix build nixpkgs#libmtp --no-link"
    print(json.dumps({"ok": False, "error": "libmtp missing: " + hint, "libmtpMissing": True}))
    sys.exit(4)
STORAGE = 0x00020001
ROOT = 0xFFFFFFFF


class File(C.Structure):
    pass


File._fields_ = [
    ("item_id", C.c_uint32),
    ("parent_id", C.c_uint32),
    ("storage_id", C.c_uint32),
    ("filename", C.c_char_p),
    ("filesize", C.c_uint64),
    ("modificationdate", C.c_long),
    ("filetype", C.c_int),
    ("next", C.POINTER(File)),
]


class DeviceEntry(C.Structure):
    _fields_ = [
        ("vendor", C.c_char_p),
        ("vendor_id", C.c_uint16),
        ("product", C.c_char_p),
        ("product_id", C.c_uint16),
        ("device_flags", C.c_uint32),
    ]


class RawDevice(C.Structure):
    _fields_ = [("device_entry", DeviceEntry), ("bus_location", C.c_uint32), ("devnum", C.c_uint8)]


m = C.CDLL(LIB)
m.LIBMTP_Detect_Raw_Devices.argtypes = [C.POINTER(C.POINTER(RawDevice)), C.POINTER(C.c_int)]
m.LIBMTP_Open_Raw_Device_Uncached.restype = C.c_void_p
m.LIBMTP_Open_Raw_Device_Uncached.argtypes = [C.POINTER(RawDevice)]
m.LIBMTP_Get_Files_And_Folders.restype = C.POINTER(File)
m.LIBMTP_Get_Files_And_Folders.argtypes = [C.c_void_p, C.c_uint32, C.c_uint32]
m.LIBMTP_Get_File_To_File.argtypes = [C.c_void_p, C.c_uint32, C.c_char_p, C.c_void_p, C.c_void_p]
m.LIBMTP_Send_File_From_File.argtypes = [C.c_void_p, C.c_char_p, C.POINTER(File), C.c_void_p, C.c_void_p]
m.LIBMTP_Delete_Object.argtypes = [C.c_void_p, C.c_uint32]
m.LIBMTP_new_file_t.restype = C.POINTER(File)
m.LIBMTP_Release_Device.argtypes = [C.c_void_p]
m.LIBMTP_Clear_Errorstack.argtypes = [C.c_void_p]
libc = C.CDLL(None)
libc.strdup.restype = C.c_void_p
libc.strdup.argtypes = [C.c_char_p]


def ls(dev, parent):
    out = []
    f = m.LIBMTP_Get_Files_And_Folders(dev, STORAGE, parent)
    while f:
        c = f.contents
        out.append({"id": c.item_id, "name": c.filename.decode(errors="replace"), "size": c.filesize, "folder": c.filetype == 0})
        f = c.next
    return out


def resolve(dev, path):
    cur = ROOT
    entry = None
    for part in [p for p in path.split("/") if p]:
        hit = [e for e in ls(dev, cur) if e["name"].lower() == part.lower()]
        if not hit:
            return None, None
        entry = hit[0]
        cur = entry["id"]
    return cur, entry


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def temp_path(made):
    fd, path = tempfile.mkstemp(prefix="mj-mtp-")
    os.close(fd)
    made.append(path)
    return path


def send(dev, local, did, name):
    f = m.LIBMTP_new_file_t()
    f.contents.filename = C.cast(libc.strdup(name.encode()), C.c_char_p)
    f.contents.filesize = os.path.getsize(local)
    f.contents.parent_id = did
    f.contents.storage_id = STORAGE
    f.contents.filetype = 44
    rc = m.LIBMTP_Send_File_From_File(dev, local.encode(), f, None, None)
    if rc != 0:
        m.LIBMTP_Clear_Errorstack(dev)
        return None
    return f.contents.item_id


def open_watch():
    raw = C.POINTER(RawDevice)()
    n = C.c_int(0)
    m.LIBMTP_Detect_Raw_Devices(C.byref(raw), C.byref(n))
    found = [raw[i] for i in range(n.value)]
    garmin = [d for d in found if d.device_entry.vendor_id == GARMIN_VENDOR_ID]
    if not garmin:
        others = [(d.device_entry.vendor or b"?").decode(errors="replace") for d in found]
        return None, "no Garmin MTP device" + (f" (other MTP devices: {', '.join(others)})" if others else "")
    if len(garmin) > 1:
        return None, f"{len(garmin)} Garmin MTP devices connected: unplug all but the one to use"
    dev = m.LIBMTP_Open_Raw_Device_Uncached(C.byref(garmin[0]))
    return (dev, None) if dev else (None, "Garmin MTP device found but busy: another program (GVFS, KDE) holds it")


def main(made):
    a = sys.argv[1:]
    m.LIBMTP_Init()
    dev, err = open_watch()
    if not dev:
        return {"ok": False, "error": err}
    try:
        cmd = a[0]
        if cmd == "probe":
            return {"ok": True, "root": [e["name"] for e in ls(dev, ROOT)]}
        if cmd == "ls":
            fid, _ = resolve(dev, a[1] if len(a) > 1 else "")
            if fid is None:
                return {"ok": False, "error": "missing " + a[1]}
            return {"ok": True, "entries": ls(dev, fid)}
        if cmd == "get":
            fid, e = resolve(dev, a[1])
            if fid is None:
                return {"ok": False, "error": "missing " + a[1]}
            rc = m.LIBMTP_Get_File_To_File(dev, fid, a[2].encode(), None, None)
            return {"ok": rc == 0, "size": e["size"], "path": a[2]}
        if cmd in ("put", "touch"):
            if cmd == "touch":
                local = temp_path(made)
                dirpath, name = a[1], a[2]
            else:
                local, dirpath = a[1], a[2]
                name = a[3] if len(a) > 3 else os.path.basename(local).upper() if dirpath.lower().endswith("apps") else os.path.basename(local)
            did, dentry = resolve(dev, dirpath)
            if did is None or (dentry is not None and not dentry["folder"]):
                return {"ok": False, "error": "missing folder " + dirpath}
            old = [e for e in ls(dev, did) if e["name"].lower() == name.lower()]
            if any(e["folder"] for e in old):
                return {"ok": False, "error": f"{dirpath}/{name} is a folder"}
            if cmd == "touch" and old:
                return {"ok": True, "id": old[0]["id"], "name": old[0]["name"], "folder": dirpath, "existed": True}
            # The watch can't rename or overwrite in place, so the old copy is
            # deleted first; keep it locally to put back if the send fails.
            backups = []
            for e in old:
                b = temp_path(made)
                if m.LIBMTP_Get_File_To_File(dev, e["id"], b.encode(), None, None) != 0:
                    m.LIBMTP_Clear_Errorstack(dev)
                    return {"ok": False, "error": f"could not back up the existing {dirpath}/{e['name']}, left it in place"}
                backups.append((e, b))
            for e, _ in backups:
                m.LIBMTP_Delete_Object(dev, e["id"])
            item = send(dev, local, did, name)
            if item is None:
                restored = [send(dev, b, did, e["name"]) is not None for e, b in backups]
                return {"ok": False, "error": "send failed" + (", old copy put back" if backups and all(restored) else ", OLD COPY LOST" if backups else "")}
            out = {"ok": True, "id": item, "name": name, "folder": dirpath}
            if cmd == "put":
                back = temp_path(made)
                rc = m.LIBMTP_Get_File_To_File(dev, item, back.encode(), None, None)
                out["verified"] = rc == 0 and sha(back) == sha(local)
                out["ok"] = out["verified"]
            return out
        if cmd == "del":
            path = a[1] if len(a) > 1 else ""
            fid, e = resolve(dev, path)
            if fid is None:
                return {"ok": False, "error": "missing " + path}
            if e is None or e["folder"]:
                return {"ok": False, "error": f"{path or '/'} is a folder: del removes one file"}
            return {"ok": m.LIBMTP_Delete_Object(dev, fid) == 0}
        return {"ok": False, "error": "unknown command " + cmd}
    finally:
        m.LIBMTP_Release_Device(dev)


made = []
try:
    print(json.dumps(main(made)))
finally:
    for p in made:
        try:
            os.remove(p)
        except OSError:
            pass
