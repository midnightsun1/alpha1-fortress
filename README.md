# Alpha1 Fortress 3D

Personal isometric 3D shooter built with **Three.js**: start in open sky, climb onto the elevated fortress, fly through wall gaps or over the walls, cross space, and destroy the **HEX-CORE** boss. Three planes (Viper Mk2, Talon, Bastion), pickups (P / M / S), pause menu, and a fully synthesized soundtrack.

## Get the APK (phone)
1. Open this repo → **Releases** → newest `build-N`.
2. Download `Alpha1-Fortress-3D-build-N.apk`.
3. Open it on your Android phone and allow *Install unknown apps* for your browser / GitHub app.

Every push to `main` builds a new APK automatically (**Actions → Build Android APK**). You can also run it by hand: **Actions → Build Android APK → Run workflow**.

## Project layout
| Path | What it is |
|---|---|
| `src/main.js` | The whole game (Three.js) |
| `src/index.html` | HUD, joystick, hangar, menus |
| `build.mjs` | Bundles everything into one offline HTML (`www/index.html`) |
| `capacitor.config.json` | Android app id/name (`com.alpha1.fortress3d`) |
| `scripts/patch-android.mjs` | Landscape lock, fullscreen, launcher icon |
| `.github/workflows/android.yml` | Cloud APK build + GitHub Release |

## Build locally (optional)
Needs Node 24, JDK 21 and the Android SDK.
```bash
npm ci
npm run android:prepare
cd android && ./gradlew assembleDebug
```
Browser-only build: `npm run build` → open `alpha1-fortress-3d.html`.
