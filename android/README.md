# Dragon Tiger AI Bot — Android APK Project

This directory contains a complete native Android Kotlin project (`com.dragontiger.aibot`) that wraps the built web application inside a hardened `WebView` (`WebViewAssetLoader`), adds a real `SYSTEM_ALERT_WINDOW` draggable floating overlay bubble, and integrates a `MediaProjection` foreground service for live screen monitoring.

## Option 1: Build the `.apk` automatically on GitHub Actions (No Android Studio needed)

1. Push this repository to GitHub (the included `.github/workflows/build-apk.yml` workflow triggers automatically on push or manual dispatch).
2. Open the **Actions** tab on GitHub, click **Build Android APK**, and open the latest run.
3. Download the **`DragonTigerAIBot-debug-apk`** artifact and extract `app-debug.apk` onto your Android phone.

## Option 2: Build locally in Android Studio

1. Build the web app and sync static assets into Android:
   ```bash
   npm install
   npm run build:android
   ```
2. Open the `android/` folder in **Android Studio** (Giraffe or newer with JDK 17 & Android SDK 34).
3. Wait for Gradle Sync, then select **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. The compiled APK is written to:
   `android/app/build/outputs/apk/debug/app-debug.apk`

## Permissions Used

- `SYSTEM_ALERT_WINDOW`: Draws the draggable Dragon Tiger floating HUD over other apps.
- `FOREGROUND_SERVICE` & `FOREGROUND_SERVICE_MEDIA_PROJECTION`: Captures live table screen frames on demand (Android 14 compliant).
- `POST_NOTIFICATIONS`: Shows the required foreground service notification with a **Stop** button.
- `INTERNET`: Optional HTTPS frame recognition calls to your deployed server URL (`/api/recognize-frame`).
