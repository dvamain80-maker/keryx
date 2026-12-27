import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { state } from '../src/core/state.js';
import { detectMonitorAspectRatio, getEffectiveAspectRatio } from '../src/core/utils.js';
import {
  detectMonitorsInteractive,
  detectMonitorsPassive,
  presentOnTarget,
  resolveTargetMonitor
} from '../src/services/monitors.js';
import { initProjectorSync } from '../src/services/sync.js';

describe('Multi-pantalla Tauri + sincronización proyector', () => {
  const mockMonitors = [
    {
      id: 'native-0-p',
      label: 'Pantalla 1 — \\\\.\\DISPLAY1 (Principal)',
      width: 2560,
      height: 1440,
      left: 0,
      top: 0,
      isPrimary: true,
      scaleFactor: 1,
      source: 'native'
    },
    {
      id: 'native-1-s',
      label: 'Pantalla 2 — \\\\.\\DISPLAY2 (Secundario)',
      width: 1080,
      height: 1920,
      left: -1080,
      top: -219,
      isPrimary: false,
      scaleFactor: 1,
      source: 'native'
    }
  ];

  let invokeCalls = [];
  let listeners = {};

  beforeEach(() => {
    invokeCalls = [];
    listeners = {};
    state.monitors = {
      mode: 'auto',
      selectedId: null,
      detected: [],
      manual: [],
      externalOpen: false
    };

    const latestPayload = {
      channel: 'alba_v1_sync',
      type: 'STAGE_SYNC_V6',
      slide: { type: 'verse', reference: 'Juan 3:16', text: 'Prueba' },
      stage: { aspectRatio: '16:9', paddingPct: 8 }
    };

    window.__TAURI_INTERNALS__ = {
      invoke: vi.fn(async (cmd, payload) => {
        invokeCalls.push({ cmd, payload });
        if (cmd === 'list_monitors') return mockMonitors;
        if (cmd === 'open_projector_window') {
          return { x: payload.x, y: payload.y, width: payload.width, height: payload.height, fullscreen: true };
        }
        if (cmd === 'get_stage_state') return latestPayload;
        return null;
      })
    };

    window.__TAURI__ = {
      event: {
        listen: vi.fn(async (ev, cb) => {
          listeners[ev] = cb;
          return () => {};
        })
      }
    };
  });

  afterEach(() => {
    delete window.__TAURI_INTERNALS__;
    delete window.__TAURI__;
  });

  it('detecta monitores nativos y selecciona automáticamente el monitor secundario (aun con coordenadas negativas)', async () => {
    const detected = await detectMonitorsPassive();
    expect(detected).toHaveLength(2);

    const target = resolveTargetMonitor();
    expect(target.id).toBe('native-1-s');
    expect(target.left).toBe(-1080);
    expect(target.top).toBe(-219);
    expect(target.isPrimary).toBe(false);
  });

  it('cuando la ventana principal se arrastra al Monitor 2, resolveTargetMonitor elige el Monitor 1 (viceversa)', () => {
    state.monitors.mode = 'auto';
    state.monitors.detected = [
      {
        id: 'native-0-p',
        label: 'Pantalla 1 (Principal)',
        width: 2560,
        height: 1440,
        left: 0,
        top: 0,
        isPrimary: true,
        isCurrentWindow: false,
        scaleFactor: 1,
        source: 'native'
      },
      {
        id: 'native-1-s',
        label: 'Pantalla 2 (Secundaria)',
        width: 1920,
        height: 1080,
        left: 2560,
        top: 0,
        isPrimary: false,
        isCurrentWindow: true,
        scaleFactor: 1,
        source: 'native'
      }
    ];
    const target = resolveTargetMonitor();
    expect(target.id).toBe('native-0-p');
    expect(target.isPrimary).toBe(true);
    expect(target.isCurrentWindow).toBe(false);
  });

  it('presentOnTarget abre ventana nativa en monitor secundario sin usar fullscreenOverlay principal', async () => {
    await detectMonitorsPassive();
    const target = resolveTargetMonitor();
    const openPrimaryMock = vi.fn();
    const syncMock = vi.fn();

    const res = await presentOnTarget(target, {
      openPrimaryFullscreen: openPrimaryMock,
      onSyncRequest: syncMock
    });

    expect(res.ok).toBe(true);
    expect(openPrimaryMock).not.toHaveBeenCalled();
    expect(syncMock).toHaveBeenCalled();

    const openCall = invokeCalls.find((c) => c.cmd === 'open_projector_window');
    expect(openCall).toBeDefined();
    expect(openCall.payload).toMatchObject({
      label: 'projector',
      url: 'projector.html',
      x: -1080,
      y: -219,
      width: 1080,
      height: 1920,
      fullscreen: true,
      monitorId: 'native-1-s'
    });
    expect(state.monitors.externalOpen).toBe(true);
  });

  it('initProjectorSync registra listener primero, recupera último estado y notifica listo', async () => {
    const onSync = vi.fn();
    await initProjectorSync({ onSync });

    expect(listeners['alba:stage-sync']).toBeTypeOf('function');
    expect(onSync).toHaveBeenCalledTimes(1);
    expect(onSync.mock.calls[0][0].slide.reference).toBe('Juan 3:16');

    const readyIdx = invokeCalls.findIndex((c) => c.cmd === 'notify_projector_ready');
    const latestIdx = invokeCalls.findIndex((c) => c.cmd === 'get_stage_state');
    expect(latestIdx).toBeGreaterThanOrEqual(0);
    expect(readyIdx).toBeGreaterThan(latestIdx);
  });

  it('detecta relación de aspecto automática e invoca identify_screens al detectar pantallas', async () => {
    expect(detectMonitorAspectRatio(mockMonitors[0])).toBe('16:9');
    expect(detectMonitorAspectRatio(mockMonitors[1])).toBe('9:16');
    expect(getEffectiveAspectRatio({ aspectRatio: 'auto' }, mockMonitors[1])).toBe('9:16');
    expect(getEffectiveAspectRatio({ aspectRatio: '4:3' }, mockMonitors[1])).toBe('4:3');

    await detectMonitorsInteractive();
    const idCall = invokeCalls.find((c) => c.cmd === 'identify_screens');
    expect(idCall).toBeDefined();
  });
});
