# OpenArt Hub

<div align="center">

<img src="./src-tauri/icons/128x128@2x.png" alt="OpenArt Hub Logo" width="128" height="128" />

### Open-Source, Offline-First & Privacy-Focused Creative Suite Hub (V2)
**A free, private, local-first alternative to proprietary creative cloud launchers.**  
Manage, install, launch, and update your creative apps across Windows, macOS, Linux, and Android — with zero telemetry, zero forced updates, and 100% local privacy.

[![Latest Release](https://img.shields.io/github/v/release/FunnyEivske/artcraft-hub?style=for-the-badge&color=6366f1&logo=github)](https://github.com/FunnyEivske/artcraft-hub/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Android-38bdf8?style=for-the-badge&logo=android)](https://github.com/FunnyEivske/artcraft-hub/releases/latest)
[![Built with Tauri v2](https://img.shields.io/badge/Built%20with-Tauri%20v2%20(Rust)-ea580c?style=for-the-badge&logo=tauri)](https://tauri.app)
[![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-61dafb?style=for-the-badge&logo=react)](https://react.dev)
[![Offline & Private](https://img.shields.io/badge/Privacy-100%25%20Local%20%26%20Zero%20Telemetry-10b981?style=for-the-badge&logo=shield)](LICENSE)

</div>

---

## 🔒 100% Open Source, Local-First & Privacy-Focused

OpenArt Hub is designed from the ground up to respect creators and their digital sovereignty:

- 🛡️ **Zero Telemetry & Tracking:** No analytics, no phone-home pings, no accounts, and no subscriptions.
- 🔌 **Fully Functional Offline:** Launch applications, browse recent files, manage color palettes, and organize projects completely disconnected from the internet.
- 💻 **Your Files Stay Yours:** Every project, image, render, and settings file lives strictly on your local disk.
- ⚡ **No Forced Updates & Verified Android APKs:** You always stay in control. Android updates come strictly from the maintainer-curated, commit-pinned catalog with **SHA-256 verification** before installation.

---

## 📥 Download OpenArt Hub (Latest Release)

Every button below links directly to the **latest release** for your computer, phone, or tablet:

<div align="center">

| Operating System | Architecture | File Format | Direct Download Button |
| :--- | :--- | :--- | :---: |
| 🪟 **Windows** | 64-bit (`x64`) | `.exe` Installer | [![Download Windows](https://img.shields.io/badge/Download-Windows_EXE-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🪟 **Windows (MSI)** | 64-bit (`x64`) | `.msi` Package | [![Download MSI](https://img.shields.io/badge/Download-Windows_MSI-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🍏 **macOS** | Apple Silicon (`M1/M2/M3/M4`) | `.dmg` Disk Image | [![Download Apple Silicon](https://img.shields.io/badge/Download-macOS_Apple_Silicon-000000?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🍏 **macOS** | Intel (`x86_64`) | `.dmg` Disk Image | [![Download Intel Mac](https://img.shields.io/badge/Download-macOS_Intel-555555?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🐧 **Linux** | Universal (`x86_64`) | `.AppImage` | [![Download AppImage](https://img.shields.io/badge/Download-Linux_AppImage-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🐧 **Linux (Debian/Ubuntu)** | 64-bit (`amd64`) | `.deb` Package | [![Download DEB](https://img.shields.io/badge/Download-Ubuntu%2FDebian_DEB-E95420?style=for-the-badge&logo=ubuntu&logoColor=white)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🐧 **Linux (Fedora/RHEL)** | 64-bit (`x86_64`) | `.rpm` Package | [![Download RPM](https://img.shields.io/badge/Download-Fedora_RPM-51A2DA?style=for-the-badge&logo=fedora&logoColor=white)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |
| 🤖 **Android** | Tablet & Phone (`arm64-v8a`) | `.apk` Installer | [![Download Android APK](https://img.shields.io/badge/Download-Android_APK-3DDC84?style=for-the-badge&logo=android&logoColor=black)](https://github.com/FunnyEivske/artcraft-hub/releases/latest) |

👉 **[View All Release Assets and SHA-256 Checksums on GitHub](https://github.com/FunnyEivske/artcraft-hub/releases/latest)**

</div>

---

## 📱 Android & Lenovo Idea Tab Pro Gen 2

OpenArt Hub V2 ships with an **Android APK (`arm64-v8a`)** designed for creative tablets — with **Lenovo Idea Tab Pro Gen 2 (`3504×2190`, `144 Hz`)** and **Lenovo Tab Pen Plus** as Priority #1.

### How to install on your tablet or phone
1. Download the latest `OpenArt.Hub_v*_arm64-v8a.apk` from the [Releases page](https://github.com/FunnyEivske/artcraft-hub/releases/latest).
2. Tap the `.apk` file in your Files app and allow *"Install unknown apps"* once in Android settings.
3. Open **OpenArt Hub** to browse, install, and update Android creative apps directly (such as Krita Android and the native ArtCraft Android apps from [`openart-android-apps`](https://github.com/FunnyEivske/openart-android-apps)).
4. **Tip for Lenovo Tab Pen Plus:** Disable global system *"pen shortcuts"* in tablet settings if you want drawing apps to receive the pen side-button directly.

### Supported Android apps (17 total)
- **Official signed release:** `Krita Android` (`org.krita`)
- **9 priority Lenovo tablet studios:** `VectorCraft`, `PhotoCraft`, `CADCraft`, `FilmCraft`, `EffectCraft`, `DesignCraft`, `FigCraft`, `LightCraft`, `SoundCraft` (tailored floating shortcut bars, 4,096 pressure levels, tilt, hover, palm rejection, `largeHeap`, and low-latency audio / `RECORD_AUDIO` for SoundCraft).
- **7 additional standard apps:** `AniCraft`, `TextureCraft`, `MaterialCraft`, `PdfCraft`, `WordCraft`, `DeckCraft`, `GridCraft`.
- **Security:** Upstream apps can never auto-push unreviewed code. Only maintainer-pinned 40-char commit SHAs built with the single release keystore are published, and OpenArt Hub verifies each APK's **SHA-256 checksum** before installation.
- **Roadmap:** 100% local PC ↔ tablet Wi-Fi sync (no cloud, no account) is planned for **V2.5**. Support for Samsung S Pen and other styluses will follow after Lenovo testing is complete.

---

## 🎨 Supported Desktop Creative Tools & Suites

OpenArt Hub organizes **4 suites** (Creative, Office, VTuber & Streaming, Video) spanning **24 open-source tools** including **Blender**, **Krita**, **Audacity**, **OBS Studio**, VTuber apps (`SysMocap`, `OpenVTuber`, `PyNGTuber`, `Open-LLM-VTuber`), and the **16 ArtCraft apps** from [`storytold`](https://github.com/storytold):

| Tool / Studio | Name | Category | Supported File Formats |
| :--- | :--- | :--- | :--- |
| 📸 **`photocraft`** | **PhotoCraft** | Photo & Pixel | `.png`, `.jpg`, `.jpeg`, `.webp`, `.psd` |
| ✒️ **`vectorcraft`** | **VectorCraft** | Vector & Pattern | `.svg`, `.eps`, `.ai`, `.vectorcraft` |
| 🎞️ **`anicraft`** | **AniCraft** | 2D Animation | `.svg`, `.png`, `.gif`, `.mp4` |
| 🧱 **`texturecraft`** | **TextureCraft** | 3D Texturing | `.obj`, `.fbx`, `.gltf`, `.glb`, `.png`, `.exr` |
| 🧩 **`materialcraft`** | **MaterialCraft** | Procedural PBR | `.png`, `.exr`, `.hdr`, `.json` |
| 📐 **`cadcraft`** | **CADCraft** | CAD & Technical Drafting | `.dxf`, `.dwg`, `.step`, `.stp`, `.iges`, `.igs`, `.svg` |
| 🎬 **`filmcraft`** | **FilmCraft** | Video Production | `.mp4`, `.mov`, `.mkv`, `.webm` |
| 🌅 **`lightcraft`** | **LightCraft** | RAW & Color Grading | `.raw`, `.cr2`, `.nef`, `.dng`, `.jpg` |
| 📑 **`pdfcraft`** | **PdfCraft** | Document & Forms | `.pdf` |
| ✨ **`effectcraft`** | **EffectCraft** | VFX & Motion Graphics | `.mp4`, `.mov`, `.json`, `.exr` |
| 📰 **`designcraft`** | **DesignCraft** | Layout & Publishing | `.pdf`, `.svg`, `.idml` |
| 📱 **`figcraft`** | **FigCraft** | UI/UX & Prototyping | `.svg`, `.png`, `.fig`, `.json` |
| 🎧 **`soundcraft`** | **SoundCraft** | Audio & Mastering | `.wav`, `.mp3`, `.flac`, `.ogg`, `.aac` |
| 📝 **`wordcraft`** | **WordCraft** | Word Processing | `.docx`, `.doc`, `.odt`, `.rtf`, `.txt`, `.md` |
| 📊 **`deckcraft`** | **DeckCraft** | Presentations | `.pptx`, `.ppt`, `.odp`, `.pdf` |
| 📈 **`gridcraft`** | **GridCraft** | Spreadsheets | `.xlsx`, `.xls`, `.csv`, `.ods`, `.tsv` |
| 🧊 **`blender`** | **Blender** | 3D, VFX & Animation | `.blend`, `.fbx`, `.obj`, `.gltf`, `.glb`, `.stl` |
| 🎨 **`krita`** | **Krita** | Digital Painting & 2D | `.kra`, `.ora`, `.psd`, `.png`, `.jpg` |
| 🎙️ **`audacity`** | **Audacity** | Audio Recording & Podcast | `.aup3`, `.wav`, `.mp3`, `.flac`, `.ogg`, `.aiff` |
| 📡 **`obs`** | **OBS Studio** | Streaming & Recording | `.mp4`, `.mkv`, `.flv`, `.mov`, `.ts` |
| 🎭 **VTuber Suite** | **SysMocap, OpenVTuber, PyNGTuber, Open-LLM-VTuber** | VTuber & MoCap | `.vrm`, `.bvh`, `.png`, `.model3.json` |

---

## 🖼️ Updating the App Logo

The logo is designed to be swapped in **one command** without editing React or Tauri config files:

```bash
./scripts/update-logo.sh path/to/new-logo.png
```

That script automatically:
1. Saves the master source image to `branding/logo-source.png`.
2. Updates `public/logo.png` (used live by `BrandLogo.tsx` and the favicon in `index.html`).
3. Runs `tauri icon` to regenerate **every** platform icon: Windows `.ico` & Store logos, macOS `.icns`, Linux PNGs, Android `mipmap-*` adaptive icons, and iOS icons.
4. Updates the logo shown at the top of this `README.md` automatically (via `./src-tauri/icons/128x128@2x.png`).

---

## ✨ What's New in V2

- **Redesigned UI & Themes:** Dark, **OLED**, Light, and System themes + 5 accent color presets + Command Palette (`Ctrl K` on Linux/Windows, `⌘K` on macOS).
- **Tablet Mode & Safe-Area Support:** Tailored touch/stylus-friendly layout for Android tablets with proper status bar and navigation bar padding (`WindowInsetsCompat`) and synced system bar colors.
- **In-App Self-Updates & Opt-In Notifications:** Update OpenArt Hub and creative apps directly inside the app with SHA-256 verification. Update notifications are strictly opt-in (off by default) and updates are never forced.
- **Modular Rust Backend:** Split monolithic commands into clean modules with parallel release fetching, 15-minute disk cache, accurate OS/architecture asset matching, and Linux AppImage/tar installation.
- **Phone & Tablet Guide:** Context-aware Google Material `devices` icon showing PC instructions on desktop and tablet instructions on Android, including Lenovo Tab Pen Plus tips.
- **Human-Gated Android Updates:** Curated catalog + SHA-256 verification before APK installation, only prompting once your platform's installer asset is actually uploaded.

---

## 🛠️ Technology Stack

- **Core Framework:** [Tauri v2](https://tauri.app/) (Rust backend)
- **Frontend:** [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vitejs.dev/)
- **Styling:** Tailwind CSS with customizable theme & accent tokens
- **Icons:** [Lucide React](https://lucide.dev/) + Material Symbols
- **CI/CD:** [GitHub Actions](https://github.com/features/actions) building Windows (`x64`), macOS (`aarch64` & `x86_64`), Linux (`x64`), and Android (`arm64-v8a` `.apk`)

---

## 🚀 Development & Building from Source

```bash
# Clone the repository
git clone https://github.com/FunnyEivske/artcraft-hub.git
cd artcraft-hub

# Install frontend dependencies
npm install

# Run frontend preview
npm run dev

# Run full Desktop Hub with hot reload
npx tauri dev

# Build production release bundle
npm run build
npx tauri build
```

---

## 📄 License & Intellectual Property

This project is licensed under a **Source-Available Non-Commercial License** — free for personal, educational, and academic use only.

> [!CAUTION]
> ### ⛔ Commercial Use Strictly Prohibited
> **Commercial use, monetization, sublicensing, or business redistribution of this software, binaries, source code, or derivative works is strictly prohibited by anyone other than the author, unless explicit prior written permission and an official commercial license have been granted directly by the copyright holder.**

For commercial licensing inquiries or permission requests, please contact the author via [GitHub](https://github.com/FunnyEivske/artcraft-hub).

### ⚖️ Trademark, Ownership & Non-Affiliation Disclaimer
> [!NOTE]
> **OpenArt Hub is an independent, open-source desktop launcher and workspace management tool.**
> The author (`FunnyEivske`) and OpenArt Hub **do not own, have not modified or altered, and are not affiliated with, sponsored by, or endorsed by** the ArtCraft team, the `storytold` organization, the developers of the ArtCraft creative studios (PhotoCraft, VectorCraft, CADCraft, FilmCraft, LightCraft, PdfCraft, EffectCraft, DesignCraft, FigCraft, SoundCraft, AniCraft, TextureCraft, MaterialCraft, WordCraft, DeckCraft, GridCraft), Blender, the Blender Foundation, Krita, the Krita Foundation, Audacity, OBS Studio, Autodesk Inc., Adobe Inc., or any other third-party software creators, companies, or organizations mentioned.
>
> The author claims no ownership, copyright, or intellectual property rights over any of the third-party creative studio applications. All registered trademarks, logos, brand names, and source code belong exclusively to their respective owners and original creators. Any reference to, integration with, or downloading/launching of third-party software is provided solely for convenience, workflow interoperability, and personal/educational purposes.

See the full [LICENSE](LICENSE) file for exact legal terms and conditions.
