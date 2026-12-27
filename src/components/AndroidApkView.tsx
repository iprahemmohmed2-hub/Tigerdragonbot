import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderArchive,
  Layers,
  ScanLine,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  ANDROID_MANIFEST_SNIPPET,
  CAPACITOR_CONFIG_SNIPPET,
  KOTLIN_BRIDGE_SNIPPET,
} from '../lib/androidTemplates';
import { getNativeBridge, type AndroidBridgeState } from '../lib/androidBridge';
import { downloadTextFile } from '../lib/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface AndroidApkViewProps {
  bridgeState: AndroidBridgeState;
}

const GITHUB_WORKFLOW_PREVIEW = `name: Build Android APK
on:
  push:
    branches: [ main, master ]
  workflow_dispatch:
jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm install && npm run build:android
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 17 }
      - uses: android-actions/setup-android@v3
      - uses: gradle/actions/setup-gradle@v4
        with: { gradle-version: '8.7' }
      - run: gradle assembleDebug --no-daemon
        working-directory: android
      - uses: actions/upload-artifact@v4
        with:
          name: DragonTigerAIBot-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk`;

const TEMPLATE_TABS = [
  {
    id: 'workflow',
    label: 'build-apk.yml',
    filename: 'build-apk.yml',
    content: GITHUB_WORKFLOW_PREVIEW,
    mime: 'text/yaml',
  },
  {
    id: 'manifest',
    label: 'AndroidManifest.xml',
    filename: 'AndroidManifest.xml',
    content: ANDROID_MANIFEST_SNIPPET,
    mime: 'application/xml',
  },
  {
    id: 'kotlin',
    label: 'ScreenCaptureOverlayService.kt',
    filename: 'ScreenCaptureOverlayService.kt',
    content: KOTLIN_BRIDGE_SNIPPET,
    mime: 'text/plain',
  },
  {
    id: 'capacitor',
    label: 'capacitor.config.json',
    filename: 'capacitor.config.json',
    content: CAPACITOR_CONFIG_SNIPPET,
    mime: 'application/json',
  },
] as const;

export const AndroidApkView: React.FC<AndroidApkViewProps> = ({ bridgeState }) => {
  const [activeTab, setActiveTab] = useState<(typeof TEMPLATE_TABS)[number]['id']>('workflow');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);
  const [apiUrlInput, setApiUrlInput] = useState(bridgeState.apiBaseUrl || '');

  const bridge = getNativeBridge();
  const currentTab = TEMPLATE_TABS.find((t) => t.id === activeTab) ?? TEMPLATE_TABS[0];

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setZipError(null);
    try {
      const resp = await fetch('/api/download-android-project');
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Could not generate Android project archive.');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dragon-tiger-ai-bot-android-project.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleSaveApiUrl = (e: React.FormEvent) => {
    e.preventDefault();
    bridge?.setApiBaseUrl(apiUrlInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Primary Download & Install Card */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-[#58A6FF]">
            <Smartphone className="w-4 h-4" />
            <span>Android APK Package · com.dragontiger.aibot</span>
          </div>
          <h2 className="text-2xl font-display font-semibold text-[#E8EEF5]">
            Ready-to-Build Native Android Project
          </h2>
          <p className="text-sm text-[#9FB0C3] leading-relaxed">
            A complete Kotlin Gradle project is generated inside <code className="font-mono text-xs text-[#E8EEF5]">android/</code> with a hardened <code className="font-mono text-xs text-[#E8EEF5]">WebViewAssetLoader</code> host, draggable <code className="font-mono text-xs text-[#E8EEF5]">SYSTEM_ALERT_WINDOW</code> floating bubble, Android 14 <code className="font-mono text-xs text-[#E8EEF5]">MediaProjection</code> foreground service, and a GitHub Actions workflow that compiles <code className="font-mono text-xs text-[#E8EEF5]">app-debug.apk</code> automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadZip()}
            disabled={downloadingZip}
            className="flex items-center gap-2 rounded-md bg-[#E8EEF5] text-[#0B1117] hover:bg-white disabled:opacity-50 px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <FolderArchive className="w-4 h-4" />
            {downloadingZip ? 'Packaging ZIP…' : 'Download Android Project (.zip)'}
          </button>
          <PWAInstallButton compact />
        </div>
      </section>

      {zipError && (
        <div role="alert" className="rounded-lg border border-[#E04F5F]/40 bg-[#3A161D]/50 px-4 py-2.5 text-xs text-[#F69BA5]">
          {zipError}
        </div>
      )}

      {/* Native Bridge Status & Controls (active when running inside compiled APK) */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#E8EEF5]">Native Android Bridge</h3>
            <p className="text-xs text-[#6E8299] mt-0.5">
              {bridgeState.isNativeApk
                ? 'Running inside the Dragon Tiger AI Bot Android APK shell.'
                : 'Running in browser/PWA mode. Native overlay and background screen capture activate automatically when launched inside the compiled APK.'}
            </p>
          </div>
          <span
            className={`text-xs font-medium ${
              bridgeState.isNativeApk ? 'text-[#52CFA5]' : 'text-[#9FB0C3]'
            }`}
          >
            {bridgeState.isNativeApk ? 'Native APK connected' : 'Web / PWA runtime'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#223041]">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#E8EEF5]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#58A6FF]" />
              <span>Overlay Permission</span>
            </div>
            <p className="text-xs text-[#6E8299]">
              {bridgeState.isNativeApk
                ? bridgeState.hasOverlayPermission
                  ? 'Granted — system floating bubble ready.'
                  : 'Required to draw floating HUD over other apps.'
                : 'SYSTEM_ALERT_WINDOW configured in AndroidManifest.xml.'}
            </p>
            {bridgeState.isNativeApk && !bridgeState.hasOverlayPermission && (
              <button
                type="button"
                onClick={() => bridge?.requestOverlayPermission()}
                className="rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] px-3 py-1.5 text-xs font-medium text-[#E8EEF5]"
              >
                Grant Overlay Permission
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#E8EEF5]">
              <Layers className="w-3.5 h-3.5 text-[#58A6FF]" />
              <span>System Floating Bubble</span>
            </div>
            <p className="text-xs text-[#6E8299]">
              Shows live prediction, confidence, and D / T / X quick-log buttons on top of games.
            </p>
            {bridgeState.isNativeApk && (
              <button
                type="button"
                onClick={() => bridge?.openOverlayOnly()}
                className="rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] px-3 py-1.5 text-xs font-medium text-[#E8EEF5]"
              >
                Show Floating Bubble
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#E8EEF5]">
              <ScanLine className="w-3.5 h-3.5 text-[#58A6FF]" />
              <span>MediaProjection Capture</span>
            </div>
            <p className="text-xs text-[#6E8299]">
              {bridgeState.captureRunning
                ? 'Active foreground capture service running.'
                : 'Captures screen frames for automatic result detection.'}
            </p>
            {bridgeState.isNativeApk && (
              <button
                type="button"
                onClick={() =>
                  bridgeState.captureRunning
                    ? bridge?.stopScreenCapture()
                    : bridge?.startScreenCapture()
                }
                className="rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] px-3 py-1.5 text-xs font-medium text-[#E8EEF5]"
              >
                {bridgeState.captureRunning ? 'Stop Native Capture' : 'Start Native Capture'}
              </button>
            )}
          </div>
        </div>

        {bridgeState.isNativeApk && (
          <form onSubmit={handleSaveApiUrl} className="flex flex-wrap items-end gap-2 pt-3 border-t border-[#223041]">
            <div className="flex-1 min-w-[220px]">
              <label htmlFor="apk-api-url" className="block text-xs text-[#9FB0C3] mb-1">
                HTTPS Vision Server URL (optional, for automatic screenshot recognition)
              </label>
              <input
                id="apk-api-url"
                type="url"
                value={apiUrlInput}
                onChange={(e) => setApiUrlInput(e.target.value)}
                placeholder="https://your-deployed-server.example.com"
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-xs font-mono text-[#E8EEF5]"
              />
            </div>
            <button
              type="submit"
              className="rounded-md bg-[#E8EEF5] text-[#0B1117] px-3.5 py-2 text-xs font-semibold hover:bg-white"
            >
              Save URL
            </button>
          </form>
        )}
      </section>

      {/* 3 Clear Ways to Install on Android */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-xl border border-[#223041] bg-[#111923] p-5 space-y-2">
          <p className="text-xs font-mono text-[#6E8299]">01. Cloud APK Build</p>
          <h3 className="text-sm font-semibold text-[#E8EEF5]">GitHub Actions (No Setup)</h3>
          <p className="text-xs text-[#9FB0C3] leading-relaxed">
            Push this repo to GitHub. The included <code className="font-mono text-[#E8EEF5]">build-apk.yml</code> workflow compiles <code className="font-mono text-[#E8EEF5]">app-debug.apk</code> automatically under the Actions tab so you can download it directly to your phone.
          </p>
        </div>

        <div className="rounded-xl border border-[#223041] bg-[#111923] p-5 space-y-2">
          <p className="text-xs font-mono text-[#6E8299]">02. Local APK Build</p>
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Android Studio</h3>
          <p className="text-xs text-[#9FB0C3] leading-relaxed">
            Extract the downloaded ZIP, open the <code className="font-mono text-[#E8EEF5]">android/</code> folder in Android Studio (JDK 17, SDK 34), wait for Gradle sync, and click <strong>Build &gt; Build APK(s)</strong>.
          </p>
        </div>

        <div className="rounded-xl border border-[#223041] bg-[#111923] p-5 space-y-2">
          <p className="text-xs font-mono text-[#6E8299]">03. Instant Install</p>
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Android Chrome PWA</h3>
          <p className="text-xs text-[#9FB0C3] leading-relaxed">
            Open the shared app URL in Chrome on Android, tap the menu (<strong>⋮</strong>), and choose <strong>Add to Home screen</strong> or <strong>Install app</strong> for full-screen offline access right now.
          </p>
        </div>
      </section>

      {/* Tabbed Native Source Inspector */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#223041] bg-[#0E151D]">
          <div className="flex flex-wrap items-center gap-1">
            {TEMPLATE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#1F2D3D] text-[#E8EEF5]'
                    : 'text-[#9FB0C3] hover:text-[#E8EEF5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy(currentTab.id, currentTab.content)}
              className="flex items-center gap-1.5 rounded border border-[#2E4057] px-2.5 py-1 text-[11px] text-[#9FB0C3] hover:text-[#E8EEF5] transition-colors"
            >
              {copiedId === currentTab.id ? <Check className="w-3 h-3 text-[#52CFA5]" /> : <Copy className="w-3 h-3" />}
              {copiedId === currentTab.id ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(currentTab.filename, currentTab.content, currentTab.mime)}
              className="flex items-center gap-1.5 rounded border border-[#2E4057] px-2.5 py-1 text-[11px] text-[#9FB0C3] hover:text-[#E8EEF5] transition-colors"
            >
              <Download className="w-3 h-3" />
              Download
            </button>
          </div>
        </div>
        <pre className="p-4 text-xs font-mono text-[#C6D4E4] overflow-x-auto leading-relaxed max-h-[420px]">
          <code>{currentTab.content}</code>
        </pre>
      </section>
    </div>
  );
};
