# Visual DSA — Mobile App & PWA Guide

Visual DSA ships as both an installable **Progressive Web App (PWA)** and a **Capacitor** native mobile shell (`com.visualdsa.app`) targeting **Android** (and **iOS** on macOS).

## 1. Prerequisites

- **Node.js** `>= 20` and **npm**
- **Android builds**:
  - [Android Studio](https://developer.android.com/studio) (latest stable)
  - **JDK 17+** (bundled with Android Studio)
  - Android SDK (API 34+ recommended)
- **iOS builds (macOS only)**:
  - Xcode 15+, CocoaPods (`gem install cocoapods`)

## 2. Configure Backend API URL for Mobile

The frontend reads `VITE_API_BASE_URL` at build time in `frontend/src/api/httpClient.ts`:

- **Browser / Vite dev server**: leave unset to use relative `/api/...` proxied to `localhost:3001`.
- **Android Emulator + local backend**:
  ```bash
  # in frontend/.env.local
  VITE_API_BASE_URL=http://10.0.2.2:3001
  ```
- **Physical device / Production APK** (pointing to Railway backend):
  ```bash
  # in frontend/.env.local
  VITE_API_BASE_URL=https://dsa-vision-backend-production.up.railway.app
  ```

> **Offline / Unreachable Backend Behavior:** When offline, `Learn`, `Patterns`, and `Practice` automatically fall back to the built-in catalog (`learningCatalog.ts`), the Service Worker serves the cached shell + previously fetched `/api/catalog` and `/api/practice` responses, and `Studio` continues rendering built-in visualizations cleanly.

## 3. Build & Sync Android App (Capacitor)

Run from the repository root (`dsa-vision/`):

1. Install dependencies (if not already installed):
   ```bash
   npm install --prefix frontend
   ```
2. Build the production Vite bundle into `frontend/dist/`:
   ```bash
   npm run build --prefix frontend
   ```
3. Sync web assets & native plugins into the Android project (`frontend/android/`):
   ```bash
   npm run cap:sync --prefix frontend
   # or directly: cd frontend && npx cap sync android
   ```
   *(If `frontend/android/` has not been created yet, run `npm run cap:android --prefix frontend`.)*
4. Open Android Studio to run on an emulator or generate a debug/release APK:
   ```bash
   npm run cap:open:android --prefix frontend
   ```
5. Inside Android Studio:
   - Wait for Gradle sync to finish.
   - Click **Run ▶** for emulator/USB device testing, or **Build → Build Bundle(s) / APK(s) → Build APK(s)** for a standalone `.apk`.

### Combined shortcut

From `frontend/`:
```bash
npm run mobile:build
```

## 4. iOS (macOS only)

```bash
cd frontend
npx cap add ios
npm run mobile:build
npx cap open ios
```

## 5. PWA Install (Zero Store Required)

- **Android Chrome / Edge**: Open the deployed web URL → tap browser menu → **Install app** / **Add to Home screen**.
- **iOS Safari**: Open the deployed web URL → tap **Share** → **Add to Home Screen**.
- Manifest: `frontend/public/manifest.webmanifest`
- Service worker: `frontend/public/sw.js` (registered in production builds)
