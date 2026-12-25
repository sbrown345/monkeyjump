# Steps

> **Tech demo.** **Purpose:** Prove that glances work. **Goal:** Show today's steps in the watch's glance list, and open the full app from there.

Today's steps against your goal, as an app and as a **glance**: the line an app gets in the watch's glance list. Use it as a starting point for an app with a glance.

![The glance and the app, both at 6,420 steps](../../assets/demos/steps.webp)

## What to read

- **[`source/StepsGlance.mc`](source/StepsGlance.mc) is the glance.** `getGlanceView` in [`source/StepsApp.mc`](source/StepsApp.mc) returns it. It draws in a small box instead of the whole screen, so every size comes from the `Dc`.
- **`(:glance)` marks what the glance may use.** The watch runs the glance as a program of its own with little memory, and loads only the code marked for it. `StepsApp`, `Today`, `grouped` and the colours are marked, and `StepsView` isn't. This glance uses 9 KB of the 64 KB it may have in mj.
- **`Today` allows for missing values.** `ActivityMonitor` may return null for the steps or the goal.
- **[`source/StepsView.mc`](source/StepsView.mc) is the app** that opens from the glance: a ring for today and a bar for each of the last seven days.

## Run it

```sh
mj run demos/steps --build --state 'steps=6420' "wait 1s; shot out/app.png; glance out/glance.png"
mj web demos/steps out/steps.html --state 'steps=6420'
```

On the page, **Glance** shows the glance, and **Simulate** changes the steps while you watch.

To see where the numbers come from, run `mj web demos/steps out/steps.html --build --debug`, open the page and press **DevTools**. The **Path** tab shows what the app asks the watch for and when, which of the two programs is running, and the steps of each past day. It can't show today's count, because the app reads it again for each frame and doesn't keep it.
