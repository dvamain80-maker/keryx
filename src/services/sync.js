import { SYNC_CHANNEL_NAME } from '../config/constants.js';
import { platform } from '../core/platform.js';

let channel = null;

function getChannel() {
  if (!channel && typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch {
      channel = null;
    }
  }
  return channel;
}

function getSafeTargetOrigin() {
  if (typeof window === 'undefined') return '*';
  const origin = window.location?.origin;
  return origin && origin !== 'null' ? origin : '*';
}

function isAllowedOrigin(eventOrigin) {
  if (typeof window === 'undefined') return true;
  const localOrigin = window.location?.origin;
  if (!localOrigin || localOrigin === 'null') return true;
  return eventOrigin === localOrigin;
}

export async function initMainSync({ onProjectorReady, onProjectorClosed } = {}) {
  if (platform.isDesktopNative()) {
    await platform.listenNativeEvent('alba:projector-ready', () => {
      platform.setNativeProjectorOpen(true);
      if (onProjectorReady) onProjectorReady();
    });
    await platform.listenNativeEvent('alba:projector-closed', () => {
      platform.setNativeProjectorOpen(false);
      if (onProjectorClosed) onProjectorClosed();
    });
    return;
  }

  const ch = getChannel();
  const handleData = (data) => {
    if (!data || data.channel !== SYNC_CHANNEL_NAME) return;
    if (data.type === 'PROJECTOR_READY' && onProjectorReady) onProjectorReady();
    if (data.type === 'PROJECTOR_CLOSED' && onProjectorClosed) onProjectorClosed();
  };

  if (ch) {
    ch.addEventListener('message', (e) => handleData(e.data));
  }
  window.addEventListener('message', (e) => {
    if (!isAllowedOrigin(e.origin)) return;
    handleData(e.data);
  });
}

export function sendStageSync(payload, targetWindow = null) {
  const msg = {
    channel: SYNC_CHANNEL_NAME,
    type: 'STAGE_SYNC_V6',
    ...payload
  };

  if (platform.isDesktopNative()) {
    platform.emitStageToProjector(msg);
    return;
  }

  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage(msg);
    } catch {
      // Ignorar errores de serialización
    }
  }
  if (targetWindow && !targetWindow.closed) {
    try {
      targetWindow.postMessage(msg, getSafeTargetOrigin());
    } catch {
      // Ignorar
    }
  }
}

export function sendLaserSync(payload, targetWindow = null) {
  const msg = {
    channel: SYNC_CHANNEL_NAME,
    type: 'LASER_SYNC',
    ...payload
  };

  if (platform.isDesktopNative()) {
    platform.emitLaserToProjector(msg);
    return;
  }

  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage(msg);
    } catch {
      // Ignorar
    }
  }
  if (targetWindow && !targetWindow.closed) {
    try {
      targetWindow.postMessage(msg, getSafeTargetOrigin());
    } catch {
      // Ignorar
    }
  }
}

export function sendProjectorCommand(type, targetWindow = null) {
  if (platform.isDesktopNative()) {
    if (type === 'PROJECTOR_REQUEST_FS') {
      platform.setProjectorFullscreen(true);
    }
    return;
  }
  const msg = { channel: SYNC_CHANNEL_NAME, type };
  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage(msg);
    } catch {
      // Ignorar
    }
  }
  if (targetWindow && !targetWindow.closed) {
    try {
      targetWindow.postMessage(msg, getSafeTargetOrigin());
    } catch {
      // Ignorar
    }
  }
}

export async function initProjectorSync({ onSync, onLaserSync, onRequestFs } = {}) {
  const handleData = (data) => {
    if (!data || data.channel !== SYNC_CHANNEL_NAME) return;
    if (data.type === 'STAGE_SYNC_V6' && onSync) onSync(data);
    if (data.type === 'LASER_SYNC' && onLaserSync) onLaserSync(data);
    if (data.type === 'PROJECTOR_REQUEST_FS' && onRequestFs) onRequestFs();
  };

  if (platform.isDesktopNative()) {
    await platform.listenNativeEvent('alba:stage-sync', (data) => handleData(data));
    await platform.listenNativeEvent('alba:laser-sync', (data) => handleData(data));
    const latest = await platform.getStageState();
    if (latest) handleData(latest);
    await platform.notifyProjectorReady();
    return;
  }

  const ch = getChannel();
  if (ch) {
    ch.addEventListener('message', (e) => handleData(e.data));
  }
  window.addEventListener('message', (e) => {
    if (!isAllowedOrigin(e.origin)) return;
    handleData(e.data);
  });

  const notify = (type) => {
    const msg = { channel: SYNC_CHANNEL_NAME, type };
    if (ch) {
      try {
        ch.postMessage(msg);
      } catch {
        // Ignorar
      }
    }
    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage(msg, getSafeTargetOrigin());
      } catch {
        // Ignorar
      }
    }
  };

  notify('PROJECTOR_READY');
  window.addEventListener('beforeunload', () => notify('PROJECTOR_CLOSED'));
}
