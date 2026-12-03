import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import './index.css';
import App from './App';
import { useGameStore } from './store/useGameStore';

// Minimal online-first PWA Service Worker registration (browser web only, never inside native Capacitor shell)
if (
  !Capacitor.isNativePlatform() &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http')
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Minimal Android hardware back button + pause/resume handling (zero gameplay changes)
if (Capacitor.isNativePlatform()) {
  void CapApp.addListener('backButton', () => {
    const s = useGameStore.getState();
    if (s.playerProfileOpen) { s.setPlayerProfileOpen(false); return; }
    if (s.recorderOpen) { s.setRecorderOpen(false); return; }
    if (s.settingsModalOpen) { s.setSettingsModalOpen(false); return; }
    if (s.squadModalOpen) { s.setSquadModalOpen(false); return; }
    if (s.scoutingOpen) { s.setScoutingOpen(false); return; }
    if (s.historyModalOpen) { s.setHistoryModalOpen(false); return; }
    void CapApp.minimizeApp();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
