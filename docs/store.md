# Put an app in Garmin's store: `mj export`

`mj export` builds the `.iq` file that Garmin's store takes, as a private beta or as the public app, and checks it. You upload it yourself in a browser.

```sh
mj export . --setup        # once per app: writes store.json
mj export . --env beta     # bin/beta/App.iq
mj export . --env prod     # bin/prod/App.iq
mj export --pictures store # checks the pictures for the store page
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

It **warns** about things that can be fine: a build that takes more than half of [the space a watch has for store apps](accuracy.md#app-size-and-the-store), a name with "debug" or "test" in it, a name that differs between watches, prints left in the release, addresses that look like test servers, some of a watch's hardware versions missing, and your home folder's path in the `debug.xml` files. Garmin's compiler writes those files into the package.

Garmin asks for the version number on its upload form, so the manifest needs none. Compiler warnings are in `mj build --release`.

It can't check the store's own rules. Read [Garmin's review guidelines](https://developer.garmin.com/connect-iq/app-review-guidelines/), and say in the description what differs between watches.

## Pictures for the store page

`mj export --pictures DIR` checks every picture in a folder, by the start of its name. Add `--env` to build the package in the same run: a bad picture stops it before the build.

| Name | Pixels | Size |
| --- | --- | --- |
| `screenshot*`, up to 5 | any | under 150 KB |
| `icon*` | 500×500 | under 300 KB |
| `hero*` | 1440×720 | under 2 MB |

It **stops** on a screenshot that is too big, more than 5 screenshots, an icon or hero with the wrong pixels, a file that isn't a JPG, GIF or PNG, a file that won't open, and a name it doesn't know. Garmin's upload form gave the screenshot limits on 2026-12-30, and the pixel sizes are in [Garmin's brand guidelines](https://developer.garmin.com/brand-guidelines/connect-iq/). The icon and hero file sizes come from [developers on Garmin's forum](https://forums.garmin.com/developer/connect-iq/f/connect-iq-web-store/427625/i-want-nice-things-reasonable-image-size-limitations), so those only **warn**.

A full-colour PNG of a fēnix 9 Pro screen can be over 300 KB. A JPG at quality 90 to 95 usually fits.

## Saved data on your own watch

Garmin's store signs apps again, so a store version and a build you copy over USB have different signatures. A watch dropped an app's saved data when the signing key changed (fēnix 9 Pro, 2026-12-06). Swapping between a store version and a copied one hasn't been measured, so don't copy a prod or beta build over the store's.
