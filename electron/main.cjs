/**
 * main.cjs v5.0 — Electron Main Process
 * ✅ v5.0: CaptchaStats — captcha-result в renderer
 * ЗАМЕНИТЬ: electron/main.cjs
 */
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { BrowserAutomation } = require('./browser-automation.cjs');
const { TopvisorAPI } = require('./topvisor-api.cjs');
const { SocialAutomation } = require('./social-automation.cjs');

let mainWindow = null;
let automation = null;
const isDev = process.argv.includes('--dev');

let _fetch = null;
async function gf() {
  if (_fetch) return _fetch;
  if (typeof globalThis.fetch === 'function') { _fetch = globalThis.fetch; return _fetch; }
  try { const m = await import('node-fetch'); _fetch = m.default || m; } catch { _fetch = require('node-fetch'); }
  return _fetch;
}

const _tvInstances = {};
function getTV(userId, apiKey) { const key = `${userId}:${apiKey}`; if (!_tvInstances[key]) _tvInstances[key] = new TopvisorAPI(userId, apiKey); return _tvInstances[key]; }

function sendAction(data) { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('automation-action', data); }

// ✅ v5.0: Отправка captcha-result
function sendCaptchaResult(data) {
  console.log('[CAPTCHA-TRACK] sendCaptchaResult:', JSON.stringify(data));
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('captcha-result', data);
  }
}

// ✅ v5.0: Перехват логов капчи
// Работает так: browser-automation.cjs вызывает this.onLog(level, message)
// Мы подменяем onLog, анализируем текст, и при обнаружении капчи — sendCaptchaResult
function wrapLoggerWithCaptchaTracking(originalOnLog, taskUrl) {
  let captchaStartTime = null;
  let captchaType = 'unknown';
  const COSTS_OK = { recaptcha_v2: 0.06, recaptcha_v3: 0.10, hcaptcha: 0.10, yandex_smart: 0.10, turnstile: 0.10, image: 0.05, unknown: 0.08 };
  const COSTS_FAIL = { recaptcha_v2: 0.03, recaptcha_v3: 0.05, hcaptcha: 0.05, yandex_smart: 0.05, turnstile: 0.05, image: 0.02, unknown: 0.04 };

  return function captchaTrackingLogger(level, message) {
    // Всегда пересылаем лог как обычно
    originalOnLog(level, message);

    const msg = message.toLowerCase();

    // Определяем тип капчи
    if (msg.includes('recaptcha')) captchaType = 'recaptcha_v2';
    if (msg.includes('smartcaptcha')) captchaType = 'yandex_smart';
    if (msg.includes('hcaptcha')) captchaType = 'hcaptcha';
    if (msg.includes('advancedcaptcha') || msg.includes('координатн')) captchaType = 'image';
    if (msg.includes('turnstile')) captchaType = 'turnstile';

    // ================================================================
    // START — только когда РЕАЛЬНО решается через RuCaptcha (деньги!)
    // Чекбокс и "sitekey не найден" — НЕ считаем (бесплатно, не solver)
    // ================================================================
    if (!captchaStartTime && (
      (msg.includes('отправляю') && (msg.includes('rucaptcha') || msg.includes('captcha')))
    )) {
      captchaStartTime = Date.now();
      console.log(`[CAPTCHA-TRACK] START: type=${captchaType} msg="${message.substring(0, 80)}"`);
    }

    // ================================================================
    // SUCCESS — solver решил капчу
    // ================================================================
    if (captchaStartTime && (
      msg.includes('решена') || msg.includes('пройдена') || msg.includes('solved') ||
      msg.includes('получены') || msg.includes('координаты получены') ||
      (level === 'success' && (msg.includes('recaptcha') || msg.includes('smartcaptcha') || msg.includes('координат')))
    )) {
      const solveTime = Math.round((Date.now() - captchaStartTime) / 1000);
      console.log(`[CAPTCHA-TRACK] SUCCESS: type=${captchaType} time=${solveTime}s msg="${message.substring(0, 60)}"`);
      sendCaptchaResult({ success: true, type: captchaType, cost: COSTS_OK[captchaType] || 0.08, solveTime, taskUrl });
      captchaStartTime = null;
      captchaType = 'unknown';
      return;
    }

    // ================================================================
    // FAIL — solver НЕ СМОГ решить (деньги списались или таймаут)
    // НЕ считаем: "sitekey не найден", "чекбокс не помог" — это не solver
    // ================================================================
    if (captchaStartTime && level === 'error' && (
      msg.includes('solver') || msg.includes('unable') || msg.includes('timeout') ||
      msg.includes('unsolvable') || msg.includes('captcha_unsolvable') ||
      msg.includes('error_captcha') || msg.includes('wrong_captcha')
    )) {
      const solveTime = Math.round((Date.now() - captchaStartTime) / 1000);
      console.log(`[CAPTCHA-TRACK] FAIL: type=${captchaType} time=${solveTime}s error="${message.substring(0, 80)}"`);
      sendCaptchaResult({ success: false, type: captchaType, cost: COSTS_FAIL[captchaType] || 0.04, solveTime, taskUrl, error: message.substring(0, 100) });
      captchaStartTime = null;
      captchaType = 'unknown';
      return;
    }

    // ================================================================
    // Капча пройдена после submit/клика (без явного "решена" от solver)
    // Это бесплатный чекбокс — не считаем стоимость
    // ================================================================
    if (captchaStartTime && (
      msg.includes('яндекс ok') || msg.includes('google ok') ||
      msg.includes('результаты найдены') || msg.includes('на сайте из выдачи')
    )) {
      // Если captchaStartTime был от "Отправляю" — это solver пройден, уже поймано выше
      // Если дошли сюда — значит это был чекбокс/submit, сбрасываем без записи
      console.log(`[CAPTCHA-TRACK] RESET (implicit resolve, no solver cost)`);
      captchaStartTime = null;
      captchaType = 'unknown';
      return;
    }

    // Если "возврат в поиск" или "AdvancedCaptcha обнаружена" — сброс, это не ошибка solver'а
    if (captchaStartTime && (
      msg.includes('возврат в поиск') || msg.includes('advancedcaptcha') ||
      msg.includes('последняя попытка')
    )) {
      // НЕ записываем — это промежуточный шаг, не финальный результат solver'а
      console.log(`[CAPTCHA-TRACK] RESET (intermediate step, no charge): "${message.substring(0, 60)}"`);
      captchaStartTime = null;
      captchaType = 'unknown';
      return;
    }

    // Пустышка — для совместимости, ничего не делает
    if (false) {
      const solveTime = 0;
      const isFree = true;
      console.log(`[CAPTCHA-TRACK] SUCCESS (implicit): type=${captchaType} time=${solveTime}s free=${isFree}`);
      sendCaptchaResult({ success: true, type: captchaType || 'yandex_smart', cost: isFree ? 0 : COSTS_OK[captchaType] || 0, solveTime, taskUrl });
      captchaStartTime = null;
      captchaType = 'unknown';
      return;
    }
  };
}

// ================================================================
//  Window
// ================================================================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1200, minHeight: 700,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
    backgroundColor: '#111827', show: false,
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  if (isDev) { mainWindow.loadURL('http://localhost:5173'); mainWindow.webContents.openDevTools(); }
  else { mainWindow.loadFile(path.join(__dirname, '../dist/index.html')); }
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => { createWindow(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ================================================================
//  Автоматизация
// ================================================================
ipcMain.handle('start-automation', async (_, o) => {
  try {
    if (automation) await automation.stop();
    automation = new BrowserAutomation({
      onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }),
      onScreenshot: d => mainWindow?.webContents.send('automation-screenshot', d),
    });
    await automation.start({ rucaptchaApiKey: o.rucaptchaApiKey || null });
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('stop-automation', async () => {
  try { if (automation) { await automation.stop(); automation = null; } return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

// ✅ v5.0: run-search-task с перехватом капчей
ipcMain.handle('run-search-task', async (_, { profile, task, proxy, behaviorSettings }) => {
  if (!automation) return { success: false, error: 'Not started' };
  sendAction({ type: 'searching', description: `🔍 "${task.searchPhrases?.[0] || ''}" → ${task.targetUrl}`, profileId: profile.id, url: task.searchEngine === 'google' ? 'https://www.google.com' : 'https://yandex.ru', searchQuery: task.searchPhrases?.[0], progress: 10 });

  // Подменяем onLog на версию с трекингом капчей
  const origOnLog = automation.onLog;
  automation.onLog = wrapLoggerWithCaptchaTracking(origOnLog, task.targetUrl);

  let result;
  try {
    result = await automation.runSearchTask(profile, task, proxy, behaviorSettings);
  } finally {
    // ВСЕГДА восстанавливаем оригинальный onLog
    if (automation) automation.onLog = origOnLog;
  }

  sendAction({ type: 'idle', description: result.success ? `✅ Визит ${result.timeSpent}с на ${task.targetUrl}` : `❌ ${result.error}`, profileId: null, url: null, searchQuery: null, progress: 100 });
  return result;
});

// ✅ v5.0: warmup-profile с перехватом капчей
ipcMain.handle('warmup-profile', async (_, { profile, sites, proxy, searchQuery, intentType }) => {
  if (!automation) return { success: false, error: 'Not started' };
  sendAction({ type: 'warmup', description: `🔥 Нагул: "${searchQuery || sites?.[0] || '...'}"`, profileId: profile.id, progress: 20 });

  const origOnLog = automation.onLog;
  automation.onLog = wrapLoggerWithCaptchaTracking(origOnLog, sites?.[0] || 'warmup');

  let result;
  try {
    result = await automation.warmupProfile(profile, sites, proxy, searchQuery, intentType);
  } finally {
    if (automation) automation.onLog = origOnLog;
  }

  sendAction({ type: 'idle', description: result.success ? `✅ Нагул завершён` : `❌ ${result.error}`, profileId: null, progress: 100 });
  return result;
});

ipcMain.handle('run-direct-task', async (_, { profile, targetUrl, minTimeOnSite, maxTimeOnSite, proxy, behaviorSettings }) => {
  let tmpAuto = automation; let ownsAutomation = false;
  try {
    if (!tmpAuto) { tmpAuto = new BrowserAutomation({ onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }), onScreenshot: () => {} }); await tmpAuto.start({ rucaptchaApiKey: null }); ownsAutomation = true; }
    sendAction({ type: 'direct', description: `🔗 Прямой: ${targetUrl}`, profileId: profile.id, url: `https://${targetUrl}`, progress: 30 });
    const result = await tmpAuto.visitDirect(profile, targetUrl, minTimeOnSite || 30, maxTimeOnSite || 120, proxy, behaviorSettings || {});
    sendAction({ type: 'idle', description: result.success ? `✅ Прямой визит ${result.timeSpent}с` : `❌ ${result.error}`, profileId: null, progress: 100 });
    return result;
  } catch (e) { return { success: false, error: e.message }; }
  finally { if (ownsAutomation && tmpAuto) { try { await tmpAuto.stop(); } catch {} } }
});

ipcMain.handle('run-referral-task', async (_, { profile, referral, proxy, behaviorSettings }) => {
  let tmpAuto = automation; let ownsAutomation = false;
  try {
    if (!tmpAuto) { tmpAuto = new BrowserAutomation({ onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }), onScreenshot: () => {} }); await tmpAuto.start({ rucaptchaApiKey: null }); ownsAutomation = true; }
    sendAction({ type: 'warmup', description: `🔗 Реферал: ${referral.donorUrl} → ${referral.targetDomain}`, profileId: profile.id, url: referral.donorUrl, progress: 30 });
    const result = await tmpAuto.visitViaReferral(profile, referral, proxy, behaviorSettings || {});
    sendAction({ type: 'idle', description: result.success ? `✅ Реферал ${result.timeSpent}с` : `❌ ${result.error}`, profileId: null, progress: 100 });
    return result;
  } catch (e) { return { success: false, error: e.message }; }
  finally { if (ownsAutomation && tmpAuto) { try { await tmpAuto.stop(); } catch {} } }
});

// ================================================================
//  Прокси
// ================================================================
ipcMain.handle('check-proxy', async (_, proxy) => { try { return await BrowserAutomation.checkProxy(proxy); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('check-proxies-batch', async (_, proxies) => { const results = []; for (const p of proxies) results.push({ ...p, ...(await BrowserAutomation.checkProxy(p).catch(e => ({ success: false, error: e.message }))) }); return { success: true, results }; });
ipcMain.handle('check-proxy-detailed', async (_, proxy) => {
  try {
    const basic = await BrowserAutomation.checkProxy(proxy); if (!basic.success) return basic;
    const f = await gf();
    const result = { success: true, ip: basic.ip, latency: basic.latency, country: '', city: '', region: '', org: '', timezone: '', proxyType: 'unknown', blacklisted: false };
    try { const geoRes = await f(`https://ipinfo.io/${basic.ip}/json`, { timeout: 10000 }); if (geoRes.ok) { const geo = await geoRes.json(); result.country = geo.country || ''; result.city = geo.city || ''; result.region = geo.region || ''; result.org = geo.org || ''; result.timezone = geo.timezone || ''; } } catch {}
    try { const typeRes = await f(`http://ip-api.com/json/${basic.ip}?fields=status,proxy,hosting,isp,org,as`, { timeout: 10000 }); if (typeRes.ok) { const data = await typeRes.json(); if (data.status === 'success') { if (data.hosting) result.proxyType = 'datacenter'; else if (data.proxy) result.proxyType = 'vpn'; else result.proxyType = 'residential'; result.blacklisted = !!data.proxy; if (!result.org) result.org = data.isp || data.org || ''; } } } catch {}
    return result;
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  RuCaptcha
// ================================================================
ipcMain.handle('get-rucaptcha-balance', async (_, apiKey) => { try { const f = await gf(); const res = await f(`https://rucaptcha.com/res.php?key=${apiKey}&action=getbalance&json=1`, { timeout: 10000 }); const data = await res.json(); if (data.status === 1) return { success: true, balance: parseFloat(data.request) }; return { success: false, error: data.request || data.error_text || 'Unknown error' }; } catch (e) { return { success: false, error: e.message }; } });

// ================================================================
//  WhatIsMyBrowser
// ================================================================
ipcMain.handle('validate-user-agent', async (_, apiKey, userAgent) => {
  try {
    const f = await gf();
    const res = await f('https://api.whatismybrowser.com/api/v2/user_agent_parse', { method: 'POST', headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ user_agent: userAgent }), timeout: 15000 });
    const data = await res.json();
    const p = data.parse || data.result?.parse || null;
    if (p) { const isAbusive = p.is_abusive || false; let status = 'valid'; if (isAbusive) status = 'abusive'; else if (p.software_type && p.software_type !== 'Browser') status = 'invalid'; return { success: true, status, reason: p.simple_software_string || p.software_name || '', details: { browser: p.software || p.software_name || '', browserVersion: p.software_version || p.software_version_full || '', browserFull: p.simple_software_string || '', os: p.operating_system || p.operating_system_name || '', osVersion: p.operating_system_version || p.operating_system_version_full || '', osFull: p.simple_operating_platform_string || '', engine: p.layout_engine || p.layout_engine_name || '', engineVersion: p.layout_engine_version || '', hardwareType: p.hardware_type || p.hardware_type_string || '', isAbusive } }; }
    if (data.result?.message_code === 'user_agent_parsed' || data.message_code === 'user_agent_parsed') { const r = data.result || data; return { success: true, status: 'valid', reason: r.message || '', details: { browser: r.software || '', browserVersion: r.software_version || '', browserFull: r.simple_software_string || '', os: r.operating_system || '', osVersion: r.operating_system_version || '', osFull: r.simple_operating_platform_string || '', engine: r.layout_engine || '', engineVersion: r.layout_engine_version || '', hardwareType: r.hardware_type || '', isAbusive: false } }; }
    return { success: false, error: data.result?.message || data.message || 'Parse failed' };
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  Topvisor
// ================================================================
ipcMain.handle('get-topvisor-balance', async (_, userId, apiKey) => { try { return await getTV(userId, apiKey).getBalance(); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-topvisor-projects', async (_, userId, apiKey) => { try { return await getTV(userId, apiKey).getProjects(); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-topvisor-summary', async (_, userId, apiKey, projectId, date) => { try { return await getTV(userId, apiKey).getProjectSummary(projectId, date ? { date } : {}); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-topvisor-history', async (_, userId, apiKey, projectId, daysBack) => { try { return await getTV(userId, apiKey).getCheckHistory(projectId, { daysBack: daysBack || 60 }); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-topvisor-keywords', async (_, userId, apiKey, projectId) => { try { return await getTV(userId, apiKey).getKeywords(projectId); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-topvisor-checker-price', async (_, userId, apiKey, projectId, regionsIndexes) => { try { return await getTV(userId, apiKey).getCheckerPrice(projectId, { regionsIndexes }); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('topvisor-check-on-demand', async (_, userId, apiKey, projectId, keywordIds, regionsIndexes) => { try { return await getTV(userId, apiKey).checkPositionOnDemand(projectId, keywordIds, regionsIndexes); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('topvisor-get-projects', async (_, userId, apiKey) => { try { return await getTV(userId, apiKey).getProjects(); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('topvisor-get-keywords', async (_, { userId, apiKey, projectId }) => { try { return await getTV(userId, apiKey).getKeywords(projectId); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('topvisor-get-positions', async (_, { userId, apiKey, projectId }) => { try { const result = await getTV(userId, apiKey).getPositions(projectId); if (!result.success) return result; return { success: true, positions: { headers: result.headers, keywords: result.keywords, existsDates: result.availableDates || [] } }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('topvisor-check-positions', async (_, { userId, apiKey, projectId }) => { try { return await getTV(userId, apiKey).checkPositionOnDemand(projectId, null, null); } catch (e) { return { success: false, error: e.message }; } });

// ================================================================
//  Cookies
// ================================================================
ipcMain.handle('get-profile-cookies-info', async (_, id) => { try { const f = path.join(app.getPath('userData'), 'profile-storage', `${id}.json`); if (!fs.existsSync(f)) return { success: true, count: 0, domains: 0, size: 0 }; const raw = fs.readFileSync(f, 'utf8'); const c = JSON.parse(raw); return { success: true, count: c.length, domains: new Set(c.map(x => x.domain).filter(Boolean)).size, size: Buffer.byteLength(raw) }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('clear-profile-cookies', async (_, id) => { try { const f = path.join(app.getPath('userData'), 'profile-storage', `${id}.json`); if (fs.existsSync(f)) fs.unlinkSync(f); return { success: true }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-app-path', () => ({ dataDir: app.getPath('userData'), userDataPath: app.getPath('userData') }));

// ================================================================
//  Файлы
// ================================================================
ipcMain.handle('openFileDialog', async (_, o) => { try { const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: o?.filters || [{ name: 'All Files', extensions: ['*'] }] }); if (r.canceled || !r.filePaths.length) return { success: false, canceled: true }; return { success: true, content: fs.readFileSync(r.filePaths[0], 'utf8'), path: r.filePaths[0] }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('saveFileDialog', async (_, content, defaultName) => { try { const r = await dialog.showSaveDialog(mainWindow, { defaultPath: defaultName }); if (r.canceled || !r.filePath) return { success: false, canceled: true }; fs.writeFileSync(r.filePath, content, 'utf8'); return { success: true, path: r.filePath }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('save-file', async (_, filename, content) => { try { const dir = path.join(app.getPath('userData'), 'data'); if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, filename), content, 'utf8'); return { success: true, path: path.join(dir, filename) }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('load-file', async (_, filename) => { try { const fp = path.join(app.getPath('userData'), 'data', filename); if (!fs.existsSync(fp)) return { success: false, error: 'File not found' }; return { success: true, content: fs.readFileSync(fp, 'utf8') }; } catch (e) { return { success: false, error: e.message }; } });

// ================================================================
//  Social
// ================================================================
ipcMain.handle('social-login', async (_, params) => { let tmpAuto = automation; let own = false; try { if (!tmpAuto) { tmpAuto = new BrowserAutomation({ onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }), onScreenshot: () => {} }); await tmpAuto.start({ rucaptchaApiKey: null }); own = true; } const social = new SocialAutomation(tmpAuto); const br = await tmpAuto.openBrowser(params.proxy, null); const pg = await tmpAuto.openPage(br, params.profile, params.proxy); const result = await social.login(pg, params.platform, params.login, params.password, params.accountId); await social._saveCookies(pg, params.accountId); try{await pg.close();}catch{} try{await br.close();}catch{} return result; } catch (e) { return { success: false, error: e.message }; } finally { if (own && tmpAuto) try{await tmpAuto.stop();}catch{} } });
ipcMain.handle('social-run-task', async (_, params) => { let tmpAuto = automation; let own = false; try { if (!tmpAuto) { tmpAuto = new BrowserAutomation({ onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }), onScreenshot: d => mainWindow?.webContents.send('automation-screenshot', d) }); await tmpAuto.start({ rucaptchaApiKey: null }); own = true; } const social = new SocialAutomation(tmpAuto); sendAction({ type: 'warmup', description: `🔗 Соцсеть: ${params.account.platform} → ${params.task.targetDomain}`, profileId: params.profile?.id, progress: 20 }); const result = await social.runSocialTask(params.account, params.task, params.proxy, params.profile); sendAction({ type: 'idle', description: result.success ? `✅ Соцсеть визит ${result.timeSpent}с` : `❌ ${result.error}`, profileId: null, progress: 100 }); return result; } catch (e) { return { success: false, error: e.message }; } finally { if (own && tmpAuto) try{await tmpAuto.stop();}catch{} } });

// ================================================================
//  Antidetect
// ================================================================
ipcMain.handle('check-antidetect', async (_, { profile, proxy }) => { let tmpAuto = automation; let own = false; try { if (!tmpAuto) { tmpAuto = new BrowserAutomation({ onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }), onScreenshot: () => {} }); await tmpAuto.start({ rucaptchaApiKey: null }); own = true; } const br = await tmpAuto.openBrowser(null); const pg = await tmpAuto.openPage(br, profile, null); const results = {}; try { tmpAuto.log('info', '🌐 Загрузка bot.sannysoft.com...'); try { await pg.goto('https://bot.sannysoft.com/', { waitUntil: 'networkidle2', timeout: 45000 }); } catch { tmpAuto.log('warn', '⚠️ Таймаут'); try { await pg.goto('https://bot.sannysoft.com/', { waitUntil: 'domcontentloaded', timeout: 30000 }); } catch { throw new Error('sannysoft не загрузился'); } } tmpAuto.log('info', '✅ sannysoft загружен'); await new Promise(r => setTimeout(r, 5000)); const screenshot = await pg.screenshot({ encoding: 'base64', type: 'png' }); const score = await pg.evaluate(() => { const rows = document.querySelectorAll('table tr'); let pass=0,fail=0,total=0; const failed=[]; rows.forEach(r=>{const cells=r.querySelectorAll('td');if(cells.length>=2){const lc=cells[cells.length-1];const cls=lc?.className||'';if(cls.includes('passed')||cls.includes('failed')){total++;const name=cells[0]?.textContent?.trim()||'';if(cls.includes('passed'))pass++;else{fail++;failed.push(name);}}}}); return{pass,fail,total,failed}; }).catch(()=>null); if(score?.failed) mainWindow?.webContents.send('automation-log',{level:'warn',message:`🛡️ Failed: ${score.failed.slice(0,10).join(', ')}`}); results.sannysoft=screenshot; results.sannysoftScore=score; } catch(e){ tmpAuto.log('error',`❌ sannysoft: ${e.message||e}`); } await pg.close().catch(()=>{}); await br.close().catch(()=>{}); return{success:true,results}; } catch(e){ return{success:false,error:e.message}; } finally{ if(own&&tmpAuto) try{await tmpAuto.stop();}catch{} } });

// ================================================================
//  ✅ v5.1: АВТОБЭКАП
//  - Автосохранение каждые 30 минут
//  - Хранение последних 10 бэкапов
//  - Ручной бэкап / восстановление через IPC
// ================================================================

const BACKUP_DIR = path.join(app.getPath('userData'), 'backups');
const MAX_BACKUPS = 10;
const AUTO_BACKUP_INTERVAL = 30 * 60 * 1000; // 30 минут
let autoBackupTimer = null;

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function getBackupList() {
  ensureBackupDir();
  try {
    return fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('backup-') && f.endsWith('.json'))
      .map(f => {
        const fp = path.join(BACKUP_DIR, f);
        const stat = fs.statSync(fp);
        let meta = {};
        try {
          const raw = fs.readFileSync(fp, 'utf8');
          const data = JSON.parse(raw);
          meta = {
            profiles: data.profiles?.length || 0,
            proxies: data.proxies?.length || 0,
            tasks: data.tasks?.length || 0,
            version: data._backupVersion || '?',
          };
        } catch {}
        return { filename: f, path: fp, size: stat.size, created: stat.mtimeMs, ...meta };
      })
      .sort((a, b) => b.created - a.created);
  } catch { return []; }
}

function cleanOldBackups() {
  const list = getBackupList();
  if (list.length > MAX_BACKUPS) {
    for (const old of list.slice(MAX_BACKUPS)) {
      try { fs.unlinkSync(old.path); } catch {}
    }
  }
}

function doBackup(source) {
  ensureBackupDir();
  try {
    // Получаем данные из localStorage через webContents
    if (!mainWindow || mainWindow.isDestroyed()) return { success: false, error: 'No window' };

    mainWindow.webContents.executeJavaScript(`localStorage.getItem('trafficbot-storage')`)
      .then(raw => {
        if (!raw) { console.log(`[BACKUP] No data to backup`); return; }
        try {
          const data = JSON.parse(raw);
          // Добавляем мета
          data._backupVersion = '5.1';
          data._backupSource = source;
          data._backupDate = new Date().toISOString();

          const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          const filename = `backup-${timestamp}.json`;
          const fp = path.join(BACKUP_DIR, filename);

          fs.writeFileSync(fp, JSON.stringify(data, null, 2), 'utf8');
          cleanOldBackups();

          const profiles = data.state?.profiles?.length || data.profiles?.length || 0;
          const proxies = data.state?.proxies?.length || data.proxies?.length || 0;
          console.log(`[BACKUP] ✅ ${source}: ${filename} (${profiles} profiles, ${proxies} proxies, ${Math.round(fs.statSync(fp).size / 1024)}KB)`);

          // Уведомляем renderer
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('automation-log', {
              level: 'success',
              message: `💾 Бэкап сохранён: ${filename} (${profiles} профилей, ${proxies} прокси)`
            });
          }
        } catch (e) { console.error(`[BACKUP] Parse error:`, e.message); }
      })
      .catch(e => console.error(`[BACKUP] JS error:`, e.message));

    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
}

function startAutoBackup() {
  if (autoBackupTimer) clearInterval(autoBackupTimer);
  // Первый бэкап через 5 минут после старта
  setTimeout(() => doBackup('auto-startup'), 5 * 60 * 1000);
  // Далее каждые 30 минут
  autoBackupTimer = setInterval(() => doBackup('auto-interval'), AUTO_BACKUP_INTERVAL);
  console.log(`[BACKUP] Auto-backup started: every ${AUTO_BACKUP_INTERVAL / 60000} min, max ${MAX_BACKUPS} files`);
}

// IPC: ручной бэкап
ipcMain.handle('backup-create', async () => {
  return doBackup('manual');
});

// IPC: список бэкапов
ipcMain.handle('backup-list', async () => {
  try { return { success: true, backups: getBackupList() }; }
  catch (e) { return { success: false, error: e.message }; }
});

// IPC: восстановление из бэкапа
ipcMain.handle('backup-restore', async (_, filename) => {
  try {
    const fp = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(fp)) return { success: false, error: 'File not found' };
    const raw = fs.readFileSync(fp, 'utf8');
    const data = JSON.parse(raw);

    // Убираем мета-поля перед восстановлением
    delete data._backupVersion;
    delete data._backupSource;
    delete data._backupDate;

    // Сохраняем текущее состояние как бэкап перед восстановлением
    doBackup('pre-restore');

    // Записываем в localStorage
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.webContents.executeJavaScript(
        `localStorage.setItem('trafficbot-storage', ${JSON.stringify(JSON.stringify(data))})`
      );
      // Перезагружаем страницу
      mainWindow.reload();
    }

    console.log(`[BACKUP] ✅ Restored: ${filename}`);
    return { success: true, filename };
  } catch (e) { return { success: false, error: e.message }; }
});

// IPC: удаление бэкапа
ipcMain.handle('backup-delete', async (_, filename) => {
  try {
    const fp = path.join(BACKUP_DIR, filename);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

// IPC: путь к папке бэкапов
ipcMain.handle('backup-get-path', () => {
  ensureBackupDir();
  return { success: true, path: BACKUP_DIR };
});

// Запуск автобэкапа при готовности приложения
app.whenReady().then(() => { startAutoBackup(); });

console.log('🚀 TrafficBot Pro v5.1 — main.cjs loaded (with auto-backup)');
