import qrcode from "qrcode-generator";
import type { Simulator } from "../sim/sim.ts";
import type { VM } from "../vm/vm.ts";
import { isStr, MDict, type Value } from "../vm/values.ts";
import { argb, newPlainBuffered } from "./graphics.ts";

const ECC = ["L", "M", "Q", "H"] as const;
const QUIET_MODULES = 4;

export function installScanCode(vm: VM, sim: Simulator) {
  const opt = (o: Value, name: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(name))) : null);
  vm.defFns(vm.nativeModule("Toybox.ScanCode"), {
    createQrCodeImage: (_vm, _s, a) => {
      const [value = null, ecc = null, size = null, options = null] = a;
      const level = typeof ecc === "number" ? ECC[ecc] : undefined;
      if (!level) vm.throwException("Toybox.Lang.InvalidOptionsException", `ecc ${String(ecc)} isn't a QrCodeEcc`);
      if (typeof size !== "number" || size <= 0) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", "imageSize must be a positive Number");
      const parts = Array.isArray(value) ? value : [value];
      let data = "";
      for (const p of parts) {
        if (p instanceof Uint8Array) data += String.fromCharCode(...p);
        else if (isStr(p)) data += String.fromCharCode(...new TextEncoder().encode(vm.str(p)));
        else vm.throwException("Toybox.Lang.UnexpectedTypeException", "a QR code value is a String, a ByteArray, or an Array of them");
      }
      const minVersion = typeof opt(options, "minVersion") === "number" ? (opt(options, "minVersion") as number) : 1;
      const maxVersion = typeof opt(options, "maxVersion") === "number" ? (opt(options, "maxVersion") as number) : 40;
      let qr: ReturnType<typeof qrcode> | null = null;
      for (let v = minVersion; v <= maxVersion && !qr; v++) {
        try {
          const q = qrcode(v as Parameters<typeof qrcode>[0], level);
          q.addData(data, "Byte");
          q.make();
          qr = q;
        } catch {
          continue;
        }
      }
      if (!qr) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", `${data.length} bytes don't fit a version ${minVersion}..${maxVersion} QR code at level ${level}`);
      const mask = opt(options, "maskValue");
      if (typeof mask === "number" && mask >= 0) sim.warn("scancode", `createQrCodeImage: mj picks the mask itself, so :maskValue ${mask} is ignored (the code still scans)`);
      const n = qr.getModuleCount();
      const scale = Math.floor(size / (n + 2 * QUIET_MODULES));
      if (scale < 1) vm.throwException("Toybox.Lang.InvalidValueException", `a ${n}-module code with its quiet zone needs ${n + 2 * QUIET_MODULES} px, not ${size}`);
      const fg = argb(opt(options, "color") ?? 0x000000) ?? 0xff000000;
      const bg = argb(opt(options, "backgroundColor") ?? 0xffffff) ?? 0xffffffff;
      const { bitmap, canvas } = newPlainBuffered(vm, sim, size, size);
      canvas.px.fill(bg);
      const at = Math.floor((size - n * scale) / 2);
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (qr.isDark(r, c))
            for (let y = 0; y < scale; y++) canvas.px.fill(fg, (at + r * scale + y) * size + at + c * scale, (at + r * scale + y) * size + at + (c + 1) * scale);
      sim.warn("scancode", "createQrCodeImage: the module size and quiet zone are mj's guess, not measured against the watch; the code scans either way");
      sim.charge("ScanCode.createQrCodeImage", sim.cost("ScanCode.createQrCodeImage", { pixels: size * size }));
      return bitmap;
    },
  });
}
