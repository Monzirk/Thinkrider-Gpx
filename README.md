# GPX Ride

Indoor smart-trainer app: ride your own GPX routes with the trainer following the hills, or run ERG interval workouts, with training plans, a live map and elevation profile, and TCX export for Strava.

Works with any FTMS Bluetooth trainer (tested target: ThinkRider X2MAX) and a Bluetooth heart-rate strap.

## Get the Android app

1. Open **[Releases](../../releases/latest)** on your phone.
2. Download `GPX-Ride-1.0.N.apk` and open it. Allow your browser to install apps if Android asks.
3. On first connect, allow **Nearby devices** (and **Location** on older Android): Android needs these to scan for Bluetooth trainers.

Every push to `main` builds a new APK and publishes it as a release. Pull requests build one too; it's attached to the workflow run under **Actions → Artifacts**.

## Or use it in Chrome

`www/` is the whole app (`index.html`, `app.js`, `app.css`). Open `index.html` in Chrome on a laptop or Android phone (Web Bluetooth is needed), or host it on GitHub Pages.

## How the Android app is put together

| Path | What it is |
| --- | --- |
| `www/index.html`, `app.js`, `app.css` | The app itself: your original single-file version split into page, script and styles, code unchanged, plus one line that loads the bridge. |
| `src/native-bridge.js` | The Android app runs in a WebView, which has no Web Bluetooth, file sharing, downloads or screen wake lock. This file provides those four on top of Capacitor plugins (Bluetooth LE, Share, Filesystem, Keep Awake). It does nothing in a normal browser. |
| `capacitor.config.json` | App id `com.monzirk.gpxride`, name "GPX Ride". |
| `.github/workflows/build-apk.yml` | Tests the bridge, generates the Android project, builds and publishes the APK. |
| `test/` | Runs the real `index.html` in headless Chrome with a fake trainer to check connect, power/cadence, ERG/sim commands, saving and disconnects. |

In the app, **Download TCX** and **Share…** both open Android's share sheet, so you can send the ride to Strava, Google Drive, OneDrive or Files. The "Ride folder" setting is laptop-only.

### Build locally (optional)

Needs Node 24, JDK 21 and the Android SDK.

```sh
npm install
npm test
npm run build
npx cap add android
cd android && ./gradlew assembleDebug
```

### Keeping updates installable

Android only installs an update over the existing app if both are signed with the same key. The workflow keeps its key in the Actions cache, which GitHub clears after 7 days without a build. To make it permanent, add a repository secret `ANDROID_DEBUG_KEYSTORE_B64` containing a base64-encoded `debug.keystore`.
