import type { Simulator } from "../sim/sim.ts";
import type { Canvas } from "../gfx/canvas.ts";
import { isArgb2222 } from "../sim/profile.ts";
import { blit, Raster } from "../gfx/raster.ts";
import { toNum, type VM } from "../vm/vm.ts";
import { MDict, MObj, type Value } from "../vm/values.ts";
import { DcState, newPlainBuffered } from "./graphics.ts";

interface LayerNat { x: number; y: number; visible: boolean; id: Value; canvas: Canvas; poolBytes: number; dc: MObj }

const layersOf = (view: MObj): MObj[] => ((view.nat ??= {}).layers ??= []) as MObj[];

export function compositeLayers(sim: Simulator, view: MObj) {
  const layers = view.nat?.layers as MObj[] | undefined;
  if (!layers?.length || sim.skipsScreenDraws) return;
  const r = new Raster(sim.screen);
  r.quant = sim.profile.channelBits;
  r.argb2222 = isArgb2222(sim.profile);
  for (const l of layers) {
    const n = l.nat as LayerNat;
    if (n.visible) blit(r, n.canvas, n.x, n.y);
  }
}

export function installLayer(vm: VM, sim: Simulator) {
  const Layer = vm.nativeClass("Toybox.WatchUi.Layer");
  const nat = (self: Value) => (self as MObj).nat as LayerNat;
  vm.defFns(Layer, {
    initialize: (vm, self, a) => {
      const o = a[0] ?? null;
      const opt = (k: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
      const w = opt("width"), h = opt("height");
      const { bitmap, canvas } = newPlainBuffered(vm, sim, w === null ? sim.profile.width : toNum(w), h === null ? sim.profile.height : toNum(h));
      (self as MObj).nat = {
        x: Math.trunc(toNum(opt("locX") ?? 0)),
        y: Math.trunc(toNum(opt("locY") ?? 0)),
        visible: opt("visibility") !== false,
        id: opt("identifier"),
        canvas,
        poolBytes: (bitmap.nat as { poolBytes: number }).poolBytes,
        dc: new DcState(sim, canvas, false).obj(),
      } satisfies LayerNat;
      return null;
    },
    getDc: (_vm, self) => nat(self).dc,
    getId: (_vm, self) => nat(self).id,
    getX: (_vm, self) => nat(self).x,
    getY: (_vm, self) => nat(self).y,
    setX: (_vm, self, a) => ((nat(self).x = Math.trunc(toNum(a[0] ?? 0))), null),
    setY: (_vm, self, a) => ((nat(self).y = Math.trunc(toNum(a[0] ?? 0))), null),
    setLocation: (_vm, self, a) => {
      nat(self).x = Math.trunc(toNum(a[0] ?? 0));
      nat(self).y = Math.trunc(toNum(a[1] ?? 0));
      return null;
    },
    isVisible: (_vm, self) => nat(self).visible,
    setVisible: (_vm, self, a) => ((nat(self).visible = a[0] === true), null),
  });

  vm.defFns(vm.nativeClass("Toybox.WatchUi.View"), {
    addLayer: (_vm, self, a) => (layersOf(self as MObj).push(a[0] as MObj), null),
    insertLayer: (_vm, self, a) => {
      const layers = layersOf(self as MObj);
      layers.splice(Math.max(0, Math.min(layers.length, toNum(a[1] ?? 0))), 0, a[0] as MObj);
      return null;
    },
    removeLayer: (_vm, self, a) => {
      const layers = layersOf(self as MObj);
      const i = layers.indexOf(a[0] as MObj);
      if (i >= 0) layers.splice(i, 1);
      return i >= 0;
    },
    getLayerIndex: (_vm, self, a) => layersOf(self as MObj).indexOf(a[0] as MObj),
    getLayers: (_vm, self) => {
      const layers = layersOf(self as MObj);
      return layers.length ? [...layers] : null;
    },
    clearLayers: (_vm, self) => ((layersOf(self as MObj).length = 0), null),
  });
}
