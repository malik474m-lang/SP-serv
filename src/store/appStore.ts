/**
 * TrafficBot Pro v4.0 — App Store (Zustand)
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';
import { getLocaleByCountry, detectCountryByIP } from '../utils/geoLocale';

export interface ProxyTrafficStats {
  bytesSent: number;
  bytesReceived: number;
  totalBytes: number;
  requestCount: number;
  lastUpdated: number | null;
}

export interface Proxy {
  id: string;
  address: string;
  port: string;
  login: string;
  password: string;
  type: 'http' | 'https' | 'socks4' | 'socks5';
  status: 'active' | 'inactive' | 'checking';
  lastCheck?: number;
  ip?: string;
  latency?: number;
  country?: string;
  groupId?: string;
  traffic: ProxyTrafficStats;
  cooldown?: ProxyCooldownInfo;
}

export interface ProxyGroup {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface ProfileValidation {
  status: 'valid' | 'outdated' | 'abusive' | 'invalid';
  reason: string;
  details: {
    browser: string;
    browserVersion: string;
    browserFull: string;
    os: string;
    osVersion: string;
    osFull: string;
    engine: string;
    engineVersion: string;
    hardwareType: string;
    isAbusive: boolean;
  } | null;
  checkedAt: number;
}

export type IntentType = 'mixed' | 'buyer' | 'news' | 'researcher' | 'entertainer' | 'local' | 'custom';

export interface IntentProfile {
  type: IntentType;
  label: string;
  icon: string;
  description: string;
  queries: string[];
  sites: string[];
  color: string;
}

export type ProfileGender = 'male' | 'female' | 'unknown';
export type ProfileAgeGroup = '18-24' | '25-34' | '35-44' | '45-54' | '55+' | 'unknown';

export interface UserAgentProfile {
  id: string;
  userAgent: string;
  proxyId: string | null;
  cookies: string[];
  status: 'new' | 'warming' | 'sandbox' | 'ready' | 'working';
  sandboxUntil: number | null;
  warmupCount: number;
  createdAt: number;
  lastUsed: number | null;
  resolution: string;
  language: string;
  platform: string;
  validation?: ProfileValidation;
  diskCookiesCount: number;
  cookieDomains: number;
  totalVisits: number;
  intentType: IntentType;
  customQueries?: string[];
  customSites?: string[];
  gender: ProfileGender;
  ageGroup: ProfileAgeGroup;
  name: string;
}

export interface SearchTask {
  id: string;
  targetUrl: string;
  searchPhrases: string[];
  searchEngine: 'yandex' | 'google' | 'both';
  minTimeOnSite: number;
  maxTimeOnSite: number;
  maxSearchPages: number;
  enabled: boolean;
  completedRuns: number;
  status: 'idle' | 'running' | 'paused';
  // Конкурентный серфинг
  competitorSurfing: boolean;
  competitorCount: number;
  competitorMinTime: number;
  competitorMaxTime: number;
  competitorExclude: string[];
  // Приоритет задачи (1-10, больше = чаще выполняется)
  priority: number;
  // Алиса AI — заход через Яндекс Алису
  aliceEnabled: boolean;
  alicePercent: number;       // % визитов через Алису (0-100)
  alicePrompt: string;        // промпт для Алисы (напр. "порекомендуй ведущего в Тюмени")
 phraseStats?: Record<string, PhraseStats>;  // статистика по фразам (ключ = фраза)
  autoDisableThreshold?: number;               // % неудач для автоотключения (по умолчанию 80) 
}

export interface ReferralLink {
  id: string;
  donorUrl: string;
  targetDomain: string;
  linkSelector?: string;
  enabled: boolean;
}

// ============================================
// СОЦИАЛЬНЫЕ СЕТИ
// ============================================
export type SocialPlatform = 'vk' | 'mailru';

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  login: string;
  password: string;
  name: string;              // имя аккаунта для отображения
  status: 'active' | 'banned' | 'captcha' | 'cooldown' | 'error';
  lastLogin: number | null;
  lastUsed: number | null;
  totalVisits: number;
  todayVisits: number;
  todayDate: string | null;
  cooldownUntil: number | null;
  proxyId: string | null;    // привязанный прокси
  profileId: string | null;  // привязанный UA профиль
  notes: string;
  createdAt: number;
  // Лимиты антибана
  maxVisitsPerDay: number;
  minPauseBetweenVisits: number;  // секунды
  maxPauseBetweenVisits: number;
}

export interface SocialTask {
  id: string;
  platform: SocialPlatform;
  postUrl: string;            // URL поста с ссылкой на целевой сайт
  targetDomain: string;       // домен целевого сайта
  linkSelector?: string;      // CSS селектор ссылки в посте
  minTimeOnTarget: number;    // мин. время на целевом сайте (с)
  maxTimeOnTarget: number;    // макс. время на целевом сайте (с)
  minTimeOnPost: number;      // мин. время на посте ДО клика (с)
  maxTimeOnPost: number;
  enabled: boolean;
  completedRuns: number;
  accountIds: string[];       // какие аккаунты использовать
}

export interface ScheduleSettings {
  enabled: boolean;
  // Дни недели (0=Вс, 1=Пн ... 6=Сб)
  activeDays: boolean[];
  // Часы работы
  startHour: number;
  endHour: number;
  // Пауза между визитами (секунды)
  minPauseBetweenVisits: number;
  maxPauseBetweenVisits: number;
  // Лимиты в день
  maxVisitsPerDay: number;
  maxVisitsPerProxy: number;
  // Автостоп при ошибках
  stopAfterConsecutiveErrors: number;
}

export interface DailyStats {
  date: string;  // YYYY-MM-DD
  visits: number;
  directVisits: number;
  referralVisits: number;
  competitorVisits: number;
  timeSpent: number;
  profilesUsed: number;
  proxiesUsed: number;
  captchasSolved: number;
  errors: number;
  trafficBytes: number;
}

export interface BehaviorSettings {
  enableMouseMovement: boolean;
  enableScrolling: boolean;
  enableClicking: boolean;
  enableTyping: boolean;
  enablePageReading: boolean;
  scrollSpeedMin: number;
  scrollSpeedMax: number;
  mouseMovementIntensity: number;
  clickProbability: number;
  typingSpeedMin: number;
  typingSpeedMax: number;
  readingPauseMin: number;
  readingPauseMax: number;
  warmupSitesCount: number;
  sandboxDuration: number;
  useProxies: boolean;
  parallelProfiles: number;
  directTrafficPercent: number;
  referralTrafficPercent: number;
  referralWarmupPercent: number;
}

export interface ApiSettings {
  rucaptchaApiKey: string;
  rucaptchaEnabled: boolean;
  whatismybrowserApiKey: string;
  whatismybrowserEnabled: boolean;
  topvisorUserId: string;
  topvisorApiKey: string;
  topvisorEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  telegramEnabled: boolean;
  telegramOnError: boolean;
  telegramOnComplete: boolean;
  telegramOnDailyReport: boolean;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  profileId?: string;
  taskId?: string;
}

export interface WorkerStatus {
  activeProfiles: number;
  totalTasks: number;
  completedTasks: number;
  isRunning: boolean;
  startedAt: number | null;
}

export interface WarmupStatus {
  isRunning: boolean;
  profileIds: string[];
  completedCount: number;
  totalCount: number;
  startedAt: number | null;
}

export interface Statistics {
  totalVisits: number;
  directVisits: number;
  totalTimeSpent: number;
  sessionsCompleted: number;
  profilesWarmedUp: number;
  lastRunDate: number | null;
  consecutiveErrors: number;
  todayVisits: number;
  todayDate: string | null;
  dailyHistory: DailyStats[];
  proxyVisitsToday: Record<string, number>;
}

export interface CurrentAction {
  type: 'idle' | 'searching' | 'navigating' | 'mouse' | 'scroll' | 'click' | 'typing' | 'reading' | 'warmup' | 'direct';
  description: string;
  profileId: string | null;
  taskId: string | null;
  url: string | null;
  searchQuery: string | null;
  progress: number;
}
// ============================================
// ✅ НОВОЕ v5.0: CAPTCHA ANALYTICS
// ============================================

export type CaptchaType = 'recaptcha_v2' | 'recaptcha_v3' | 'hcaptcha' | 'yandex_smart' | 'turnstile' | 'image' | 'unknown';

export interface CaptchaHistoryEntry {
  id: string;
  timestamp: number;
  type: CaptchaType;
  success: boolean;
  cost: number;
  solveTime: number;
  taskUrl?: string;
  errorText?: string;
}

export interface CaptchaStats {
  totalSolved: number;
  totalFailed: number;
  totalSpent: number;
  todaySolved: number;
  todayFailed: number;
  todaySpent: number;
  todayDate: string | null;
  avgSolveTime: number;
  history: CaptchaHistoryEntry[];
  dailySpending: Array<{ date: string; spent: number; solved: number; failed: number }>;
}

const DEFAULT_TRAFFIC: ProxyTrafficStats = {
  bytesSent: 0,
  bytesReceived: 0,
  totalBytes: 0,
  requestCount: 0,
  lastUpdated: null,
};

interface AppState {
  proxies: Proxy[];
  proxyGroups: ProxyGroup[];
  profiles: UserAgentProfile[];
  tasks: SearchTask[];
  referralLinks: ReferralLink[];
  logs: LogEntry[];
  behaviorSettings: BehaviorSettings;
  apiSettings: ApiSettings;
  workerStatus: WorkerStatus;
  warmupStatus: WarmupStatus;
  statistics: Statistics;
  currentAction: CurrentAction;
  scheduleSettings: ScheduleSettings;
  activeTab: string;
  simulationInterval: number | null;
  warmupInterval: number | null;

  setActiveTab: (tab: string) => void;
  updateScheduleSettings: (settings: Partial<ScheduleSettings>) => void;
  recordDailyVisit: (proxyId?: string, isError?: boolean) => void;

  addProxy: (proxy: Omit<Proxy, 'id' | 'status' | 'traffic'>) => void;
  removeProxy: (id: string) => void;
  updateProxy: (id: string, data: Partial<Proxy>) => void;
  importProxies: (text: string, type: Proxy['type']) => void;
  clearProxies: () => void;
  checkProxy: (id: string) => Promise<void>;
  checkAllProxies: () => Promise<void>;
  updateProxyTraffic: (id: string, bytesSent: number, bytesReceived: number) => void;
  resetProxyTraffic: (id: string) => void;
  resetAllProxyTraffic: () => void;

  addProxyGroup: (name: string, color?: string) => void;
  removeProxyGroup: (id: string) => void;
  updateProxyGroup: (id: string, data: Partial<ProxyGroup>) => void;
  setProxyGroup: (proxyId: string, groupId: string | undefined) => void;
  setProxiesGroup: (proxyIds: string[], groupId: string | undefined) => void;

  addProfile: (profile: Omit<UserAgentProfile, 'id' | 'createdAt' | 'lastUsed' | 'warmupCount' | 'cookies' | 'diskCookiesCount' | 'cookieDomains' | 'totalVisits'>) => void;
  removeProfile: (id: string) => void;
  updateProfile: (id: string, data: Partial<UserAgentProfile>) => void;
  importUserAgents: (text: string) => void;
  generateProfiles: (count: number) => void;
  clearProfiles: () => void;
  releaseFromSandbox: (id: string) => void;
  checkSandboxTimers: () => void;

  addTask: (task: Omit<SearchTask, 'id' | 'completedRuns' | 'status'>) => void;
  removeTask: (id: string) => void;
  updateTask: (id: string, data: Partial<SearchTask>) => void;

  addReferralLink: (link: Omit<ReferralLink, 'id'>) => void;
  removeReferralLink: (id: string) => void;
  updateReferralLink: (id: string, data: Partial<ReferralLink>) => void;
  clearReferralLinks: () => void;

  // Соцсети
  socialAccounts: SocialAccount[];
  socialTasks: SocialTask[];
  addSocialAccount: (account: Omit<SocialAccount, 'id' | 'status' | 'lastLogin' | 'lastUsed' | 'totalVisits' | 'todayVisits' | 'todayDate' | 'cooldownUntil' | 'createdAt'>) => void;
  removeSocialAccount: (id: string) => void;
  updateSocialAccount: (id: string, data: Partial<SocialAccount>) => void;
  addSocialTask: (task: Omit<SocialTask, 'id' | 'completedRuns'>) => void;
  removeSocialTask: (id: string) => void;
  updateSocialTask: (id: string, data: Partial<SocialTask>) => void;

  updateBehaviorSettings: (settings: Partial<BehaviorSettings>) => void;
  updateApiSettings: (settings: Partial<ApiSettings>) => void;

  startWorker: () => void;
  stopWorker: () => void;
  startWarmupForProfiles: (profileIds: string[]) => void;
  stopWarmup: () => void;

  addLog: (entry: Omit<LogEntry, 'id' | 'timestamp'>) => void;
  clearLogs: () => void;
  setCurrentAction: (action: Partial<CurrentAction>) => void;
  resetStatistics: () => void;
  
  recordPhraseResult: (taskId: string, phrase: string, found: boolean, hadCaptcha: boolean, timeOnSite: number) => void;

  // Экспорт/импорт всей конфигурации
  exportConfig: () => string;
  importConfig: (json: string) => void;

  // Чёрный список прокси
  blacklistedProxies: string[];  // массив proxy IDs
  blacklistProxy: (id: string) => void;
  unblacklistProxy: (id: string) => void;

  // Авторотация UA
  autoRotateUA: boolean;
  rotateUAInterval: number;  // через N визитов
  setAutoRotateUA: (enabled: boolean, interval?: number) => void;
  rotateProfileUA: (id: string) => void;

  // ✅ v5.3: Адаптивное поведение
  adaptiveSettings: AdaptiveSettings;
  recordVisitResult: (entry: Omit<VisitHistoryEntry, 'timestamp'>) => void;
  getAdaptiveTimeRange: (taskId: string) => { min: number; max: number };
  getPreferredEngine: (taskId: string) => 'yandex' | 'google' | 'both';
  resetAdaptiveSettings: () => void;
  
  // ✅ v5.4: Ротация прокси при бане
  recordProxyCaptcha: (proxyId: string) => void;
  recordProxyUse: (proxyId: string) => void;
  recordProxySuccess: (proxyId: string) => void;
  getAvailableProxy: (profile: UserAgentProfile) => Proxy | null;
  checkProxyCooldowns: () => void;
  
  // Telegram уведомления
  sendTelegramNotification: (message: string) => void;
}

// ============================================
// DEFAULTS
// ============================================

const DEFAULT_BEHAVIOR: BehaviorSettings = {
  enableMouseMovement: true,
  enableScrolling: true,
  enableClicking: true,
  enableTyping: true,
  enablePageReading: true,
  scrollSpeedMin: 50,
  scrollSpeedMax: 200,
  mouseMovementIntensity: 5,
  clickProbability: 30,
  typingSpeedMin: 120,
  typingSpeedMax: 300,
  readingPauseMin: 3,
  readingPauseMax: 15,
  warmupSitesCount: 10,
  sandboxDuration: 5,
  useProxies: true,
  parallelProfiles: 1,
  directTrafficPercent: 20,
  referralTrafficPercent: 15,
  referralWarmupPercent: 30,
};

const DEFAULT_API: ApiSettings = {
  rucaptchaApiKey: '',
  rucaptchaEnabled: false,
  whatismybrowserApiKey: '',
  whatismybrowserEnabled: false,
  topvisorUserId: '',
  topvisorApiKey: '',
  topvisorEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',
  telegramEnabled: false,
  telegramOnError: true,
  telegramOnComplete: true,
  telegramOnDailyReport: true,
};

const DEFAULT_STATISTICS: Statistics = {
  totalVisits: 0,
  directVisits: 0,
  totalTimeSpent: 0,
  sessionsCompleted: 0,
  profilesWarmedUp: 0,
  lastRunDate: null,
  consecutiveErrors: 0,
  todayVisits: 0,
  todayDate: null,
  dailyHistory: [],
  proxyVisitsToday: {},
};

const DEFAULT_SCHEDULE: ScheduleSettings = {
  enabled: false,
  activeDays: [false, true, true, true, true, true, false], // Пн-Пт
  startHour: 8,
  endHour: 22,
  minPauseBetweenVisits: 30,
  maxPauseBetweenVisits: 120,
  maxVisitsPerDay: 100,
  maxVisitsPerProxy: 30,
  stopAfterConsecutiveErrors: 5,
};

const DEFAULT_ACTION: CurrentAction = {
  type: 'idle',
  description: 'Ожидание запуска...',
  profileId: null,
  taskId: null,
  url: null,
  searchQuery: null,
  progress: 0,
};

const DEFAULT_WARMUP_STATUS: WarmupStatus = {
  isRunning: false,
  profileIds: [],
  completedCount: 0,
  totalCount: 0,
  startedAt: null,
};
// ============================================
// ✅ v5.3: АДАПТИВНОЕ ПОВЕДЕНИЕ
// ============================================
// ============================================
// ✅ v5.4: РОТАЦИЯ ПРОКСИ ПРИ БАНЕ
// ============================================

export interface ProxyCooldownInfo {
  consecutiveCaptchas: number;    // капч подряд на этом прокси
  totalCaptchasToday: number;     // капч за сегодня
  totalUsesToday: number;         // использований за сегодня
  usesThisHour: number;           // использований за текущий час
  currentHour: number;            // какой час считается текущим
  cooldownUntil: number | null;   // timestamp окончания cooldown
  cooldownReason?: string;        // причина cooldown
  lastCaptchaAt: number | null;   // когда была последняя капча
  todayDate: string | null;       // дата для сброса дневных счётчиков
  isOverheated: boolean;          // "перегрет" — слишком много капч
  heatLevel: number;              // 0-100, уровень "нагрева" (0=холодный, 100=бан)
}
export interface VisitHistoryEntry {
  timestamp: number;
  taskId: string;
  phrase: string;
  engine: 'yandex' | 'google';
  timeOnSite: number;     // реальное время на сайте (с)
  found: boolean;          // найден ли сайт
  profileId: string;
  proxyId?: string;
  pageDepth: number;       // на какой странице поиска найден (1-5)
}

export interface AdaptiveSettings {
  enabled: boolean;
  visitHistory: VisitHistoryEntry[];   // последние 200 визитов
  avgSuccessTime: number;              // среднее время успешных визитов
  avgFailTime: number;                 // среднее время неудачных
  bestTimeRange: { min: number; max: number };  // оптимальный диапазон
  engineStats: {
    yandex: { attempts: number; found: number; captchas: number };
    google: { attempts: number; found: number; captchas: number };
  };
  hourlyStats: Record<number, { visits: number; found: number }>; // по часам 0-23
  lastUpdated: number | null;
}
export interface PhraseStats {
  phrase: string;
  totalUses: number;
  found: number;
  notFound: number;
  captchaCount: number;
  avgTimeOnSite: number;
  lastUsed: number | null;
  disabled: boolean;
  disabledReason?: string;
}
const DEFAULT_PROXY_COOLDOWN: ProxyCooldownInfo = {
  consecutiveCaptchas: 0,
  totalCaptchasToday: 0,
  totalUsesToday: 0,
  usesThisHour: 0,
  currentHour: new Date().getHours(),
  cooldownUntil: null,
  cooldownReason: undefined,
  lastCaptchaAt: null,
  todayDate: null,
  isOverheated: false,
  heatLevel: 0,
};

// Настройки ротации прокси
const PROXY_ROTATION_CONFIG = {
  maxCaptchasInRow: 3,        // после 3 капч подряд → cooldown
  maxCaptchasPerDay: 15,      // после 15 капч за день → cooldown до завтра
  maxUsesPerHour: 20,         // макс использований в час
  cooldownAfterCaptchas: 30,  // cooldown после серии капч (минуты)
  cooldownAfterOverheat: 120, // cooldown при перегреве (минуты)
  heatPerCaptcha: 25,         // +25 нагрева за каждую капчу
  heatDecayPerMinute: 1,      // -1 нагрева каждую минуту
  overheatThreshold: 80,      // порог "перегрева"
};

const DEFAULT_ADAPTIVE: AdaptiveSettings = {
  enabled: true,
  visitHistory: [],
  avgSuccessTime: 0,
  avgFailTime: 0,
  bestTimeRange: { min: 60, max: 300 },
  engineStats: {
    yandex: { attempts: 0, found: 0, captchas: 0 },
    google: { attempts: 0, found: 0, captchas: 0 },
  },
  hourlyStats: {},
  lastUpdated: null,
};
const DEFAULT_CAPTCHA_STATS: CaptchaStats = {
  totalSolved: 0, totalFailed: 0, totalSpent: 0,
  todaySolved: 0, todayFailed: 0, todaySpent: 0, todayDate: null,
  avgSolveTime: 0, history: [], dailySpending: [],
};

// Актуальные UA — 2026 (обновлять каждые 3-6 месяцев)
// Источник: techblog.willshouse.com + useragents.click
//
// ⚠️ ВАЖНО:
// - Windows 11 в UA = "Windows NT 10.0" (НЕ 11.0!) — UA заморожен Google/Microsoft
// - macOS Sequoia/Sonoma = "Mac OS X 10_15_7" — тоже заморожен Apple
// - Это ОФИЦИАЛЬНОЕ поведение, не ошибка. Win11 определяется через Client Hints.
const SAMPLE_USER_AGENTS = [
  // === ДЕСКТОП (Windows 10/11 — оба используют NT 10.0) ===
  // Chrome 148 Windows (9.3% — самый популярный)
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
  // Chrome 147 Windows
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',
  // Chrome 145 Windows (2.5%)
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
  // Edge 148 Windows (3.1%)
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0',
  // Edge 147 Windows (2.5%)
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0',
  // Firefox 151 Windows (2.9%)
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:151.0) Gecko/20100101 Firefox/151.0',
  // Firefox 150 Windows (4.9%)
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0',
  // Chrome 147 macOS (4.4%)
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',
  // Chrome 148 macOS
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
  // Safari 18.5 macOS
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  // Firefox 150 Linux (4.4%)
  'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0',
  // Chrome 148 Linux
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
  // YaBrowser Windows
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 YaBrowser/26.1.0.0 Safari/537.36',
  // Opera Windows
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 OPR/117.0.0.0',

  // === МОБИЛЬНЫЕ ===
  // Chrome Android — Samsung Galaxy S24
  'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
  // Chrome Android — Samsung Galaxy S23
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
  // Chrome Android — Pixel 9
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
  // Chrome Android — Pixel 8
  'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36',
  // Chrome Android — Xiaomi
  'Mozilla/5.0 (Linux; Android 14; 23127PN0CC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
  // Safari iPhone 16 Pro Max
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  // Safari iPhone 15
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1',
  // Chrome iOS
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/148.0.0.0 Mobile/15E148 Safari/604.1',
  // Samsung Internet
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/148.0.0.0 Mobile Safari/537.36',
  // Firefox Android
  'Mozilla/5.0 (Android 14; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0',
];

// Актуальные разрешения 2026 (по популярности)
const RESOLUTIONS = [
  // Десктоп
  '1920x1080', // 22% — самое популярное
  '1366x768',  // 10%
  '1536x864',  // 9%
  '2560x1440', // 8%
  '1440x900',  // 5%
  '1280x720',  // 4%
  '1600x900',  // 3%
  '2560x1600', // 3% Retina
  '3840x2160', // 3% 4K
  // Мобильные
  '393x852',   // iPhone 15/16
  '412x915',   // Pixel 8/9
  '384x832',   // Samsung Galaxy S24
  '360x780',   // Samsung Galaxy S23
  '430x932',   // iPhone 15 Pro Max
];
const LANGUAGES = ['ru-RU', 'ru', 'en-US', 'en'];
const PLATFORMS = ['Win32', 'Win64'];

const MALE_NAMES = ['Александр', 'Дмитрий', 'Максим', 'Сергей', 'Андрей', 'Алексей', 'Артём', 'Илья', 'Кирилл', 'Михаил', 'Никита', 'Матвей', 'Роман', 'Егор', 'Иван', 'Тимофей', 'Владимир', 'Ярослав', 'Фёдор', 'Даниил'];
const FEMALE_NAMES = ['Анастасия', 'Мария', 'Дарья', 'Анна', 'Елизавета', 'Виктория', 'Полина', 'Алина', 'Екатерина', 'Арина', 'Валерия', 'Вероника', 'Кристина', 'Софья', 'Юлия', 'Ксения', 'Ольга', 'Татьяна', 'Наталья', 'Светлана'];
const AGE_GROUPS: ProfileAgeGroup[] = ['18-24', '25-34', '35-44', '45-54', '55+'];
const GENDERS: ProfileGender[] = ['male', 'female'];

// ============================================
// INTENT PROFILES — предустановленные пулы
// ============================================
export const INTENT_PROFILES: Record<IntentType, IntentProfile> = {
  mixed: {
    type: 'mixed', label: 'Смешанный', icon: '🎲', color: '#6b7280',
    description: 'Случайные запросы из всех категорий',
    queries: [
      'новости сегодня', 'погода на завтра', 'купить кроссовки', 'рецепт борща',
      'курс доллара', 'калькулятор онлайн', 'доставка еды', 'вакансии москва',
      'лучший смартфон 2025', 'обзор iphone', 'куда поехать отдохнуть',
      'расписание электричек', 'ремонт квартиры', 'новые фильмы',
    ],
    sites: ['youtube.com', 'vk.com', 'mail.ru', 'ok.ru', 'wikipedia.org', 'dzen.ru',
            'avito.ru', 'ozon.ru', 'wildberries.ru', 'habr.com', 'pikabu.ru', 'rbc.ru'],
  },
  buyer: {
    type: 'buyer', label: 'Покупатель', icon: '🛒', color: '#f59e0b',
    description: 'Ищет товары, сравнивает цены, читает отзывы',
    queries: [
      'купить кроссовки nike', 'iphone 16 pro цена', 'ноутбук для работы 2025',
      'стиральная машина отзывы', 'лучший робот пылесос рейтинг', 'купить диван недорого',
      'сравнить цены на телевизоры', 'скидки на одежду', 'промокод ozon', 'кэшбэк карта',
      'доставка цветов москва', 'купить авиабилеты дёшево', 'аренда квартиры спб',
      'заказать еду на дом', 'мебель для кухни каталог', 'зимняя резина цена',
      'подарок на день рождения', 'где купить строительные материалы',
      'детская одежда интернет магазин', 'бытовая техника акции',
    ],
    sites: ['ozon.ru', 'wildberries.ru', 'avito.ru', 'market.yandex.ru', 'dns-shop.ru',
            'mvideo.ru', 'citilink.ru', 'lamoda.ru', 'aliexpress.ru', 'sbermegamarket.ru',
            'vseinstrumenti.ru', 'sportmaster.ru', 'detmir.ru', 'ikea.com'],
  },
  news: {
    type: 'news', label: 'Новостник', icon: '📰', color: '#3b82f6',
    description: 'Следит за новостями, политикой, экономикой',
    queries: [
      'новости сегодня', 'последние новости россия', 'курс доллара сегодня',
      'новости украины', 'экономика новости', 'политика сегодня', 'новости спорта',
      'происшествия сегодня', 'новости технологий', 'прогноз погоды на неделю',
      'биржа сегодня', 'санкции последние новости', 'выборы результаты',
      'новости криптовалют', 'мировые новости', 'новости культуры',
      'пресс конференция президента', 'законы 2025 изменения',
    ],
    sites: ['rbc.ru', 'ria.ru', 'tass.ru', 'lenta.ru', 'rg.ru', 'kommersant.ru',
            'iz.ru', 'gazeta.ru', 'rt.com', 'meduza.io', 'fontanka.ru',
            'sports.ru', 'championat.com', 'dzen.ru'],
  },
  researcher: {
    type: 'researcher', label: 'Исследователь', icon: '🔬', color: '#8b5cf6',
    description: 'Изучает темы глубоко, читает статьи и документацию',
    queries: [
      'машинное обучение python', 'квантовые вычисления основы', 'история древнего рима',
      'как работает блокчейн', 'нейросети для начинающих', 'психология поведения',
      'изменение климата исследования', 'философия стоицизм', 'генетика днк структура',
      'космические исследования 2025', 'квантовая физика простыми словами',
      'история математики', 'экология проблемы', 'социология исследования',
      'программирование react tutorial', 'базы данных postgresql руководство',
      'архитектура микросервисов', 'devops практики', 'кибербезопасность основы',
    ],
    sites: ['wikipedia.org', 'habr.com', 'scholar.google.com', 'cyberleninka.ru',
            'elibrary.ru', 'arxiv.org', 'stackoverflow.com', 'medium.com',
            'coursera.org', 'stepik.org', 'postnauka.ru', 'nplus1.ru',
            'elementy.ru', 'naked-science.ru'],
  },
  entertainer: {
    type: 'entertainer', label: 'Развлекатель', icon: '🎬', color: '#ec4899',
    description: 'Фильмы, игры, музыка, мемы',
    queries: [
      'новые фильмы 2025', 'сериалы рейтинг лучших', 'скачать музыку бесплатно',
      'онлайн игры бесплатно', 'смотреть фильм онлайн', 'мемы свежие',
      'рецепты простые вкусные', 'йога для начинающих', 'кроссворд онлайн',
      'аниме рейтинг 2025', 'подкасты популярные', 'тик ток тренды',
      'стримы на ютубе', 'настольные игры рейтинг', 'фитнес тренировки дома',
      'путешествия блог', 'фотография советы', 'кулинарные шоу',
    ],
    sites: ['youtube.com', 'kinopoisk.ru', 'ivi.ru', 'okko.tv', 'twitch.tv',
            'pikabu.ru', 'vk.com', 'ok.ru', 'music.yandex.ru', 'spotify.com',
            'steam.com', 'epicgames.com', 'reddit.com', 'instagram.com'],
  },
  local: {
    type: 'local', label: 'Местный', icon: '📍', color: '#10b981',
    description: 'Ищет локальные услуги, адреса, маршруты',
    queries: [
      'ресторан рядом', 'стоматология отзывы', 'автосервис недорого',
      'доставка пиццы', 'салон красоты запись', 'ветеринарная клиника',
      'фитнес клуб абонемент', 'химчистка рядом', 'ремонт телефонов',
      'такси заказать', 'аптека 24 часа', 'шиномонтаж рядом',
      'детский сад отзывы', 'репетитор математика', 'нотариус записаться',
      'автомойка рядом', 'парикмахерская мужская', 'доставка воды',
    ],
    sites: ['2gis.ru', 'yandex.ru/maps', 'google.com/maps', 'zoon.ru',
            'flamp.ru', 'yell.ru', 'avito.ru', 'profi.ru', 'youdo.com',
            'delivery-club.ru', 'yandex.ru/uslugi'],
  },
  custom: {
    type: 'custom', label: 'Свой', icon: '⚙️', color: '#6366f1',
    description: 'Пользовательские запросы и сайты',
    queries: [], sites: [],
  },
};

const WARMUP_SITES = [
  'youtube.com', 'vk.com', 'mail.ru', 'ok.ru', 'wikipedia.org',
  'dzen.ru', 'avito.ru', 'ozon.ru', 'wildberries.ru', 'habr.com',
  'pikabu.ru', 'livejournal.com', 'sports.ru', 'kinopoisk.ru', 'rbc.ru'
];

const WARMUP_RANDOM_QUERIES = [
  'новости сегодня', 'погода на завтра', 'купить кроссовки',
  'лучший смартфон 2024', 'рецепт борща', 'доставка еды',
  'новые фильмы 2024', 'вакансии', 'курс доллара',
  'обзор iphone', 'куда поехать отдохнуть', 'ремонт квартиры',
  'калькулятор онлайн',
];

// ============================================
// HELPERS
// ============================================

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
    return (window as any).electronAPI;
  }
  return null;
};

const getProxyForProfile = (profile: UserAgentProfile, proxies: Proxy[], useProxies: boolean, schedule?: ScheduleSettings, proxyVisitsToday?: Record<string, number>): Proxy | null => {
  if (!useProxies) return null;
  if (proxies.length === 0) return null;
  if (profile.proxyId) {
    const assigned = proxies.find(p => p.id === profile.proxyId && p.status === 'active');
    if (assigned) {
      // Проверяем лимит прокси на день
      if (schedule?.enabled && proxyVisitsToday) {
        const visits = proxyVisitsToday[assigned.id] || 0;
        if (visits >= (schedule.maxVisitsPerProxy || 999)) return null; // лимит превышен
      }
      return assigned;
    }
  }
  let activeProxies = proxies.filter(p => p.status === 'active');
  // Фильтруем по дневному лимиту
  if (schedule?.enabled && proxyVisitsToday) {
    activeProxies = activeProxies.filter(p => (proxyVisitsToday[p.id] || 0) < (schedule.maxVisitsPerProxy || 999));
  }
  if (activeProxies.length === 0) return null;
  return activeProxies[Math.floor(Math.random() * activeProxies.length)];
};

const getWarmupQuery = (intentType?: IntentType, customQueries?: string[], visitedQueries?: string[]): string => {
  let pool: string[] = WARMUP_RANDOM_QUERIES;

  if (intentType && intentType !== 'mixed') {
    if (intentType === 'custom' && customQueries && customQueries.length > 0) {
      pool = customQueries;
    } else {
      const intent = INTENT_PROFILES[intentType];
      if (intent && intent.queries.length > 0) pool = intent.queries;
    }
  }

  // Исключаем уже использованные запросы
  if (visitedQueries && visitedQueries.length > 0) {
    const available = pool.filter(q => !visitedQueries.includes(q));
    if (available.length > 0) return available[Math.floor(Math.random() * available.length)];
  }

  return pool[Math.floor(Math.random() * pool.length)];
};

const getWarmupSite = (intentType?: IntentType, customSites?: string[], visitedSites?: string[]): string => {
  let pool: string[] = WARMUP_SITES;

  if (intentType && intentType !== 'mixed') {
    if (intentType === 'custom' && customSites && customSites.length > 0) {
      pool = customSites;
    } else {
      const intent = INTENT_PROFILES[intentType];
      if (intent && intent.sites.length > 0) pool = intent.sites;
    }
  }

  // Исключаем уже посещённые сайты
  if (visitedSites && visitedSites.length > 0) {
    const available = pool.filter(s => !visitedSites.some(v => v.includes(s) || s.includes(v)));
    if (available.length > 0) return available[Math.floor(Math.random() * available.length)];
  }

  return pool[Math.floor(Math.random() * pool.length)];
};

// ============================================
// SIMULATION
// ============================================

const checkSandbox = (get: () => AppState, set: (fn: (state: AppState) => Partial<AppState>) => void) => {
  const state = get();
  const now = Date.now();
  state.profiles.forEach(profile => {
    if (profile.status === 'sandbox' && profile.sandboxUntil && profile.sandboxUntil <= now) {
      set((s) => ({
        profiles: s.profiles.map(p =>
          p.id === profile.id ? { ...p, status: 'ready' as const, sandboxUntil: null } : p
        ),
      }));
      state.addLog({ level: 'success', message: `✅ Профиль вышел из песочницы`, profileId: profile.id });
    }
  });
};

const performWarmupSimulation = async (
  get: () => AppState,
  set: (fn: (state: AppState) => Partial<AppState>) => void,
  profile: UserAgentProfile,
  source: 'worker' | 'manual'
) => {
  const state = get();
  const { behaviorSettings, proxies, referralLinks } = state;
  const proxy = getProxyForProfile(profile, proxies, behaviorSettings.useProxies);

  if (behaviorSettings.useProxies && !proxy) {
    state.addLog({ level: 'error', message: `❌ Прокси включены, но нет доступных прокси. Пропуск нагула.`, profileId: profile.id });
    return;
  }

  const proxyInfo = proxy ? ` через ${proxy.address}:${proxy.port}` : ' (без прокси)';
  const proxyData = proxy ? { address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type } : null;
  const profileData = { id: profile.id, userAgent: profile.userAgent, resolution: profile.resolution, language: profile.language };

  // Реферальный или обычный нагул
  const enabledReferrals = referralLinks.filter(l => l.enabled);
  const doReferral = enabledReferrals.length > 0 && Math.random() * 100 < behaviorSettings.referralWarmupPercent;

  if (doReferral) {
    const referral = enabledReferrals[Math.floor(Math.random() * enabledReferrals.length)];
    set((s) => ({
      profiles: s.profiles.map(p => p.id === profile.id ? { ...p, status: 'warming' as const } : p),
      currentAction: {
        type: 'warmup' as const,
        description: `🔗 Нагул [${profile.warmupCount + 1}/${behaviorSettings.warmupSitesCount}]: реферал → ${referral.targetDomain}${proxyInfo}`,
        profileId: profile.id, taskId: null, url: referral.donorUrl, searchQuery: null, progress: 50,
      },
    }));
    state.addLog({ level: 'info', message: `${source === 'manual' ? '🎯' : '🔄'} Нагул (реферал): ${referral.donorUrl} → ${referral.targetDomain}${proxyInfo}`, profileId: profile.id });

    const api = getElectronAPI();
    if (api) {
      try {
        const result = await api.runReferralTask({ profile: profileData, referral: { donorUrl: referral.donorUrl, targetDomain: referral.targetDomain, linkSelector: referral.linkSelector || null }, proxy: proxyData });
        const newWarmupCount = profile.warmupCount + 1;
        const isComplete = newWarmupCount >= behaviorSettings.warmupSitesCount;
        set((s) => ({
          profiles: s.profiles.map(p => {
            if (p.id !== profile.id) return p;
            if (isComplete) return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, `referral_${referral.targetDomain}`], status: 'sandbox' as const, sandboxUntil: Date.now() + behaviorSettings.sandboxDuration * 3600000, lastUsed: Date.now() };
            return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, `referral_${referral.targetDomain}`], status: 'new' as const, lastUsed: Date.now() };
          }),
          statistics: { ...s.statistics, profilesWarmedUp: isComplete ? s.statistics.profilesWarmedUp + 1 : s.statistics.profilesWarmedUp, totalVisits: result.success ? s.statistics.totalVisits + 1 : s.statistics.totalVisits },
        }));
        state.addLog({ level: result.success ? 'success' : 'warn', message: result.success ? `🔗 Нагул-реферал: ${referral.targetDomain} (${result.timeSpent}с)${isComplete ? ' → песочница' : ''}` : `⚠️ Нагул-реферал: ${result.error}`, profileId: profile.id });
        return;
      } catch (e) {
        state.addLog({ level: 'error', message: `❌ Ошибка: ${e}`, profileId: profile.id });
      }
    }

    // Web fallback
    await new Promise(resolve => setTimeout(resolve, 3000 + Math.random() * 3000));
    if (!get().workerStatus.isRunning && !get().warmupStatus.isRunning) return;
    const newWarmupCount = profile.warmupCount + 1;
    const isComplete = newWarmupCount >= behaviorSettings.warmupSitesCount;
    set((s) => ({
      profiles: s.profiles.map(p => {
        if (p.id !== profile.id) return p;
        if (isComplete) return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, `referral_${referral.targetDomain}`], status: 'sandbox' as const, sandboxUntil: Date.now() + behaviorSettings.sandboxDuration * 1000 * 2, lastUsed: Date.now() };
        return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, `referral_${referral.targetDomain}`], status: 'new' as const, lastUsed: Date.now() };
      }),
      statistics: { ...s.statistics, profilesWarmedUp: isComplete ? s.statistics.profilesWarmedUp + 1 : s.statistics.profilesWarmedUp, totalVisits: s.statistics.totalVisits + 1 },
    }));
    state.addLog({ level: 'success', message: `🔗 Нагул-реферал (симуляция): ${referral.targetDomain}${isComplete ? ' → песочница' : ''}`, profileId: profile.id });
  } else {
    // Обычный нагул
    // Извлекаем уже посещённые сайты и запросы из cookies профиля
    const visitedSites = profile.cookies.filter(c => c.startsWith('cookie_') || c.startsWith('session_') || c.startsWith('referral_')).map(c => c.replace(/^(cookie_|session_|referral_)/, '').replace(/_\d+$/, ''));
    const warmupSite = getWarmupSite(profile.intentType, profile.customSites, visitedSites);
    const searchQuery = getWarmupQuery(profile.intentType, profile.customQueries, visitedSites);
    set((s) => ({
      profiles: s.profiles.map(p => p.id === profile.id ? { ...p, status: 'warming' as const } : p),
      currentAction: {
        type: 'searching' as const,
        description: `🔍 Нагул [${profile.warmupCount + 1}/${behaviorSettings.warmupSitesCount}]: "${searchQuery}"${proxyInfo}`,
        profileId: profile.id, taskId: null, url: `https://${warmupSite}`, searchQuery, progress: 50,
      },
    }));
    state.addLog({ level: 'info', message: `${source === 'manual' ? '🎯' : '🔄'} Нагул: "${searchQuery}" → ${warmupSite}${proxyInfo}`, profileId: profile.id });

    const api = getElectronAPI();
    if (api) {
      try {
        const result = await api.warmupProfile({ profile: profileData, sites: [warmupSite], proxy: proxyData, searchQuery, intentType: profile.intentType });
        if (result.success) {
          const newWarmupCount = profile.warmupCount + 1;
          const isComplete = newWarmupCount >= behaviorSettings.warmupSitesCount;
          // v10.4: Реальный трафик из Puppeteer
          const wt = result.traffic || { bytesSent: 30000, bytesReceived: 500000, requestCount: 1 };
          set((s) => ({
            profiles: s.profiles.map(p => {
              if (p.id !== profile.id) return p;
              if (isComplete) return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, `cookie_${warmupSite}`], status: 'sandbox' as const, sandboxUntil: Date.now() + behaviorSettings.sandboxDuration * 3600000, lastUsed: Date.now() };
              return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, `cookie_${warmupSite}`], status: 'new' as const, lastUsed: Date.now() };
            }),
            statistics: { ...s.statistics, profilesWarmedUp: isComplete ? s.statistics.profilesWarmedUp + 1 : s.statistics.profilesWarmedUp },
            proxies: proxy ? s.proxies.map(px => {
              if (px.id !== proxy.id) return px;
              const tr = px.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0, lastUpdated: null };
              return { ...px, traffic: { bytesSent: tr.bytesSent + (wt.bytesSent||0), bytesReceived: tr.bytesReceived + (wt.bytesReceived||0), totalBytes: tr.totalBytes + (wt.bytesSent||0) + (wt.bytesReceived||0), requestCount: tr.requestCount + (wt.requestCount||1), lastUpdated: Date.now() } };
            }) : s.proxies,
          }));
          state.addLog({ level: 'success', message: `🍪 Нагул: +${result.cookies || 1} cookies${isComplete ? ` → песочница` : ''}`, profileId: profile.id });
          return;
        }
      } catch (e) {
        state.addLog({ level: 'error', message: `❌ Ошибка: ${e}`, profileId: profile.id });
      }
    }

    // Fallback web simulation
    await new Promise(resolve => setTimeout(resolve, 3000 + Math.random() * 2000));
    if (!get().workerStatus.isRunning && !get().warmupStatus.isRunning) return;

    const newCookie = `session_${warmupSite}_${Date.now()}`;
    const newWarmupCount = profile.warmupCount + 1;
    const isComplete = newWarmupCount >= behaviorSettings.warmupSitesCount;
    const wfEstSent = 20000 + Math.floor(Math.random() * 30000);
    const wfEstReceived = 300000 + Math.floor(Math.random() * 700000);
    set((s) => ({
      profiles: s.profiles.map(p => {
        if (p.id !== profile.id) return p;
        if (isComplete) {
          const sandboxMs = behaviorSettings.sandboxDuration * 1000 * 2;
          return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, newCookie], status: 'sandbox' as const, sandboxUntil: Date.now() + sandboxMs, lastUsed: Date.now() };
        }
        return { ...p, warmupCount: newWarmupCount, cookies: [...p.cookies, newCookie], status: 'new' as const, lastUsed: Date.now() };
      }),
      statistics: { ...s.statistics, profilesWarmedUp: isComplete ? s.statistics.profilesWarmedUp + 1 : s.statistics.profilesWarmedUp },
      proxies: proxy ? s.proxies.map(px => {
        if (px.id !== proxy.id) return px;
        const tr = px.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0, lastUpdated: null };
        return { ...px, traffic: { bytesSent: tr.bytesSent + wfEstSent, bytesReceived: tr.bytesReceived + wfEstReceived, totalBytes: tr.totalBytes + wfEstSent + wfEstReceived, requestCount: tr.requestCount + 1, lastUpdated: Date.now() } };
      }) : s.proxies,
    }));
    state.addLog({ level: 'success', message: `🍪 Cookies собраны${isComplete ? ` → песочница ${behaviorSettings.sandboxDuration}ч` : ''}`, profileId: profile.id });
  }
};

const runManualWarmupStep = async (
  get: () => AppState,
  set: (fn: (state: AppState) => Partial<AppState>) => void,
) => {
  const state = get();
  if (!state.warmupStatus.isRunning) return;
  const { behaviorSettings, warmupStatus } = state;
  checkSandbox(get, set);
  const currentState = get();

  const pendingProfiles = warmupStatus.profileIds
    .map(id => currentState.profiles.find(p => p.id === id))
    .filter((p): p is UserAgentProfile => !!p && p.warmupCount < behaviorSettings.warmupSitesCount && p.status !== 'warming' && p.status !== 'sandbox');

  const inProgressProfiles = warmupStatus.profileIds
    .map(id => currentState.profiles.find(p => p.id === id))
    .filter((p): p is UserAgentProfile => !!p && p.status === 'warming');

  if (pendingProfiles.length === 0 && inProgressProfiles.length === 0) {
    if (currentState.warmupInterval) clearInterval(currentState.warmupInterval);
    set(() => ({ warmupStatus: { ...DEFAULT_WARMUP_STATUS }, warmupInterval: null, currentAction: { ...DEFAULT_ACTION } }));
    currentState.addLog({ level: 'success', message: `✅ Ручной нагул завершён` });
    return;
  }
  if (pendingProfiles.length === 0) return;
  if (inProgressProfiles.length >= behaviorSettings.parallelProfiles) return;

  const profile = pendingProfiles[0];
  performWarmupSimulation(get, set, profile, 'manual');
};

const runSimulationStep = async (
  get: () => AppState,
  set: (fn: (state: AppState) => Partial<AppState>) => void,
) => {
  const state = get();
  if (!state.workerStatus.isRunning) return;
  const { tasks, behaviorSettings, warmupStatus, proxies, scheduleSettings, statistics } = state;
  checkSandbox(get, set);
  get().checkProxyCooldowns();

  // ================================================================
  //  v10.8: РАСПИСАНИЕ + ЛИМИТЫ + АВТОСТОП
  // ================================================================
  if (scheduleSettings.enabled) {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0=Вс
    const hour = now.getHours();

    // Проверка дня недели
    if (!scheduleSettings.activeDays[dayOfWeek]) {
      set((s) => ({ currentAction: { ...s.currentAction, type: 'idle', description: `📅 Сегодня выходной (${['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][dayOfWeek]}). Ожидание...`, progress: 0 } }));
      return;
    }

    // Проверка часов работы
    if (hour < scheduleSettings.startHour || hour >= scheduleSettings.endHour) {
      set((s) => ({ currentAction: { ...s.currentAction, type: 'idle', description: `⏰ Нерабочее время (${scheduleSettings.startHour}:00-${scheduleSettings.endHour}:00). Сейчас ${hour}:00`, progress: 0 } }));
      return;
    }

    // Проверка дневного лимита визитов
    const today = now.toISOString().slice(0, 10);
    const todayVisits = statistics.todayDate === today ? statistics.todayVisits : 0;
    if (todayVisits >= scheduleSettings.maxVisitsPerDay) {
      set((s) => ({ currentAction: { ...s.currentAction, type: 'idle', description: `📊 Дневной лимит: ${todayVisits}/${scheduleSettings.maxVisitsPerDay} визитов. Ожидание до завтра...`, progress: 0 } }));
      return;
    }

    // Автостоп при серии ошибок
    if (statistics.consecutiveErrors >= scheduleSettings.stopAfterConsecutiveErrors) {
      state.addLog({ level: 'error', message: `🛑 Автостоп: ${statistics.consecutiveErrors} ошибок подряд. Проверьте прокси и профили.` });
      // Вызываем stopWorker через setTimeout чтобы не блокировать
      setTimeout(() => get().stopWorker(), 100);
      return;
    }
  }

  const currentState = get();
  const availableProfiles = currentState.profiles.filter(p =>
    (p.status === 'new' || p.status === 'ready') && !warmupStatus.profileIds.includes(p.id)
  );
  const workingProfiles = currentState.profiles.filter(p => p.status === 'working' || p.status === 'warming');

  if (workingProfiles.length >= behaviorSettings.parallelProfiles) return;
  if (availableProfiles.length === 0) {
    const sandboxCount = currentState.profiles.filter(p => p.status === 'sandbox').length;
    if (sandboxCount > 0 && workingProfiles.length === 0) {
      set((s) => ({
        currentAction: { ...s.currentAction, type: 'idle', description: `⏳ ${sandboxCount} профилей в песочнице. Ожидание...`, progress: 0 },
      }));
    }
    return;
  }

  const profile = availableProfiles[Math.floor(Math.random() * availableProfiles.length)];

  // Профиль ещё не нагулял
  if (profile.warmupCount < behaviorSettings.warmupSitesCount) {
    await performWarmupSimulation(get, set, profile, 'worker');
    return;
  }

  // Профиль готов — выполняем задачу
  const enabledTasks = tasks.filter(t => t.enabled);
  if (enabledTasks.length === 0) {
    set((s) => ({
      currentAction: { ...s.currentAction, type: 'idle', description: 'Нет активных задач', progress: 0 }
    }));
    return;
  }

  // Выбор задачи с учётом приоритета (weighted random)
  const totalWeight = enabledTasks.reduce((sum, t) => sum + (t.priority || 5), 0);
  let r = Math.random() * totalWeight;
  let task = enabledTasks[0];
  for (const t of enabledTasks) {
    r -= (t.priority || 5);
    if (r <= 0) { task = t; break; }
  }
  let proxy = getProxyForProfile(profile, proxies, behaviorSettings.useProxies, scheduleSettings, statistics.proxyVisitsToday);

  if (behaviorSettings.useProxies && !proxy) {
    // Нет доступных прокси — пробуем проверить неактивные
    const inactiveProxies = proxies.filter(p => p.status === 'inactive');
    if (inactiveProxies.length > 0) {
      state.addLog({ level: 'info', message: `🔍 Все прокси неактивны — проверяю ${inactiveProxies.length} прокси...` });
      set((s) => ({ currentAction: { ...s.currentAction, type: 'idle', description: `🔍 Проверка прокси... (${inactiveProxies.length} неактивны)`, progress: 0 } }));

      const api = getElectronAPI();
      if (api) {
        for (const p of inactiveProxies) {
          if (!get().workerStatus.isRunning) return;
          try {
            const result = await api.checkProxyDetailed({
              address: p.address, port: p.port, login: p.login, password: p.password, type: p.type
            });
            if (result.success) {
              set((s) => ({
                proxies: s.proxies.map(px => px.id === p.id ? {
                  ...px, status: 'active' as const, lastCheck: Date.now(),
                  ip: result.ip, latency: result.latency,
                  country: result.country || px.country,
                } : px),
              }));
              state.addLog({ level: 'success', message: `✅ Прокси ${p.address}:${p.port} восстановлен (${result.ip}, ${result.latency}ms${result.country ? ', ' + result.country : ''})` });
              // Пробуем взять этот прокси
              proxy = get().proxies.find(px => px.id === p.id) || null;
              if (proxy) break;
            } else {
              state.addLog({ level: 'warn', message: `⚠️ Прокси ${p.address}:${p.port} всё ещё неактивен: ${result.error}` });
            }
          } catch {}
        }
      }

      // Если прокси так и не нашли
      if (!proxy) {
        state.addLog({ level: 'error', message: `❌ Нет доступных прокси после проверки. Ожидаю...` });
        set((s) => ({ currentAction: { ...s.currentAction, type: 'idle', description: `⏳ Все прокси неактивны. Повторная проверка через 60с...`, progress: 0 } }));
        return;
      }
    } else {
      state.addLog({ level: 'error', message: `❌ Нет прокси (лимит или пусто)`, profileId: profile.id });
      return;
    }
  }

  // Детальная проверка выбранного прокси если давно не проверяли (>30 мин)
  if (proxy && behaviorSettings.useProxies) {
    const lastCheck = proxy.lastCheck || 0;
    const checkAge = Date.now() - lastCheck;
    if (checkAge > 30 * 60 * 1000) { // 30 минут
      const api = getElectronAPI();
      if (api) {
        state.addLog({ level: 'info', message: `🔍 Проверка прокси ${proxy.address}:${proxy.port} (${Math.round(checkAge / 60000)} мин назад)...` });
        try {
          const result = await api.checkProxyDetailed({
            address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type
          });
          if (result.success) {
            set((s) => ({
              proxies: s.proxies.map(p => p.id === proxy!.id ? {
                ...p, status: 'active' as const, lastCheck: Date.now(),
                ip: result.ip, latency: result.latency,
                country: result.country || p.country,
              } : p),
            }));
            state.addLog({ level: 'success', message: `✅ Прокси ОК: ${result.ip} ${result.latency}ms${result.country ? ' ' + result.country : ''}${result.proxyType ? ' ' + result.proxyType : ''}` });
          } else {
            set((s) => ({
              proxies: s.proxies.map(p => p.id === proxy!.id ? { ...p, status: 'inactive' as const, lastCheck: Date.now() } : p),
            }));
            state.addLog({ level: 'error', message: `❌ Прокси ${proxy.address}:${proxy.port} неактивен: ${result.error}. Пропуск.` });
            return;
          }
        } catch (e) {
          state.addLog({ level: 'warn', message: `⚠️ Ошибка проверки прокси: ${e}` });
        }
      }
    }
  }

  const proxyInfo = proxy ? ` через ${proxy.address}:${proxy.port}` : ' (без прокси)';
  // v5.2: Исключаем отключённые фразы
  const activePhrasesForTask = task.searchPhrases.filter(p => !(task.phraseStats?.[p]?.disabled));
  if (activePhrasesForTask.length === 0) {
    state.addLog({ level: 'warn', message: `⚠️ Все фразы отключены для ${task.targetUrl}`, taskId: task.id });
    return;
  }
  const phrase = activePhrasesForTask[Math.floor(Math.random() * activePhrasesForTask.length)];
  const chosenEngine = task.searchEngine === 'both' ? get().getPreferredEngine(task.id) : task.searchEngine;
  const engineLabel = chosenEngine === 'yandex' ? 'Яндекс' : 'Google';
  const profileShortId = profile.id.slice(0, 6);

  set((s) => ({
    profiles: s.profiles.map(p => p.id === profile.id ? { ...p, status: 'working' as const } : p),
    currentAction: {
      type: 'searching', description: `🔍 ${engineLabel}: "${phrase}"${proxyInfo}`,
      profileId: profile.id, taskId: task.id,
      url: chosenEngine === 'yandex' ? 'https://yandex.ru/search' : 'https://www.google.com/search',
      searchQuery: phrase, progress: 10,
    },
  }));
  state.addLog({ level: 'info', message: `🔍 [${profileShortId}] ${engineLabel}: "${phrase}" → ${task.targetUrl}${proxyInfo}${task.competitorSurfing ? ` | 👥${task.competitorCount} конк.` : ''}`, profileId: profile.id, taskId: task.id });

  const api = getElectronAPI();
  if (api) {
    try {
      const result = await api.runSearchTask({
        profile: { id: profile.id, userAgent: profile.userAgent, resolution: profile.resolution, language: profile.language },
        task: {
          targetUrl: task.targetUrl, searchPhrases: [phrase], searchEngine: chosenEngine,
          minTimeOnSite: task.minTimeOnSite, maxTimeOnSite: task.maxTimeOnSite, maxSearchPages: task.maxSearchPages,
          // Конкурентный серфинг
          competitorSurfing: task.competitorSurfing || false,
          competitorCount: task.competitorCount || 2,
          competitorMinTime: task.competitorMinTime || 3,
          competitorMaxTime: task.competitorMaxTime || 8,
          competitorExclude: task.competitorExclude || [],
          // Алиса AI
          aliceEnabled: task.aliceEnabled || false,
          alicePercent: task.alicePercent || 20,
          alicePrompt: task.alicePrompt || '',
        },
        proxy: proxy ? { address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type } : null,
        behaviorSettings,
      });
      set((s) => ({
        profiles: s.profiles.map(p => p.id === profile.id ? { ...p, status: 'ready' as const, lastUsed: Date.now(), totalVisits: (p.totalVisits || 0) + (result.success ? 1 : 0), diskCookiesCount: (p.diskCookiesCount || 0) + (result.cookies || 0) } : p),
        tasks: s.tasks.map(t => t.id === task.id ? { ...t, completedRuns: t.completedRuns + (result.success ? 1 : 0) } : t),
        workerStatus: { ...s.workerStatus, completedTasks: s.workerStatus.completedTasks + (result.success ? 1 : 0) },
        statistics: result.success ? { ...s.statistics, totalVisits: s.statistics.totalVisits + 1, totalTimeSpent: s.statistics.totalTimeSpent + (result.timeSpent || 0), sessionsCompleted: s.statistics.sessionsCompleted + 1, lastRunDate: Date.now() } : s.statistics,
        currentAction: { type: 'idle', description: result.success ? `✅ Визит завершён` : `⚠️ ${result.error}`, profileId: null, taskId: null, url: null, searchQuery: null, progress: 100 },
        // v10.4: Реальный трафик из Puppeteer CDP Network
        proxies: proxy && result.success ? s.proxies.map(p => {
          if (p.id !== proxy.id) return p;
          const traffic = p.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0, lastUpdated: null };
          const rt = result.traffic || { bytesSent: 50000, bytesReceived: 800000, requestCount: 1 };
          return { ...p, traffic: {
            bytesSent: traffic.bytesSent + (rt.bytesSent || 0),
            bytesReceived: traffic.bytesReceived + (rt.bytesReceived || 0),
            totalBytes: traffic.totalBytes + (rt.bytesSent || 0) + (rt.bytesReceived || 0),
            requestCount: traffic.requestCount + (rt.requestCount || 1),
            lastUpdated: Date.now(),
          } };
        }) : s.proxies,
      }));
      state.addLog({ level: result.success ? 'success' : 'warn', message: result.success ? `✅ Визит на ${task.targetUrl} завершён` : `⚠️ ${result.error}`, profileId: profile.id, taskId: task.id });
	  // ✅ v5.2: Записываем статистику фразы
      get().recordPhraseResult(task.id, phrase, result.success, false, result.timeSpent || 0);
	  // ✅ v5.3: Записываем для адаптивного поведения
	  // ✅ v5.4: Записываем использование прокси
      if (proxy) {
        get().recordProxyUse(proxy.id);
        if (result.success) {
          get().recordProxySuccess(proxy.id);
        }
      }
      get().recordVisitResult({
        taskId: task.id,
        phrase,
        engine: chosenEngine as 'yandex' | 'google',
        timeOnSite: result.timeSpent || 0,
        found: result.success,
        profileId: profile.id,
        proxyId: proxy?.id,
        pageDepth: 1,
      });
	  
      // Записываем в дневную статистику
      get().recordDailyVisit(proxy?.id, !result.success);
      // Авторотация UA
      const st = get();
      if (st.autoRotateUA && result.success && profile.totalVisits > 0 && profile.totalVisits % (st.rotateUAInterval || 20) === 0) {
        st.rotateProfileUA(profile.id);
        st.addLog({ level: 'info', message: `🔄 UA ротация для профиля [${profile.id.slice(0,6)}] после ${profile.totalVisits} визитов` });
      }
      // Telegram при ошибке
      if (!result.success && st.apiSettings.telegramEnabled && st.apiSettings.telegramOnError) {
        st.sendTelegramNotification(`❌ <b>Ошибка</b>\nЗадача: ${task.targetUrl}\nОшибка: ${result.error}\nОшибок подряд: ${st.statistics.consecutiveErrors}`);
      }
      return;
    } catch (e) {
      state.addLog({ level: 'error', message: `❌ Ошибка: ${e}`, profileId: profile.id });
      get().recordDailyVisit(proxy?.id, true);
    }
  }

  // Web fallback — поисковый
  setTimeout(() => {
    const s = get();
    if (!s.workerStatus.isRunning) return;
    set((state) => ({
      currentAction: { ...state.currentAction, type: 'navigating', description: `📄 Переход на ${task.targetUrl}`, url: `https://${task.targetUrl}`, progress: 25 },
    }));
    state.addLog({ level: 'info', message: `📄 Найден: ${task.targetUrl}`, profileId: profile.id });

    const adaptiveRange = get().getAdaptiveTimeRange(task.id);
    const timeOnSite = adaptiveRange.min + Math.random() * (adaptiveRange.max - adaptiveRange.min);
    setTimeout(() => {
      // Web-режим: оценочный трафик (нет Puppeteer)
      const estSent = 30000 + Math.floor(Math.random() * 40000);
      const estReceived = 500000 + Math.floor(Math.random() * 1500000);
      set((s) => ({
        profiles: s.profiles.map(p => p.id === profile.id ? { ...p, status: 'ready' as const, lastUsed: Date.now(), totalVisits: (p.totalVisits || 0) + 1 } : p),
        tasks: s.tasks.map(t => t.id === task.id ? { ...t, completedRuns: t.completedRuns + 1 } : t),
        workerStatus: { ...s.workerStatus, completedTasks: s.workerStatus.completedTasks + 1 },
        statistics: { ...s.statistics, totalVisits: s.statistics.totalVisits + 1, totalTimeSpent: s.statistics.totalTimeSpent + Math.round(timeOnSite), sessionsCompleted: s.statistics.sessionsCompleted + 1, lastRunDate: Date.now() },
        currentAction: { type: 'idle', description: `✅ Визит завершён (${Math.round(timeOnSite)}с)`, profileId: null, taskId: null, url: null, searchQuery: null, progress: 100 },
        proxies: proxy ? s.proxies.map(p => {
          if (p.id !== proxy.id) return p;
          const traffic = p.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0, lastUpdated: null };
          return { ...p, traffic: { bytesSent: traffic.bytesSent + estSent, bytesReceived: traffic.bytesReceived + estReceived, totalBytes: traffic.totalBytes + estSent + estReceived, requestCount: traffic.requestCount + 1, lastUpdated: Date.now() } };
        }) : s.proxies,
      }));
      state.addLog({ level: 'success', message: `✅ Визит на ${task.targetUrl} завершён (${Math.round(timeOnSite)}с)`, profileId: profile.id, taskId: task.id });
    }, timeOnSite * 100);
  }, 1500 + Math.random() * 1000);
};

// ============================================
// STORE
// ============================================

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      proxies: [],
      proxyGroups: [],
      profiles: [],
      tasks: [],
      referralLinks: [],
      logs: [],
      behaviorSettings: DEFAULT_BEHAVIOR,
      apiSettings: DEFAULT_API,
      workerStatus: { activeProfiles: 0, totalTasks: 0, completedTasks: 0, isRunning: false, startedAt: null },
      warmupStatus: DEFAULT_WARMUP_STATUS,
      statistics: DEFAULT_STATISTICS,
      currentAction: DEFAULT_ACTION,
      activeTab: 'dashboard',
      simulationInterval: null,
      warmupInterval: null,

      scheduleSettings: DEFAULT_SCHEDULE,

      setActiveTab: (tab) => set({ activeTab: tab }),
      updateScheduleSettings: (settings) => set((state) => ({
        scheduleSettings: { ...state.scheduleSettings, ...settings },
      })),
      recordDailyVisit: (proxyId, isError) => set((state) => {
        const today = new Date().toISOString().slice(0, 10);
        const stats = { ...state.statistics };

        // Сброс дневного счётчика при смене дня
        if (stats.todayDate !== today) {
          // Сохраняем вчерашнюю статистику в историю
          if (stats.todayDate && stats.todayVisits > 0) {
            const existing = stats.dailyHistory.find(d => d.date === stats.todayDate);
            if (!existing) {
              stats.dailyHistory = [{
                date: stats.todayDate, visits: stats.todayVisits,
                directVisits: 0, referralVisits: 0, competitorVisits: 0,
                timeSpent: 0, profilesUsed: 0, proxiesUsed: Object.keys(stats.proxyVisitsToday).length,
                captchasSolved: 0, errors: stats.consecutiveErrors, trafficBytes: 0,
              }, ...stats.dailyHistory].slice(0, 90); // 90 дней
            }
          }
          stats.todayDate = today;
          stats.todayVisits = 0;
          stats.proxyVisitsToday = {};
          stats.consecutiveErrors = 0;
        }

        if (isError) {
          stats.consecutiveErrors++;
        } else {
          stats.consecutiveErrors = 0;
          stats.todayVisits++;
          if (proxyId) {
            stats.proxyVisitsToday[proxyId] = (stats.proxyVisitsToday[proxyId] || 0) + 1;
          }
        }

        return { statistics: stats };
      }),

      // PROXIES
      addProxy: (proxy) => set((state) => ({
        proxies: [...state.proxies, { ...proxy, id: uuidv4(), status: 'active' as const, traffic: { ...DEFAULT_TRAFFIC } }],
      })),
      removeProxy: (id) => set((state) => ({
        proxies: state.proxies.filter((p) => p.id !== id),
        profiles: state.profiles.map(p => p.proxyId === id ? { ...p, proxyId: null } : p),
      })),
      updateProxy: (id, data) => set((state) => ({
        proxies: state.proxies.map((p) => (p.id === id ? { ...p, ...data } : p)),
      })),
      importProxies: (text, type) => {
        const lines = text.split('\n').filter((l) => l.trim());
        const newProxies: Proxy[] = lines.map((line) => {
          const parts = line.trim().split(':');
          return { id: uuidv4(), address: parts[0] || '', port: parts[1] || '', login: parts[2] || '', password: parts[3] || '', type, status: 'active' as const, traffic: { ...DEFAULT_TRAFFIC } };
        });
        set((state) => ({ proxies: [...state.proxies, ...newProxies] }));
        get().addLog({ level: 'success', message: `✅ Импортировано ${newProxies.length} прокси (${type.toUpperCase()})` });
      },
      clearProxies: () => {
        set((state) => ({ proxies: [], profiles: state.profiles.map(p => ({ ...p, proxyId: null })) }));
        get().addLog({ level: 'info', message: '🗑 Все прокси удалены' });
      },
      checkProxy: async (id) => {
        const state = get();
        const proxy = state.proxies.find(p => p.id === id);
        if (!proxy) return;
        set((s) => ({ proxies: s.proxies.map(p => p.id === id ? { ...p, status: 'checking' as const } : p) }));
        state.addLog({ level: 'info', message: `🔍 Проверка прокси ${proxy.address}:${proxy.port}...` });

        const api = getElectronAPI();
        if (api) {
          try {
            const result = await api.checkProxy({ address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type });
            let detectedCountry = proxy.country;
            if (result.success && result.ip && !proxy.country) {
              try { detectedCountry = await detectCountryByIP(result.ip) || undefined; } catch {}
            }
            set((s) => ({
              proxies: s.proxies.map(p => p.id === id ? { ...p, status: result.success ? 'active' as const : 'inactive' as const, lastCheck: Date.now(), ip: result.ip, latency: result.latency, country: detectedCountry || p.country } : p),
            }));
            const countryInfo = detectedCountry ? `, страна: ${detectedCountry}` : '';
            state.addLog({ level: result.success ? 'success' : 'error', message: result.success ? `✅ Прокси ${proxy.address}:${proxy.port} работает (IP: ${result.ip}${countryInfo})` : `❌ Прокси ${proxy.address}:${proxy.port} не работает: ${result.error}` });
          } catch {
            set((s) => ({ proxies: s.proxies.map(p => p.id === id ? { ...p, status: 'inactive' as const } : p) }));
          }
        } else {
          await new Promise(r => setTimeout(r, 1000));
          let detectedCountry = proxy.country;
          if (!detectedCountry) { try { detectedCountry = await detectCountryByIP(proxy.address) || undefined; } catch {} }
          set((s) => ({
            proxies: s.proxies.map(p => p.id === id ? { ...p, status: Math.random() > 0.2 ? 'active' as const : 'inactive' as const, lastCheck: Date.now(), country: detectedCountry || p.country } : p),
          }));
          const countryInfo = detectedCountry ? ` (страна: ${detectedCountry})` : '';
          state.addLog({ level: 'warn', message: `⚠️ Симуляция проверки${countryInfo}. Для реальной — Desktop версия` });
        }
      },
      checkAllProxies: async () => {
        const state = get();
        state.addLog({ level: 'info', message: `🔍 Проверка ${state.proxies.length} прокси...` });
        for (const proxy of state.proxies) {
          await get().checkProxy(proxy.id);
        }
        const active = get().proxies.filter(p => p.status === 'active').length;
        state.addLog({ level: 'success', message: `✅ Проверка завершена: ${active}/${state.proxies.length} активных` });
      },

      // PROFILES
      addProfile: (profile) => set((state) => ({
        profiles: [...state.profiles, { ...profile, id: uuidv4(), createdAt: Date.now(), lastUsed: null, warmupCount: 0, cookies: [], diskCookiesCount: 0, cookieDomains: 0, totalVisits: 0, intentType: (profile as any).intentType || 'mixed' as IntentType }],
      })),
      removeProfile: (id) => set((state) => ({
        profiles: state.profiles.filter((p) => p.id !== id),
      })),
      updateProfile: (id, data) => set((state) => ({
        profiles: state.profiles.map((p) => (p.id === id ? { ...p, ...data } : p)),
      })),
      importUserAgents: (text) => {
        const lines = text.split('\n').filter((l) => l.trim());
        const { proxies, behaviorSettings } = get();
        const useProxies = behaviorSettings.useProxies && proxies.length > 0;
        const activeProxies = proxies.filter(p => p.status === 'active');
        const newProfiles: UserAgentProfile[] = lines.map((line, i) => {
          const assignedProxy = useProxies && activeProxies.length > 0 ? activeProxies[i % activeProxies.length] : null;
          const geoLocale = assignedProxy?.country ? getLocaleByCountry(assignedProxy.country) : null;
          return {
            id: uuidv4(), userAgent: line.trim(), proxyId: assignedProxy?.id || null, cookies: [], status: 'new' as const, sandboxUntil: null, warmupCount: 0, createdAt: Date.now(), lastUsed: null,
            resolution: RESOLUTIONS[Math.floor(Math.random() * RESOLUTIONS.length)],
            language: geoLocale ? geoLocale.language : LANGUAGES[Math.floor(Math.random() * 2)],
            platform: PLATFORMS[Math.floor(Math.random() * PLATFORMS.length)],
            diskCookiesCount: 0, cookieDomains: 0, totalVisits: 0,
            intentType: 'mixed' as IntentType,
            gender: GENDERS[Math.floor(Math.random() * GENDERS.length)],
            ageGroup: AGE_GROUPS[Math.floor(Math.random() * AGE_GROUPS.length)],
            name: (() => { const g = Math.random() < 0.5 ? 'male' : 'female'; return g === 'male' ? MALE_NAMES[Math.floor(Math.random() * MALE_NAMES.length)] : FEMALE_NAMES[Math.floor(Math.random() * FEMALE_NAMES.length)]; })(),
          };
        });
        set((state) => ({ profiles: [...state.profiles, ...newProfiles] }));
        const proxyMsg = useProxies && activeProxies.length > 0 ? ` (привязано к ${activeProxies.length} прокси)` : '';
        get().addLog({ level: 'success', message: `✅ Импортировано ${newProfiles.length} профилей${proxyMsg}` });
      },
      generateProfiles: (count) => {
        const { proxies, behaviorSettings } = get();
        const useProxies = behaviorSettings.useProxies && proxies.length > 0;
        const activeProxies = proxies.filter(p => p.status === 'active');
        const intentTypes: IntentType[] = ['mixed', 'buyer', 'news', 'researcher', 'entertainer', 'local'];
        const newProfiles: UserAgentProfile[] = Array.from({ length: count }, (_, i) => {
          const assignedProxy = useProxies && activeProxies.length > 0 ? activeProxies[i % activeProxies.length] : null;
          const geoLocale = assignedProxy?.country ? getLocaleByCountry(assignedProxy.country) : null;
          return {
            id: uuidv4(),
            userAgent: SAMPLE_USER_AGENTS[Math.floor(Math.random() * SAMPLE_USER_AGENTS.length)],
            proxyId: assignedProxy?.id || null, cookies: [], status: 'new' as const, sandboxUntil: null, warmupCount: 0, createdAt: Date.now(), lastUsed: null,
            resolution: RESOLUTIONS[Math.floor(Math.random() * RESOLUTIONS.length)],
            language: geoLocale ? geoLocale.language : LANGUAGES[Math.floor(Math.random() * 2)],
            platform: PLATFORMS[Math.floor(Math.random() * PLATFORMS.length)],
            diskCookiesCount: 0, cookieDomains: 0, totalVisits: 0,
            intentType: intentTypes[i % intentTypes.length],
            gender: GENDERS[i % GENDERS.length],
            ageGroup: AGE_GROUPS[i % AGE_GROUPS.length],
            name: (i % 2 === 0)
              ? MALE_NAMES[Math.floor(Math.random() * MALE_NAMES.length)]
              : FEMALE_NAMES[Math.floor(Math.random() * FEMALE_NAMES.length)],
          };
        });
        set((state) => ({ profiles: [...state.profiles, ...newProfiles] }));
        const proxyMsg = useProxies && activeProxies.length > 0 ? ` с ${activeProxies.length} прокси` : ' без прокси';
        get().addLog({ level: 'success', message: `✅ Сгенерировано ${count} профилей${proxyMsg}` });
      },
      releaseFromSandbox: (id: string) => {
        set((state) => ({
          profiles: state.profiles.map(p => p.id === id && p.status === 'sandbox' ? { ...p, status: 'ready' as const, sandboxUntil: null } : p),
        }));
        get().addLog({ level: 'success', message: '✅ Профиль принудительно выведен из песочницы', profileId: id });
      },
      checkSandboxTimers: () => {
        const now = Date.now();
        const state = get();
        let changed = false;
        const updatedProfiles = state.profiles.map(p => {
          if (p.status === 'sandbox' && p.sandboxUntil && p.sandboxUntil <= now) { changed = true; return { ...p, status: 'ready' as const, sandboxUntil: null }; }
          return p;
        });
        if (changed) set({ profiles: updatedProfiles });
      },
      clearProfiles: () => set({ profiles: [] }),

      // TASKS
      addTask: (task) => set((state) => ({
        tasks: [...state.tasks, { ...task, id: uuidv4(), completedRuns: 0, status: 'idle' as const }],
      })),
      removeTask: (id) => set((state) => ({
        tasks: state.tasks.filter((t) => t.id !== id),
      })),
      updateTask: (id, data) => set((state) => ({
        tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...data } : t)),
      })),

      // REFERRAL LINKS
      addReferralLink: (link) => set((state) => ({
        referralLinks: [...state.referralLinks, { ...link, id: uuidv4() }],
      })),
      removeReferralLink: (id) => set((state) => ({
        referralLinks: state.referralLinks.filter((l) => l.id !== id),
      })),
      updateReferralLink: (id, data) => set((state) => ({
        referralLinks: state.referralLinks.map((l) => (l.id === id ? { ...l, ...data } : l)),
      })),
      clearReferralLinks: () => set({ referralLinks: [] }),

      // SOCIAL ACCOUNTS
      socialAccounts: [],
      socialTasks: [],
      addSocialAccount: (account) => set((state) => ({
        socialAccounts: [...state.socialAccounts, {
          ...account, id: uuidv4(), status: 'active' as const,
          lastLogin: null, lastUsed: null, totalVisits: 0,
          todayVisits: 0, todayDate: null, cooldownUntil: null,
          createdAt: Date.now(),
        }],
      })),
      removeSocialAccount: (id) => set((state) => ({
        socialAccounts: (state.socialAccounts || []).filter(a => a.id !== id),
        socialTasks: (state.socialTasks || []).map(t => ({ ...t, accountIds: (t.accountIds || []).filter(aid => aid !== id) })),
      })),
      updateSocialAccount: (id, data) => set((state) => ({
        socialAccounts: (state.socialAccounts || []).map(a => a.id === id ? { ...a, ...data } : a),
      })),
      addSocialTask: (task) => set((state) => ({
        socialTasks: [...(state.socialTasks || []), { ...task, id: uuidv4(), completedRuns: 0 }],
      })),
      removeSocialTask: (id) => set((state) => ({
        socialTasks: (state.socialTasks || []).filter(t => t.id !== id),
      })),
      updateSocialTask: (id, data) => set((state) => ({
        socialTasks: (state.socialTasks || []).map(t => t.id === id ? { ...t, ...data } : t),
      })),

      // PROXY TRAFFIC
      updateProxyTraffic: (id, bytesSent, bytesReceived) => set((state) => ({
        proxies: state.proxies.map(p => {
          if (p.id !== id) return p;
          const traffic = p.traffic || { ...DEFAULT_TRAFFIC };
          return {
            ...p,
            traffic: {
              bytesSent: traffic.bytesSent + bytesSent,
              bytesReceived: traffic.bytesReceived + bytesReceived,
              totalBytes: traffic.totalBytes + bytesSent + bytesReceived,
              requestCount: traffic.requestCount + 1,
              lastUpdated: Date.now(),
            },
          };
        }),
      })),
      resetProxyTraffic: (id) => set((state) => ({
        proxies: state.proxies.map(p => p.id === id ? { ...p, traffic: { ...DEFAULT_TRAFFIC } } : p),
      })),
      resetAllProxyTraffic: () => set((state) => ({
        proxies: state.proxies.map(p => ({ ...p, traffic: { ...DEFAULT_TRAFFIC } })),
      })),

      // PROXY GROUPS
      addProxyGroup: (name, color) => set((state) => ({
        proxyGroups: [...state.proxyGroups, {
          id: uuidv4(),
          name,
          color: color || ['#06b6d4', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#3b82f6', '#ec4899', '#f97316'][state.proxyGroups.length % 8],
          createdAt: Date.now(),
        }],
      })),
      removeProxyGroup: (id) => set((state) => ({
        proxyGroups: state.proxyGroups.filter(g => g.id !== id),
        proxies: state.proxies.map(p => p.groupId === id ? { ...p, groupId: undefined } : p),
      })),
      updateProxyGroup: (id, data) => set((state) => ({
        proxyGroups: state.proxyGroups.map(g => g.id === id ? { ...g, ...data } : g),
      })),
      setProxyGroup: (proxyId, groupId) => set((state) => ({
        proxies: state.proxies.map(p => p.id === proxyId ? { ...p, groupId } : p),
      })),
      setProxiesGroup: (proxyIds, groupId) => set((state) => ({
        proxies: state.proxies.map(p => proxyIds.includes(p.id) ? { ...p, groupId } : p),
      })),

      // SETTINGS
      updateBehaviorSettings: (settings) => set((state) => ({
        behaviorSettings: { ...state.behaviorSettings, ...settings },
      })),
      updateApiSettings: (settings) => set((state) => ({
        apiSettings: { ...state.apiSettings, ...settings },
      })),

      // WORKER
      startWorker: async () => {
        const state = get();
        if (state.tasks.length === 0) { state.addLog({ level: 'error', message: '❌ Нет задач для выполнения' }); return; }
        if (state.profiles.length === 0) { state.addLog({ level: 'error', message: '❌ Нет профилей' }); return; }

        const activeProxies = state.proxies.filter(p => p.status === 'active');
        const proxyMode = state.behaviorSettings.useProxies
          ? (activeProxies.length > 0 ? `с ${activeProxies.length} прокси` : '⚠️ прокси не загружены!')
          : 'без прокси (локальный IP)';

        const api = getElectronAPI();
        const isElectron = !!api;

        set({
          workerStatus: { ...state.workerStatus, isRunning: true, startedAt: Date.now(), totalTasks: state.tasks.length, completedTasks: 0 },
          currentAction: { type: 'idle', description: 'Запуск...', profileId: null, taskId: null, url: null, searchQuery: null, progress: 0 },
        });

        state.addLog({ level: 'info', message: `🚀 Воркер запущен — ${proxyMode}` });
        state.addLog({ level: 'info', message: `📊 Профилей: ${state.profiles.length}, Задач: ${state.tasks.filter(t => t.enabled).length}` });

        if (isElectron) {
          state.addLog({ level: 'info', message: '🖥️ Desktop режим — реальный браузер Puppeteer' });
		           // ✅ v5.0: Подписка на результаты решения капчей из Electron
          if (api.onCaptchaResult) {
            api.onCaptchaResult((data: any) => {
             if (data && typeof data.success === 'boolean') {
                get().recordCaptchaResult(data.success, data.type || 'unknown', data.cost || 0, data.solveTime || 0, data.taskUrl, data.error);
                // ✅ v5.4: Записываем капчу на текущий прокси
                const currentAction = get().currentAction;
                if (currentAction.profileId) {
                  const profile = get().profiles.find(p => p.id === currentAction.profileId);
                  if (profile?.proxyId) {
                    get().recordProxyCaptcha(profile.proxyId);
                  }
                }
              }
            });
          }

          // v10.12: Детальная проверка ВСЕХ прокси при запуске
          if (state.behaviorSettings.useProxies && state.proxies.length > 0) {
            state.addLog({ level: 'info', message: `🔍 Проверка ${state.proxies.length} прокси перед стартом...` });
            set((s) => ({ currentAction: { ...s.currentAction, description: `🔍 Проверка прокси... 0/${state.proxies.length}` } }));

            let checked = 0;
            let activeCount = 0;
            for (const p of state.proxies) {
              try {
                const result = await api.checkProxyDetailed({
                  address: p.address, port: p.port, login: p.login, password: p.password, type: p.type
                });
                checked++;
                set((s) => ({
                  currentAction: { ...s.currentAction, description: `🔍 Проверка прокси... ${checked}/${state.proxies.length}` },
                  proxies: s.proxies.map(px => px.id === p.id ? {
                    ...px,
                    status: result.success ? 'active' as const : 'inactive' as const,
                    lastCheck: Date.now(),
                    ip: result.success ? result.ip : px.ip,
                    latency: result.success ? result.latency : px.latency,
                    country: (result.success && result.country) ? result.country : px.country,
                  } : px),
                }));
                if (result.success) {
                  activeCount++;
                  state.addLog({ level: 'success', message: `✅ ${p.address}:${p.port} → ${result.ip} ${result.latency}ms${result.country ? ' ' + result.country : ''}${result.proxyType ? ' [' + result.proxyType + ']' : ''}` });
                } else {
                  state.addLog({ level: 'warn', message: `❌ ${p.address}:${p.port} → ${result.error}` });
                }
              } catch (e) {
                checked++;
                state.addLog({ level: 'error', message: `❌ ${p.address}:${p.port} → ошибка: ${e}` });
              }
            }

            state.addLog({ level: 'info', message: `📊 Прокси: ${activeCount}/${state.proxies.length} активных` });

            if (activeCount === 0) {
              state.addLog({ level: 'error', message: '❌ Нет активных прокси! Проверьте настройки прокси.' });
              set((s) => ({ workerStatus: { ...s.workerStatus, isRunning: false, startedAt: null }, currentAction: { ...s.currentAction, type: 'idle', description: '❌ Нет активных прокси', progress: 0 } }));
              return;
            }

            state.addLog({ level: 'info', message: `🌐 Режим прокси: ${activeCount} активных прокси` });
          } else if (state.behaviorSettings.useProxies && state.proxies.length === 0) {
            state.addLog({ level: 'error', message: '❌ Включён режим прокси, но прокси не загружены!' });
            set((s) => ({ workerStatus: { ...s.workerStatus, isRunning: false, startedAt: null } }));
            return;
          } else {
            state.addLog({ level: 'warn', message: '⚠️ Режим без прокси — все запросы идут с вашего IP' });
          }
          try {
            const result = await api.startAutomation({ rucaptchaApiKey: state.apiSettings.rucaptchaEnabled ? state.apiSettings.rucaptchaApiKey : null });
            if (result.success) { state.addLog({ level: 'success', message: '✅ Автоматизация активирована' }); }
            else { state.addLog({ level: 'error', message: `❌ Ошибка: ${result.error}` }); }
          } catch (e) { state.addLog({ level: 'error', message: `❌ Ошибка: ${e}` }); }
        } else {
          state.addLog({ level: 'warn', message: '⚠️ Веб-режим — посещения НЕ РЕАЛЬНЫЕ.' });
        }

        const intervalId = window.setInterval(() => {
          runSimulationStep(get, set);
        }, isElectron ? 5000 : 3000);
        set({ simulationInterval: intervalId });
        setTimeout(() => runSimulationStep(get, set), 500);
      },

      stopWorker: async () => {
        const state = get();
        if (state.simulationInterval) clearInterval(state.simulationInterval);
        const api = getElectronAPI();
        if (api && !state.warmupStatus.isRunning) {
          try { await api.stopAutomation(); } catch (e) { console.error('Error stopping:', e); }
        }
        set((s) => ({
          workerStatus: { ...s.workerStatus, isRunning: false, startedAt: null },
          simulationInterval: null,
          currentAction: s.warmupStatus.isRunning ? s.currentAction : DEFAULT_ACTION,
          profiles: s.profiles.map(p =>
            (p.status === 'working' || (p.status === 'warming' && !s.warmupStatus.profileIds.includes(p.id)))
              ? { ...p, status: p.warmupCount >= s.behaviorSettings.warmupSitesCount ? ('ready' as const) : ('new' as const) }
              : p
          ),
        }));
        get().addLog({ level: 'warn', message: '⏹ Воркер остановлен' });
      },

      startWarmupForProfiles: async (profileIds: string[]) => {
        const state = get();
        if (state.warmupStatus.isRunning) { state.addLog({ level: 'warn', message: '⚠️ Нагул уже запущен' }); return; }
        if (profileIds.length === 0) { state.addLog({ level: 'error', message: '❌ Не выбрано профилей' }); return; }

        const eligibleIds = profileIds.filter(id => {
          const p = state.profiles.find(pp => pp.id === id);
          if (!p) return false;
          if (p.warmupCount >= state.behaviorSettings.warmupSitesCount) return false;
          if (p.status === 'working' || p.status === 'sandbox') return false;
          return true;
        });
        if (eligibleIds.length === 0) { state.addLog({ level: 'warn', message: '⚠️ Нет подходящих профилей для нагула' }); return; }

        const api = getElectronAPI();
        const isElectron = !!api;

        set({ warmupStatus: { isRunning: true, profileIds: eligibleIds, completedCount: 0, totalCount: eligibleIds.length, startedAt: Date.now() } });
        state.addLog({ level: 'info', message: `🎯 Запущен нагул для ${eligibleIds.length} профилей` });

        if (isElectron && !state.workerStatus.isRunning) {
          try {
            await api.startAutomation({});
            state.addLog({ level: 'success', message: '✅ Автоматизация для нагула активирована' });
          } catch (e) {
            state.addLog({ level: 'error', message: `❌ Ошибка: ${e}` });
            set({ warmupStatus: DEFAULT_WARMUP_STATUS });
            return;
          }
        }

        if (!isElectron) { state.addLog({ level: 'warn', message: '⚠️ Веб-режим — нагул симулируется' }); }

        const intervalId = window.setInterval(() => {
          runManualWarmupStep(get, set);
        }, 5000);
        set({ warmupInterval: intervalId });
        setTimeout(() => runManualWarmupStep(get, set), 500);
      },

      stopWarmup: async () => {
        const state = get();
        if (state.warmupInterval) clearInterval(state.warmupInterval);
        const api = getElectronAPI();
        if (api && !state.workerStatus.isRunning) {
          try { await api.stopAutomation(); } catch (e) { console.error('Error stopping:', e); }
        }
        set((s) => ({
          warmupStatus: DEFAULT_WARMUP_STATUS,
          warmupInterval: null,
          currentAction: s.workerStatus.isRunning ? s.currentAction : DEFAULT_ACTION,
          profiles: s.profiles.map(p =>
            (p.status === 'warming' && s.warmupStatus.profileIds.includes(p.id))
              ? { ...p, status: 'new' as const }
              : p
          ),
        }));
        get().addLog({ level: 'warn', message: '⏹ Нагул остановлен' });
      },

       addLog: (entry) => set((state) => ({
        logs: [{ ...entry, id: uuidv4(), timestamp: Date.now() }, ...state.logs].slice(0, 500),
      })),
      clearLogs: () => set({ logs: [] }),
      setCurrentAction: (action) => set((state) => ({
        currentAction: { ...state.currentAction, ...action },
      })),
      resetStatistics: () => set({ statistics: DEFAULT_STATISTICS }),
      exportConfig: () => {
        const state = get();
        return JSON.stringify({
          version: '4.2',
          exportedAt: new Date().toISOString(),
          proxies: state.proxies,
          proxyGroups: state.proxyGroups,
          profiles: state.profiles,
          tasks: state.tasks,
          referralLinks: state.referralLinks,
          behaviorSettings: state.behaviorSettings,
          apiSettings: { ...state.apiSettings, rucaptchaApiKey: '', whatismybrowserApiKey: '', topvisorApiKey: '', telegramBotToken: '' },
          scheduleSettings: state.scheduleSettings,
          statistics: state.statistics,
        }, null, 2);
      },
      importConfig: (json) => {
        try {
          const data = JSON.parse(json);
          const updates: any = {};
          if (data.proxies) updates.proxies = data.proxies;
          if (data.proxyGroups) updates.proxyGroups = data.proxyGroups;
          if (data.profiles) updates.profiles = data.profiles;
          if (data.tasks) updates.tasks = data.tasks;
          if (data.referralLinks) updates.referralLinks = data.referralLinks;
          if (data.behaviorSettings) updates.behaviorSettings = { ...get().behaviorSettings, ...data.behaviorSettings };
          if (data.apiSettings) updates.apiSettings = { ...get().apiSettings, ...data.apiSettings };
          if (data.scheduleSettings) updates.scheduleSettings = { ...get().scheduleSettings, ...data.scheduleSettings };
          set(updates);
          get().addLog({ level: 'success', message: `✅ Конфигурация импортирована (v${data.version || '?'})` });
        } catch (e) {
          get().addLog({ level: 'error', message: `❌ Ошибка импорта: ${e}` });
        }
      },
      blacklistedProxies: [],
      blacklistProxy: (id) => {
        set((s) => ({
          blacklistedProxies: Array.from(new Set([...(s.blacklistedProxies || []), id])),
          proxies: s.proxies.map(p => p.id === id ? { ...p, status: 'inactive' as const } : p),
        }));
        get().addLog({ level: 'warn', message: `🚫 Прокси добавлен в чёрный список` });
      },
      unblacklistProxy: (id) => {
        set((s) => ({
          blacklistedProxies: (s.blacklistedProxies || []).filter(pid => pid !== id),
          proxies: s.proxies.map(p => p.id === id ? { ...p, status: 'active' as const } : p),
        }));
      },
      autoRotateUA: false,
      rotateUAInterval: 20,
	  captchaStats: { ...DEFAULT_CAPTCHA_STATS },
	  adaptiveSettings: { ...DEFAULT_ADAPTIVE },
      setAutoRotateUA: (enabled, interval) => set({
        autoRotateUA: enabled,
        ...(interval !== undefined ? { rotateUAInterval: interval } : {}),
      }),
      rotateProfileUA: (id) => {
        // Используем тот же пул что и SAMPLE_USER_AGENTS (актуальные)
        const SAMPLE_UAS = SAMPLE_USER_AGENTS;
        set((s) => ({
          profiles: s.profiles.map(p => p.id === id ? { ...p, userAgent: SAMPLE_UAS[Math.floor(Math.random() * SAMPLE_UAS.length)] } : p),
        }));
      },
      // ============================================
      // ✅ v5.3: АДАПТИВНОЕ ПОВЕДЕНИЕ
      // ============================================
      // ============================================
      // ✅ v5.4: РОТАЦИЯ ПРОКСИ ПРИ БАНЕ
      // ============================================

      recordProxyCaptcha: (proxyId: string) => {
        const now = Date.now();
        const today = new Date().toISOString().slice(0, 10);
        const currentHour = new Date().getHours();

        set((s) => ({
          proxies: s.proxies.map(p => {
            if (p.id !== proxyId) return p;
            const cd = { ...(p.cooldown || DEFAULT_PROXY_COOLDOWN) };

            // Сброс дневных счётчиков
            if (cd.todayDate !== today) {
              cd.totalCaptchasToday = 0;
              cd.totalUsesToday = 0;
              cd.todayDate = today;
            }
            // Сброс часовых счётчиков
            if (cd.currentHour !== currentHour) {
              cd.usesThisHour = 0;
              cd.currentHour = currentHour;
            }

            cd.consecutiveCaptchas++;
            cd.totalCaptchasToday++;
            cd.lastCaptchaAt = now;

            // Нагрев: +25 за капчу, с учётом охлаждения
            const minutesSinceLastCaptcha = cd.lastCaptchaAt
              ? (now - cd.lastCaptchaAt) / 60000
              : 999;
            const cooled = Math.floor(minutesSinceLastCaptcha * PROXY_ROTATION_CONFIG.heatDecayPerMinute);
            cd.heatLevel = Math.min(100, Math.max(0, cd.heatLevel - cooled) + PROXY_ROTATION_CONFIG.heatPerCaptcha);
            cd.isOverheated = cd.heatLevel >= PROXY_ROTATION_CONFIG.overheatThreshold;

            // Cooldown при серии капч
            if (cd.consecutiveCaptchas >= PROXY_ROTATION_CONFIG.maxCaptchasInRow) {
              cd.cooldownUntil = now + PROXY_ROTATION_CONFIG.cooldownAfterCaptchas * 60000;
              cd.cooldownReason = `${cd.consecutiveCaptchas} капч подряд`;
              get().addLog({
                level: 'warn',
                message: `🔥 Прокси ${p.address}:${p.port} → cooldown ${PROXY_ROTATION_CONFIG.cooldownAfterCaptchas}мин (${cd.consecutiveCaptchas} капч подряд, нагрев ${cd.heatLevel}%)`,
              });
            }

            // Cooldown при перегреве
            if (cd.isOverheated && !cd.cooldownUntil) {
              cd.cooldownUntil = now + PROXY_ROTATION_CONFIG.cooldownAfterOverheat * 60000;
              cd.cooldownReason = `Перегрев ${cd.heatLevel}%`;
              get().addLog({
                level: 'error',
                message: `🔥🔥 Прокси ${p.address}:${p.port} ПЕРЕГРЕТ (${cd.heatLevel}%) → cooldown ${PROXY_ROTATION_CONFIG.cooldownAfterOverheat}мин`,
              });
            }

            // Cooldown при превышении дневного лимита
            if (cd.totalCaptchasToday >= PROXY_ROTATION_CONFIG.maxCaptchasPerDay) {
              const tomorrow = new Date();
              tomorrow.setDate(tomorrow.getDate() + 1);
              tomorrow.setHours(0, 0, 0, 0);
              cd.cooldownUntil = tomorrow.getTime();
              cd.cooldownReason = `${cd.totalCaptchasToday} капч за день`;
              get().addLog({
                level: 'error',
                message: `🚫 Прокси ${p.address}:${p.port} → cooldown до завтра (${cd.totalCaptchasToday} капч за день)`,
              });
            }

            return { ...p, cooldown: cd };
          }),
        }));
      },

      recordProxyUse: (proxyId: string) => {
        const today = new Date().toISOString().slice(0, 10);
        const currentHour = new Date().getHours();

        set((s) => ({
          proxies: s.proxies.map(p => {
            if (p.id !== proxyId) return p;
            const cd = { ...(p.cooldown || DEFAULT_PROXY_COOLDOWN) };

            if (cd.todayDate !== today) {
              cd.totalCaptchasToday = 0;
              cd.totalUsesToday = 0;
              cd.todayDate = today;
            }
            if (cd.currentHour !== currentHour) {
              cd.usesThisHour = 0;
              cd.currentHour = currentHour;
            }

            cd.totalUsesToday++;
            cd.usesThisHour++;

            // Cooldown при превышении часового лимита
            if (cd.usesThisHour >= PROXY_ROTATION_CONFIG.maxUsesPerHour && !cd.cooldownUntil) {
              const nextHour = new Date();
              nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
              cd.cooldownUntil = nextHour.getTime();
              cd.cooldownReason = `${cd.usesThisHour} использований/час`;
              get().addLog({
                level: 'warn',
                message: `⏱️ Прокси ${p.address}:${p.port} → cooldown до ${nextHour.getHours()}:00 (${cd.usesThisHour} исп/час)`,
              });
            }

            return { ...p, cooldown: cd };
          }),
        }));
      },

      recordProxySuccess: (proxyId: string) => {
        set((s) => ({
          proxies: s.proxies.map(p => {
            if (p.id !== proxyId) return p;
            const cd = { ...(p.cooldown || DEFAULT_PROXY_COOLDOWN) };
            // Успешный визит — сбрасываем серию капч
            cd.consecutiveCaptchas = 0;
            // Остывание: -10 за успешный визит
            cd.heatLevel = Math.max(0, cd.heatLevel - 10);
            if (cd.heatLevel < PROXY_ROTATION_CONFIG.overheatThreshold) {
              cd.isOverheated = false;
            }
            return { ...p, cooldown: cd };
          }),
        }));
      },

      getAvailableProxy: (profile) => {
        const state = get();
        const { behaviorSettings, proxies, scheduleSettings, statistics } = state;
        if (!behaviorSettings.useProxies || proxies.length === 0) return null;

        const now = Date.now();
        const currentHour = new Date().getHours();

        // Фильтруем доступные прокси
        const available = proxies.filter(p => {
          // Базовые проверки
          if (p.status !== 'active') return false;
          if ((state.blacklistedProxies || []).includes(p.id)) return false;

          const cd = p.cooldown || DEFAULT_PROXY_COOLDOWN;

          // В cooldown?
          if (cd.cooldownUntil && cd.cooldownUntil > now) return false;

          // Перегрет?
          if (cd.isOverheated) return false;

          // Превышен часовой лимит?
          if (cd.currentHour === currentHour && cd.usesThisHour >= PROXY_ROTATION_CONFIG.maxUsesPerHour) return false;

          // Лимит прокси на день (из scheduleSettings)
          if (scheduleSettings?.enabled && statistics.proxyVisitsToday) {
            const visits = statistics.proxyVisitsToday[p.id] || 0;
            if (visits >= (scheduleSettings.maxVisitsPerProxy || 999)) return false;
          }

          return true;
        });

        if (available.length === 0) return null;

        // Приоритет: привязанный прокси профиля
        if (profile.proxyId) {
          const assigned = available.find(p => p.id === profile.proxyId);
          if (assigned) return assigned;
        }

        // Сортируем по "холодности" — самый холодный первым
        available.sort((a, b) => {
          const aHeat = a.cooldown?.heatLevel || 0;
          const bHeat = b.cooldown?.heatLevel || 0;
          return aHeat - bHeat;
        });

        return available[0];
      },

      checkProxyCooldowns: () => {
        const now = Date.now();
        set((s) => ({
          proxies: s.proxies.map(p => {
            if (!p.cooldown?.cooldownUntil) return p;
            if (p.cooldown.cooldownUntil <= now) {
              // Cooldown истёк
              const cd = { ...p.cooldown };
              cd.cooldownUntil = null;
              cd.cooldownReason = undefined;
              cd.consecutiveCaptchas = 0;
              // Частичное остывание
              cd.heatLevel = Math.max(0, cd.heatLevel - 30);
              cd.isOverheated = cd.heatLevel >= PROXY_ROTATION_CONFIG.overheatThreshold;
              return { ...p, cooldown: cd };
            }
            return p;
          }),
        }));
      },
      recordVisitResult: (entry) => {
        const now = Date.now();
        const fullEntry: VisitHistoryEntry = { ...entry, timestamp: now };

        set((s) => {
          const adaptive = { ...(s.adaptiveSettings || DEFAULT_ADAPTIVE) };

          // Добавляем в историю (макс 200)
          adaptive.visitHistory = [fullEntry, ...adaptive.visitHistory].slice(0, 200);

          // Пересчитываем средние
          const successful = adaptive.visitHistory.filter(v => v.found);
          const failed = adaptive.visitHistory.filter(v => !v.found);

          adaptive.avgSuccessTime = successful.length > 0
            ? Math.round(successful.reduce((s, v) => s + v.timeOnSite, 0) / successful.length)
            : 0;
          adaptive.avgFailTime = failed.length > 0
            ? Math.round(failed.reduce((s, v) => s + v.timeOnSite, 0) / failed.length)
            : 0;

          // Вычисляем оптимальный диапазон времени (на основе успешных визитов)
          if (successful.length >= 5) {
            const times = successful.map(v => v.timeOnSite).sort((a, b) => a - b);
            // Берём 20-80 перцентиль
            const p20 = times[Math.floor(times.length * 0.2)];
            const p80 = times[Math.floor(times.length * 0.8)];
            adaptive.bestTimeRange = {
              min: Math.max(30, Math.round(p20 * 0.8)),  // -20% от 20-го перцентиля
              max: Math.round(p80 * 1.2),                  // +20% от 80-го перцентиля
            };
          }

          // Статистика по поисковикам
          const yandexVisits = adaptive.visitHistory.filter(v => v.engine === 'yandex');
          const googleVisits = adaptive.visitHistory.filter(v => v.engine === 'google');
          adaptive.engineStats = {
            yandex: {
              attempts: yandexVisits.length,
              found: yandexVisits.filter(v => v.found).length,
              captchas: 0, // TODO: из captchaStats
            },
            google: {
              attempts: googleVisits.length,
              found: googleVisits.filter(v => v.found).length,
              captchas: 0,
            },
          };

          // Статистика по часам
          const hourly: Record<number, { visits: number; found: number }> = {};
          for (const v of adaptive.visitHistory) {
            const hour = new Date(v.timestamp).getHours();
            if (!hourly[hour]) hourly[hour] = { visits: 0, found: 0 };
            hourly[hour].visits++;
            if (v.found) hourly[hour].found++;
          }
          adaptive.hourlyStats = hourly;
          adaptive.lastUpdated = now;

          return { adaptiveSettings: adaptive };
        });
      },

      getAdaptiveTimeRange: (taskId) => {
        const state = get();
        const adaptive = state.adaptiveSettings || DEFAULT_ADAPTIVE;
        const task = state.tasks.find(t => t.id === taskId);

        if (!adaptive.enabled || adaptive.visitHistory.length < 10 || !task) {
          // Недостаточно данных — используем настройки задачи
          return { min: task?.minTimeOnSite || 60, max: task?.maxTimeOnSite || 300 };
        }

        // Фильтруем историю по этой задаче
        const taskHistory = adaptive.visitHistory.filter(v => v.taskId === taskId && v.found);

        if (taskHistory.length < 5) {
          // Мало данных по задаче — используем общие
          return adaptive.bestTimeRange;
        }

        // Вычисляем оптимальный диапазон для конкретной задачи
        const times = taskHistory.map(v => v.timeOnSite).sort((a, b) => a - b);
        const p20 = times[Math.floor(times.length * 0.2)];
        const p80 = times[Math.floor(times.length * 0.8)];

        return {
          min: Math.max(30, Math.round(p20 * 0.85)),
          max: Math.min(600, Math.round(p80 * 1.15)),
        };
      },

      getPreferredEngine: (taskId) => {
        const state = get();
        const adaptive = state.adaptiveSettings || DEFAULT_ADAPTIVE;
        const task = state.tasks.find(t => t.id === taskId);

        if (!adaptive.enabled || !task || task.searchEngine !== 'both') {
          return task?.searchEngine || 'both';
        }

        const { yandex, google } = adaptive.engineStats;

        // Если мало данных — случайный выбор (70/30 как было)
        if (yandex.attempts < 5 || google.attempts < 5) {
          return Math.random() < 0.7 ? 'yandex' : 'google';
        }

        // Считаем % успеха
        const yandexRate = yandex.attempts > 0 ? yandex.found / yandex.attempts : 0;
        const googleRate = google.attempts > 0 ? google.found / google.attempts : 0;

        // Взвешенный выбор — чаще используем более успешный
        // Но не отказываемся полностью от менее успешного (минимум 20%)
        const totalRate = yandexRate + googleRate;
        if (totalRate === 0) return Math.random() < 0.5 ? 'yandex' : 'google';

        const yandexWeight = Math.max(0.2, yandexRate / totalRate);
        return Math.random() < yandexWeight ? 'yandex' : 'google';
      },

      resetAdaptiveSettings: () => set({ adaptiveSettings: { ...DEFAULT_ADAPTIVE } }),
	  recordCaptchaResult: (success: boolean, type: CaptchaType, cost: number, solveTime: number, taskUrl?: string, errorText?: string) => {
        const today = new Date().toISOString().slice(0, 10);
        const entry: CaptchaHistoryEntry = {
          id: uuidv4(), timestamp: Date.now(), type, success, cost, solveTime,
          taskUrl, errorText: success ? undefined : errorText,
        };
        set((s) => {
          const stats = { ...(s.captchaStats || DEFAULT_CAPTCHA_STATS) };
          if (stats.todayDate !== today) {
            if (stats.todayDate && (stats.todaySolved > 0 || stats.todayFailed > 0)) {
              stats.dailySpending = [
                { date: stats.todayDate, spent: stats.todaySpent, solved: stats.todaySolved, failed: stats.todayFailed },
                ...stats.dailySpending,
              ].slice(0, 30);
            }
            stats.todayDate = today;
            stats.todaySolved = 0;
            stats.todayFailed = 0;
            stats.todaySpent = 0;
          }
          if (success) { stats.totalSolved++; stats.todaySolved++; }
          else { stats.totalFailed++; stats.todayFailed++; }
          stats.totalSpent += cost;
          stats.todaySpent += cost;
          const totalAttempts = stats.totalSolved + stats.totalFailed;
          stats.avgSolveTime = totalAttempts > 0
            ? Math.round(((stats.avgSolveTime * (totalAttempts - 1)) + solveTime) / totalAttempts)
            : solveTime;
          stats.history = [entry, ...stats.history].slice(0, 200);
          const todayIdx = stats.dailySpending.findIndex(d => d.date === today);
          if (todayIdx >= 0) {
            stats.dailySpending[todayIdx] = { date: today, spent: stats.todaySpent, solved: stats.todaySolved, failed: stats.todayFailed };
          } else {
            stats.dailySpending = [
              { date: today, spent: stats.todaySpent, solved: stats.todaySolved, failed: stats.todayFailed },
              ...stats.dailySpending.filter(d => d.date !== today),
            ].slice(0, 30);
          }
          return { captchaStats: stats };
        });
        const typeLabels: Record<CaptchaType, string> = {
          recaptcha_v2: 'reCAPTCHA v2', recaptcha_v3: 'reCAPTCHA v3', hcaptcha: 'hCaptcha',
          yandex_smart: 'Yandex SmartCaptcha', turnstile: 'Turnstile', image: 'Image', unknown: 'Капча',
        };
        const costStr = cost > 0 ? ` (${cost.toFixed(2)} ₽)` : '';
        get().addLog({
          level: success ? 'success' : 'error',
          message: success
            ? `🔓 ${typeLabels[type]} решена за ${solveTime}с${costStr}`
            : `❌ ${typeLabels[type]} ошибка: ${errorText || 'unknown'}${costStr}`,
        });
      },

      resetCaptchaStats: () => set({ captchaStats: { ...DEFAULT_CAPTCHA_STATS } }),
	  // ============================================
      // ✅ v5.2: A/B ТЕСТИРОВАНИЕ ФРАЗ
      // ============================================
      recordPhraseResult: (taskId: string, phrase: string, found: boolean, hadCaptcha: boolean, timeOnSite: number) => {
        set((s) => ({
          tasks: s.tasks.map(t => {
            if (t.id !== taskId) return t;
            const stats = { ...(t.phraseStats || {}) };
            const existing = stats[phrase] || {
              phrase, totalUses: 0, found: 0, notFound: 0,
              captchaCount: 0, avgTimeOnSite: 0, lastUsed: null,
              disabled: false,
            };

            const newTotal = existing.totalUses + 1;
            const newFound = existing.found + (found ? 1 : 0);
            const newNotFound = existing.notFound + (found ? 0 : 1);
            const newCaptcha = existing.captchaCount + (hadCaptcha ? 1 : 0);
            const newAvgTime = found
              ? Math.round(((existing.avgTimeOnSite * existing.found) + timeOnSite) / (existing.found + 1))
              : existing.avgTimeOnSite;

            // Автоотключение: если >= 5 попыток и % неудач > порога
            const threshold = t.autoDisableThreshold || 80;
            const failRate = newTotal >= 5 ? Math.round((newNotFound / newTotal) * 100) : 0;
            const shouldDisable = newTotal >= 5 && failRate >= threshold;
            let disabledReason = existing.disabledReason;
            if (shouldDisable && !existing.disabled) {
              disabledReason = `Авто: ${failRate}% неудач (${newNotFound}/${newTotal})`;
              get().addLog({
                level: 'warn',
                message: `⚠️ Фраза "${phrase.substring(0, 30)}" отключена: ${failRate}% неудач`,
                taskId,
              });
            }

            stats[phrase] = {
              ...existing,
              totalUses: newTotal,
              found: newFound,
              notFound: newNotFound,
              captchaCount: newCaptcha,
              avgTimeOnSite: newAvgTime,
              lastUsed: Date.now(),
              disabled: shouldDisable || existing.disabled,
              disabledReason: shouldDisable ? disabledReason : existing.disabledReason,
            };

            return { ...t, phraseStats: stats };
          }),
        }));
      },
      sendTelegramNotification: async (message) => {
        const { apiSettings } = get();
        if (!apiSettings.telegramEnabled || !apiSettings.telegramBotToken || !apiSettings.telegramChatId) return;
        try {
          await fetch(`https://api.telegram.org/bot${apiSettings.telegramBotToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: apiSettings.telegramChatId, text: message, parse_mode: 'HTML' }),
          });
        } catch {}
      },
    }),
    {
      name: 'trafficbot-storage',
      partialize: (state) => ({
        proxies: state.proxies,
        proxyGroups: state.proxyGroups,
        profiles: state.profiles,
        tasks: state.tasks,
        referralLinks: state.referralLinks,
        behaviorSettings: state.behaviorSettings,
        apiSettings: state.apiSettings,
        statistics: state.statistics,
        scheduleSettings: state.scheduleSettings,
        blacklistedProxies: state.blacklistedProxies,
        autoRotateUA: state.autoRotateUA,
        rotateUAInterval: state.rotateUAInterval,
        socialAccounts: state.socialAccounts,
        socialTasks: state.socialTasks,
		captchaStats: state.captchaStats,
		adaptiveSettings: state.adaptiveSettings,
      }),
       merge: (persistedState: any, currentState: any) => {
        const merged = { ...currentState, ...persistedState };
        // Гарантируем массивы
        if (!Array.isArray(merged.socialAccounts)) merged.socialAccounts = [];
        if (!Array.isArray(merged.socialTasks)) merged.socialTasks = [];
        if (!Array.isArray(merged.proxyGroups)) merged.proxyGroups = [];
        if (!Array.isArray(merged.blacklistedProxies)) merged.blacklistedProxies = [];
        if (!Array.isArray(merged.referralLinks)) merged.referralLinks = [];
        // Гарантируем объекты
        if (!merged.scheduleSettings) merged.scheduleSettings = { ...DEFAULT_SCHEDULE };
        if (!merged.statistics?.dailyHistory) {
          merged.statistics = { ...DEFAULT_STATISTICS, ...merged.statistics, dailyHistory: merged.statistics?.dailyHistory || [] };
        }
        if (!merged.statistics?.proxyVisitsToday) merged.statistics.proxyVisitsToday = {};
        if (merged.apiSettings && merged.apiSettings.telegramBotToken === undefined) {
          merged.apiSettings = { ...DEFAULT_API, ...merged.apiSettings };
        }
        // Proxies — traffic + cooldown fields
        if (Array.isArray(merged.proxies)) {
          const now = Date.now();
          merged.proxies = merged.proxies.map((p: any) => ({
            ...p,
            traffic: p.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0, lastUpdated: null },
            cooldown: p.cooldown ? {
              ...p.cooldown,
              // Очищаем устаревшие cooldown при загрузке
              cooldownUntil: (p.cooldown.cooldownUntil && p.cooldown.cooldownUntil > now) ? p.cooldown.cooldownUntil : null,
              cooldownReason: (p.cooldown.cooldownUntil && p.cooldown.cooldownUntil > now) ? p.cooldown.cooldownReason : undefined,
            } : undefined,
          }));
        }
        // Profiles — intentType
        if (Array.isArray(merged.profiles)) {
          merged.profiles = merged.profiles.map((p: any) => ({
            ...p,
            intentType: p.intentType || 'mixed',
            gender: p.gender || (['male','female'] as const)[Math.floor(Math.random()*2)],
            ageGroup: p.ageGroup || (['18-24','25-34','35-44','45-54','55+'] as const)[Math.floor(Math.random()*5)],
            name: p.name || '',
          }));
        }
         if (Array.isArray(merged.tasks)) {
  merged.tasks = merged.tasks.map((t: any) => {
    const defaults = { competitorCount: 2, competitorMinTime: 3, competitorMaxTime: 8, competitorExclude: [], priority: 5 };
    return {
      ...defaults,
      aliceEnabled: false, alicePercent: 20, alicePrompt: '',
      phraseStats: t.phraseStats || {},
      autoDisableThreshold: t.autoDisableThreshold || 80,
      ...t,
      competitorSurfing: t.competitorSurfing !== undefined ? t.competitorSurfing : true,
    };
  });
}
		// AdaptiveSettings — v5.3
        if (!merged.adaptiveSettings) {
          merged.adaptiveSettings = { enabled: true, visitHistory: [], avgSuccessTime: 0, avgFailTime: 0, bestTimeRange: { min: 60, max: 300 }, engineStats: { yandex: { attempts: 0, found: 0, captchas: 0 }, google: { attempts: 0, found: 0, captchas: 0 } }, hourlyStats: {}, lastUpdated: null };
        } else {
          if (!Array.isArray(merged.adaptiveSettings.visitHistory)) merged.adaptiveSettings.visitHistory = [];
          if (!merged.adaptiveSettings.engineStats) merged.adaptiveSettings.engineStats = { yandex: { attempts: 0, found: 0, captchas: 0 }, google: { attempts: 0, found: 0, captchas: 0 } };
          if (!merged.adaptiveSettings.bestTimeRange) merged.adaptiveSettings.bestTimeRange = { min: 60, max: 300 };
        }
		if (!merged.captchaStats) {
          merged.captchaStats = { totalSolved: 0, totalFailed: 0, totalSpent: 0, todaySolved: 0, todayFailed: 0, todaySpent: 0, todayDate: null, avgSolveTime: 0, history: [], dailySpending: [] };
        } else {
          if (!Array.isArray(merged.captchaStats.history)) merged.captchaStats.history = [];
          if (!Array.isArray(merged.captchaStats.dailySpending)) merged.captchaStats.dailySpending = [];
        }
        return merged;
      },
    }
  )
 );
