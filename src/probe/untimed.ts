import type { Cost } from "../sim/profile.ts";
import type { VM } from "../vm/vm.ts";
import { isFn } from "../vm/values.ts";
import { TIMED_CALLS } from "./calls.ts";

const PLAIN = "looks like it only reads or sets a field; charged as a plain call";
const PLAIN_CALLS: Record<string, string> = {
  ActionMenuItem: "getId getLabel",
  Array: "equals",
  BitmapReference: "get getHeight getWidth",
  BitmapResource: "getHeight getWidth",
  BitmapTexture: "setOffset",
  BoundingBox: "addBoundingBox addCircle addEllipse addRectangle expand includesPoint normalize reset valid",
  BufferedBitmap: "getHeight getPalette getWidth isCached",
  BufferedBitmapReference: "getHeight getWidth",
  CheckboxMenuItem: "getId getLabel getSubLabel isChecked setChecked setLabel setSubLabel",
  ClickEvent: "getCoordinates getType",
  Dc: "getHeight",
  Dictionary: "isEmpty",
  DragEvent: "getCoordinates getType",
  Duration: "add compare divide greaterThan lessThan subtract value",
  FlickEvent: "getDirection",
  FontReference: "get",
  Graphics: "getFontDescent",
  IconMenuItem: "getIcon getId getLabel getSubLabel setIcon setLabel setSubLabel",
  Id: "equals getType",
  KeyEvent: "getKey getType",
  LocalMoment: "add compare getDaylightSavingsTimeOffset getOffset getTimeZoneOffset greaterThan isDaylightSavingsTime lessThan subtract toMoment value",
  MenuItem: "getIcon getId getLabel getSubLabel setIcon setSubLabel",
  Method: "toString",
  Moment: "greaterThan lessThan",
  SelectableEvent: "getInstance getPreviousState",
  SensorHistoryIterator: "getNewestSampleTime getOldestSampleTime",
  SwipeEvent: "getDirection",
  Symbol: "equals hashCode toNumber",
  Text: "setBackgroundColor setColor setFont setJustification setText",
  Time: "getCurrentTime",
  Timer: "stop",
  ToggleMenuItem: "getId getLabel getSubLabel isEnabled setEnabled setLabel setSubLabel",
  WeakReference: "equals stillAlive",
};
const OVERRIDDEN = "the app writes this one: Toybox's own does nothing";
const OUTSIDE = "starts work on a radio, the phone or the watch's own screens, where a loop can't time it";
const RARE = "called once or on a press, never every frame";

export const UNTIMED: readonly (readonly [RegExp, string])[] = [
  [/Exception\.\w+$/, "the exception itself is op.throwCatch"],
  [/^(Test|Logger)\./, "for tests and debug builds"],
  [/\.on[A-Z]\w*$/, OVERRIDDEN],
  [/^(AppBase\.(get(InitialView|SettingsView|GlanceView|ServiceDelegate|GoalView))|DataField\.compute|PickerFactory\.get\w+|ViewLoop(Delegate|Factory)\.\w+)$/, OVERRIDDEN],
  [/^AffineTransform\./, "charged as AffineTransform.op and AffineTransform.new"],
  [/^(Number|Long|Float|Double|Char|Boolean)\./, "op.primMethod prices the call"],
  [/^(BluetoothLowEnergy|Characteristic|Descriptor|Device|Service|ScanResult|Uuid|GenericChannel|ChannelAssignment|DeviceConfig|CryptoConfig|BurstPayload|BurstPayloadIterator|Communications|MailboxIterator|Message|Notifications|Iterator|Capture|Output|AudioResource|StreamingAudioSource|DynamicAudioSourceBuilder|Session|Field|SensorLogger|ActivityRecording|Position|Sensor|Background)\./, OUTSIDE],
  [/^Complications?\./, "needs a permission only watch faces can ask for"],
  [/^WatchUi\.(pushView|popView|switchToView|showToast|showActionMenu|animate|cancelAllAnimations|configureTouchEvents|getTouchEventsConfiguration)$/, OUTSIDE],
  [/^System\.(exit|exitTo|error|isAppInstalled)$/, RARE],
  [/^System\.print$/, "charged with the line that ends it, as System.println"],
  [/\.init(Barrel)?Resources$/, "the first use of Rez, once"],
  [/^(AppBase\.\w*(Propert\w+)|WatchFaceConfig\.\w+|Storage\.clearValues|Cryptography\.\w+|KeyPair\.\w+|KeyAgreement\.\w+|Key\.\w+|Activity\.\w+WorkoutStep)$/, RARE],
  [/^(Menu|Menu2|CheckboxMenu|ActionMenu|CustomMenu|CustomMenuItem|Picker|ViewLoop|View|Selectable|Drawable|Bitmap|ProgressBar|Layer|SimpleDataField|DataField)\./, "builds or draws a screen: what it draws is charged, the call itself is charged as a plain call"],
  [/Iterator\.getMin$/, "timed as getMax, which reads the same history"],
  [/\.initialize$/, "op.object prices making the object"],
  [/^Activity\.getActivityInfo$/, "charged as Sensor.getInfo.noAccel"],
  [/^Application\.loadResource$/, "charged as WatchUi.loadResource"],
  [/^HashBasedMessageAuthenticationCode\.digest$/, RARE],
  [/^Dc\.drawOffsetBitmap$/, "charged as Dc.drawBitmap"],
  [/^(FirFilter|IirFilter|Filter)\.apply$/, "charged as Math.Filter.apply"],
];

const isTimed = (call: string, costs: Record<string, Cost>) => {
  const starts = (key: string) => key === call || key.startsWith(`${call}.`) || key === `Cryptography.${call}` || key.startsWith(`Cryptography.${call}.`);
  return Object.entries(costs).some(([key, c]) => c.source === "watch" && starts(key)) || TIMED_CALLS.some(({ key }) => starts(key));
};

const whyUntimed = (call: string) => {
  const [owner, name] = call.split(".") as [string, string];
  return PLAIN_CALLS[owner]?.split(" ").includes(name) ? PLAIN : UNTIMED.find(([calls]) => calls.test(call))?.[1] ?? null;
};

export function nativeCalls(vm: VM): string[] {
  const calls = new Set<string>();
  for (const holder of vm.native.values()) for (const f of holder.members.values()) if (isFn(f) && f.costKey) calls.add(f.costKey);
  return [...calls].sort();
}

export const untimedCalls = (vm: VM, costs: Record<string, Cost>) =>
  nativeCalls(vm).filter((call) => !isTimed(call, costs)).map((call) => ({ call, why: whyUntimed(call) }));
