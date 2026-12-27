# Put an app in Garmin's store: `mj export`

`mj export` builds the `.iq` file that Garmin's store takes, as a private beta or as the public app, and checks it. You upload it yourself in a browser.

```sh
mj export . --setup        # once per app: writes store.json
mj export . --env beta     # bin/beta/App.iq
mj export . --env prod     # bin/prod/App.iq
```

It needs `bsdtar` or 7-Zip to open the finished package. macOS has it built in. On Debian or Ubuntu install `libarchive-tools`, on Arch `libarchive`.

## Before the first upload

**Back up your signing key.** Garmin takes updates to an app only from the key that signed its first upload. Lose it and you can't update the app. mj signs with `CIQ_KEY`, else `~/.monkeyjump/developer_key.der`. `mj export` stops if there is no key, where `mj build` makes a new one.

**Commit `store.json`.** It holds no secret:

| Field | What it is |
| --- | --- |
| `prod.id` | the app ID in your release manifest |
| `beta.id`, `beta.name` | a new ID and name for the beta. `--setup --name "My Beta"` picks the name |
| `publicKeySha256` | which key signs the app, so another computer can't use a different one |

`--setup` never changes a `store.json` that exists. To use another key or name before the first upload, edit or delete the file. After it, leave the IDs and key alone.

## Beta and prod

Garmin lists a beta as [a separate app](https://developer.garmin.com/connect-iq/core-topics/beta-apps/) that only your account sees, and it needs its own app ID. A beta can't become the public app, so don't expect its saved data to move over.

Both are release builds from the same `release.jungle` and `manifest.xml` (or `monkey.jungle` if there is no `release.jungle`). For a beta, mj swaps the ID and name in temporary copies, so there is no second manifest to keep in step.

## What it checks

It **stops** when the key or app ID isn't the one in `store.json`, when a listed watch isn't installed or has no build in the package, or when a build in the finished package has the wrong ID, beta name or key, or is a debug build.

It **warns** about things that can be fine: a name with "debug" or "test" in it, a name that differs between watches, prints left in the release, addresses that look like test servers, some of a watch's hardware versions missing, and your home folder's path in the `debug.xml` files. Garmin's compiler writes those files into the package.

Garmin asks for the version number on its upload form, so the manifest needs none. Compiler warnings are in `mj build --release`.

It can't check the store's own rules. Read [Garmin's review guidelines](https://developer.garmin.com/connect-iq/app-review-guidelines/), and say in the description what differs between watches.

## Saved data on your own watch

Garmin's store signs apps again, so a store version and a build you copy over USB have different signatures. A watch dropped an app's saved data when the signing key changed (fēnix 9 Pro, 2026-12-06). Swapping between a store version and a copied one hasn't been measured, so don't copy a prod or beta build over the store's.
