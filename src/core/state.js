import { DEFAULT_SECTION_ORDER, DEFAULT_SECTION_WEIGHTS } from '../config/constants.js';

export const defaultInterlinearStageStyle = () => ({
  hebrewFont: 'Frank Ruhl Libre',
  greekFont: 'Gentium Plus',
  hebrewDir: 'rtl',
  wordScale: 100,
  metaScale: 100,
  wordGapPx: 16,
  showTranslation: true,
  useCustomColors: false,
  wordColor: '#F6F1E9',
  strongColor: '#7DD3FC',
  morphColor: '#FCD34D',
  glossColor: '#FDBA74'
});

export const defaultCornerStyle = () => ({
  matchRefStyle: true,
  fontFamily: 'sans',
  fontSizePx: 16,
  textColor: '#FDF8F2',
  bgEnabled: true,
  bgColor: '#000000',
  bgOpacity: 40,
  bold: true,
  italic: false,
  uppercase: true
});

export const defaultStageConfig = () => ({
  bgMode: 'gradient', // 'solid' | 'gradient' | 'image'
  solidColor: '#24170F',
  gradColor1: '#3B281B',
  gradColor2: '#140D09',
  gradAngle: 135,
  bgImageDataUrl: '',
  bgOverlayOpacity: 45,
  bgBlur: 0,
  textColor: '#F6F1E9',
  refColor: '#DFB98A',
  fontFamily: 'serif',
  fontSizePx: 48,
  letterSpacingEm: 0,
  refSizePx: 22,
  refAlign: 'inherit', // 'inherit' | 'left' | 'center' | 'right'
  refBold: true,
  refItalic: false,
  refUppercase: true,
  lineHeight: 1.45,
  textShadow: true,
  align: 'center', // 'left' | 'center' | 'right' | 'justify'
  verticalAlign: 'center', // 'top' | 'center' | 'bottom'
  refPosition: 'bottom', // 'top' | 'bottom' | 'hidden'
  paddingPct: 8,
  aspectRatio: 'auto', // 'auto' | '16:9' | '4:3' | '16:10' | '21:9' | '9:16' | '1:1'
  headerText: '',
  footerText: '',
  isBlackout: false,
  isClearText: false,
  isTimerProjected: false,
  isFrozen: false,
  forceMaxFontSize: false,
  frameEnabled: false,
  frameColor: '#000000',
  bold: false,
  italic: false,
  corners: {
    header: { enabled: false, corner: 'top-left', text: '' },
    timer: { enabled: false, corner: 'top-right' },
    version: { enabled: true, corner: 'bottom-left' },
    footer: { enabled: false, corner: 'bottom-right', text: '' }
  },
  cornerStyle: defaultCornerStyle(),
  dualEnabled: false,
  dualVerA: '',
  dualVerB: ''
});

export const state = {
  uiThemeMode: 'light', // 'light' | 'dark' | 'system'
  uiLanguage: 'es', // 'es' | 'en'
  versions: [],
  selectedVersionIds: [],
  configuredBiblePath: '',
  demoModeEnabled: false,
  onboardingCompleted: false,
  initialSetupCompleted: false,
  autoCheckUpdates: false,
  lastSeenVersion: '',
  frozenSlideSnapshot: null,
  selectedBook: '',
  selectedChapter: '',
  selectedVerseFilter: null,
  multiSelectMode: false,
  selectedVerseNums: [],
  selectedVerses: [],
  bibleHistoryIndex: -1,
  activePicker: null,
  activeBibleTab: 'read',
  interlinear: {
    enabled: false,
    projectWithInterlinear: false,
    testament: 'NT', // 'OT' | 'NT'
    book: 'Juan',
    chapter: '3',
    compareVersionIds: [],
    showStrong: true,
    showMorph: true,
    showTranslit: false,
    showGloss: true,
    selectedWord: null,
    stageStyle: defaultInterlinearStageStyle()
  },
  strongDict: {
    testament: 'H', // 'H' | 'G'
    viewMode: 'list', // 'list' | 'detail'
    page: 1,
    selectedCode: 'H1',
    query: '',
    returnContext: null
  },
  activeSermonTab: 'slides',
  activeStageTab: 'typo', // 'typo' | 'bg' | 'ss'
  activeSettingsTab: 'appearance',
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  sectionWeights: { ...DEFAULT_SECTION_WEIGHTS },
  collapsed: { sermon: false, bible: false, stage: false, praise: true },
  hiddenSections: { sermon: false, bible: false, stage: false, praise: false },
  activeFocusSection: 'bible',
  activeBibleVerseNum: null,
  savedVerses: [],
  history: [],
  laser: {
    enabled: false,
    xPct: 50,
    yPct: 50,
    visible: false
  },
  praise: {
    tracks: [],
    collections: [],
    volume: 0.8,
    shuffle: false,
    repeat: 'off',
    fadeSec: 2,
    autoNext: true,
    sort: 'added',
    currentId: null,
    queueNext: [],
    hist: [],
    activeMode: 'audio', // 'audio' | 'pptx'
    pptxDisplayMode: 'theme', // 'theme' | 'original'
    pptxSongs: [],
    pptxViewFilter: 'all', // 'all' | 'folders' | 'collections'
    activePptxFolder: '',
    activePptxCollectionId: '',
    audioViewFilter: 'all', // 'all' | 'folders' | 'collections'
    activeAudioFolder: '',
    activeAudioCollectionId: '',
    selectedPptxId: null,
    activePptxSlideIndex: -1
  },
  praiseFilter: '',
  pptxFilter: '',
  screensaver: {
    source: 'random',
    book: '',
    order: 'random',
    intervalSec: 20,
    running: false,
    timerId: null,
    idx: 0,
    lastKey: ''
  },
  customBgPresets: [],
  projectionProfiles: [],
  activeProfileId: null,
  monitors: {
    mode: 'auto', // 'auto' | 'manual'
    sameScreenMode: 'windowed', // 'windowed' | 'fullscreen'
    selectedId: null,
    detected: [],
    manual: [],
    externalOpen: false,
    detecting: false,
    error: ''
  },
  playlist: [],
  activePlaylistIndex: -1,
  activeNavSource: 'playlist', // 'playlist' | 'pptx' | 'bible'
  liveSlide: null,
  fitMax: 160,
  fitPx: 48,
  sermon: {
    title: '',
    notes: ''
  },
  stage: defaultStageConfig(),
  timer: {
    label: '',
    minutes: 5,
    seconds: 0,
    totalSeconds: 5 * 60,
    remainingSeconds: 5 * 60,
    isRunning: false,
    intervalId: null,
    targetEndMs: 0
  }
};
