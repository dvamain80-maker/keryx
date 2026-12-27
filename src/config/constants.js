export const APP_NAME = 'Keryx';
export const APP_VERSION = '1.0.1';

export const STORAGE_KEY = 'alba_v1_state';
export const SYNC_CHANNEL_NAME = 'alba_v1_sync';

export const IDB_NAME = 'alba_v1_db';
export const IDB_VERSION = 1;

export const DEFAULT_SECTION_ORDER = ['sermon', 'bible', 'stage', 'praise'];

export const DEFAULT_SECTION_WEIGHTS = {
  sermon: 0.78,
  bible: 1.35,
  stage: 1.05,
  praise: 0.95
};

export const SECTION_LABELS = {
  sermon: 'Estudio',
  bible: 'Biblia',
  stage: 'Proyección',
  praise: 'Alabanzas'
};

export const DEFAULT_BG_PRESETS = [
  { id: 'sanctuary', name: 'Noche Cálida', mode: 'gradient', color1: '#3B281B', color2: '#140D09', angle: 135, textColor: '#F6F1E9', refColor: '#DFB98A' },
  { id: 'parchment', name: 'Pergamino', mode: 'gradient', color1: '#FCF9F2', color2: '#E8DFCF', angle: 145, textColor: '#261C14', refColor: '#7A481E' },
  { id: 'slate', name: 'Azul Noche', mode: 'gradient', color1: '#1E293B', color2: '#0B1120', angle: 135, textColor: '#F8FAFC', refColor: '#CBD5E1' },
  { id: 'obsidian', name: 'Negro Clásico', mode: 'solid', solidColor: '#0A0A0A', textColor: '#FAFAFA', refColor: '#D6C2AA' },
  { id: 'forest', name: 'Olivo Profundo', mode: 'gradient', color1: '#233326', color2: '#0E1710', angle: 140, textColor: '#F3F6F1', refColor: '#B8CDB0' }
];

export const VISUAL_STAGE_KEYS = [
  'bgMode',
  'solidColor',
  'gradColor1',
  'gradColor2',
  'gradAngle',
  'bgOverlayOpacity',
  'bgBlur',
  'textColor',
  'refColor',
  'fontFamily',
  'fontSizePx',
  'letterSpacingEm',
  'refSizePx',
  'refAlign',
  'refBold',
  'refItalic',
  'refUppercase',
  'lineHeight',
  'textShadow',
  'align',
  'verticalAlign',
  'refPosition',
  'paddingPct',
  'aspectRatio',
  'frameEnabled',
  'frameColor',
  'bold',
  'italic',
  'forceMaxFontSize'
];

export const EXTRA_FULL_STAGE_KEYS = [
  'headerText',
  'footerText',
  'corners',
  'cornerStyle',
  'dualEnabled',
  'dualVerA',
  'dualVerB'
];

export const ICON_COPY = '<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M5 15V6a2 2 0 012-2h9"/></svg>';
export const ICON_DOTS = '<svg class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';
export const ICON_CHEVRON = '<svg class="w-3.5 h-3.5 transition-transform shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>';
export const ICON_PLAY = '<svg class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
export const ICON_PAUSE = '<svg class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
export const ICON_GRIP = '<svg class="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 16 16"><circle cx="5" cy="3.5" r="1.2"/><circle cx="11" cy="3.5" r="1.2"/><circle cx="5" cy="8" r="1.2"/><circle cx="11" cy="8" r="1.2"/><circle cx="5" cy="12.5" r="1.2"/><circle cx="11" cy="12.5" r="1.2"/></svg>';
export const ICON_EYE = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/><circle cx="12" cy="12" r="3"/></svg>';
export const ICON_EYE_OFF = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3l18 18M10.584 10.587a2 2 0 002.828 2.83M9.363 5.365A9.466 9.466 0 0112 5c4.478 0 8.268 2.943 9.542 7a9.97 9.97 0 01-1.563 3.029m-5.858.908a3 3 0 01-4.243-4.243M9.88 9.88a3 3 0 014.243 4.243M6.228 6.228A10.45 10.45 0 002.458 12c1.274 4.057 5.065 7 9.542 7 1.91 0 3.7-.51 5.242-1.4"/></svg>';
export const ICON_EDIT = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path stroke-linecap="round" stroke-linejoin="round" d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
export const ICON_TRASH = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 6h18M8 6V4h8v2m-9 0v14a2 2 0 002 2h6a2 2 0 002-2V6"/></svg>';
export const ICON_PLUS = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14M5 12h14"/></svg>';
export const ICON_BOOK = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path stroke-linecap="round" stroke-linejoin="round" d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>';
export const ICON_BOOKMARK = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/></svg>';
export const ICON_CHECK = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>';
export const ICON_FOLDER = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/></svg>';
export const ICON_COLLECTION = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="4" rx="1"/><path stroke-linecap="round" stroke-linejoin="round" d="M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8"/><path stroke-linecap="round" stroke-linejoin="round" d="M10 12h4"/></svg>';
export const ICON_CLOSE_SECTION = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>';
export const ICON_OPEN_READ = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v12m8-10v10M4 8v10m8-12c-2.5-1.5-5.5-1.5-8 0m8 0c2.5-1.5 5.5-1.5 8 0"/></svg>';
export const ICON_LIST_ADD = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 6h13M8 12h13M8 18h7M3 6h.01M3 12h.01M3 18h.01M19 16v6m-3-3h6"/></svg>';
export const ICON_QUEUE_NEXT = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h12M4 12h12M4 18h8m5-2l4 2.5-4 2.5V16z"/></svg>';
export const ICON_ARROW_UP = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 19V5m0 0l-5 5m5-5l5 5"/></svg>';
export const ICON_ARROW_DOWN = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14m0 0l-5-5m5 5l5-5"/></svg>';
export const ICON_SETTINGS = '<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>';
export const ICON_REFRESH = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>';
export const ICON_FULLSCREEN = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>';
export const ICON_EXTERNAL = '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6m4-3h6v6m-11 5L21 3"/></svg>';
