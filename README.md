# Alpha1 Fortress 3D · V9.2

Open the private HTTPS preview on a phone for motion controls. The bundled dist/index.html is playable with the stick or keyboard offline. Some browsers restrict sensor access outside HTTPS.

## Campaign

Open **Missions** in the hangar to choose Easy, Normal, Hard or Expert. Difficulty affects starting lives, enemy speed, firing, openings and boss health. Tap outside the controls to launch a fresh run. Continue restores the furthest checkpoint for the selected difficulty. The saved data includes stage, phase, lives, score, gun level, missiles and bombs. The current aircraft and purchased upgrades are applied when launching. The fortress layout regenerates. Checkpoints are at fortress approach, space entry, boss entry and the next stage. Storage is local to this browser and origin. Clearing browser data clears progress.

The optional contract rotates through rescue, demolition, survival and time trial. Recover two green cross pods, destroy 12 ground objects, avoid losing a life in the fortress or reach space before the timer expires. Each completed objective earns 55 credits. Fly below the blue arches for the entire tunnel to find the cache of fuel, shield, bombs and 35 credits. A boss win earns 80 credits. Ground targets and fighters earn 4 and 7 credits. Engine, armor and weapons have three upgrade tiers priced at 60, 140 and 260 credits. Replays do not pay rewards.

Tap the gold weapon button or press Q to cycle. Number keys select directly.

| Key | Weapon | Use |
| --- | --- | --- |
| 1 | Gun | Twin or spread shots with unlimited ammunition |
| 2 | Laser | Fast piercing shot through ground targets |
| 3 | Missile | Guided strike. Collect M for more |
| 4 | Bomb | Drop ahead of a ground cluster. Crates replenish stock |

The five-boss rotation repeats at higher stages. Hex-Core fires a fan, Sun Lance leads its shots, Tidal Eye fires a vertical spread, Iron Hive launches escort fighters and Void Crown fires rotating rings. Dodge flank attacks and aim for the open center.

## Flight setup

Open Flight Setup in the hangar or pause menu. Hold your phone in its playing position, select Enable gyro and grant permission if asked. The first orientation sample centers steering. Recenter resets the neutral angle. Hybrid lets the stick take priority. Gyro gives tilt priority while fresh data is available. Stick works without sensors. For a gesture, flick quickly from neutral and return to center before the next flick. Boost and brake gestures last 0.7 seconds.

Gain changes how quickly tilt reaches maximum steering. Dead zone ignores small movements. Forward tilt climbs and back tilt dives. Invert applies only to gyro. Stick up always climbs. Tap SURGE or press F for five seconds of automatic spread fire without spending missiles or bombs. Recharge takes 30 seconds. Haptics use the browser vibration API when available. Tilt uses browser device orientation, which may combine several sensors. Settings stay in this browser when storage is enabled.

## Flight

| Touch | Keyboard | Effect |
| --- | --- | --- |
| Drag from stick center or tilt | A/D, arrows | Turn or climb and dive |
| Keyboard only | W/S | Speed |
| Fire or Auto fire | Space | Fire the selected weapon |
| Hold top rim or flick phone forward | Shift | Afterburner, limited by the charge bar |
| Hold bottom rim or flick phone backward | B | Air brake |
| Tap right rim, flick right or double tap play area | R | Barrel roll |
| Tap left rim or flick left | E | Lateral dodge |
| Camera | C | ISO, chase, cockpit |
| Pause | P or Esc | Settings, hangar, resume |

Roll and Evade share a cooldown. They avoid shots and silo missiles, but walls and laser beams still matter.

Radar shows fuel in green, ground targets in amber, enemies in red and the boss in pink. TRK is the closest eligible forward target. LOCK means missile ammo is available. Aim at the open core to defeat the boss.

## Missions

Cycle alternates night and day by stage. Choose a fixed lighting mode or change the aircraft finish in setup. Dynamic dust and rain vary by time and stage outside the orbital sector.

Replay plays the last flight from the beginning in the current tab. Replay from pause ends the active attempt. A new live flight replaces the recording. Only the first 108,000 simulation frames are retained. Reloading clears the replay. It is a simulation recording, not a video.

## Android and browser builds

Run npm ci and npm run build for the standalone alpha1-fortress-3d.html. For a clean Android checkout use Node 24, JDK 21 and Android SDK. Run npm run android:prepare then cd android && ./gradlew assembleDebug. The Android app follows device rotation preferences. Pushes to main trigger the GitHub Actions debug APK release. Keep your signing key consistent for in-place updates.

## QA snapshot

The tests directory contains the simulation checks. The test script runs inside the game closure in a temporary build. To repeat, in a disposable copy replace the standalone loop(); call just before the closing brace of __startGame with the contents of tests/regression.js. Rebuild, open in a fresh Chromium profile at 390 × 700 with touch simulation, and run await window.runQA() in the console. Do not ship the test build. The sensor and vibration checks use simulated inputs. The short software-rendered frame sample is not a device benchmark.
