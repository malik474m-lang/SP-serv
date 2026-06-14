/**
 * browser-automation.cjs v12.0 (ЗАФИКСИРОВАНО)
 *
 * ⚠️ АНТИДЕТЕКТ 91% (10/11 sannysoft) — НЕ МЕНЯТЬ!
 * Текущая конфигурация:
 *   - puppeteer-extra + stealth plugin (синглтон, use() один раз)
 *   - Chrome через executablePath (реальный)
 *   - --disable-blink-features=AutomationControlled
 *   - evaluateOnNewDocument: webdriver=false, chrome.app/runtime/loadTimes/csi
 *   - CDP: webdriver=false
 *   - Подсчёт sannysoft: только строки с классом passed/failed
 *
 * ИЗМЕНЕНИЯ v10.3:
 *
 * 1. PROXY AUTH: page.authenticate() + CDP Network.setExtraHTTPHeaders
 *    — НЕ используем Fetch.requestPaused — он ЛОМАЕТ загрузку ресурсов!
 *    — page.authenticate() обрабатывает 407 автоматически
 *    — Для новых вкладок — повторный page.authenticate()
 *
 * 2. РАЗДЕЛЕНИЕ БРАУЗЕРОВ: Google → Chrome, Яндекс → Яндекс.Браузер
 *    — Автоматический поиск установленных браузеров
 *    — Яндекс.Браузер: C:\Users\...\AppData\Local\Yandex\YandexBrowser\Application\browser.exe
 *    — Chrome: C:\Program Files\Google\Chrome\Application\chrome.exe
 *    — Fallback на Puppeteer bundled Chromium если не найден
 *
 * 3. USER-AGENT: Автоматическое определение на основе выбранного браузера
 *    — Яндекс: YaBrowser в UA строке
 *    — Google: стандартный Chrome UA
 */
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const os = require('os');

const T = 60000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const gaussRandom = (mean, stddev) => {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const n = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return Math.max(0, mean + stddev * n);
};

const humanSleep = (min, max) => {
  const mean = (min + max) / 2;
  const stddev = (max - min) / 4;
  return sleep(Math.max(min * 0.5, gaussRandom(mean, stddev)));
};

let Solver = null;
try { Solver = require('@2captcha/captcha-solver').Solver; } catch {
  try { Solver = require('2captcha-ts').Solver; } catch {}
}

// ================================================================
//  ПОИСК УСТАНОВЛЕННЫХ БРАУЗЕРОВ
// ================================================================
function findBrowserPath(browserType) {
  const home = os.homedir();
  const paths = [];

  if (browserType === 'yandex') {
    // Яндекс.Браузер
    paths.push(
      path.join(home, 'AppData', 'Local', 'Yandex', 'YandexBrowser', 'Application', 'browser.exe'),
      'C:\\Program Files\\Yandex\\YandexBrowser\\Application\\browser.exe',
      'C:\\Program Files (x86)\\Yandex\\YandexBrowser\\Application\\browser.exe',
      path.join(home, 'AppData', 'Local', 'Yandex', 'YandexBrowser', 'browser.exe'),
    );
  } else {
    // Google Chrome
    paths.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(home, 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      // Linux
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium-browser',
      // macOS
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    );
  }

  for (const p of paths) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return null;
}

// ================================================================
//  USER-AGENT ГЕНЕРАЦИЯ
// ================================================================
function getYandexBrowserUA(baseUA) {
  // Добавляем YaBrowser к существующему UA
  const chromeMatch = baseUA.match(/Chrome\/([\d.]+)/);
  const chromeVer = chromeMatch ? chromeMatch[1] : '131.0.0.0';
  const yaBrowserVer = '25.1.0.' + Math.floor(Math.random() * 3000 + 1000);
  if (baseUA.includes('YaBrowser')) return baseUA;
  // Вставляем перед Safari/
  return baseUA.replace(
    /Safari\/[\d.]+/,
    `YaBrowser/${yaBrowserVer} Yowser/2.5 Safari/537.36`
  );
}

function getChromeUA(baseUA) {
  // Убираем YaBrowser и Yowser если есть
  return baseUA
    .replace(/\s*YaBrowser\/[\d.]+/g, '')
    .replace(/\s*Yowser\/[\d.]+/g, '')
    .replace(/\s+Safari/, ' Safari');
}

class BrowserAutomation {
  static _pptr = null;
  static _pptrInitialized = false;
  static _recaptchaAdded = false;

  constructor(o = {}) {
    this.onLog = o.onLog || (() => {});
    this.onScreenshot = o.onScreenshot || (() => {});
    this.puppeteer = null;
    this.solver = null;
    this.store = path.join(app.getPath('userData'), 'profile-storage');
    if (!fs.existsSync(this.store)) fs.mkdirSync(this.store, { recursive: true });

    // v10.0: Кэш путей к браузерам
    this._browserPaths = {};
    this._detectBrowsers();
  }

  _detectBrowsers() {
    const chromePath = findBrowserPath('chrome');
    const yandexPath = findBrowserPath('yandex');
    this._browserPaths.chrome = chromePath;
    this._browserPaths.yandex = yandexPath;
    if (chromePath) console.log(`[BA] Chrome: ${chromePath}`);
    else console.log(`[BA] Chrome не найден — используется Puppeteer Chromium`);
    if (yandexPath) console.log(`[BA] Яндекс.Браузер: ${yandexPath}`);
    else console.log(`[BA] Яндекс.Браузер не найден — используется Chrome/Chromium`);
  }

  log(l, m) { this.onLog(l, m); console.log(`[BA][${l}] ${m}`); }

  // ================================================================
  //  START
  // ================================================================
  async start(o = {}) {
    const key = o.rucaptchaApiKey;

    // v11.5: puppeteer-extra — СИНГЛТОН, use() только ОДИН раз
    if (!BrowserAutomation._pptrInitialized) {
      try {
        const pptr = require('puppeteer-extra');
        try {
          const StealthPlugin = require('puppeteer-extra-plugin-stealth');
          pptr.use(StealthPlugin());
          this.log('success', '✅ stealth plugin');
        } catch (e) {
          this.log('warn', `⚠️ stealth: ${e.message}`);
        }
        BrowserAutomation._pptr = pptr;
        BrowserAutomation._pptrInitialized = true;
      } catch {
        BrowserAutomation._pptr = require('puppeteer');
        BrowserAutomation._pptrInitialized = true;
      }
    }

    if (key) {
      try {
        const pptr = BrowserAutomation._pptr;
        try {
          const Plugin = require('puppeteer-extra-plugin-recaptcha');
          // Проверяем не добавлен ли уже
          if (!BrowserAutomation._recaptchaAdded) {
            pptr.use(Plugin({ provider: { id: '2captcha', token: key }, visualFeedback: true }));
            BrowserAutomation._recaptchaAdded = true;
          }
        } catch {}
        this.puppeteer = pptr;
        this.log('success', '✅ puppeteer-extra + stealth + recaptcha');
      } catch (e) {
        this.puppeteer = require('puppeteer');
        this.log('warn', `⚠️ puppeteer-extra: ${e.message}`);
      }
      if (Solver) {
        this.solver = new Solver(key);
        try {
          if (this.solver._in) this.solver._in = this.solver._in.replace('2captcha.com', 'rucaptcha.com');
          if (this.solver._res) this.solver._res = this.solver._res.replace('2captcha.com', 'rucaptcha.com');
          const proto = Object.getPrototypeOf(this.solver);
          if (proto) {
            const inDesc = Object.getOwnPropertyDescriptor(proto, 'in');
            const resDesc = Object.getOwnPropertyDescriptor(proto, 'res');
            if (inDesc?.get) {
              const origIn = inDesc.get.bind(this.solver);
              const origRes = resDesc?.get?.bind(this.solver);
              Object.defineProperty(this.solver, 'in', { get: () => origIn().replace('2captcha.com', 'rucaptcha.com') });
              if (origRes) Object.defineProperty(this.solver, 'res', { get: () => origRes().replace('2captcha.com', 'rucaptcha.com') });
            }
          }
        } catch (e) { this.log('warn', `⚠️ rucaptcha.com switch: ${e.message}`); }
        this.log('success', '✅ 2captcha Solver (rucaptcha.com)');
        try { this.log('info', `💰 ${await this.solver.balance()} ₽`); } catch (e) { this.log('warn', `⚠️ Balance: ${e}`); }
      }
    } else {
      this.puppeteer = BrowserAutomation._pptr;
      this.log('info', '📝 puppeteer-extra готов');
    }
    return { success: true };
  }

  async stop() { this.solver = null; }

  // ================================================================
  //  v10.0: OPEN BROWSER — выбор браузера по поисковой системе
  //  engine: 'google' | 'yandex' | null (по умолчанию chrome)
  // ================================================================
  async openBrowser(proxy, engine) {
    const a = [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--disable-gpu', '--disable-blink-features=AutomationControlled',
      '--disable-infobars', '--disable-default-apps',
      '--disable-features=TranslateUI', '--lang=ru-RU,ru',
      '--window-size=1366,768',
    ];
    if (proxy?.address) a.push(`--proxy-server=${proxy.type||'http'}://${proxy.address}:${proxy.port}`);

    const launchOptions = { headless: false, defaultViewport: null, args: a, protocolTimeout: 120000 };
    if (this._browserPaths.chrome) {
      launchOptions.executablePath = this._browserPaths.chrome;
      this.log('info', `🌐 Chrome: ${this._browserPaths.chrome}`);
    } else {
      this.log('info', '🌐 Puppeteer Chromium (Chrome не найден!)');
    }

    this.log('info', `🚀 Запуск браузера...`);
    const br = await this.puppeteer.launch(launchOptions);
    this.log('info', `✅ Браузер запущен`);

    // v10.0: Сохраняем proxy auth и engine для последующего использования
    if (proxy?.login && proxy?.password) {
      this.log('info', `🔐 Прокси auth: ${proxy.login}@${proxy.address}:${proxy.port}`);
      br._proxyAuth = { username: proxy.login, password: proxy.password };
    }
    br._engine = engine;

    return br;
  }

  // ================================================================
  //  v10.0: OPEN PAGE — CDP Fetch для прокси auth
  // ================================================================
  async openPage(br, profile, proxy) {
    this.log('info', '📄 Открываю страницу...');
    const pg = await br.newPage();
    this.log('info', '📄 Страница открыта');
    pg.setDefaultTimeout(T); pg.setDefaultNavigationTimeout(T);

    // v10.18: UA — всегда чистый Chrome (без YaBrowser)
    // Мобильные UA → десктопный (search/touch/ ломает referrer)
    let userAgent = profile?.userAgent || '';
    if (/iPhone|Android|Mobile|iPad/i.test(userAgent) || !userAgent) {
      userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36';
    }
    userAgent = getChromeUA(userAgent); // убираем YaBrowser если был

    if (userAgent) await pg.setUserAgent(userAgent);
    // v11.0: Viewport с небольшой случайной вариацией (более натурально)
    if (profile?.resolution) {
      const [w,h]=profile.resolution.split('x').map(Number);
      if(w>0) {
        // Люди не имеют идеально круглые разрешения — добавляем ±20px
        const vw = w - 10 + Math.floor(Math.random() * 20);
        const vh = h - 40 - Math.floor(Math.random() * 30); // минус панель задач
        await pg.setViewport({width:vw, height:vh});
      }
    }
    if (profile?.language) await pg.setExtraHTTPHeaders({'Accept-Language':profile.language});

    // ================================================================
    //  v10.3: PROXY AUTH — ТОЛЬКО page.authenticate()
    //
    //  ❌ CDP Fetch.enable УБРАН ПОЛНОСТЬЮ — он ломает загрузку
    //     картинок, CSS, JS, шрифтов (кракозябры на сайте).
    //     Даже с patterns: [] некоторые версии CDP всё равно
    //     перехватывают requestPaused для всех запросов.
    //
    //  ✅ page.authenticate() — стандартный механизм Puppeteer,
    //     автоматически обрабатывает 407 для всех запросов на странице.
    //     Для новых вкладок — вызываем authenticate() повторно.
    // ================================================================
    const proxyAuth = proxy?.login ? { username: proxy.login, password: proxy.password } : br._proxyAuth;
    if (proxyAuth) {
      try {
        await pg.authenticate(proxyAuth);
        this.log('success', `✅ Прокси auth: ${proxyAuth.username}@...`);
      } catch (e) {
        this.log('warn', `⚠️ pg.authenticate: ${e.message}`);

        // Резерв: CDP Network — добавляем Proxy-Authorization заголовок
        try {
          const cdpClient = await pg.target().createCDPSession();
          const credentials = Buffer.from(`${proxyAuth.username}:${proxyAuth.password}`).toString('base64');
          await cdpClient.send('Network.setExtraHTTPHeaders', {
            headers: { 'Proxy-Authorization': `Basic ${credentials}` }
          });
          await cdpClient.detach();
          this.log('info', `🔐 Proxy-Authorization через CDP Network`);
        } catch (e2) {
          this.log('warn', `⚠️ CDP Network fallback: ${e2.message}`);
        }
      }
    }

    // ================================================================
    //  v10.6: STEALTH ИНЪЕКЦИИ — безопасные для рендеринга
    //
    //  ✅ БЕЗОПАСНО (не ломает сайты):
    //    - navigator.webdriver = undefined
    //    - chrome.runtime, chrome.loadTimes, chrome.csi
    //    - navigator.plugins (через Proxy, не ломает итерацию)
    //    - navigator.languages
    //    - navigator.permissions.query patch
    //    - navigator.connection
    //    - navigator.hardwareConcurrency, deviceMemory
    //    - iframe webdriver cleanup
    //    - stack trace cleanup (без переопределения Error constructor)
    //
    //  ❌ УБРАНО (ломало сайты):
    //    - Object.prototype.hasOwnProperty override
    //    - Error constructor override
    //    - navigator.mimeTypes полная подмена
    // ================================================================

    // ================================================================
    //  v10.7: ВСЕ stealth патчи через CDP — выполняются ДО любого JS
    //  Это единственный надёжный способ обойти bot.sannysoft.com
    // ================================================================
    // ================================================================
    //  v10.13: МИНИМАЛЬНЫЙ АНТИДЕТЕКТ
    //
    //  При использовании РЕАЛЬНОГО браузера (Chrome/Яндекс.Браузер):
    //  - НЕ подменяем plugins, mimeTypes, hardware, languages
    //  - Реальный браузер уже имеет настоящие значения
    //  - Подмена создаёт НЕСООТВЕТСТВИЕ которое детектят Яндекс/Google
    //
    //  Подменяем ТОЛЬКО:
    //  1. navigator.webdriver = undefined
    //  2. chrome.runtime (минимально)
    //  3. Очистка стектрейсов от "puppeteer"
    // ================================================================
    // v10.15: Антидетект — ТОЛЬКО для Puppeteer Chromium (без executablePath)
    // Реальный Chrome/Яндекс.Браузер НЕ НУЖЕН антидетект — и он ЛОМАЕТ:
    // 1. Stealth plugin → "word word word" на странице
    // 2. CDP webdriver patch → может конфликтовать с Метрикой
    // 3. Error.captureStackTrace → ломает JS фреймворки
    // v10.19: webdriver patch — ВСЕГДА (и для реального браузера тоже)
    // Без этого navigator.webdriver = true → высокая роботность
    // НЕ трогаем plugins, mimeTypes, hardware — только webdriver
    // v11.5: CDP антидетект — stealth plugin не работает, делаем всё через CDP
    try {
      await pg.evaluateOnNewDocument(() => {
        // webdriver
        Object.defineProperty(navigator, 'webdriver', {get:()=>false, configurable:true});
        try{delete Object.getPrototypeOf(navigator).webdriver}catch(e){}
        // chrome
        if(!window.chrome)window.chrome={};
        window.chrome.app={isInstalled:false,InstallState:{DISABLED:'disabled',INSTALLED:'installed',NOT_INSTALLED:'not_installed'},RunningState:{CANNOT_RUN:'cannot_run',READY_TO_RUN:'ready_to_run',RUNNING:'running'}};
        if(!window.chrome.runtime||!window.chrome.runtime.PlatformOs)window.chrome.runtime={id:undefined,connect:function(){return{onDisconnect:{addListener:function(){}},postMessage:function(){}}},sendMessage:function(){},PlatformOs:{WIN:'win',MAC:'mac',LINUX:'linux'},PlatformArch:{X86_64:'x86-64'},RequestUpdateCheckStatus:{THROTTLED:'throttled',NO_UPDATE:'no_update',UPDATE_AVAILABLE:'update_available'}};
        if(!window.chrome.loadTimes)window.chrome.loadTimes=function(){return{requestTime:Date.now()/1000-5,startLoadTime:Date.now()/1000-4,commitLoadTime:Date.now()/1000-3,finishDocumentLoadTime:Date.now()/1000-2,finishLoadTime:Date.now()/1000-1,firstPaintTime:Date.now()/1000-3,firstPaintAfterLoadTime:0,navigationType:'Other',wasFetchedViaSpdy:false,wasNpnNegotiated:true,npnNegotiatedProtocol:'h2',wasAlternateProtocolAvailable:false,connectionInfo:'h2'}};
        if(!window.chrome.csi)window.chrome.csi=function(){return{onloadT:Date.now(),startE:Date.now()-3000,pageT:5000,tran:15}};
        // languages
        Object.defineProperty(navigator,'languages',{get:()=>['ru-RU','ru','en-US','en'],configurable:true});
        // plugins
        try{if(navigator.plugins.length<3){var p=[{name:'PDF Viewer',description:'Portable Document Format',filename:'internal-pdf-viewer',length:1},{name:'Chrome PDF Viewer',description:'',filename:'internal-pdf-viewer',length:1},{name:'Chromium PDF Viewer',description:'',filename:'internal-pdf-viewer',length:1}];Object.defineProperty(navigator,'plugins',{get:()=>p})}}catch(e){}
        // hardware
        try{if(!navigator.hardwareConcurrency||navigator.hardwareConcurrency<2)Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})}catch(e){}
        try{if(!navigator.deviceMemory)Object.defineProperty(navigator,'deviceMemory',{get:()=>8})}catch(e){}
        // permissions
        try{var oQ=navigator.permissions.query;navigator.permissions.query=function(p){return p.name==='notifications'?Promise.resolve({state:Notification.permission}):oQ.call(navigator.permissions,p)}}catch(e){}
        // vendor
        try{if(!navigator.vendor||navigator.vendor==='')Object.defineProperty(navigator,'vendor',{get:()=>'Google Inc.'})}catch(e){}
        // connection
        try{if(!navigator.connection)Object.defineProperty(navigator,'connection',{get:()=>({effectiveType:'4g',rtt:50,downlink:10,saveData:false})})}catch(e){}
        // cleanup
        try{Object.getOwnPropertyNames(window).filter(p=>/^cdc_/.test(p)).forEach(p=>{try{delete window[p]}catch(e){}})}catch(e){}
        // iframe
        try{var oG=HTMLIFrameElement.prototype.__lookupGetter__('contentWindow');if(oG)Object.defineProperty(HTMLIFrameElement.prototype,'contentWindow',{get:function(){var w=oG.call(this);if(w)try{Object.defineProperty(w.navigator,'webdriver',{get:()=>false})}catch(e){}return w}})}catch(e){}
      });
    } catch (e) {
      this.log('warn', `⚠️ CDP: ${e.message}`);
    }

    // Загрузка cookies
    try { const f=path.join(this.store,`${profile?.id}.json`); if(profile?.id&&fs.existsSync(f)){const c=JSON.parse(fs.readFileSync(f,'utf8'));if(Array.isArray(c)&&c.length)await pg.setCookie(...c);} } catch {}

    try {
      const ctx = br.defaultBrowserContext();
      await ctx.overridePermissions('https://ya.ru', []);
      await ctx.overridePermissions('https://yandex.ru', []);
      await ctx.overridePermissions('https://www.google.com', []);
    } catch {}

    pg.on('dialog', async dialog => { try { await dialog.dismiss(); } catch {} });

    // Убрано — всё в одном evaluateOnNewDocument выше

    // ================================================================
    //  v10.4: РЕАЛЬНЫЙ ПОДСЧЁТ ТРАФИКА через CDP Network
    //
    //  Network.dataReceived → encodedDataLength = реальные байты с провода
    //  Network.requestWillBeSent → подсчёт исходящих запросов + headers
    //  Network.loadingFinished → финальный encodedDataLength для запроса
    //
    //  НЕ влияет на загрузку ресурсов (в отличие от Fetch.enable)
    // ================================================================
    try {
      const trafficCdp = await pg.target().createCDPSession();
      await trafficCdp.send('Network.enable');

      pg._trafficStats = { bytesSent: 0, bytesReceived: 0, requestCount: 0 };
      pg._trafficCdp = trafficCdp;

      // Реальные полученные байты (encodedDataLength = сжатые байты по проводу)
      trafficCdp.on('Network.dataReceived', (params) => {
        pg._trafficStats.bytesReceived += (params.encodedDataLength || params.dataLength || 0);
      });

      // Подсчёт исходящих: headers + postData
      trafficCdp.on('Network.requestWillBeSent', (params) => {
        pg._trafficStats.requestCount++;
        // Оценка размера исходящего запроса: URL + headers + postData
        const req = params.request || {};
        let sentSize = (req.url || '').length;
        if (req.headers) {
          for (const [k, v] of Object.entries(req.headers)) {
            sentSize += (k + ': ' + v + '\r\n').length;
          }
        }
        if (req.postData) sentSize += req.postData.length;
        sentSize += 200; // HTTP method line + misc overhead
        pg._trafficStats.bytesSent += sentSize;
      });

    } catch (e) {
      this.log('warn', `⚠️ CDP Network для трафика: ${e.message}`);
      pg._trafficStats = { bytesSent: 0, bytesReceived: 0, requestCount: 0 };
    }

    return pg;
  }

  // Получить накопленную статистику трафика и остановить подсчёт
  _getTrafficStats(pg) {
    const stats = pg._trafficStats || { bytesSent: 0, bytesReceived: 0, requestCount: 0 };
    return {
      bytesSent: stats.bytesSent,
      bytesReceived: stats.bytesReceived,
      totalBytes: stats.bytesSent + stats.bytesReceived,
      requestCount: stats.requestCount,
    };
  }

  // ================================================================
  //  v10.4: SETUP AUTH + TRAFFIC ДЛЯ НОВОЙ ВКЛАДКИ
  // ================================================================
  async _setupCDPAuthForPage(pg, proxyAuth, parentPage) {
    // Auth
    if (proxyAuth) {
      try {
        await pg.authenticate(proxyAuth);
        this.log('info', `🔐 Auth для новой вкладки: OK`);
      } catch (e) {
        this.log('warn', `⚠️ Auth для вкладки: ${e.message}`);
        try {
          const cdpClient = await pg.target().createCDPSession();
          const credentials = Buffer.from(`${proxyAuth.username}:${proxyAuth.password}`).toString('base64');
          await cdpClient.send('Network.setExtraHTTPHeaders', { headers: { 'Proxy-Authorization': `Basic ${credentials}` } });
          await cdpClient.detach();
        } catch {}
      }
    }

    // Трафик — подключаем CDP Network и суммируем с родительской страницей
    try {
      const trafficCdp = await pg.target().createCDPSession();
      await trafficCdp.send('Network.enable');

      // Наследуем счётчик от родительской страницы (если есть)
      const parentStats = parentPage?._trafficStats || { bytesSent: 0, bytesReceived: 0, requestCount: 0 };
      pg._trafficStats = { ...parentStats };
      pg._trafficCdp = trafficCdp;

      trafficCdp.on('Network.dataReceived', (params) => {
        pg._trafficStats.bytesReceived += (params.encodedDataLength || params.dataLength || 0);
      });
      trafficCdp.on('Network.requestWillBeSent', (params) => {
        pg._trafficStats.requestCount++;
        const req = params.request || {};
        let sentSize = (req.url || '').length + 200;
        if (req.headers) { for (const [k, v] of Object.entries(req.headers)) sentSize += (k + ': ' + v + '\r\n').length; }
        if (req.postData) sentSize += req.postData.length;
        pg._trafficStats.bytesSent += sentSize;
      });
    } catch (e) {
      this.log('warn', `⚠️ CDP трафик для вкладки: ${e.message}`);
      pg._trafficStats = parentPage?._trafficStats || { bytesSent: 0, bytesReceived: 0, requestCount: 0 };
    }
  }

  // ================================================================
  //  REFERER — v10.8: сохраняем URL + запрос для Метрики
  // ================================================================
  async _setRefererForTarget(pg, searchPageUrl, _targetDomain) {
    pg._searchPageUrl = searchPageUrl;

    // Извлекаем поисковый запрос из URL
    let query = '';
    try {
      const u = new URL(searchPageUrl);
      query = u.searchParams.get('text') || u.searchParams.get('q') || '';
    } catch {}
    pg._searchQuery = query;

    this.log('info', `🔗 Referrer: ${searchPageUrl.substring(0, 80)}${query ? ` | Запрос: "${query}"` : ''}`);
  }

  async _disableRequestInterception(_pg) {}

  // ================================================================
  //  v11.1: ДВИЖЕНИЕ МЫШИ — человекоподобное с шумом и микро-паузами
  //
  //  Человеческая мышь:
  //  - Движется по КРИВОЙ (не по прямой!)
  //  - Ускоряется в начале, замедляется к концу
  //  - Имеет микро-паузы (человек "прицеливается")
  //  - Небольшой тремор руки (шум ±3-5px)
  //  - Иногда промахивается и корректирует
  //  - Скорость зависит от расстояния
  // ================================================================
  async _humanMouseMove(pg, fromX, fromY, toX, toY) {
    if (pg.isClosed()) return;
    const dist = Math.hypot(toX - fromX, toY - fromY);
    if (dist < 5) return;

    // Меньше шагов чтобы не таймаутить через прокси
    const steps = Math.max(8, Math.min(30, Math.floor(dist / 20) + Math.floor(Math.random() * 8)));

    // Промах мимо цели (30% шанс) — человек не идеален
    const overshoot = Math.random() < 0.3;
    const overshootDist = overshoot ? 5 + Math.random() * 15 : 0;
    const ovAngle = Math.random() * Math.PI * 2;
    const targetX = overshoot ? toX + Math.cos(ovAngle) * overshootDist : toX;
    const targetY = overshoot ? toY + Math.sin(ovAngle) * overshootDist : toY;

    // Контрольные точки Безье — СИЛЬНАЯ кривизна (не прямая!)
    // Используем 2 контрольные точки со случайным смещением
    const midX = (fromX + targetX) / 2;
    const midY = (fromY + targetY) / 2;
    const perpX = -(targetY - fromY); // перпендикуляр к линии
    const perpY = (targetX - fromX);
    const perpLen = Math.hypot(perpX, perpY) || 1;

    // Смещение кривой: 15-40% от расстояния, в случайную сторону
    const curvature1 = (0.15 + Math.random() * 0.25) * dist * (Math.random() < 0.5 ? 1 : -1);
    const curvature2 = (0.1 + Math.random() * 0.2) * dist * (Math.random() < 0.5 ? 1 : -1);

    const cx1 = fromX + (targetX - fromX) * (0.2 + Math.random() * 0.15) + (perpX / perpLen) * curvature1;
    const cy1 = fromY + (targetY - fromY) * (0.1 + Math.random() * 0.15) + (perpY / perpLen) * curvature1;
    const cx2 = fromX + (targetX - fromX) * (0.6 + Math.random() * 0.2) + (perpX / perpLen) * curvature2;
    const cy2 = fromY + (targetY - fromY) * (0.7 + Math.random() * 0.15) + (perpY / perpLen) * curvature2;

    // Микро-пауза перед началом движения (человек "прицеливается")
    if (Math.random() < 0.4) await sleep(50 + Math.random() * 200);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;

      // Кубическая кривая Безье
      let x = mt*mt*mt*fromX + 3*mt*mt*t*cx1 + 3*mt*t*t*cx2 + t*t*t*targetX;
      let y = mt*mt*mt*fromY + 3*mt*mt*t*cy1 + 3*mt*t*t*cy2 + t*t*t*targetY;

      // Тремор руки — случайный шум ±2-4px (уменьшается к концу)
      const tremor = (1 - t * 0.7) * (2 + Math.random() * 3);
      x += (Math.random() - 0.5) * tremor;
      y += (Math.random() - 0.5) * tremor;

      await pg.mouse.move(Math.round(x), Math.round(y));

      // Скорость: быстро в начале/середине, медленно к концу (прицеливание)
      // Формула: быстрый старт → крейсерская → замедление
      const speedPhase = t < 0.3 ? t / 0.3 : t > 0.8 ? 1 - (t - 0.8) / 0.2 * 0.6 : 1;
      const baseDelay = dist > 500 ? 4 : dist > 200 ? 7 : 10;
      const delay = baseDelay / (speedPhase * 0.8 + 0.2) + Math.random() * 6;

      // Микро-пауза (5% шанс) — человек иногда "задумывается" во время движения
      if (Math.random() < 0.05) {
        await sleep(delay + 80 + Math.random() * 200);
      } else {
        await sleep(delay);
      }
    }

    // Коррекция промаха
    if (overshoot) {
      await sleep(80 + Math.random() * 150);
      const corrSteps = 4 + Math.floor(Math.random() * 6);
      for (let i = 1; i <= corrSteps; i++) {
        const t2 = i / corrSteps;
        const cx = targetX + (toX - targetX) * t2 + (Math.random() - 0.5) * 2;
        const cy = targetY + (toY - targetY) * t2 + (Math.random() - 0.5) * 2;
        await pg.mouse.move(Math.round(cx), Math.round(cy));
        await sleep(15 + Math.random() * 30);
      }
    }
  }

  // v11.1: Скролл — человек скроллит неравномерно, с паузами
  async _humanScroll(pg, direction = 1) {
    if (pg.isClosed()) return;
    const bursts = 1 + Math.floor(Math.random() * 3);
    for (let b = 0; b < bursts; b++) {
      // Каждый burst — серия из 2-5 scroll событий
      const chunks = 2 + Math.floor(Math.random() * 4);
      for (let c = 0; c < chunks; c++) {
        // Случайная амплитуда скролла (человек не скроллит одинаково)
        const delta = direction * (30 + Math.floor(Math.random() * 150));
        await pg.mouse.wheel({ deltaY: delta });
        // Пауза между scroll событиями внутри burst
        await sleep(20 + Math.random() * 60);
      }
      // Пауза между bursts — человек остановился почитать
      if (b < bursts - 1) await sleep(300 + Math.random() * 1500);
    }
  }

  // v11.1: Idle movement — случайные микро-движения как у человека
  // Человек НЕ двигает мышь постоянно — есть паузы, рывки, дрейф
  async _idleMouseMovement(pg, mouseX, mouseY, durationMs) {
    const end = Date.now() + durationMs;
    let x = mouseX, y = mouseY;
    while (Date.now() < end && !pg.isClosed()) {
      const action = Math.random();
      if (action < 0.4) {
        // 40% — микро-дрейф (тремор руки на мышке)
        x += (Math.random() - 0.5) * 4;
        y += (Math.random() - 0.5) * 3;
        await pg.mouse.move(Math.round(x), Math.round(y));
        await sleep(100 + Math.random() * 500);
      } else if (action < 0.7) {
        // 30% — пауза (человек читает, рука не двигается)
        await sleep(500 + Math.random() * 3000);
      } else if (action < 0.9) {
        // 20% — небольшое перемещение к случайной точке
        const tx = x + (Math.random() - 0.5) * 100;
        const ty = y + (Math.random() - 0.5) * 80;
        x = Math.max(30, Math.min(1330, tx));
        y = Math.max(30, Math.min(720, ty));
        // Плавное движение через несколько точек
        const moveSteps = 3 + Math.floor(Math.random() * 5);
        for (let s = 1; s <= moveSteps; s++) {
          const mx = mouseX + (x - mouseX) * (s / moveSteps) + (Math.random() - 0.5) * 3;
          const my = mouseY + (y - mouseY) * (s / moveSteps) + (Math.random() - 0.5) * 3;
          await pg.mouse.move(Math.round(mx), Math.round(my));
          await sleep(20 + Math.random() * 40);
        }
        mouseX = x; mouseY = y;
        await sleep(200 + Math.random() * 800);
      } else {
        // 10% — длинная пауза (человек отвлёкся)
        await sleep(2000 + Math.random() * 4000);
      }
    }
    return { x, y };
  }

  async _triggerDOMEvents(pg) {
    try {
      await pg.evaluate(() => {
        const elements = document.querySelectorAll('a, button, input, p, h1, h2, h3, img, div');
        if (!elements.length) return;
        const el = elements[Math.floor(Math.random() * Math.min(elements.length, 30))];
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0 || rect.top < 0 || rect.top > window.innerHeight) return;
        el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 }));
        el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 }));
        setTimeout(() => { el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); el.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })); }, 200 + Math.random() * 800);
        if (Math.random() < 0.2 && (el.tagName === 'A' || el.tagName === 'BUTTON' || el.tagName === 'INPUT')) {
          el.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
          setTimeout(() => el.dispatchEvent(new FocusEvent('blur', { bubbles: false })), 500 + Math.random() * 1500);
        }
      });
    } catch {}
  }

  // ================================================================
  //  v11.0: ПРОГРЕВ ПОИСКОВИКА — заходим на главную перед поиском
  // ================================================================
  async _warmupSearchEngine(pg, engine, pid) {
    try {
      const url = engine === 'yandex' ? 'https://yandex.ru' : 'https://www.google.com';
      this.log('info', `🏠 [${pid}] Прогрев: ${url}`);
      await pg.goto(url, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
      await humanSleep(2000, 5000);
      await this._dismissPopups(pg);

      // Случайное поведение на главной — как настоящий пользователь
      if (Math.random() < 0.4) {
        // Иногда скроллим немного
        await this._humanScroll(pg, 1);
        await humanSleep(1000, 3000);
      }
      if (Math.random() < 0.3) {
        // Иногда двигаем мышь
        await this._humanMouseMove(pg, 400, 300, 200 + Math.random() * 800, 100 + Math.random() * 400);
        await humanSleep(500, 1500);
      }
    } catch (e) {
      this.log('warn', `⚠️ [${pid}] Прогрев: ${e.message}`);
    }
  }

  // ================================================================
  //  v11.0: ВВОД ПОИСКОВОГО ЗАПРОСА — печатаем как человек
  // ================================================================
  async _typeSearchQuery(pg, phrase, engine, pid) {
    try {
      // Находим поисковую строку
      const inputSelector = engine === 'yandex'
        ? 'input[name="text"], input.input__control, #text, .search3__input input, .mini-suggest__input'
        : 'input[name="q"], textarea[name="q"], input[title="Поиск"], input[title="Search"]';

      const input = await pg.$(inputSelector);
      if (!input) {
        this.log('warn', `⚠️ [${pid}] Поисковая строка не найдена — goto`);
        return false;
      }

      // Кликаем по поисковой строке
      const inputBox = await input.boundingBox();
      if (inputBox) {
        await this._humanMouseMove(pg, 400, 300, inputBox.x + inputBox.width * 0.3, inputBox.y + inputBox.height / 2);
        await humanSleep(200, 500);
        await pg.mouse.click(inputBox.x + inputBox.width * 0.3, inputBox.y + inputBox.height / 2);
      } else {
        await input.click();
      }
      await humanSleep(300, 800);

      // Очищаем строку
      await input.click({ clickCount: 3 });
      await humanSleep(100, 300);

      // Печатаем запрос — как человек с случайной скоростью
      this.log('info', `⌨️ [${pid}] Печатаю: "${phrase}"`);
      for (let i = 0; i < phrase.length; i++) {
        await pg.keyboard.type(phrase[i], { delay: 0 });
        // Скорость печати: 50-200ms, иногда пауза (человек думает)
        const baseDelay = 40 + Math.random() * 120;
        const thinkPause = Math.random() < 0.05 ? 300 + Math.random() * 800 : 0;
        // Иногда опечатка + backspace (10% шанс)
        if (Math.random() < 0.03 && i < phrase.length - 2) {
          const typo = String.fromCharCode(97 + Math.floor(Math.random() * 26));
          await pg.keyboard.type(typo, { delay: 0 });
          await sleep(100 + Math.random() * 200);
          await pg.keyboard.press('Backspace');
          await sleep(50 + Math.random() * 150);
        }
        await sleep(baseDelay + thinkPause);
      }

      await humanSleep(500, 1500);

      // Нажимаем Enter
      await pg.keyboard.press('Enter');
      await humanSleep(1000, 2000);

      // Ждём загрузку результатов
      try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }); } catch {}
      await sleep(2000);

      return true;
    } catch (e) {
      this.log('warn', `⚠️ [${pid}] Ввод запроса: ${e.message}`);
      return false;
    }
  }

  // ================================================================
  //  АЛИСА AI — заход через Яндекс Алису и переход на целевой сайт
  // ================================================================
  async _visitViaAlice(pg, task, pid) {
    const prompt = task.alicePrompt || `расскажи про ${task.targetUrl}`;
    const targetNorm = task.targetUrl.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();

    this.log('info', `🤖 [${pid}] Алиса AI: "${prompt.substring(0, 50)}"`);

    try {
      // Заходим на Алису
      await pg.goto('https://alice.yandex.ru', { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
      await humanSleep(3000, 5000);
      await this._dismissPopups(pg);

      // Ищем поле ввода
      const inputSel = 'textarea, input[type="text"], [contenteditable="true"], .chat-input textarea, .message-input';
      const input = await pg.$(inputSel);
      if (!input) {
        this.log('warn', `⚠️ [${pid}] Алиса: поле ввода не найдено`);
        return false;
      }

      // Кликаем и вводим промпт
      await input.click();
      await humanSleep(500, 1000);

      // Печатаем промпт
      const promptLines = prompt.split('\n').filter(l => l.trim());
      const selectedPrompt = promptLines[Math.floor(Math.random() * promptLines.length)] || prompt;

      for (let i = 0; i < selectedPrompt.length; i++) {
        await pg.keyboard.type(selectedPrompt[i], { delay: 0 });
        await sleep(40 + Math.random() * 100);
      }
      await humanSleep(500, 1000);

      // Отправляем
      await pg.keyboard.press('Enter');
      this.log('info', `🤖 [${pid}] Алиса: ожидаю ответ...`);

      // Ждём ответ Алисы (до 30 сек)
      await humanSleep(5000, 10000);

      // Скроллим вниз чтобы увидеть ответ
      await this._humanScroll(pg, 1);
      await humanSleep(2000, 4000);

      // Ищем ссылку на целевой сайт в ответе
      const linkFound = await pg.evaluate((norm) => {
        var links = document.querySelectorAll('a[href]');
        for (var i = 0; i < links.length; i++) {
          var href = (links[i].getAttribute('href') || '').toLowerCase();
          if (href.includes(norm)) {
            links[i].removeAttribute('target');
            links[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            return true;
          }
        }
        return false;
      }, targetNorm).catch(() => false);

      if (linkFound) {
        this.log('info', `🤖 [${pid}] Алиса: ссылка на ${task.targetUrl} найдена!`);
        await humanSleep(1000, 2000);

        // Кликаем по ссылке
        const clicked = await pg.evaluate((norm) => {
          var links = document.querySelectorAll('a[href]');
          for (var i = 0; i < links.length; i++) {
            if ((links[i].getAttribute('href') || '').toLowerCase().includes(norm)) {
              links[i].click();
              return true;
            }
          }
          return false;
        }, targetNorm).catch(() => false);

        if (clicked) {
          await sleep(3000);
          try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
          this.log('success', `🤖 [${pid}] Алиса → ${pg.url().substring(0, 60)}`);
          return true;
        }
      }

      this.log('warn', `⚠️ [${pid}] Алиса: ссылка на ${task.targetUrl} не найдена в ответе`);
      return false;
    } catch (e) {
      this.log('warn', `⚠️ [${pid}] Алиса: ${e.message}`);
      return false;
    }
  }

  async _dismissPopups(pg) {
    if (pg.isClosed()) return;
    try {
      await pg.evaluate(() => {
        const closeSels = ['[class*="distribution"] [class*="close"]','[class*="Distribution"] [class*="Close"]','[class*="browser-install"] [class*="close"]','[class*="BrowserInstall"] [class*="Close"]','[class*="promo"] [class*="close"]','[class*="Promo"] [class*="Close"]','.Modal-Close','.modal__close','.Popup-Close','.popup__close','[data-testid="close"]','[data-testid="modal-close"]','[aria-label="Закрыть"]','[aria-label="Close"]','button[class*="close" i]','button[class*="dismiss" i]','.DistributionPopup-Close','.SmartBanner-Close','.smart-banner__close','.YndxBug-Close','button[class*="later" i]','button[class*="skip" i]','button[class*="cancel" i]'];
        for (const sel of closeSels) { try { document.querySelectorAll(sel).forEach(el => { if (el.offsetWidth > 0 && el.offsetHeight > 0) el.click(); }); } catch {} }
        const hideSels = ['[class*="distribution" i]','[class*="Distribution"]','[class*="browser-install" i]','[class*="BrowserInstall"]','[class*="promo-banner" i]','[class*="SmartBanner"]','[class*="smart-banner"]','[class*="YndxBug"]','.Modal_visible','.Popup_visible'];
        for (const sel of hideSels) { try { document.querySelectorAll(sel).forEach(el => { el.style.display = 'none'; el.style.visibility = 'hidden'; }); } catch {} }
        try { document.body.style.overflow = ''; document.documentElement.style.overflow = ''; } catch {}
      });
    } catch {}
  }

  // ================================================================
  //  ANALYTICS
  // ================================================================
  async _waitForAnalytics(pg, pid) {
    this.log('info', `⏳ [${pid}] Ожидание аналитики...`);
    try {
      const result = await pg.evaluate(() => {
        return new Promise((resolve) => {
          let checks = 0;
          const check = () => {
            checks++;
            const hasMetrika = !!(window.Ya?.Metrika2 || window.Ya?.Metrika || window.ym || document.querySelector('script[src*="mc.yandex"]'));
            const hasGA = !!(window.gtag || window.ga || window.dataLayer || document.querySelector('script[src*="googletagmanager"]'));
            if (hasMetrika || hasGA || checks >= 30) resolve({ metrika: hasMetrika, ga: hasGA, checks });
            else setTimeout(check, 500);
          };
          check();
        });
      }).catch(() => ({ metrika: false, ga: false, checks: 0 }));
      if (result.metrika) this.log('success', `📊 [${pid}] Метрика обнаружена`);
      if (result.ga) this.log('success', `📊 [${pid}] GA/GTM обнаружен`);
      await sleep(3000);
    } catch (e) { this.log('warn', `⚠️ [${pid}] analytics: ${e.message}`); }
  }

  async _waitForMetrikaBeacon(pg) {
    try { await pg.evaluate(() => new Promise(resolve => setTimeout(resolve, 5000))); } catch {}
  }

  // ================================================================
  //  v10.10: Конкурентный серфинг — надёжная версия
  //
  //  Проблема v10.9: индексы элементов сдвигались после scrollIntoView,
  //  box мог быть null или за пределами экрана, клик не попадал.
  //
  //  Решение: сохраняем href конкурентов, используем goto для перехода
  //  (надёжнее клика), goBack для возврата в SERP.
  // ================================================================
  async _visitCompetitors(pg, task, engine, pid, profileId) {
    if (!task.competitorSurfing || !task.competitorCount) return;

    const count = task.competitorCount || 2;
    const minTime = task.competitorMinTime || 3;
    const maxTime = task.competitorMaxTime || 8;
    const exclude = (task.competitorExclude || []).map(d => d.toLowerCase().replace(/^www\./, ''));
    const targetNorm = task.targetUrl.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();

    this.log('info', `👥 [${pid}] Конкурентный серфинг: ${count} сайтов × ${minTime}-${maxTime}с`);

    // Сохраняем URL поисковой выдачи для возврата
    const serpUrl = pg.url();

    // Собираем URL конкурентов из выдачи
    const competitors = await pg.evaluate((targetNorm, exclude) => {
      var unwrap = function(h) {
        try {
          var u = new URL(h, location.origin);
          if (u.pathname === '/url') { var q = u.searchParams.get('q'); if (q) return q; }
          if (u.pathname.includes('/clck')) { var url = u.searchParams.get('url'); if (url) return url; }
        } catch(e){}
        return h;
      };

      // Домены которые ВСЕГДА исключаем (поисковики, сервисы)
      var blockedDomains = [
        'google.com', 'google.ru', 'gstatic.com', 'googleapis.com', 'googleusercontent.com',
        'yandex.ru', 'yandex.com', 'yandex.net', 'ya.ru', 'yastatic.net',
        'mail.ru', 'ok.ru', 'vk.com',
        'youtube.com', 'youtu.be',
        'wikipedia.org', 'wikimedia.org',
        'webcache.googleusercontent.com',
        'translate.google.com', 'translate.yandex.ru',
        'maps.google.com', 'maps.yandex.ru',
      ];

      var isDomainBlocked = function(domain) {
        domain = domain.replace(/^www\./, '').toLowerCase();
        for (var b = 0; b < blockedDomains.length; b++) {
          if (domain === blockedDomains[b] || domain.endsWith('.' + blockedDomains[b])) return true;
        }
        return false;
      };

      var results = [];
      var links = document.querySelectorAll('a[href]');
      for (var i = 0; i < links.length && results.length < 20; i++) {
        var a = links[i];
        var href = a.getAttribute('href') || '';
        if (!href || href === '#' || href.startsWith('javascript:')) continue;

        var real = unwrap(href);

        // Парсим URL
        var fullUrl, domain;
        try {
          // Убираем двойные слэши: //yandex.ru → https://yandex.ru
          var cleaned = real.replace(/^\/\//, 'https://');
          if (!cleaned.startsWith('http')) cleaned = 'https://' + cleaned.replace(/^\/+/, '');
          fullUrl = new URL(cleaned).href;
          domain = new URL(fullUrl).hostname.replace(/^www\./, '').toLowerCase();
        } catch(e) { continue; }

        // Фильтрация по домену
        if (!domain || domain.length < 4) continue;
        if (isDomainBlocked(domain)) continue;
        if (domain.includes(targetNorm) || targetNorm.includes(domain)) continue;
        if (exclude.some(function(ex) { return domain.includes(ex) || ex.includes(domain); })) continue;

        // Видимость элемента
        var rect = a.getBoundingClientRect();
        if (rect.width < 20 || rect.height < 8) continue;

        // Не дублируем
        if (results.some(function(r) { return r.domain === domain; })) continue;

        results.push({ domain: domain, url: fullUrl });
      }
      return results;
    }, targetNorm, exclude).catch((e) => { this.log('warn', `⚠️ Ошибка сбора конкурентов: ${e.message}`); return []; });

    if (competitors.length === 0) {
      this.log('warn', `⚠️ [${pid}] Нет конкурентов в выдаче`);
      return;
    }

    const toVisit = competitors.slice(0, count);
    this.log('info', `👥 [${pid}] Найдено ${competitors.length} конкурентов, посещаю ${toVisit.length}: ${toVisit.map(c => c.domain).join(', ')}`);

    for (let ci = 0; ci < toVisit.length; ci++) {
      const comp = toVisit[ci];
      if (pg.isClosed()) break;

      try {
        this.log('info', `👥 [${pid}] Конкурент ${ci + 1}/${toVisit.length}: ${comp.domain}`);

        // Скроллим вниз перед "кликом" — имитация просмотра выдачи
        for (let s = 0; s < 2 + Math.floor(Math.random() * 3); s++) {
          await this._humanScroll(pg, 1);
          await humanSleep(500, 1500);
        }
        await humanSleep(500, 1500);

        // Переходим на конкурента через goto (надёжнее клика)
        const compUrl = comp.url;
        this.log('info', `👥 [${pid}] goto: ${compUrl.substring(0, 80)}`);

        const compPagesBefore = (await pg.browser().pages()).length;

        await pg.goto(compUrl, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}

        // Закрываем лишние вкладки
        await sleep(500);
        const compPages = await pg.browser().pages();
        if (compPages.length > compPagesBefore) {
          const activePage = compPages[compPages.length - 1];
          for (const p of compPages) { if (p !== activePage) { try { await p.close(); } catch {} } }
          pg = activePage;
        }

        const compCurrentUrl = pg.url();
        this.log('info', `👥 [${pid}] На конкуренте: ${compCurrentUrl.substring(0, 80)}`);

        // Если сайт не загрузился — пропускаем
        if (compCurrentUrl.includes('chrome-error://') || compCurrentUrl.includes('about:blank')) {
          this.log('warn', `⚠️ [${pid}] Конкурент не загрузился — пропуск`);
          try { await pg.goBack({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}
          await sleep(1000);
          continue;
        }

        await this._dismissPopups(pg);

        // Проводим мало времени
        const timeOnCompetitor = minTime + Math.random() * (maxTime - minTime);
        await this._browse(pg, timeOnCompetitor, {
          enableScrolling: true,
          enableMouseMovement: true,
          enableClicking: false,
          enablePageReading: true,
        });

        // Сохраняем cookies конкурента в профиль
        this._save(pg, profileId);
        this.log('info', `👥 [${pid}] Ушёл с ${comp.domain} через ${Math.round(timeOnCompetitor)}с (cookies сохранены)`);

        // Возвращаемся в поисковик
        // Сначала пробуем goBack, если не работает — goto serpUrl
        try {
          await pg.goBack({ waitUntil: 'networkidle2', timeout: 15000 });
        } catch {
          this.log('info', `👥 [${pid}] goBack не сработал, goto SERP`);
          await pg.goto(serpUrl, { waitUntil: 'networkidle2', timeout: 20000 }).catch(() => {});
        }
        await humanSleep(1500, 3000);
        await this._dismissPopups(pg);

        // Проверяем что вернулись и решаем капчу если нужно
        const currentUrl = pg.url();
        if (currentUrl.includes('showcaptcha') || currentUrl.includes('checkcaptcha')) {
          this.log('info', `🤖 [${pid}] Капча после возврата — решаю...`);
          await this._solveYaCaptcha(pg, serpUrl);
          await this._dismissPopups(pg);
        } else if (!currentUrl.includes('/search')) {
          this.log('warn', `⚠️ [${pid}] Не в поисковике: ${currentUrl.substring(0, 60)}, goto SERP`);
          await pg.goto(serpUrl, { waitUntil: 'networkidle2', timeout: 20000 }).catch(() => {});
          await sleep(3000);
          await this._dismissPopups(pg);
          // Проверяем капчу после goto
          if (pg.url().includes('showcaptcha') || pg.url().includes('checkcaptcha')) {
            this.log('info', `🤖 [${pid}] Капча на SERP — решаю...`);
            await this._solveYaCaptcha(pg, serpUrl);
          }
        }

      } catch (e) {
        this.log('warn', `⚠️ [${pid}] Конкурент ${comp.domain}: ${e.message}`);
        // Возвращаемся в SERP
        try { await pg.goto(serpUrl, { waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
        await sleep(2000);
      }
    }

    // Сохраняем все накопленные cookies (SERP + конкуренты)
    this._save(pg, profileId);
    this.log('success', `👥 [${pid}] Конкурентный серфинг завершён (все cookies сохранены)`);
    await humanSleep(1000, 2500);
  }

  // ================================================================
  //  v10.5: ЗАДАЧА — конкурентный серфинг + целевой сайт
  // ================================================================
  async runSearchTask(profile, task, proxy, beh) {
    let br=null; let pg=null;
    const pid=(profile.id||'').substring(0,6);
    try {
      // v11.0: Оптимизация безопасности
      const engine=task.searchEngine==='both'?(Math.random()<0.7?'yandex':'google'):task.searchEngine;
      // Случайная фраза из ВСЕХ фраз задачи (не только первой)
      const phrase=task.searchPhrases[Math.floor(Math.random()*task.searchPhrases.length)]||'';
      this.log('info',`🔍 [${pid}] ${engine==='yandex'?'Яндекс':'Google'} (Chrome): "${phrase}"`);

      br=await this.openBrowser(proxy, engine);
      pg=await this.openPage(br,profile,proxy);

      // Алиса AI — если включена и random попал в процент
      if (task.aliceEnabled && task.alicePercent > 0 && Math.random() * 100 < task.alicePercent) {
        const aliceOk = await this._visitViaAlice(pg, task, pid);
        if (aliceOk) {
          // Алиса перевела на целевой сайт — проводим время
          await this._waitForAnalytics(pg, pid);
          const dur = Math.max(task.minTimeOnSite + Math.random() * (task.maxTimeOnSite - task.minTimeOnSite), 30);
          await this._browse(pg, dur, { enableScrolling: true, enableMouseMovement: true, enableClicking: true, enablePageReading: true, ...beh });
          this._save(pg, profile.id);
          const traffic = this._getTrafficStats(pg);
          this.log('success', `🤖 [${pid}] Алиса → ${Math.round(dur)}с на ${task.targetUrl}`);
          await this._close(pg, br);
          return { success: true, timeSpent: Math.round(dur), cookies: 1, searchEngine: 'alice', phrase, traffic };
        }
        // Алиса не нашла ссылку — fallback на обычный поиск
        this.log('info', `🤖 [${pid}] Алиса не нашла ссылку — обычный поиск`);
      }

      // Прогрев — заходим на главную поисковика
      await this._warmupSearchEngine(pg, engine, pid);

      const ok = engine==='yandex'
        ? await this._yandex(pg,phrase,pid)
        : await this._google(pg,phrase,pid,proxy,profile);

      if(!ok){await this._close(pg,br);return{success:false,error:'Search failed'};}

      await humanSleep(2000, 4000);

      // *** Конкурентный серфинг ПЕРЕД целевым сайтом ***
      this.log('info', `👥 [${pid}] competitor: surfing=${task.competitorSurfing} count=${task.competitorCount}`);
      if (task.competitorSurfing && task.competitorCount > 0) {
        await this._visitCompetitors(pg, task, engine, pid, profile.id);
      } else {
        this.log('info', `👥 [${pid}] Конкурентный серфинг ВЫКЛЮЧЕН`);
      }

      // v10.11: После конкурентного серфинга проверяем что мы на SERP, не на капче
      const postCompUrl = pg.url();
      if (postCompUrl.includes('showcaptcha') || postCompUrl.includes('checkcaptcha')) {
        this.log('info', `🤖 [${pid}] Капча после конкурентов — решаю...`);
        const searchUrl = engine === 'yandex'
          ? `https://yandex.ru/search/?text=${encodeURIComponent(phrase)}&lr=213`
          : `https://www.google.com/search?q=${encodeURIComponent(phrase)}&hl=ru&gl=ru`;
        await this._solveYaCaptcha(pg, searchUrl);
        await this._dismissPopups(pg);
        // Если капча не решена — пробуем перезагрузить поиск
        if (pg.url().includes('showcaptcha') || pg.url().includes('checkcaptcha')) {
          this.log('warn', `⚠️ [${pid}] Капча не решена, повторяю поиск...`);
          await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
          await sleep(3000);
          if (await this._isYaCaptcha(pg)) {
            this.log('warn', `⚠️ [${pid}] Капча снова — пропускаю`);
            await this._close(pg, br);
            return { success: false, error: 'Captcha after competitors' };
          }
        }
      } else if (!postCompUrl.includes('/search')) {
        // Не на SERP — перезагружаем
        this.log('info', `🔄 [${pid}] Не на SERP после конкурентов, перезагружаю поиск`);
        const searchUrl = engine === 'yandex'
          ? `https://yandex.ru/search/?text=${encodeURIComponent(phrase)}&lr=213`
          : `https://www.google.com/search?q=${encodeURIComponent(phrase)}&hl=ru&gl=ru`;
        await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        await sleep(3000);
        await this._dismissPopups(pg);
      }

      const searchPageUrl = pg.url();
      this.log('info', `🔗 [${pid}] Поисковая: ${searchPageUrl.substring(0, 100)}`);
      await this._setRefererForTarget(pg, searchPageUrl, task.targetUrl);

      // v10.16: Правильный referrer с поисковым запросом
      let correctReferrer;
      if (engine === 'yandex') {
        correctReferrer = `https://yandex.ru/search/?text=${encodeURIComponent(phrase)}&lr=213`;
      } else {
        correctReferrer = `https://www.google.com/search?q=${encodeURIComponent(phrase)}&hl=ru&gl=ru`;
      }

      // _findTarget теперь использует goto с referer вместо клика
      const result=await this._findTarget(pg,task.targetUrl,task.maxSearchPages||5,engine,pid, proxy);
      if(!result.found){
        this.log('warn',`⚠️ [${pid}] Не найден`);
        await this._close(result.page,br);return{success:false,error:'Not found'};
      }
      pg = result.page;

      // Ждём Метрику
      await this._waitForAnalytics(pg, pid);

      // Проверяем referrer
      const currentReferrer = await pg.evaluate(() => document.referrer).catch(() => '');
      this.log('info', `🔗 [${pid}] referrer = "${currentReferrer.substring(0, 100)}"`);
      const referrerHasQuery = currentReferrer.includes('text=') || currentReferrer.includes('q=');

      if (referrerHasQuery) {
        this.log('success', `✅ [${pid}] Referrer с запросом ОК`);
      } else {
        this.log('info', `🔗 [${pid}] Referrer без запроса — инициализирую Метрику с правильным referer`);
        try {
          const ymResult = await pg.evaluate((referer) => {
            // 1. Переопределяем document.referrer
            try {
              Object.defineProperty(document, 'referrer', {
                get: function() { return referer; },
                configurable: true
              });
            } catch(e) {}

            // 2. Ищем ID счётчиков Метрики
            var ids = [];
            // Ya.Metrika2
            try {
              if (window.Ya && window.Ya.Metrika2) {
                var counters = window.Ya.Metrika2.counters || {};
                for (var key in counters) { ids.push(parseInt(key)); }
              }
            } catch(e) {}
            // Из скриптов
            if (!ids.length) {
              try {
                var scripts = document.querySelectorAll('script');
                for (var i = 0; i < scripts.length; i++) {
                  var text = scripts[i].textContent || scripts[i].innerHTML || '';
                  var matches = text.match(/ym\((\d{5,})/g);
                  if (matches) {
                    for (var j = 0; j < matches.length; j++) {
                      var num = matches[j].match(/\d+/);
                      if (num) ids.push(parseInt(num[0]));
                    }
                  }
                }
              } catch(e) {}
            }
            // Из noscript пикселей
            if (!ids.length) {
              try {
                var imgs = document.querySelectorAll('img[src*="mc.yandex"], noscript img[src*="mc.yandex"]');
                for (var k = 0; k < imgs.length; k++) {
                  var src = imgs[k].src || imgs[k].getAttribute('src') || '';
                  var wm = src.match(/watch\/(\d+)/);
                  if (wm) ids.push(parseInt(wm[1]));
                }
              } catch(e) {}
            }

            // Убираем дубликаты
            var unique = [];
            for (var u = 0; u < ids.length; u++) {
              if (unique.indexOf(ids[u]) === -1) unique.push(ids[u]);
            }
            ids = unique;

            if (ids.length === 0) return 'no-counters';

            // 3. Для каждого счётчика переинициализируем с правильным referer
            var sent = 0;
            for (var c = 0; c < ids.length; c++) {
              var id = ids[c];
              try {
                if (typeof window.ym === 'function') {
                  // Отправляем init с новым referer
                  // ym init автоматически отправит pageview с текущим document.referrer
                  window.ym(id, 'init', {
                    clickmap: true,
                    trackLinks: true,
                    accurateTrackBounce: true
                  });
                  // Дополнительно отправляем hit с referer
                  window.ym(id, 'hit', window.location.href, {
                    referer: referer,
                    title: document.title
                  });
                  sent++;
                }
              } catch(e) {}
            }

            return 'ids:' + ids.join(',') + ' sent:' + sent;
          }, correctReferrer);

          this.log('info', `📊 [${pid}] Метрика: ${ymResult}`);
        } catch (e) {
          this.log('warn', `⚠️ [${pid}] ym(): ${e.message}`);
        }
      }

      this.log('success', `📊 [${pid}] Метрика: "${phrase.substring(0, 30)}"`);
      await sleep(5000); // Ждём отправку данных Метрики

      await humanSleep(1500, 3000);
      const dur=Math.max(task.minTimeOnSite+Math.random()*(task.maxTimeOnSite-task.minTimeOnSite),30);
      await this._browse(pg, dur, { enableScrolling: true, enableMouseMovement: true, enableClicking: true, enablePageReading: true, ...beh });
      await this._waitForMetrikaBeacon(pg);

      this._save(pg,profile.id);
      const traffic = this._getTrafficStats(pg);
      this.log('success',`✅ [${pid}] ${Math.round(dur)}с на ${task.targetUrl} | 📊 ↑${Math.round(traffic.bytesSent/1024)}KB ↓${Math.round(traffic.bytesReceived/1024)}KB (${traffic.requestCount} зпр.)`);
      await this._close(pg,br);
      return{success:true,timeSpent:Math.round(dur),cookies:1,searchEngine:engine,phrase,traffic};
    }catch(e){this.log('error',`❌ [${pid}] ${e.message}`);await this._close(pg,br);return{success:false,error:e.message};}
  }

  // ================================================================
  //  РЕФЕРАЛЬНЫЙ
  // ================================================================
  async visitViaReferral(profile, referral, proxy, beh = {}) {
    let br = null, pg = null;
    const pid = (profile.id || '').substring(0, 6);
    try {
      br = await this.openBrowser(proxy, null);
      pg = await this.openPage(br, profile, proxy);
      this.log('info', `🔗 [${pid}] Реферал: ${referral.donorUrl} → ${referral.targetDomain}`);
      await pg.goto(referral.donorUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await humanSleep(2500, 4500);
      await this._dismissPopups(pg);
      if (typeof pg.solveRecaptchas === 'function') { try { await pg.solveRecaptchas(); } catch {} }
      await humanSleep(1500, 3000);
      await this._browse(pg, 3 + Math.random() * 7, { ...beh, enableScrolling: true, enableMouseMovement: true, enableClicking: false, enablePageReading: true });
      let donorScreenshot = null;
      try { donorScreenshot = await pg.screenshot({ encoding: 'base64', type: 'jpeg', quality: 50 }); } catch {}

      const norm = referral.targetDomain.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase();
      const linkIndex = await pg.evaluate((selector, norm) => {
        const unwrap = (h) => { try { const u = new URL(h, location.origin); if (u.pathname === '/url') { const q = u.searchParams.get('q') || u.searchParams.get('url'); if (q) return q; } } catch {} return h; };
        if (selector) { const el = document.querySelector(selector); if (el) { const links = Array.from(document.querySelectorAll('a[href]')); const idx = links.indexOf(el); if (idx >= 0) return idx; } }
        const links = Array.from(document.querySelectorAll('a[href]'));
        for (let i = 0; i < links.length; i++) { const real = unwrap(links[i].getAttribute('href') || '').replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase(); if (real.includes(norm)) return i; }
        return -1;
      }, referral.linkSelector || '', norm);

      if (linkIndex < 0) { await this._close(pg, br); return { success: false, error: 'Link not found', donorScreenshot }; }

      // v10.9: Убираем target="_blank" и трекеры перед кликом
      await pg.evaluate((idx) => {
        var link = document.querySelectorAll('a[href]')[idx];
        if (!link) return;
        link.removeAttribute('target');
        link.removeAttribute('rel');
        link.onmousedown = null;
        link.onclick = null;
        link.removeAttribute('onmousedown');
        link.removeAttribute('onclick');
        link.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, linkIndex);
      await humanSleep(1000, 2000);

      const box = await pg.evaluate((idx) => { const l = document.querySelectorAll('a[href]')[idx]; if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.x + r.width * (0.2 + Math.random() * 0.6), y: r.y + r.height * (0.3 + Math.random() * 0.4) }; }, linkIndex);
      if (!box) { await this._close(pg, br); return { success: false, error: 'Box not found' }; }

      const pagesBefore = (await pg.browser().pages()).length;

      await this._humanMouseMove(pg, 400 + Math.random() * 200, 300 + Math.random() * 100, box.x, box.y);
      await humanSleep(300, 600);

      // ОДИН клик — без повторных попыток
      try {
        await Promise.all([
          pg.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
          pg.mouse.click(box.x, box.y),
        ]);
      } catch {
        await sleep(3000);
      }
      try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}

      // Закрываем лишние вкладки если открылись
      await sleep(1000);
      const allPages = await pg.browser().pages();
      if (allPages.length > pagesBefore) {
        this.log('info', `📑 [${pid}] Реферал: ${allPages.length - pagesBefore} лишних вкладок — закрываю`);
        const targetPage = allPages[allPages.length - 1];
        try { await targetPage.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}
        for (const page of allPages) { if (page !== targetPage) { try { await page.close(); } catch {} } }
        pg = targetPage;
      }

      await humanSleep(1000, 2000);
      await this._dismissPopups(pg);

      const dur = 5 + Math.random() * 10;
      await this._browse(pg, dur, { ...beh, enableScrolling: true, enableMouseMovement: true, enablePageReading: true });
      await this._waitForMetrikaBeacon(pg);
      let screenshot = null; let finalUrl = pg.url();
      try { screenshot = await pg.screenshot({ encoding: 'base64', type: 'jpeg', quality: 50 }); } catch {}
      const traffic = this._getTrafficStats(pg);
      this._save(pg, profile.id); await this._close(pg, br);
      return { success: true, timeSpent: Math.round(dur), finalUrl, screenshot, donorScreenshot, traffic };
    } catch (e) { this.log('error', `❌ [${pid}] referral: ${e.message}`); await this._close(pg, br); return { success: false, error: e.message }; }
  }

  // ================================================================
  //  ПРЯМОЙ ЗАХОД
  // ================================================================
  async visitDirect(profile, targetUrl, minTime, maxTime, proxy, beh = {}) {
    let br = null, pg = null;
    const pid = (profile.id || '').substring(0, 6);
    try {
      br = await this.openBrowser(proxy, null); pg = await this.openPage(br, profile, proxy);
      const url = targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`;
      this.log('info', `🔗 [${pid}] Прямой: ${url}`);
      await pg.goto(url, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await humanSleep(2000, 4000);
      await this._dismissPopups(pg);
      if (typeof pg.solveRecaptchas === 'function') { try { await pg.solveRecaptchas(); } catch {} }
      await this._waitForAnalytics(pg, pid);
      const dur = Math.max(minTime + Math.random() * (maxTime - minTime), 15);
      await this._browse(pg, dur, beh);
      await this._waitForMetrikaBeacon(pg);
      this._save(pg, profile.id);
      const traffic = this._getTrafficStats(pg);
      this.log('success', `✅ [${pid}] Прямой ${Math.round(dur)}с | 📊 ↑${Math.round(traffic.bytesSent/1024)}KB ↓${Math.round(traffic.bytesReceived/1024)}KB`);
      await this._close(pg, br); return { success: true, timeSpent: Math.round(dur), cookies: 1, traffic };
    } catch (e) { this.log('error', `❌ [${pid}] direct: ${e.message}`); await this._close(pg, br); return { success: false, error: e.message }; }
  }

  // ================================================================
  //  GOOGLE — v10.1: улучшенная обработка sorry + 5 попыток
  // ================================================================
  async _google(pg, phrase, pid, proxy, profile) {
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(phrase)}&hl=ru&gl=ru`;
    const maxAttempts = 5;

    for (let att = 0; att < maxAttempts; att++) {
      this.log('info', `📄 [${pid}] Google ${att + 1}/${maxAttempts}`);

      // v11.0: На первой попытке — печатаем запрос руками
      if (att === 0 && pg.url().includes('google.com') && !pg.url().includes('/sorry')) {
        const typed = await this._typeSearchQuery(pg, phrase, 'google', pid);
        if (typed && !pg.url().includes('/sorry')) {
          await sleep(2000);
          const hasResults = await pg.evaluate(() => !!(document.querySelector('#search, #rso, .g, [data-hveid]'))).catch(() => false);
          if (hasResults) {
            this.log('info', `📄 [${pid}] Google OK (ввод руками)`);
            return true;
          }
        }
      }

      // Fallback — goto
      await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);

      const currentUrl = pg.url();
      this.log('info', `📄 [${pid}] URL: ${currentUrl.substring(0, 120)}`);

      // Google Consent
      if (currentUrl.includes('consent.google') || currentUrl.includes('consent.youtube')) {
        this.log('info', `🍪 [${pid}] Google Consent — принимаю`);
        try {
          await pg.evaluate(() => {
            const btns = document.querySelectorAll('button, [role="button"]');
            for (const btn of btns) {
              const text = (btn.textContent || '').trim().toLowerCase();
              if (text.includes('accept') || text.includes('принять') || text.includes('agree') || text.includes('согласен')) {
                btn.click(); return;
              }
            }
            const ab = document.querySelector('[aria-label*="Accept" i], [aria-label*="Принять" i]');
            if (ab) ab.click();
          });
          await sleep(3000);
          try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
          if (!pg.url().includes('/search')) {
            await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
            await sleep(3000);
          }
        } catch (e) { this.log('warn', `⚠️ consent: ${e.message}`); }
      }

      await this._dismissPopups(pg);

      // Google 403 Forbidden — IP забанен, дальнейшие попытки бесполезны
      const pageTitle = await pg.evaluate(() => document.title || '').catch(() => '');
      if (pageTitle.includes('403') || pageTitle.includes('Forbidden') || pageTitle.includes('Error 4')) {
        this.log('error', `🚫 [${pid}] Google 403 Forbidden — IP заблокирован. Смените прокси.`);
        return false;
      }

      // Google Sorry
      if (pg.url().includes('/sorry')) {
        this.log('info', `🤖 [${pid}] Google sorry — попытка решения...`);
        await this._solveGoogleSorry(pg, proxy, profile, phrase);
        await this._dismissPopups(pg);

        // Если sorry решена — ждём загрузку и проверяем
        if (!pg.url().includes('/sorry')) {
          this.log('info', `📄 [${pid}] Sorry решена, URL: ${pg.url().substring(0, 100)}`);
          // Ждём пока Google отрендерит результаты
          await sleep(3000);
          try { await pg.waitForSelector('#search, #rso, .g', { timeout: 10000 }); } catch {}
        } else {
          const waitTime = 5000 + att * 3000;
          this.log('warn', `⚠️ [${pid}] Sorry не решена, жду ${waitTime / 1000}с...`);
          await sleep(waitTime);
          continue;
        }
      }

      // Ждём загрузку результатов (Google грузит через JS)
      await sleep(2000);

      // Проверяем результаты — расширенные селекторы
      const hasResults = await pg.evaluate(() => {
        // Стандартные селекторы
        if (document.querySelector('#search, #rso, .g, [data-hveid], .tF2Cxc, .yuRUbf')) return true;
        if (document.querySelector('[data-async-rclass="search"], .mnr-c, .srg')) return true;
        // Fallback — проверяем по содержимому (есть ли ссылки на внешние сайты)
        var links = document.querySelectorAll('a[href]');
        var externalCount = 0;
        for (var i = 0; i < links.length && i < 100; i++) {
          var href = links[i].getAttribute('href') || '';
          if (href.startsWith('http') && !href.includes('google.com') && !href.includes('gstatic')) externalCount++;
        }
        return externalCount >= 3; // есть минимум 3 внешних ссылки = это выдача
      }).catch(() => false);

      if (hasResults) {
        this.log('info', `📄 [${pid}] Google OK — результаты найдены`);
        return true;
      }

      // Если URL содержит /search и q= — возможно страница ещё грузится
      if (pg.url().includes('/search') && pg.url().includes('q=')) {
        this.log('info', `📄 [${pid}] На странице поиска, жду рендеринг...`);
        await sleep(5000);
        const retry = await pg.evaluate(() => !!(document.querySelector('#search, #rso, .g, [data-hveid]'))).catch(() => false);
        if (retry) {
          this.log('info', `📄 [${pid}] Google OK (после ожидания)`);
          return true;
        }
      }

      // Диагностика
      const pageInfo = await pg.evaluate(() => ({
        title: (document.title || '').substring(0, 80),
        url: window.location.href.substring(0, 100),
        hasCaptcha: !!(document.querySelector('[data-sitekey]') || document.querySelector('iframe[src*="recaptcha"]')),
        linksCount: document.querySelectorAll('a[href]').length,
      })).catch(() => ({ title: 'error', url: '', hasCaptcha: false, linksCount: 0 }));
      this.log('warn', `⚠️ [${pid}] Стр. не распознана: "${pageInfo.title}" captcha=${pageInfo.hasCaptcha} links=${pageInfo.linksCount}`);
    }

    this.log('error', `❌ [${pid}] Google: не удалось после ${maxAttempts} попыток`);
    return false;
  }

  // ================================================================
  //  ЯНДЕКС
  // ================================================================
  async _yandex(pg,phrase,pid) {
    const searchUrl=`https://yandex.ru/search/?text=${encodeURIComponent(phrase)}&lr=213`;
    for(let att=0;att<3;att++){
      this.log('info',`📄 [${pid}] Яндекс ${att+1}/3`);

      // v11.0: На первой попытке — печатаем запрос руками (натуральнее)
      if (att === 0 && pg.url().includes('yandex.ru')) {
        const typed = await this._typeSearchQuery(pg, phrase, 'yandex', pid);
        if (typed && !pg.url().includes('showcaptcha')) {
          // Проверяем результаты
          await sleep(2000); await this._dismissPopups(pg);
          if(await pg.evaluate(()=>!!(document.querySelector('.serp-list,.serp-item,.OrganicTitle'))).catch(()=>false)){
            this.log('info',`📄 [${pid}] Яндекс OK (ввод руками)`);return true;
          }
        }
      }

      // Fallback — goto
      await pg.goto(searchUrl,{waitUntil:'networkidle2',timeout:T}).catch(()=>{});
      await sleep(3000); await this._dismissPopups(pg);
      if(this._isJunk(pg.url())){ await pg.goto(searchUrl,{waitUntil:'networkidle2',timeout:T}).catch(()=>{}); await sleep(3000); await this._dismissPopups(pg); }
      if(await this._isYaCaptcha(pg)){
        this.log('info',`🤖 [${pid}] Яндекс капча`);
        await this._solveYaCaptcha(pg,searchUrl);
        await sleep(2000); await this._dismissPopups(pg);
      }
      await this._dismissPopups(pg);
      if(await pg.evaluate(()=>!!(document.querySelector('.serp-list,.serp-item,.OrganicTitle'))).catch(()=>false)){
        this.log('info',`📄 [${pid}] Яндекс OK`);return true;
      }
    }
    return false;
  }

  // ================================================================
  //  v10.1: Google Sorry — полная диагностика + все типы верификации
  // ================================================================
  async _solveGoogleSorry(pg, proxy, profile, originalPhrase) {
    this.log('info', `🤖 Анализ Google Sorry: ${pg.url().substring(0, 120)}`);

    // Шаг 1: Диагностика — что именно на странице
    const pageAnalysis = await pg.evaluate(() => {
      const title = document.title || '';
      const bodyText = (document.body?.innerText || '').substring(0, 500);
      const url = window.location.href;

      // Ищем reCAPTCHA
      let sitekey = null;
      let datas = null;
      const recaptchaEl = document.querySelector('#recaptcha, .g-recaptcha, [data-sitekey]');
      if (recaptchaEl) {
        sitekey = recaptchaEl.getAttribute('data-sitekey');
        datas = recaptchaEl.getAttribute('data-s') || recaptchaEl.getAttribute('datas');
      }

      // Ищем sitekey в iframes
      const iframes = document.querySelectorAll('iframe');
      for (const f of iframes) {
        const src = f.src || '';
        if (src.includes('recaptcha') || src.includes('anchor')) {
          const km = src.match(/[?&]k=([^&]+)/);
          if (km && !sitekey) sitekey = km[1];
          const sm = src.match(/[?&]s=([^&]+)/);
          if (sm && !datas) datas = decodeURIComponent(sm[1]);
        }
      }

      // Ищем continue URL
      let continueUrl = null;
      const continueInput = document.querySelector('input[name="continue"]');
      if (continueInput) continueUrl = continueInput.value;
      if (!continueUrl) {
        try { continueUrl = new URLSearchParams(window.location.search).get('continue'); } catch {}
      }

      // Ищем q (поисковый запрос) для пересоздания URL
      let qValue = null;
      const qInput = document.querySelector('input[name="q"]');
      if (qInput) qValue = qInput.value;
      if (!qValue) {
        try { qValue = new URLSearchParams(window.location.search).get('q'); } catch {}
      }

      // Определяем тип sorry-страницы
      const hasRecaptchaIframe = !!document.querySelector('iframe[src*="recaptcha"]');
      const hasRecaptchaCheckbox = !!document.querySelector('.recaptcha-checkbox-border, .rc-anchor');
      const hasSitekey = !!sitekey;
      const hasForm = !!document.querySelector('form');
      const hasSubmitBtn = !!document.querySelector('input[type="submit"], button[type="submit"]');
      const hasCheckbox = !!document.querySelector('input[type="checkbox"]');

      // Google иногда показывает простую кнопку без капчи
      const buttons = Array.from(document.querySelectorAll('button, input[type="submit"]'));
      const buttonTexts = buttons.map(b => (b.textContent || b.value || '').trim()).filter(Boolean);

      return {
        title, url, sitekey, datas, continueUrl, qValue,
        hasRecaptchaIframe, hasRecaptchaCheckbox, hasSitekey, hasForm, hasSubmitBtn, hasCheckbox,
        buttonTexts, iframeCount: iframes.length,
        bodyPreview: bodyText.substring(0, 200).replace(/\n/g, ' '),
      };
    }).catch(e => {
      this.log('error', `❌ Ошибка анализа sorry: ${e.message}`);
      return null;
    });

    if (!pageAnalysis) return;

    this.log('info', `📋 Sorry: sitekey=${pageAnalysis.hasSitekey} iframe=${pageAnalysis.hasRecaptchaIframe} form=${pageAnalysis.hasForm} buttons=[${pageAnalysis.buttonTexts.join(', ')}]`);
    this.log('info', `📋 continue=${(pageAnalysis.continueUrl || '').substring(0, 80)} q="${pageAnalysis.qValue || ''}"`);

    // ================================================================
    // СТРАТЕГИЯ 1: Есть reCAPTCHA sitekey → решаем через RuCaptcha
    // ================================================================
    if (pageAnalysis.sitekey && this.solver) {
      this.log('info', `🔑 reCAPTCHA sitekey найден: ${pageAnalysis.sitekey.substring(0, 20)}...`);

      try {
        // Ждём загрузки reCAPTCHA iframe
        try { await pg.waitForSelector('iframe[src*="recaptcha"]', { timeout: 15000 }); } catch {}
        await sleep(2000);

        // Собираем параметры для решения
        let cookies = '';
        try { cookies = (await pg.cookies()).map(c => `${c.name}=${c.value}`).join('; '); } catch {}
        let ua = profile?.userAgent || '';
        if (!ua) { try { ua = await pg.evaluate(() => navigator.userAgent); } catch {} }

        const solverParams = { pageurl: pg.url(), googlekey: pageAnalysis.sitekey };
        if (pageAnalysis.datas) solverParams.datas = pageAnalysis.datas;
        if (cookies) solverParams.cookies = cookies;
        if (ua) solverParams.userAgent = ua;
        if (proxy?.address) {
          solverParams.proxy = `${proxy.login ? proxy.login + ':' + proxy.password + '@' : ''}${proxy.address}:${proxy.port}`;
          solverParams.proxytype = (proxy.type || 'http').toUpperCase();
        }

        this.log('info', `📤 Отправляю reCAPTCHA в RuCaptcha...`);
        const res = await this.solver.recaptcha(solverParams);
        this.log('success', `✅ reCAPTCHA решена (ID: ${res.id})`);

        // Вставляем токен
        const submitResult = await pg.evaluate((tok) => {
          // Показываем textarea и вставляем токен
          const textareas = document.querySelectorAll('#g-recaptcha-response, textarea[name="g-recaptcha-response"], textarea.g-recaptcha-response');
          textareas.forEach(e => {
            e.value = tok;
            e.innerHTML = tok;
            e.style.display = 'block';
          });

          // Пробуем callback
          let callbackCalled = false;
          try {
            if (window.___grecaptcha_cfg?.clients) {
              Object.values(window.___grecaptcha_cfg.clients).forEach(client => {
                const findCb = (obj, depth = 0) => {
                  if (depth > 5 || !obj) return;
                  for (const v of Object.values(obj)) {
                    if (typeof v === 'function') { try { v(tok); callbackCalled = true; } catch {} }
                    if (typeof v === 'object' && v) findCb(v, depth + 1);
                  }
                };
                findCb(client);
              });
            }
          } catch {}

          // Submit форму
          const form = document.querySelector('form');
          if (form) {
            // Убеждаемся что токен в форме
            let tokenField = form.querySelector('textarea[name="g-recaptcha-response"]');
            if (!tokenField) {
              tokenField = document.createElement('textarea');
              tokenField.name = 'g-recaptcha-response';
              tokenField.style.display = 'none';
              form.appendChild(tokenField);
            }
            tokenField.value = tok;

            const submitBtn = form.querySelector('input[type="submit"], button[type="submit"]');
            if (submitBtn) { submitBtn.click(); return 'button-click'; }
            else { form.submit(); return 'form-submit'; }
          }

          return callbackCalled ? 'callback' : 'no-form';
        }, res.data);

        this.log('info', `📝 Отправка: ${submitResult}`);
        await sleep(5000);  // Ждём больше — Google может редиректить через JS
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }); } catch {}
        this.log('info', `📄 После submit: ${pg.url().substring(0, 100)}`);

        // Если перешли на /search — ждём рендеринг результатов
        if (pg.url().includes('/search') && !pg.url().includes('/sorry')) {
          this.log('success', `✅ Капча пройдена! Ожидаю результаты...`);
          await sleep(3000);
          try { await pg.waitForSelector('#search, #rso, .g, [data-hveid]', { timeout: 10000 }); } catch {}
        }

      } catch (e) {
        this.log('error', `❌ reCAPTCHA solver: ${e.message}`);
      }
    }

    // ================================================================
    // СТРАТЕГИЯ 2: Нет sitekey, но есть форма/кнопка → кликаем
    // ================================================================
    else if (pageAnalysis.hasForm || pageAnalysis.hasSubmitBtn) {
      this.log('info', `🖱️ Sorry без sitekey — пробую кликнуть submit...`);
      try {
        // Пробуем puppeteer-extra recaptchas plugin
        if (typeof pg.solveRecaptchas === 'function') {
          this.log('info', `🔄 Пробую pg.solveRecaptchas()...`);
          try {
            const { solved, error } = await pg.solveRecaptchas();
            this.log('info', `📋 solveRecaptchas: solved=${solved?.length || 0} error=${error?.length || 0}`);
          } catch (e) {
            this.log('warn', `⚠️ solveRecaptchas: ${e.message}`);
          }
          await sleep(2000);
        }

        // Кликаем кнопку submit
        await pg.evaluate(() => {
          const submitBtn = document.querySelector('input[type="submit"], button[type="submit"]');
          if (submitBtn) { submitBtn.click(); return; }
          // Пробуем любую кнопку
          const anyBtn = document.querySelector('button, [role="button"]');
          if (anyBtn) anyBtn.click();
        });
        await sleep(3000);
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
        this.log('info', `📄 После клика: ${pg.url().substring(0, 100)}`);
      } catch (e) {
        this.log('warn', `⚠️ Клик submit: ${e.message}`);
      }
    }

    // ================================================================
    // СТРАТЕГИЯ 3: Если solver НЕ установлен но есть sitekey — puppeteer plugin
    // ================================================================
    else if (pageAnalysis.hasSitekey && !this.solver) {
      this.log('warn', `⚠️ reCAPTCHA найден но Solver не установлен`);
      if (typeof pg.solveRecaptchas === 'function') {
        this.log('info', `🔄 Пробую pg.solveRecaptchas()...`);
        try {
          await pg.solveRecaptchas();
          await sleep(3000);
          try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
        } catch (e) {
          this.log('error', `❌ solveRecaptchas: ${e.message}`);
        }
      }
    }

    // ================================================================
    // СТРАТЕГИЯ 4: Ничего не помогло — прямой переход на continue URL
    // ================================================================
    if (pg.url().includes('/sorry')) {
      this.log('warn', `⚠️ Всё ещё на /sorry`);

      if (pageAnalysis.continueUrl) {
        let targetUrl = pageAnalysis.continueUrl;
        try { targetUrl = decodeURIComponent(targetUrl); } catch {}
        this.log('info', `➡️ Прямой переход: ${targetUrl.substring(0, 100)}`);
        await pg.goto(targetUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        await sleep(3000);
        this.log('info', `📄 После continue: ${pg.url().substring(0, 100)}`);
      }

      // Если continue не сработал — повторяем поиск с ОРИГИНАЛЬНОЙ фразой
      // НЕ используем pageAnalysis.qValue — он содержит хеш Google, а не поисковый запрос!
      if (pg.url().includes('/sorry') && originalPhrase) {
        const retryUrl = `https://www.google.com/search?q=${encodeURIComponent(originalPhrase)}&hl=ru&gl=ru&num=10`;
        this.log('info', `🔄 Повтор поиска с оригинальной фразой: "${originalPhrase}"`);
        await pg.goto(retryUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        await sleep(5000); // Больше ждём
        // Может опять /sorry — но это нормально, _google повторит
      }
    }

    this.log('info', `📄 Итог sorry: ${pg.url().substring(0, 100)}`);
  }

  async _isYaCaptcha(pg){ const url=pg.url(); if(url.includes('showcaptcha')||url.includes('checkcaptcha'))return true; return pg.evaluate(()=>!!(document.querySelector('#captcha-container,.SmartCaptcha,.CheckboxCaptcha')||document.querySelector('iframe[src*="smartcaptcha"]'))).catch(()=>false); }
  _isJunk(url){ return url.includes('browser.yandex')||url.includes('/soft')||url.includes('download')||url.includes('install')||(url.includes('dzen.ru')&&!url.includes('search')); }

  async _solveYaCaptcha(pg, searchUrl) {
    try {
      this.log('info', `🤖 Яндекс капча: ${pg.url().substring(0, 80)}`);

      // Ждём загрузку капчи
      await sleep(3000);

      // Проверяем не решилась ли капча сама (иногда Яндекс пропускает после ожидания)
      if (!pg.url().includes('showcaptcha') && !pg.url().includes('checkcaptcha')) {
        this.log('success', `✅ Капча решилась сама`);
        return;
      }

      // Определяем тип капчи
      const captchaInfo = await pg.evaluate(() => {
        var hasCheckbox = !!document.querySelector('#js-button, .CheckboxCaptcha-Button, .CheckboxCaptcha-Anchor, .AdvancedCaptcha-FormSubmit, input[type="submit"], button[type="submit"]');
        var smartEl = document.querySelector('#captcha-container[data-sitekey], [data-sitekey]');
        var sitekey = smartEl ? smartEl.getAttribute('data-sitekey') : null;

        // Ищем sitekey в iframes (SmartCaptcha часто внутри iframe)
        if (!sitekey) {
          var iframes = document.querySelectorAll('iframe');
          for (var i = 0; i < iframes.length; i++) {
            var src = iframes[i].src || '';
            if (src.includes('smartcaptcha') || src.includes('captcha')) {
              var km = src.match(/[?&]sitekey=([^&]+)/);
              if (km) sitekey = km[1];
            }
          }
        }

        return { hasCheckbox: hasCheckbox, sitekey: sitekey, url: window.location.href };
      }).catch(() => ({ hasCheckbox: false, sitekey: null, url: '' }));

      this.log('info', `📋 Яндекс капча: checkbox=${captchaInfo.hasCheckbox} sitekey=${!!captchaInfo.sitekey}`);

      // СТРАТЕГИЯ 1: Клик по чекбоксу
      if (captchaInfo.hasCheckbox) {
        this.log('info', `🖱️ Кликаю чекбокс...`);

        try {
          const checkboxBox = await pg.evaluate(() => {
            var btn = document.querySelector('#js-button, .CheckboxCaptcha-Button, .CheckboxCaptcha-Anchor, input[type="submit"], button[type="submit"]');
            if (!btn) return null;
            var r = btn.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }).catch(() => null);

          if (checkboxBox) {
            await this._humanMouseMove(pg, 300, 300, checkboxBox.x, checkboxBox.y);
            await humanSleep(500, 1000);
            await pg.mouse.click(checkboxBox.x, checkboxBox.y);
          } else {
            await pg.evaluate(() => {
              var btn = document.querySelector('#js-button, .CheckboxCaptcha-Button, input[type="submit"], button[type="submit"]');
              if (btn) btn.click();
            }).catch(() => {});
          }
        } catch (e) {
          this.log('warn', `⚠️ Клик чекбокс: ${e.message}`);
        }

        // Ждём навигацию или появление SmartCaptcha
        await sleep(5000);
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }); } catch {}

        // Если капча решена — отлично
        if (!pg.url().includes('showcaptcha') && !pg.url().includes('checkcaptcha')) {
          this.log('success', `✅ Чекбокс сработал`);
          return;
        }

        this.log('info', `⚠️ Чекбокс не помог — ищу SmartCaptcha...`);
      }

      // СТРАТЕГИЯ 2: SmartCaptcha через solver
      if (this.solver) {
        await sleep(3000);

        // Повторный поиск sitekey (может появиться после клика checkbox)
        let sitekey = captchaInfo.sitekey;
        if (!sitekey) {
          sitekey = await pg.evaluate(() => {
            // Способ 1: data-sitekey атрибут
            var els = document.querySelectorAll('[data-sitekey]');
            for (var i = 0; i < els.length; i++) {
              var k = els[i].getAttribute('data-sitekey');
              if (k && k.length > 10 && k.length < 100 && k.indexOf(',') === -1) return k;
            }
            // Способ 2: iframe src содержит sitekey=
            var iframes = document.querySelectorAll('iframe');
            for (var j = 0; j < iframes.length; j++) {
              var src = iframes[j].src || '';
              var m = src.match(/[?&]sitekey=([a-zA-Z0-9_-]{20,80})/);
              if (m) return m[1];
            }
            // Способ 3: из JS переменных — ищем конкретный формат sitekey
            // SmartCaptcha sitekey: буквы, цифры, дефис, подчеркивание, 20-80 символов
            var scripts = document.querySelectorAll('script');
            for (var s = 0; s < scripts.length; s++) {
              var text = scripts[s].textContent || '';
              // Формат: sitekey:"FEXqYZ..." или sitekey: "FEXqYZ..."
              var sm = text.match(/sitekey\s*['":\s]+\s*['"]([a-zA-Z0-9_-]{20,80})['"]/);
              if (sm) return sm[1];
            }
            // Способ 4: из window.__captcha или подобных глобальных переменных
            try {
              if (window.__captcha && window.__captcha.key) return window.__captcha.key;
              if (window.smartCaptchaKey) return window.smartCaptchaKey;
            } catch(e) {}
            return null;
          }).catch(() => null);
        }

        // Валидация sitekey — должен быть чистый ключ без мусора
        if (sitekey && (sitekey.includes(',') || sitekey.includes(':') || sitekey.includes(' ') || sitekey.length > 100)) {
          this.log('warn', `⚠️ sitekey невалидный (содержит мусор): ${sitekey.substring(0, 40)}`);
          // Пробуем извлечь чистую часть
          const cleanMatch = sitekey.match(/^([a-zA-Z0-9_-]{20,80})/);
          sitekey = cleanMatch ? cleanMatch[1] : null;
        }

        if (sitekey) {
          this.log('info', `🔑 SmartCaptcha sitekey: ${sitekey}`);
          await this._solveSmartCaptchaToken(pg, sitekey);

          if (!pg.url().includes('showcaptcha') && !pg.url().includes('checkcaptcha')) {
            this.log('success', `✅ SmartCaptcha решена`);
            return;
          }
        } else {
          this.log('warn', `⚠️ SmartCaptcha sitekey не найден`);
        }

        // СТРАТЕГИЯ 3: AdvancedCaptcha (координатная с картинками)
        if (pg.url().includes('showcaptcha') || pg.url().includes('checkcaptcha')) {
          const hasAdvanced = await pg.evaluate(() => {
            return !!(document.querySelector('.AdvancedCaptcha, .AdvancedCaptcha-ImageWrapper, img.AdvancedCaptcha-Image, .FlattenCaptcha-Image'));
          }).catch(() => false);

          if (hasAdvanced) {
            this.log('info', `🖼️ AdvancedCaptcha (координатная) обнаружена`);
            await this._solveAdvancedCaptcha(pg);
          } else {
            // Последняя попытка — ещё раз кликаем submit
            this.log('info', `🖱️ Последняя попытка — кликаю submit...`);
            await sleep(5000);
            try {
              await pg.evaluate(() => {
                var btn = document.querySelector('#js-button, .CheckboxCaptcha-Button, input[type="submit"], button[type="submit"], .AdvancedCaptcha-FormSubmit');
                if (btn) btn.click();
              });
            } catch {}
            await sleep(3000);
            try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
          }
        }
      } else {
        this.log('warn', `⚠️ Solver не установлен. Пробую чекбокс...`);
        await sleep(8000);
        try {
          await pg.evaluate(() => {
            var btn = document.querySelector('#js-button, .CheckboxCaptcha-Button, input[type="submit"], button[type="submit"]');
            if (btn) btn.click();
          });
        } catch {}
        await sleep(5000);
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
      }
    } catch (e) {
      this.log('error', `❌ solveYaCaptcha: ${e.message}`);
    }

    // Возврат в поиск (безопасно — catch на ошибки detached frame)
    try {
      this.log('info', `🔄 Возврат в поиск`);
      if (pg.isClosed()) return;
      await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);
    } catch (e) {
      this.log('warn', `⚠️ Возврат в поиск: ${e.message}`);
    }
  }

  // AdvancedCaptcha — координатная капча с картинками (оригинальный метод)
  async _solveAdvancedCaptcha(pg) {
    if (!this.solver) { this.log('warn', '⚠️ Solver не установлен для AdvancedCaptcha'); return; }
    try {
      this.log('info', '🖼️ Решаю AdvancedCaptcha...');

      // Получаем скриншот основной картинки
      const imgData = await pg.evaluate(() => {
        var mainImg = document.querySelector('.AdvancedCaptcha-ImageWrapper img, .AdvancedCaptcha img:not(.TaskImage), .FlattenCaptcha-Image img');
        return { mainSrc: mainImg ? mainImg.src : null };
      }).catch(() => ({}));

      if (!imgData.mainSrc) { this.log('warn', '⚠️ AdvancedCaptcha: картинка не найдена'); return; }

      // Скриншот основной картинки
      let mainBase64 = null;
      try {
        const mainEl = await pg.$('.AdvancedCaptcha-ImageWrapper img, .AdvancedCaptcha img:not(.TaskImage), .FlattenCaptcha-Image img');
        if (mainEl) mainBase64 = await mainEl.screenshot({ encoding: 'base64', type: 'png' });
      } catch {}
      if (!mainBase64) { this.log('warn', '⚠️ AdvancedCaptcha: не удалось сделать скриншот'); return; }

      // Скриншот задания (опционально)
      let taskBase64 = null;
      try {
        const taskEl = await pg.$('img.TaskImage, .AdvancedCaptcha-SilhouetteTask img, .FlattenCaptcha-TaskImage img');
        if (taskEl) taskBase64 = await taskEl.screenshot({ encoding: 'base64', type: 'png' });
      } catch {}

      this.log('info', '📤 Отправляю координатную капчу в RuCaptcha...');
      const coordParams = { body: mainBase64, textinstructions: 'Click on the objects in the correct order as shown in the task image' };
      if (taskBase64) coordParams.imginstructions = taskBase64;

      const res = await this.solver.coordinates(coordParams);
      this.log('success', `✅ Координаты получены (ID: ${res.id})`);

      // Получаем размеры картинки на странице
      const imgBox = await pg.evaluate(() => {
        var img = document.querySelector('.AdvancedCaptcha-ImageWrapper img, .AdvancedCaptcha img:not(.TaskImage), .FlattenCaptcha-Image img');
        if (!img) return null;
        var r = img.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, natW: img.naturalWidth, natH: img.naturalHeight };
      }).catch(() => null);

      if (imgBox && res.data) {
        // Парсим координаты
        let points = [];
        if (Array.isArray(res.data)) {
          points = res.data;
        } else if (typeof res.data === 'string') {
          for (const part of res.data.split(';')) {
            const xm = part.match(/x=(\d+)/);
            const ym = part.match(/y=(\d+)/);
            if (xm && ym) points.push({ x: parseInt(xm[1]), y: parseInt(ym[1]) });
          }
        }

        this.log('info', `🖱️ Кликаю ${points.length} точек...`);
        const scaleX = imgBox.width / (imgBox.natW || imgBox.width);
        const scaleY = imgBox.height / (imgBox.natH || imgBox.height);

        for (const pt of points) {
          const clickX = imgBox.x + pt.x * scaleX;
          const clickY = imgBox.y + pt.y * scaleY;
          await pg.mouse.click(clickX, clickY);
          await sleep(300 + Math.random() * 500);
        }

        await sleep(1000);
        // Submit
        await pg.evaluate(() => {
          var btn = document.querySelector('#advanced-captcha-form button[type="submit"], .AdvancedCaptcha-FormSubmit, button[type="submit"], input[type="submit"]');
          if (btn) btn.click();
          else { var form = document.querySelector('#advanced-captcha-form, form'); if (form) form.submit(); }
        });
        await sleep(3000);
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}

        if (!pg.url().includes('showcaptcha') && !pg.url().includes('checkcaptcha')) {
          this.log('success', `✅ AdvancedCaptcha решена!`);
        } else {
          this.log('warn', `⚠️ AdvancedCaptcha: всё ещё на капче`);
        }
      }
    } catch (e) { this.log('error', `❌ AdvancedCaptcha: ${e.message}`); }
  }

  async _solveSmartCaptchaToken(pg, sitekey) {
    if (!this.solver) { this.log('warn', '⚠️ Solver не инициализирован'); return; }
    this.log('info', `📤 SmartCaptcha → RuCaptcha (sitekey: ${sitekey.substring(0, 20)}...)`);
    try {
      // Ждём загрузку SmartCaptcha виджета
      await sleep(3000);

      // Пробуем solver.yandexSmart — основной метод
      let token = null;
      try {
        this.log('info', '⏳ Ожидание решения SmartCaptcha...');
        const res = await this.solver.yandexSmart({ pageurl: pg.url(), sitekey });
        token = res.data;
        this.log('success', `✅ SmartCaptcha решена (ID: ${res.id})`);
      } catch (e1) {
        this.log('warn', `⚠️ yandexSmart: ${e1.message || e1}`);

        // Fallback: обычный captcha метод с type=smart
        try {
          this.log('info', '🔄 Fallback: обычный метод...');
          const res2 = await this.solver.recaptcha({
            pageurl: pg.url(),
            sitekey: sitekey,
            method: 'yandex',
          });
          token = res2.data;
          this.log('success', `✅ SmartCaptcha решена через fallback (ID: ${res2.id})`);
        } catch (e2) {
          this.log('error', `❌ SmartCaptcha fallback: ${e2.message || e2}`);
          return;
        }
      }

      if (!token) { this.log('error', '❌ Нет токена от RuCaptcha'); return; }

      // Вставляем токен
      const submitted = await pg.evaluate((answer) => {
        // Способ 1: input[data-testid='smart-token']
        var inp = document.querySelector("input[data-testid='smart-token']");
        if (inp) { inp.value = answer; }

        // Способ 2: input[name='smart-token']
        if (!inp) { inp = document.querySelector("input[name='smart-token']"); if (inp) inp.value = answer; }

        // Способ 3: hidden input в форме
        if (!inp) {
          var forms = document.querySelectorAll('form');
          for (var i = 0; i < forms.length; i++) {
            var hiddens = forms[i].querySelectorAll('input[type="hidden"]');
            for (var j = 0; j < hiddens.length; j++) {
              if (hiddens[j].name && hiddens[j].name.includes('token')) {
                hiddens[j].value = answer; inp = hiddens[j]; break;
              }
            }
            if (inp) break;
          }
        }

        // Способ 4: создаём input если не нашли
        if (!inp) {
          var form = document.querySelector('form');
          if (form) {
            inp = document.createElement('input');
            inp.type = 'hidden'; inp.name = 'smart-token'; inp.value = answer;
            form.appendChild(inp);
          }
        }

        // Submit
        var btn = document.querySelector('button[type="submit"], input[type="submit"], #js-button, .CheckboxCaptcha-Button');
        if (btn) { btn.click(); return 'click'; }
        var form = document.querySelector('form');
        if (form) { form.submit(); return 'submit'; }
        return 'no-form';
      }, token).catch(() => 'error');

      this.log('info', `📝 SmartCaptcha submit: ${submitted}`);
      await sleep(3000);
      try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }); } catch {}

      const afterUrl = pg.url();
      if (!afterUrl.includes('showcaptcha') && !afterUrl.includes('checkcaptcha')) {
        this.log('success', `✅ SmartCaptcha пройдена: ${afterUrl.substring(0, 60)}`);
      } else {
        this.log('warn', `⚠️ SmartCaptcha: всё ещё на капче после submit`);
      }
    } catch (e) { this.log('error', `❌ SmartCaptcha: ${e.message}`); }
  }

  // ================================================================
  //  v10.0: ЦЕЛЕВОЙ САЙТ — с CDP auth для новых вкладок
  // ================================================================
  async _findTarget(pg, target, maxPages, engine, pid, proxy) {
    const norm = target.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase();
    // Получаем proxy auth для новых вкладок
    const proxyAuth = proxy?.login ? { username: proxy.login, password: proxy.password } : pg.browser()._proxyAuth;

    for (let p = 0; p < maxPages; p++) {
      if (pg.isClosed()) return { found: false, page: pg };
      for (let i = 0; i < 4; i++) { await this._humanScroll(pg, 1); await humanSleep(800, 2000); }
      await humanSleep(1500, 3000);

      const linkIndex = await pg.evaluate((norm) => {
        var unwrap = function(h) {
          try {
            var u = new URL(h, location.origin);
            if (u.pathname === '/url') { var q = u.searchParams.get('q'); if (q) return q; }
            if (u.pathname.includes('/clck')) { var url = u.searchParams.get('url'); if (url) return url; }
          } catch(e) {}
          return h;
        };
        var allLinks = document.querySelectorAll('a[href]');
        for (var i = 0; i < allLinks.length; i++) {
          var a = allLinks[i];
          var real = unwrap(a.getAttribute('href') || '');
          var rn = real.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
          if (rn.startsWith('google.com/') || rn.startsWith('yandex.ru/') || rn.startsWith('ya.ru/') || rn.includes('webcache.') || rn.includes('translate.google')) continue;
          if (rn.includes(norm)) { var rect = a.getBoundingClientRect(); if (rect.width > 0 && rect.height > 0) return i; }
        }
        return -1;
      }, norm);

      if (linkIndex >= 0) {
        this.log('info', `🔗 Стр.${p+1}: найден (индекс ${linkIndex})`);

        // v10.9: Подмена href + ОДИН клик + закрытие лишних вкладок
        //
        // ПРОБЛЕМА: множественные вкладки открывались из-за:
        //   1. cloneNode сдвигал индексы → клик шёл по другому элементу
        //   2. Тройная попытка клика (mouse.click → dispatchEvent → .click())
        //   3. Каждая попытка могла открыть свою вкладку
        //
        // РЕШЕНИЕ: подменяем href БЕЗ cloneNode, делаем ОДИН клик
        const realHref = await pg.evaluate((idx) => {
          var allLinks = document.querySelectorAll('a[href]');
          var link = allLinks[idx];
          if (!link) return null;

          // Убираем target="_blank" и трекеры
          link.removeAttribute('target');
          link.removeAttribute('rel');
          link.removeAttribute('data-counter');
          link.removeAttribute('data-log-node');

          // Убираем inline обработчики (onmousedown/onclick яндекса)
          link.onmousedown = null;
          link.onclick = null;
          link.removeAttribute('onmousedown');
          link.removeAttribute('onclick');

          // Подменяем /clck и /url на прямую ссылку
          var href = link.getAttribute('href') || '';
          var realUrl = href;
          try {
            var u = new URL(href, location.origin);
            if (u.pathname.includes('/clck')) {
              var url = u.searchParams.get('url') || u.searchParams.get('text');
              if (url) { realUrl = url; link.setAttribute('href', realUrl); }
            } else if (u.pathname === '/url') {
              var q = u.searchParams.get('q') || u.searchParams.get('url');
              if (q) { realUrl = q; link.setAttribute('href', realUrl); }
            }
          } catch(e){}

          link.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return realUrl;
        }, linkIndex);

        if (!realHref) { this.log('warn', `⚠️ Ссылка не найдена`); continue; }
        this.log('info', `🔗 [${pid}] href → ${realHref.substring(0, 80)}`);

        await humanSleep(1000, 2000);

        // Скроллим + движение мыши
        const box = await pg.evaluate((idx) => { const l = document.querySelectorAll('a[href]')[idx]; if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.x + r.width * (0.3 + Math.random() * 0.4), y: r.y + r.height * (0.3 + Math.random() * 0.4) }; }, linkIndex);
        const pagesBefore = (await pg.browser().pages()).length;

        if (box) {
          await this._humanMouseMove(pg, 300 + Math.random() * 400, 200 + Math.random() * 200, box.x, box.y);
          await humanSleep(300, 600);

          // Клик по ссылке
          try {
            await Promise.all([
              pg.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
              pg.mouse.click(box.x, box.y),
            ]);
          } catch {
            await sleep(3000);
          }
        } else {
          // Fallback: goto с referer
          const targetUrl = realHref.startsWith('http') ? realHref : `https://${realHref}`;
          this.log('info', `🔗 [${pid}] Fallback goto: ${targetUrl.substring(0, 60)}`);
          try {
            await pg.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000, referer: searchReferrer });
          } catch { await sleep(3000); }
        }

        // Ждём завершения загрузки
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}
        await sleep(1000);

        // Убираем кастомный Referer (чтобы не влиял на последующие запросы)
        // Восстанавливаем Accept-Language (setExtraHTTPHeaders убран)

        // Проверяем новые вкладки
        const allPages = await pg.browser().pages();
        if (allPages.length > pagesBefore) {
          this.log('info', `📑 [${pid}] Открылось ${allPages.length - pagesBefore} вкладок`);

          // Берём ПОСЛЕДНЮЮ вкладку (целевой сайт)
          const targetPage = allPages[allPages.length - 1];

          // Auth + трафик
          await this._setupCDPAuthForPage(targetPage, proxyAuth, pg);

          try { await targetPage.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}

          // Закрываем ВСЕ лишние вкладки кроме целевой
          for (const page of allPages) {
            if (page !== targetPage) {
              try { await page.close(); } catch {}
            }
          }

          pg = targetPage;
          await this._dismissPopups(pg);
          this.log('info', `📄 [${pid}] На сайте: ${pg.url().substring(0, 80)}`);
          return { found: true, page: pg };
        }

        await humanSleep(800, 1500);
        await this._dismissPopups(pg);
        this.log('info', `📄 [${pid}] На сайте: ${pg.url().substring(0, 80)}`);
        return { found: true, page: pg };
      }

      if (p < maxPages - 1) {
        const nx = await pg.evaluate(e => { const sels = e === 'yandex' ? ['a.pager__item_kind_next','[data-fast-name="next"]','a[aria-label*="Следующая"]'] : ['#pnnext','a[aria-label="Next"]']; for (const s of sels) { const b = document.querySelector(s); if (b) { b.click(); return true; } } return false; }, engine);
        if (!nx) return { found: false, page: pg };
        await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        await humanSleep(1500, 3000); await this._dismissPopups(pg);
      }
    }
    return { found: false, page: pg };
  }

  // ================================================================
  //  ПОВЕДЕНИЕ НА САЙТЕ (без изменений)
  // ================================================================
  // ================================================================
//  v5.1: ДЕТЕКТОР ТИПА САЙТА
//
//  Определяет тип по домену + анализу контента страницы.
//  Типы: ecommerce, news, media, forum, corporate, default
//
//  Вставить ПЕРЕД методом _browse()
// ================================================================

  _detectSiteType(url) {
    const domain = (() => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } })();

    // === ECOMMERCE — магазины, маркетплейсы ===
    const ecommerce = [
      'ozon.ru', 'wildberries.ru', 'avito.ru', 'market.yandex.ru', 'dns-shop.ru',
      'mvideo.ru', 'citilink.ru', 'lamoda.ru', 'aliexpress.ru', 'sbermegamarket.ru',
      'vseinstrumenti.ru', 'sportmaster.ru', 'detmir.ru', 'ikea.com',
      'eldorado.ru', 'letual.ru', 'gold-apple.ru', 'apteka.ru', 'utkonos.ru',
      'petrovich.ru', 'leroymerlin.ru', 'beru.ru', 'goods.ru', 'shopzilla.com',
      'amazon.com', 'ebay.com', 'etsy.com',
    ];
    if (ecommerce.some(d => domain.includes(d)) || domain.includes('shop') || domain.includes('store') || domain.includes('market')) return 'ecommerce';

    // === NEWS — новости, медиа, аналитика ===
    const news = [
      'rbc.ru', 'ria.ru', 'tass.ru', 'lenta.ru', 'rg.ru', 'kommersant.ru',
      'iz.ru', 'gazeta.ru', 'rt.com', 'meduza.io', 'fontanka.ru',
      'mk.ru', 'kp.ru', 'aif.ru', 'vedomosti.ru', 'interfax.ru',
      'novayagazeta.ru', 'bbc.com', 'cnn.com', 'reuters.com',
      'dzen.ru', 'news.mail.ru', 'news.yandex.ru',
    ];
    if (news.some(d => domain.includes(d)) || domain.includes('news') || domain.includes('press')) return 'news';

    // === MEDIA — видео, музыка, стриминг ===
    const media = [
      'youtube.com', 'youtu.be', 'kinopoisk.ru', 'ivi.ru', 'okko.tv',
      'twitch.tv', 'vimeo.com', 'rutube.ru', 'wink.ru',
      'music.yandex.ru', 'spotify.com', 'soundcloud.com',
      'netflix.com', 'hulu.com', 'disneyplus.com',
    ];
    if (media.some(d => domain.includes(d)) || domain.includes('video') || domain.includes('stream') || domain.includes('cinema') || domain.includes('film')) return 'media';

    // === FORUM — форумы, Q&A, соцсети, блоги ===
    const forum = [
      'habr.com', 'pikabu.ru', 'stackoverflow.com', 'reddit.com',
      'vk.com', 'ok.ru', 'mail.ru', 'livejournal.com',
      'sports.ru', 'championat.com', 'drive2.ru',
      'otvet.mail.ru', 'answers.com', 'quora.com',
      '4pda.to', 'ixbt.com', 'overclockers.ru',
    ];
    if (forum.some(d => domain.includes(d)) || domain.includes('forum') || domain.includes('community') || domain.includes('discuss')) return 'forum';

    // === KNOWLEDGE — энциклопедии, справочники, образование ===
    const knowledge = [
      'wikipedia.org', 'wikimedia.org', 'scholar.google.com',
      'cyberleninka.ru', 'elibrary.ru', 'arxiv.org',
      'coursera.org', 'stepik.org', 'postnauka.ru',
      'nplus1.ru', 'elementy.ru', 'naked-science.ru',
      'medium.com', 'dev.to',
    ];
    if (knowledge.some(d => domain.includes(d)) || domain.includes('wiki') || domain.includes('edu') || domain.includes('learn')) return 'knowledge';

    // === SERVICES — карты, сервисы, утилиты ===
    const services = [
      '2gis.ru', 'maps.google.com', 'maps.yandex.ru', 'zoon.ru',
      'flamp.ru', 'yell.ru', 'profi.ru', 'youdo.com',
      'delivery-club.ru', 'yandex.ru/uslugi',
      'gosuslugi.ru', 'nalog.gov.ru',
    ];
    if (services.some(d => domain.includes(d))) return 'services';

    return 'default';
  }
 // ================================================================
//  v5.1: ПОВЕДЕНИЕ НА САЙТЕ — адаптивное по типу
//
//  Заменить существующий метод _browse()
// ================================================================

  async _browse(pg, sec, s = {}) {
    const url = pg.url();
    const siteType = this._detectSiteType(url);

    // ============================================================
    //  ПРОФИЛИ ПОВЕДЕНИЯ — разные для каждого типа сайта
    // ============================================================
    const profiles = {
      ecommerce: {
        // Покупатель: быстро скроллит каталог, кликает по товарам, смотрит фото
        scrollProb: 0.30,        // 30% — скролл каталога
        mouseProb: 0.15,         // 15% — движение мыши
        clickProb: 0.25,         // 25% — клики по товарам (больше!)
        idleProb: 0.15,          // 15% — рассматривает товар
        scrollBackProb: 0.15,    // 15% — скролл вверх (вернулся к товару)
        maxInternalPages: 4 + Math.floor(Math.random() * 3), // 4-6 страниц
        scrollAmount: 300 + Math.floor(Math.random() * 500),  // быстрый скролл
        idleDuration: { mean: 1500, stddev: 800 },            // короткие паузы
        readPauseMin: 200, readPauseMax: 800,                  // быстрый просмотр
      },
      news: {
        // Читатель: медленно скроллит, читает внимательно, почти не кликает
        scrollProb: 0.40,        // 40% — скролл (читает статью)
        mouseProb: 0.15,         // 15% — мышь
        clickProb: 0.05,         // 5% — почти не кликает (читает одну статью)
        idleProb: 0.30,          // 30% — паузы чтения (долго!)
        scrollBackProb: 0.10,    // 10% — перечитал абзац
        maxInternalPages: 1,     // 0-1 переход
        scrollAmount: 100 + Math.floor(Math.random() * 200),  // медленный скролл
        idleDuration: { mean: 4000, stddev: 2000 },           // длинные паузы чтения
        readPauseMin: 500, readPauseMax: 2000,                 // вдумчивое чтение
      },
      media: {
        // Зритель: почти не скроллит, долго на одной странице, смотрит видео
        scrollProb: 0.10,        // 10% — минимальный скролл
        mouseProb: 0.10,         // 10% — редко двигает мышь
        clickProb: 0.05,         // 5% — изредка пауза/перемотка
        idleProb: 0.65,          // 65% — смотрит видео (длинные паузы)
        scrollBackProb: 0.10,    // 10%
        maxInternalPages: 0,     // не переходит
        scrollAmount: 50 + Math.floor(Math.random() * 100),   // почти не скроллит
        idleDuration: { mean: 6000, stddev: 3000 },           // очень длинные паузы
        readPauseMin: 1000, readPauseMax: 5000,                // "смотрит"
      },
      forum: {
        // Читатель форума: скроллит темы, переходит по ссылкам, средний темп
        scrollProb: 0.30,
        mouseProb: 0.15,
        clickProb: 0.20,         // 20% — переходит по темам
        idleProb: 0.20,          // 20% — читает пост
        scrollBackProb: 0.15,
        maxInternalPages: 3 + Math.floor(Math.random() * 2), // 3-4 страницы
        scrollAmount: 200 + Math.floor(Math.random() * 300),
        idleDuration: { mean: 2500, stddev: 1500 },
        readPauseMin: 300, readPauseMax: 1200,
      },
      knowledge: {
        // Исследователь: медленно читает, скроллит вниз, иногда кликает ссылки
        scrollProb: 0.35,
        mouseProb: 0.10,
        clickProb: 0.10,
        idleProb: 0.35,          // 35% — долго читает
        scrollBackProb: 0.10,
        maxInternalPages: 2,
        scrollAmount: 150 + Math.floor(Math.random() * 250),
        idleDuration: { mean: 4500, stddev: 2500 },
        readPauseMin: 500, readPauseMax: 2500,
      },
      services: {
        // Пользователь сервиса: ищет информацию, кликает, средний скролл
        scrollProb: 0.25,
        mouseProb: 0.20,
        clickProb: 0.20,
        idleProb: 0.20,
        scrollBackProb: 0.15,
        maxInternalPages: 2 + Math.floor(Math.random() * 2),
        scrollAmount: 200 + Math.floor(Math.random() * 300),
        idleDuration: { mean: 2000, stddev: 1000 },
        readPauseMin: 300, readPauseMax: 1000,
      },
      default: {
        // Стандартное поведение (как было)
        scrollProb: 0.35,
        mouseProb: 0.20,
        clickProb: 0.15,
        idleProb: 0.15,
        scrollBackProb: 0.15,
        maxInternalPages: 2 + Math.floor(Math.random() * 3),
        scrollAmount: 200 + Math.floor(Math.random() * 400),
        idleDuration: { mean: 2500, stddev: 1500 },
        readPauseMin: 300, readPauseMax: 1200,
      },
    };

    const profile = profiles[siteType] || profiles.default;

    // Логируем тип (только для отладки)
    // this.log('info', `🎭 Сайт: ${siteType} | ${url.substring(0, 50)}`);

    const end = Date.now() + sec * 1000;
    let mouseX = 300 + Math.random() * 400, mouseY = 200 + Math.random() * 200;
    let pagesVisited = 0;
    let totalScrolled = 0;
    const startHost = (() => { try { return new URL(url).hostname; } catch { return ''; } })();

    while (Date.now() < end && !pg.isClosed()) {
      try {
        if ((end - Date.now()) / 1000 < 2) break;
        await this._dismissPopups(pg);

        const phase = Math.random();
        let cumulative = 0;

        // --- СКРОЛЛ ---
        cumulative += profile.scrollProb;
        if (phase < cumulative && s.enableScrolling !== false) {
          await this._realScroll(pg, profile.scrollAmount);
          totalScrolled += profile.scrollAmount;
          const idlePos = await this._idleMouseMovement(pg, mouseX, mouseY,
            Math.min(gaussRandom(profile.idleDuration.mean, profile.idleDuration.stddev), end - Date.now()));
          mouseX = idlePos.x; mouseY = idlePos.y;
        }

        // --- ДВИЖЕНИЕ МЫШИ ---
        else if (phase < (cumulative += profile.mouseProb) && s.enableMouseMovement !== false) {
          const elPos = await pg.evaluate(() => {
            const els = document.querySelectorAll('p, h2, h3, img, article, .product, .card, .item, [class*="product"], [class*="card"]');
            const vis = Array.from(els).filter(el => {
              const r = el.getBoundingClientRect();
              return r.width > 50 && r.height > 20 && r.top > -100 && r.top < window.innerHeight + 100;
            });
            if (!vis.length) return null;
            const el = vis[Math.floor(Math.random() * vis.length)];
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width * (0.1 + Math.random() * 0.8), y: r.y + r.height * (0.1 + Math.random() * 0.8) };
          }).catch(() => null);

          if (elPos) {
            await this._humanMouseMove(pg, mouseX, mouseY, elPos.x, elPos.y);
            mouseX = elPos.x; mouseY = elPos.y;
            await this._firePointerEvents(pg, mouseX, mouseY);
            await humanSleep(profile.readPauseMin, profile.readPauseMax);
          } else {
            const tx = 80 + Math.random() * 1200, ty = 80 + Math.random() * 600;
            await this._humanMouseMove(pg, mouseX, mouseY, tx, ty);
            mouseX = tx; mouseY = ty;
            await humanSleep(200, 800);
          }
        }

        // --- КЛИК ПО ВНУТРЕННЕЙ ССЫЛКЕ ---
        else if (phase < (cumulative += profile.clickProb) && s.enableClicking !== false && pagesVisited < profile.maxInternalPages && (end - Date.now()) / 1000 > 15) {
          const clicked = await this._clickInternalLink(pg, mouseX, mouseY, startHost);
          if (clicked) {
            pagesVisited++;
            totalScrolled = 0;
            await humanSleep(2000, 4000);
            await this._dismissPopups(pg);
          } else {
            await this._realScroll(pg, 200 + Math.floor(Math.random() * 300));
            await humanSleep(1000, 3000);
          }
        }

        // --- IDLE + DOM EVENTS (чтение) ---
        else if (phase < (cumulative += profile.idleProb)) {
          const pos = await this._idleMouseMovement(pg, mouseX, mouseY,
            Math.min(gaussRandom(profile.idleDuration.mean, profile.idleDuration.stddev), end - Date.now()));
          mouseX = pos.x; mouseY = pos.y;
          if (Math.random() < 0.4) await this._triggerDOMEvents(pg);
        }

        // --- СКРОЛЛ ВВЕРХ / ПАУЗА ---
        else {
          if (totalScrolled > 500 && Math.random() < 0.4) {
            await this._realScroll(pg, -(100 + Math.floor(Math.random() * 200)));
            await humanSleep(800, 2000);
          } else {
            await humanSleep(500, 1500);
          }
        }

        // Скриншот (для BehaviorVisualizer)
        if (Math.random() < 0.15) {
          try { this.onScreenshot(await pg.screenshot({ encoding: 'base64', quality: 25, type: 'jpeg' })); } catch {}
        }
      } catch { break; }
    }
  }

  // ================================================================
  //  НАГУЛ
  // ================================================================
  async warmupProfile(profile, sites, proxy, searchQuery, intentType) {
    let br = null, pg = null;
    const pid = (profile.id || '').substring(0, 6);
    try {
      // Выбираем поисковик случайно (70% Яндекс для фраз в Метрике)
      const engine = Math.random() < 0.7 ? 'yandex' : 'google';
      br = await this.openBrowser(proxy, engine);
      pg = await this.openPage(br, profile, proxy);
      let c = 0;

      // Если есть поисковый запрос — ищем через поисковик (как реальный пользователь)
      if (searchQuery && searchQuery.length > 3) {
        this.log('info', `🔍 [${pid}] Нагул через поиск: "${searchQuery}" (${engine})`);

        // Заходим на главную поисковика
        await this._warmupSearchEngine(pg, engine, pid);

        // Вводим запрос руками
        const typed = await this._typeSearchQuery(pg, searchQuery, engine, pid);
        if (!typed) {
          // Fallback — goto
          const searchUrl = engine === 'yandex'
            ? `https://yandex.ru/search/?text=${encodeURIComponent(searchQuery)}&lr=213`
            : `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}&hl=ru&gl=ru`;
          await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        }

        await sleep(2000);
        await this._dismissPopups(pg);

        // Решаем капчу если есть
        if (engine === 'yandex' && await this._isYaCaptcha(pg)) {
          const searchUrl = `https://yandex.ru/search/?text=${encodeURIComponent(searchQuery)}&lr=213`;
          await this._solveYaCaptcha(pg, searchUrl);
        }

        // Кликаем по случайному результату из выдачи (не целевой — для нагула)
        const clicked = await pg.evaluate(() => {
          var links = document.querySelectorAll('a[href]');
          var candidates = [];
          for (var i = 0; i < links.length && candidates.length < 10; i++) {
            var href = links[i].getAttribute('href') || '';
            if (href.startsWith('/') || href.includes('google.') || href.includes('yandex.') || href.includes('ya.ru')) continue;
            var rect = links[i].getBoundingClientRect();
            if (rect.width > 50 && rect.height > 10 && rect.top > 100 && rect.top < 1500) {
              candidates.push(i);
            }
          }
          if (candidates.length === 0) return false;
          var idx = candidates[Math.floor(Math.random() * candidates.length)];
          var link = links[idx];
          link.removeAttribute('target');
          link.click();
          return true;
        }).catch(() => false);

        if (clicked) {
          await sleep(3000);
          try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
          this.log('info', `🔍 [${pid}] На сайте из выдачи: ${pg.url().substring(0, 60)}`);

          // Проводим время на сайте
          await this._browse(pg, 8 + Math.random() * 15, {
            enableScrolling: true, enableMouseMovement: true, enablePageReading: true, enableClicking: false
          });
          c++;

          // Сохраняем cookies
          this._save(pg, profile.id);
        } else {
          this.log('warn', `⚠️ [${pid}] Нет результатов — fallback на goto`);
        }
      }

      // Fallback или дополнительные сайты — goto напрямую
      for (const s of sites) {
        if (c >= 2) break; // максимум 2 сайта за нагул
        try {
          this.log('info', `🌐 [${pid}] Нагул goto: ${s}`);
          await pg.goto(s.startsWith('http') ? s : `https://${s}`, { waitUntil: 'networkidle2', timeout: T });
          if (typeof pg.solveRecaptchas === 'function') try { await pg.solveRecaptchas(); } catch {}
          await this._browse(pg, 8 + Math.random() * 12, { enableScrolling: true, enableMouseMovement: true, enablePageReading: true });
          c++;
          this._save(pg, profile.id);
        } catch (e) { this.log('warn', `⚠️ ${s}: ${e.message}`); }
      }

      const traffic = this._getTrafficStats(pg);
      this._save(pg, profile.id);
      await this._close(pg, br);
      return { success: true, cookies: c, traffic };
    } catch (e) { await this._close(pg, br); return { success: false, error: e.message }; }
  }

  // ================================================================
  //  УТИЛИТЫ
  // ================================================================
  async _close(p,b){
    try { if(p&&p._trafficCdp) { try { await p._trafficCdp.detach(); } catch{} } } catch{}
    try { if(p&&!p.isClosed()) await p.close(); } catch{}
    try { if(b) await b.close(); } catch{}
  }
  _save(pg,id){if(!id||pg.isClosed())return;pg.cookies().then(c=>{try{fs.writeFileSync(path.join(this.store,`${id}.json`),JSON.stringify(c,null,2));}catch{}}).catch(()=>{});}

  static async checkProxy(proxy){
    let b=null;
    try{
      const pp=require('puppeteer');
      const a=['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-gpu'];
      if(proxy?.address)a.push(`--proxy-server=${proxy.type||'http'}://${proxy.address}:${proxy.port}`);
      const t=Date.now(); b=await pp.launch({headless:true,args:a,defaultViewport:{width:800,height:600}});
      const pg=await b.newPage(); if(proxy.login)await pg.authenticate({username:proxy.login,password:proxy.password});
      await pg.goto('https://httpbin.org/ip',{waitUntil:'networkidle2',timeout:20000});
      const m=(await pg.content()).match(/"origin":\s*"([^"]+)"/);
      await b.close().catch(()=>{});return{success:true,ip:m?m[1].split(',')[0].trim():null,latency:Date.now()-t};
    }catch(e){if(b)await b.close().catch(()=>{});return{success:false,error:e.message};}
  }
}

module.exports = { BrowserAutomation };
