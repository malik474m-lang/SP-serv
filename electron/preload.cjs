/**
 * TrafficBot Pro v5.0 — Preload Script
 * ✅ v5.0: captcha-result + DEBUG LOGS
 * ЗАМЕНИТЬ: electron/preload.cjs
 */
const { contextBridge, ipcRenderer } = require('electron');

const listeners = { log: [], screenshot: [], action: [], captcha: [] };

ipcRenderer.on('automation-log', (_, data) => listeners.log.forEach(cb => cb(data)));
ipcRenderer.on('automation-screenshot', (_, data) => listeners.screenshot.forEach(cb => cb(data)));
ipcRenderer.on('automation-action', (_, data) => listeners.action.forEach(cb => cb(data)));
ipcRenderer.on('captcha-result', (_, data) => {
  listeners.captcha.forEach(cb => { try { cb(data); } catch(e) {} });
});

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  startAutomation: (options) => ipcRenderer.invoke('start-automation', options),
  stopAutomation: () => ipcRenderer.invoke('stop-automation'),
  runSearchTask: (params) => ipcRenderer.invoke('run-search-task', params),
  warmupProfile: (params) => ipcRenderer.invoke('warmup-profile', params),
  runDirectTask: (params) => ipcRenderer.invoke('run-direct-task', params),
  runDirectVisit: (params) => ipcRenderer.invoke('run-direct-task', params),
  runReferralTask: (params) => ipcRenderer.invoke('run-referral-task', params),
  checkProxy: (proxy) => ipcRenderer.invoke('check-proxy', proxy),
  checkProxiesBatch: (proxies) => ipcRenderer.invoke('check-proxies-batch', proxies),
  checkProxyDetailed: (proxy) => ipcRenderer.invoke('check-proxy-detailed', proxy),
  getRuCaptchaBalance: (apiKey) => ipcRenderer.invoke('get-rucaptcha-balance', apiKey),
  getTopvisorBalance: (userId, apiKey) => ipcRenderer.invoke('get-topvisor-balance', userId, apiKey),
  getTopvisorProjects: (userId, apiKey) => ipcRenderer.invoke('get-topvisor-projects', userId, apiKey),
  getTopvisorSummary: (userId, apiKey, projectId, date) => ipcRenderer.invoke('get-topvisor-summary', userId, apiKey, projectId, date),
  getTopvisorHistory: (userId, apiKey, projectId, daysBack) => ipcRenderer.invoke('get-topvisor-history', userId, apiKey, projectId, daysBack),
  getTopvisorKeywords: (userId, apiKey, projectId) => ipcRenderer.invoke('get-topvisor-keywords', userId, apiKey, projectId),
  getTopvisorCheckerPrice: (userId, apiKey, projectId, regionsIndexes) => ipcRenderer.invoke('get-topvisor-checker-price', userId, apiKey, projectId, regionsIndexes),
  topvisorCheckOnDemand: (userId, apiKey, projectId, keywordIds, regionsIndexes) => ipcRenderer.invoke('topvisor-check-on-demand', userId, apiKey, projectId, keywordIds, regionsIndexes),
  topvisorGetProjects: (userId, apiKey) => ipcRenderer.invoke('topvisor-get-projects', userId, apiKey),
  topvisorGetPositions: (params) => ipcRenderer.invoke('topvisor-get-positions', params),
  topvisorCheckPositions: (params) => ipcRenderer.invoke('topvisor-check-positions', params),
  topvisorGetKeywords: (params) => ipcRenderer.invoke('topvisor-get-keywords', params),
  validateUserAgent: (apiKey, userAgent) => ipcRenderer.invoke('validate-user-agent', apiKey, userAgent),
  socialLogin: (params) => ipcRenderer.invoke('social-login', params),
  socialRunTask: (params) => ipcRenderer.invoke('social-run-task', params),
  checkAntidetect: (params) => ipcRenderer.invoke('check-antidetect', params),
  getProfileCookiesInfo: (profileId) => ipcRenderer.invoke('get-profile-cookies-info', profileId),
  clearProfileCookies: (profileId) => ipcRenderer.invoke('clear-profile-cookies', profileId),
  getAppPath: () => ipcRenderer.invoke('get-app-path'),
  openFileDialog: (options) => ipcRenderer.invoke('openFileDialog', options),
  saveFileDialog: (content, name) => ipcRenderer.invoke('saveFileDialog', content, name),
  onAutomationLog: (cb) => { listeners.log.push(cb); },
  onAutomationScreenshot: (cb) => { listeners.screenshot.push(cb); },
  onAutomationAction: (cb) => { listeners.action.push(cb); },
  // ✅ v5.1: Бэкапы
  backupCreate: () => ipcRenderer.invoke('backup-create'),
  backupList: () => ipcRenderer.invoke('backup-list'),
  backupRestore: (filename) => ipcRenderer.invoke('backup-restore', filename),
  backupDelete: (filename) => ipcRenderer.invoke('backup-delete', filename),
  backupGetPath: () => ipcRenderer.invoke('backup-get-path'),

  onCaptchaResult: (cb) => { listeners.captcha.push(cb); },
  removeAutomationListeners: () => { listeners.log = []; listeners.screenshot = []; listeners.action = []; },
});

console.log('TrafficBot Pro v5.0 — Preload loaded');
