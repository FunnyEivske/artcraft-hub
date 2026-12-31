# OpenArt Android Ecosystem (Human-Gated Native APKs)

This document describes how **OpenArt Hub V2.0 Android** discovers, verifies, installs, and updates native Android ports of **all 16 ArtCraft apps** alongside official Android builds (such as `Krita Android`), with first-class support for the **Lenovo Idea Tab Pro Gen 2** and **Lenovo Tab Pen Plus**.

> **Roadmap note:** Local Wi-Fi sync between PC and tablet (no cloud, no account) is planned for **V2.5**.

---

## 1. Repository Architecture: `openart-android-apps`

All native Android apps live in one shared repository (`openart-android-apps`) with a single shared stylus/tablet shell and a single Android release keystore:

```text
openart-android-apps/
├── apps-manifest.json            # Single source of truth: pinned 40-char SHAs + versions
├── android-catalog.json          # Published schema v2 manifest read by OpenArt Hub Android
├── crates/
│   └── artcraft-android-shell/   # Shared Rust + Kotlin/JNI layer (stylus, gestures, SAF, 144 Hz)
├── apps/
│   ├── vectorcraft-android/      # com.openart.vectorcraft
│   ├── photocraft-android/       # com.openart.photocraft
│   └── ...                       # All 16 storytold/* ArtCraft apps
├── scripts/
│   ├── check-upstream.sh         # Read-only upstream diff + security red-flag scanner
│   ├── review-and-pin.sh         # Pins a reviewed 40-char SHA & bumps versionCode
│   ├── generate-catalog.py       # Computes real SHA-256 digests & writes android-catalog.json
│   └── generate-android-project.py
└── .github/workflows/
    └── build-release-apks.yml    # Human-gated ONLY (NO cron/schedule, NO auto-pull)
```

---

## 2. Lenovo Idea Tab Pro Gen 2 + Tab Pen Plus

Target hardware:
- **Display:** 13" PureSight Pro, `3504 x 2190` (16:10), **144 Hz**
- **SoC:** Snapdragon 8s Gen 4 (`arm64-v8a` / `aarch64-linux-android`)
- **Stylus:** **Lenovo Tab Pen Plus** (4,096 pressure levels, tilt, hover, palm rejection, side button)

What `artcraft-android-shell` provides to every native app:
- **Pressure & predicted/historical samples:** Reads `MotionEvent.getHistorical*` batches and Jetpack `MotionEventPredictor` for silky-smooth 144 Hz strokes.
- **Tilt & orientation:** Maps `AXIS_TILT` and `AXIS_ORIENTATION`.
- **Hover cursor:** Forwards `ACTION_HOVER_MOVE` when `TOOL_TYPE_STYLUS` hovers over glass.
- **Stylus side button:** Maps `BUTTON_STYLUS_PRIMARY` / `KEYCODE_STYLUS_PRIMARY` (eraser, color picker, right-click, radial menu).
- **Krita-style Palm Rejection:** Drops `TOOL_TYPE_PALM` and accidental finger marks while the pen is active or within a cooldown window, while routing **2-finger pan/zoom/rotate**, **2-finger tap Undo**, **3-finger tap Redo**, and **4-finger tap fullscreen**.
- **Storage Access Framework (SAF):** Open/save files cleanly in `Documents/OpenArt/<AppName>` without legacy storage hacks.

---

## 3. Human-Gated Pinned-Commit Security Model

**Upstream repositories (`storytold/*`) can NEVER automatically publish updates or ship malicious code to your users.**

1. **Zero automatic CI triggers:** `build-release-apks.yml` has **NO `schedule:` / cron trigger** and never pulls upstream `main` automatically. It runs only when the maintainer pushes an explicit `release/*` or `catalog-v*` tag (or clicks `workflow_dispatch`).
2. **Read-only audit (`scripts/check-upstream.sh`):** Checks upstream commits since `pinned_commit` and flags risky changes (`build.rs`, `proc-macro`, network crates, `std::process::Command`, `unsafe`, binary blobs) without touching your repo.
3. **Explicit pin & approval (`scripts/review-and-pin.sh`):** After reviewing the diff, the maintainer explicitly pins an exact 40-character commit SHA, bumps `version_name` + `version_code`, and records `approved_by` + `approved_at`.
4. **Hard CI verification:** GitHub Actions checks out the exact `pinned_commit`, verifies `git rev-parse HEAD == pinned_commit`, compiles the native `arm64-v8a` APK, and signs it with the maintainer's single release keystore.
5. **SHA-256 verification inside OpenArt Hub Android:** On Android, OpenArt Hub **only** reads the maintainer-curated `android-catalog.json` (never unreviewed upstream GitHub releases directly), downloads the APK, verifies the exact SHA-256 digest before saving/launching Android's package installer, and refuses installation on any mismatch.
