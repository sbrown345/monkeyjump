export interface Bench {
  id: string;
  title: string;
  source: string; // the bench's .mc file, from the repo root; copied into the probe
  extraSources?: string[];
  bitmaps?: Record<string, string>;
  view: string; // View class: new View(), then view.mOnDone = Method
  delegate: string; // BehaviorDelegate class: new Delegate(view)
  key: string; // the field that names a row ("w" in "#B w=4 ...")
  metrics: string[];
  approxWatchSeconds: number;
  /** "text": metrics are strings that must match exactly (traces), and
   *  Garmin's simulator runs the bench's own app as a third opinion. */
  compare?: "number" | "text" | "digest";
  /** the bench's standalone project, for Garmin's simulator */
  project?: string;
  /** a step script for the simulator, run when the bench begins (input benches) */
  input?: string;
  runsBeforeProbe?: boolean;
  measuredIn?: string;
}

const ALL_BENCHES: Bench[] = [
  {
    id: "lanterncamera",
    title: "Lantern arch recenter: live vs baked scenery",
    source: "demos/lantern-camera/source/Lantern.mc",
    extraSources: ["demos/lantern-camera/source/LanternFaces.mc"],
    bitmaps: {
      ViewLeft: "demos/lantern-camera/resources/drawables/view0.png",
      LanternGlow: "demos/lantern-camera/resources/drawables/lantern-glow.png",
      LanternKeeper: "demos/lantern-camera/resources/drawables/keeper.png",
      ViewMiddle: "demos/lantern-camera/resources/drawables/view1.png",
      ViewRight: "demos/lantern-camera/resources/drawables/view2.png",
    },
    view: "LanternView",
    delegate: "LanternInput",
    key: "sample",
    metrics: ["ms"],
    approxWatchSeconds: 5,
  },
  {
    // The Lantern bench again, logging each render slice's start and work
    // ("#S slice" lines): the live render runs ~0.72x the watch's time in
    // the simulator. Uses the lanterncamera bench's classes.
    id: "lanterntrace",
    title: "Lantern slice trace",
    source: "lab/lantern-trace/LanternTrace.mc",
    view: "LanternTraceView",
    delegate: "LanternInput",
    key: "sample",
    metrics: ["ms"],
    approxWatchSeconds: 5,
  },
  {
    id: "raycrawl",
    title: "RayCrawl raycaster: frame time per column width",
    source: "demos/raycrawl/source/RayCrawl.mc",
    view: "RayView",
    delegate: "RayDelegate",
    key: "w",
    metrics: ["frame", "work"],
    approxWatchSeconds: 90,
  },
  {
    // A spinning flat-shaded torus at three mesh sizes: vertex maths,
    // culling, bucket sort and one fillPolygon per face (a small 3D game).
    id: "mesh3d",
    title: "MJ Mesh: 3D mesh frame time per face count",
    source: "lab/mesh3d/source/Mesh.mc",
    view: "MeshView",
    delegate: "MeshDelegate",
    key: "faces",
    metrics: ["frame", "work"],
    approxWatchSeconds: 30,
  },
  {
    id: "lifecycle",
    title: "MJ Life: view lifecycle traces",
    source: "lab/lifecycle/source/Life.mc",
    view: "LifeView",
    delegate: "LifeDelegate",
    key: "s",
    metrics: ["t"],
    approxWatchSeconds: 10,
    compare: "text",
    project: "lab/lifecycle",
  },
  {
    id: "fuzz",
    title: "Fuzz: operators, methods and formats on edge values",
    source: "lab/fuzzwatch/source/FuzzWatch.mc",
    view: "FuzzWatchView",
    delegate: "FuzzWatchDelegate",
    key: "c",
    metrics: ["d"],
    approxWatchSeconds: 20,
    compare: "digest",
  },
  {
    // Needs someone at the watch: answers are 1 UP, 2 DOWN, 3 START, 0 none.
    id: "persist",
    runsBeforeProbe: true,
    measuredIn: "75bafac48c",
    title: "MJ Persist: does the screen keep what the last onUpdate drew?",
    source: "lab/persist/source/Persist.mc",
    view: "PersistView",
    delegate: "PersistDelegate",
    key: "s",
    metrics: ["a", "n"],
    approxWatchSeconds: 60,
    project: "lab/persist",
  },
  {
    // Buttons and gestures, prompted on screen (the only bench that needs
    // someone at the watch; each prompt skips itself after 20 s).
    id: "input",
    runsBeforeProbe: true,
    measuredIn: "9909855170",
    title: "MJ Input: input callbacks per button and gesture",
    source: "lab/inputbench/source/Input.mc",
    view: "InputView",
    delegate: "InputDelegate",
    key: "s",
    metrics: ["t", "ms", "lat"],
    approxWatchSeconds: 60,
    compare: "text",
    input:
      "until /prompt.start/ 30s; press enter; until /prompt.up/ 30s; press up; until /prompt.down/ 30s; press down; until /prompt.back/ 30s; press back; " +
      "until /prompt.holdUp/ 30s; hold up 2s; until /prompt.triple/ 30s; press down; wait 200ms; press down; wait 200ms; press down; " +
      "until /prompt.tap/ 30s; tap 233 233; until /prompt.swipeUp/ 30s; swipe up; until /prompt.swipeDown/ 30s; swipe down; until /prompt.swipeLeft/ 30s; swipe left; until /prompt.swipeRight/ 30s; swipe right",
  },
];

export const BENCHES = ALL_BENCHES.filter((b) => !b.measuredIn);
