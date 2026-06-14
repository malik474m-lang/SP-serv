/**
 * social-automation.cjs v1.0 — Авторизация и навигация в VK/Mail.ru
 *
 * Антибан стратегия:
 *   1. Один IP (прокси) на один аккаунт — ВСЕГДА
 *   2. Один User-Agent на один аккаунт — ВСЕГДА
 *   3. Cookies сохраняются между сессиями — не нужно каждый раз вводить пароль
 *   4. Перед переходом — скролл ленты 30-60с (естественное поведение)
 *   5. Пауза 5-15 минут между визитами одного аккаунта
 *   6. Максимум 10-15 визитов/день на аккаунт
 *   7. Случайные задержки перед каждым действием
 */

const path = require('path');
const fs = require('fs');
const { app } = require('electron');

const T = 60000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const humanSleep = (min, max) => sleep(min + Math.random() * (max - min));

class SocialAutomation {
  constructor(browserAutomation) {
    this.ba = browserAutomation; // BrowserAutomation instance
    this.cookieDir = path.join(app.getPath('userData'), 'social-cookies');
    if (!fs.existsSync(this.cookieDir)) fs.mkdirSync(this.cookieDir, { recursive: true });
  }

  log(l, m) { this.ba.log(l, m); }

  // ================================================================
  //  COOKIES — сохранение/загрузка сессий
  // ================================================================
  _getCookiePath(accountId) {
    return path.join(this.cookieDir, `${accountId.replace(/[^a-zA-Z0-9_-]/g, '')}.json`);
  }

  async _saveCookies(pg, accountId) {
    try {
      const cookies = await pg.cookies();
      fs.writeFileSync(this._getCookiePath(accountId), JSON.stringify(cookies, null, 2));
      this.log('info', `🍪 Cookies сохранены для ${accountId.slice(0, 8)} (${cookies.length} шт.)`);
    } catch (e) { this.log('warn', `⚠️ Cookies save: ${e.message}`); }
  }

  async _loadCookies(pg, accountId) {
    try {
      const f = this._getCookiePath(accountId);
      if (!fs.existsSync(f)) return false;
      const cookies = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (Array.isArray(cookies) && cookies.length > 0) {
        // Фильтруем просроченные
        const now = Math.floor(Date.now() / 1000);
        const valid = cookies.filter(c => !c.expires || c.expires === -1 || c.expires > now);
        if (valid.length > 0) {
          await pg.setCookie(...valid);
          this.log('info', `🍪 Cookies загружены для ${accountId.slice(0, 8)} (${valid.length} шт.)`);
          return true;
        }
      }
    } catch (e) { this.log('warn', `⚠️ Cookies load: ${e.message}`); }
    return false;
  }

  // ================================================================
  //  VK — Авторизация
  // ================================================================
  async loginVK(pg, login, password, accountId) {
    this.log('info', `🔐 VK вход: ${login}`);

    // Пробуем зайти через сохранённые cookies
    const hasCookies = await this._loadCookies(pg, accountId);
    if (hasCookies) {
      await pg.goto('https://vk.com/feed', { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);

      // Проверяем авторизованы ли мы
      const isLoggedIn = await pg.evaluate(() => {
        return !!(document.querySelector('#top_profile_link') ||
                  document.querySelector('[data-testid="topnav-profile"]') ||
                  document.querySelector('.TopNavBtn__profileLink') ||
                  document.querySelector('.top_profile_name') ||
                  (document.body?.innerText || '').includes('Моя страница'));
      }).catch(() => false);

      if (isLoggedIn) {
        this.log('success', `✅ VK: авторизован через cookies`);
        await this._saveCookies(pg, accountId);
        return { success: true, method: 'cookies' };
      }
      this.log('info', `⚠️ VK: cookies не сработали, вхожу по паролю`);
    }

    // Вход по паролю
    await pg.goto('https://vk.com', { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
    await humanSleep(2000, 4000);

    // Ищем форму входа
    const hasLoginForm = await pg.evaluate(() => {
      return !!(document.querySelector('#index_email') ||
                document.querySelector('input[name="email"]') ||
                document.querySelector('[data-testid="login-email"]') ||
                document.querySelector('.VkIdForm__input'));
    }).catch(() => false);

    if (!hasLoginForm) {
      // Может нужно нажать "Войти"
      await pg.evaluate(() => {
        const btns = document.querySelectorAll('a, button');
        for (const btn of btns) {
          const text = (btn.textContent || '').trim().toLowerCase();
          if (text === 'войти' || text === 'sign in' || text === 'вход') {
            btn.click(); return true;
          }
        }
        return false;
      });
      await humanSleep(2000, 3000);
    }

    // Вводим логин
    const loginInput = await pg.$('#index_email, input[name="email"], [data-testid="login-email"], .VkIdForm__input input');
    if (loginInput) {
      await loginInput.click({ clickCount: 3 });
      await humanSleep(300, 600);
      await loginInput.type(login, { delay: 50 + Math.random() * 80 });
      await humanSleep(500, 1000);

      // Нажимаем "Продолжить" / "Войти"
      await pg.evaluate(() => {
        const btns = document.querySelectorAll('button[type="submit"], input[type="submit"], .VkIdForm__button, .FlatButton');
        for (const btn of btns) {
          const text = (btn.textContent || btn.value || '').trim().toLowerCase();
          if (text.includes('продолж') || text.includes('войти') || text.includes('sign in') || text.includes('далее')) {
            btn.click(); return;
          }
        }
        // Fallback — первый submit
        const first = document.querySelector('button[type="submit"]');
        if (first) first.click();
      });
      await humanSleep(2000, 4000);
    }

    // Вводим пароль
    const passInput = await pg.$('input[type="password"], input[name="password"], [data-testid="login-password"]');
    if (passInput) {
      await passInput.click();
      await humanSleep(300, 500);
      await passInput.type(password, { delay: 60 + Math.random() * 100 });
      await humanSleep(500, 1000);

      // Нажимаем "Войти"
      await pg.evaluate(() => {
        const btns = document.querySelectorAll('button[type="submit"], input[type="submit"], .VkIdForm__button');
        for (const btn of btns) {
          const text = (btn.textContent || btn.value || '').trim().toLowerCase();
          if (text.includes('продолж') || text.includes('войти') || text.includes('continue')) {
            btn.click(); return;
          }
        }
        const first = document.querySelector('button[type="submit"]');
        if (first) first.click();
      });
      await humanSleep(3000, 5000);
      try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
    }

    // Проверяем результат
    await sleep(3000);
    const currentUrl = pg.url();

    // Капча?
    if (currentUrl.includes('captcha') || await pg.evaluate(() => !!document.querySelector('img[src*="captcha"]')).catch(() => false)) {
      this.log('warn', `🤖 VK: капча при входе`);
      return { success: false, error: 'Captcha required', captcha: true };
    }

    // Бан?
    if (currentUrl.includes('blocked') || currentUrl.includes('restore') || currentUrl.includes('security_check')) {
      this.log('error', `🚫 VK: аккаунт заблокирован`);
      return { success: false, error: 'Account blocked', banned: true };
    }

    // Проверяем что вошли
    const loggedIn = await pg.evaluate(() => {
      return !!(document.querySelector('#top_profile_link') ||
                document.querySelector('[data-testid="topnav-profile"]') ||
                document.querySelector('.TopNavBtn__profileLink') ||
                !document.querySelector('#index_email'));
    }).catch(() => false);

    if (loggedIn || currentUrl.includes('/feed') || currentUrl.includes('/id')) {
      this.log('success', `✅ VK: вход выполнен`);
      await this._saveCookies(pg, accountId);
      return { success: true, method: 'password' };
    }

    this.log('error', `❌ VK: не удалось войти. URL: ${currentUrl.substring(0, 80)}`);
    return { success: false, error: `Login failed. URL: ${currentUrl.substring(0, 60)}` };
  }

  // ================================================================
  //  MAIL.RU — Авторизация
  // ================================================================
  async loginMailRu(pg, login, password, accountId) {
    this.log('info', `🔐 Mail.ru вход: ${login}`);

    const hasCookies = await this._loadCookies(pg, accountId);
    if (hasCookies) {
      await pg.goto('https://my.mail.ru', { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);

      const isLoggedIn = await pg.evaluate(() => {
        return !!(document.querySelector('.pm-toolbar__button--user') ||
                  document.querySelector('[data-testid="user-menu"]') ||
                  !document.querySelector('.pm-toolbar__button--auth'));
      }).catch(() => false);

      if (isLoggedIn) {
        this.log('success', `✅ Mail.ru: авторизован через cookies`);
        await this._saveCookies(pg, accountId);
        return { success: true, method: 'cookies' };
      }
    }

    // Вход по паролю
    await pg.goto('https://account.mail.ru/login', { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
    await humanSleep(2000, 4000);

    // Логин
    const emailInput = await pg.$('input[name="username"], input[type="email"], #mailbox');
    if (emailInput) {
      await emailInput.click({ clickCount: 3 });
      await humanSleep(300, 500);
      await emailInput.type(login, { delay: 50 + Math.random() * 80 });
      await humanSleep(500, 1000);

      // Кнопка "Ввести пароль"
      await pg.evaluate(() => {
        const btns = document.querySelectorAll('button[type="submit"], [data-testid="next-button"]');
        if (btns.length) btns[0].click();
      });
      await humanSleep(2000, 3000);
    }

    // Пароль
    const passInput = await pg.$('input[type="password"], input[name="password"]');
    if (passInput) {
      await passInput.click();
      await humanSleep(300, 500);
      await passInput.type(password, { delay: 60 + Math.random() * 100 });
      await humanSleep(500, 1000);

      await pg.evaluate(() => {
        const btns = document.querySelectorAll('button[type="submit"], [data-testid="submit-button"]');
        if (btns.length) btns[0].click();
      });
      await humanSleep(3000, 5000);
      try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
    }

    await sleep(3000);
    const currentUrl = pg.url();

    if (currentUrl.includes('my.mail.ru') || currentUrl.includes('e.mail.ru')) {
      this.log('success', `✅ Mail.ru: вход выполнен`);
      await this._saveCookies(pg, accountId);
      return { success: true, method: 'password' };
    }

    this.log('error', `❌ Mail.ru: не удалось войти`);
    return { success: false, error: 'Login failed' };
  }

  // ================================================================
  //  ОБЩИЙ МЕТОД ВХОДА
  // ================================================================
  async login(pg, platform, login, password, accountId) {
    if (platform === 'vk') return this.loginVK(pg, login, password, accountId);
    if (platform === 'mailru') return this.loginMailRu(pg, login, password, accountId);
    return { success: false, error: `Unknown platform: ${platform}` };
  }

  // ================================================================
  //  ПРОЧИТАТЬ ЛЕНТУ (антибан — естественное поведение)
  // ================================================================
  async browseFeed(pg, platform, durationSec) {
    this.log('info', `📖 Листаю ленту ${platform} ${durationSec}с...`);

    if (platform === 'vk') {
      await pg.goto('https://vk.com/feed', { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
    } else if (platform === 'mailru') {
      await pg.goto('https://my.mail.ru', { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
    }
    await humanSleep(2000, 3000);
    await this.ba._dismissPopups(pg);

    // Скролл ленты + естественное поведение
    await this.ba._browse(pg, durationSec, {
      enableScrolling: true,
      enableMouseMovement: true,
      enableClicking: false,   // не кликаем по случайным ссылкам
      enablePageReading: true,
    });
  }

  // ================================================================
  //  ПЕРЕЙТИ НА ПОСТ И КЛИКНУТЬ ССЫЛКУ
  // ================================================================
  async visitPostAndClick(pg, postUrl, targetDomain, linkSelector, timeOnPost, timeOnTarget) {
    this.log('info', `📄 Открываю пост: ${postUrl.substring(0, 60)}`);

    await pg.goto(postUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
    await humanSleep(2000, 4000);
    await this.ba._dismissPopups(pg);

    // Читаем пост
    this.log('info', `📖 Читаю пост ${timeOnPost}с...`);
    await this.ba._browse(pg, timeOnPost, {
      enableScrolling: true, enableMouseMovement: true,
      enableClicking: false, enablePageReading: true,
    });

    // Ищем ссылку на целевой сайт
    const norm = targetDomain.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase();
    const linkIndex = await pg.evaluate((selector, norm) => {
      if (selector) {
        const el = document.querySelector(selector);
        if (el) {
          const links = Array.from(document.querySelectorAll('a[href]'));
          const idx = links.indexOf(el);
          if (idx >= 0) return idx;
        }
      }
      const links = Array.from(document.querySelectorAll('a[href]'));
      for (let i = 0; i < links.length; i++) {
        const href = (links[i].getAttribute('href') || '').toLowerCase();
        // VK оборачивает ссылки через vk.com/away.php
        let real = href;
        try {
          const u = new URL(href, location.origin);
          if (u.pathname === '/away.php') real = u.searchParams.get('to') || href;
          if (u.hostname.includes('click.mail.ru')) real = u.searchParams.get('url') || href;
        } catch {}
        real = real.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
        if (real.includes(norm)) return i;
      }
      return -1;
    }, linkSelector || '', norm);

    if (linkIndex < 0) {
      this.log('warn', `⚠️ Ссылка на ${targetDomain} не найдена в посте`);
      return { success: false, error: 'Link not found in post' };
    }

    // Подготовка ссылки — убираем target, away.php
    await pg.evaluate((idx) => {
      var link = document.querySelectorAll('a[href]')[idx];
      if (!link) return;
      link.removeAttribute('target');
      link.removeAttribute('rel');
      link.onmousedown = null;
      link.onclick = null;
      // VK away.php → прямая ссылка
      var href = link.getAttribute('href') || '';
      try {
        var u = new URL(href, location.origin);
        if (u.pathname === '/away.php') {
          var to = u.searchParams.get('to');
          if (to) link.setAttribute('href', decodeURIComponent(to));
        }
        if (u.hostname.includes('click.mail.ru')) {
          var url = u.searchParams.get('url');
          if (url) link.setAttribute('href', decodeURIComponent(url));
        }
      } catch(e){}
      link.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, linkIndex);
    await humanSleep(1000, 2000);

    // Кликаем
    const box = await pg.evaluate((idx) => {
      const l = document.querySelectorAll('a[href]')[idx];
      if (!l) return null;
      const r = l.getBoundingClientRect();
      return { x: r.x + r.width * (0.2 + Math.random() * 0.6), y: r.y + r.height * (0.2 + Math.random() * 0.6) };
    }, linkIndex);

    if (!box) return { success: false, error: 'Link box not found' };

    await this.ba._humanMouseMove(pg, 300, 300, box.x, box.y);
    await humanSleep(300, 600);

    const pagesBefore = (await pg.browser().pages()).length;

    try {
      await Promise.all([
        pg.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
        pg.mouse.click(box.x, box.y),
      ]);
    } catch {
      await sleep(3000);
    }
    try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}

    // Закрываем лишние вкладки
    await sleep(1000);
    const allPages = await pg.browser().pages();
    if (allPages.length > pagesBefore) {
      const targetPage = allPages[allPages.length - 1];
      try { await targetPage.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }); } catch {}
      for (const p of allPages) { if (p !== targetPage) { try { await p.close(); } catch {} } }
      pg = targetPage;
    }

    this.log('info', `🎯 На целевом сайте: ${pg.url().substring(0, 80)}`);

    // Проводим время на целевом сайте
    await this.ba._browse(pg, timeOnTarget, {
      enableScrolling: true, enableMouseMovement: true,
      enableClicking: true, enablePageReading: true,
    });

    this.log('success', `✅ Визит завершён: ${Math.round(timeOnTarget)}с на ${targetDomain}`);
    return { success: true, timeSpent: Math.round(timeOnTarget), finalUrl: pg.url(), page: pg };
  }

  // ================================================================
  //  ПОЛНЫЙ ЦИКЛ: вход → лента → пост → целевой сайт
  // ================================================================
  async runSocialTask(account, task, proxy, profile) {
    let br = null, pg = null;
    try {
      br = await this.ba.openBrowser(proxy, null);
      pg = await this.ba.openPage(br, profile, proxy);

      // Вход
      const loginResult = await this.login(pg, account.platform, account.login, account.password, account.id);
      if (!loginResult.success) {
        await this.ba._close(pg, br);
        return loginResult;
      }

      // Листаем ленту (антибан)
      const feedTime = 15 + Math.random() * 30; // 15-45 секунд
      await this.browseFeed(pg, account.platform, feedTime);

      // Переходим на пост и кликаем ссылку
      const timeOnPost = task.minTimeOnPost + Math.random() * (task.maxTimeOnPost - task.minTimeOnPost);
      const timeOnTarget = task.minTimeOnTarget + Math.random() * (task.maxTimeOnTarget - task.minTimeOnTarget);

      const result = await this.visitPostAndClick(
        pg, task.postUrl, task.targetDomain,
        task.linkSelector, timeOnPost, timeOnTarget
      );

      // Сохраняем cookies
      if (result.page) pg = result.page;
      await this._saveCookies(pg, account.id);
      await this.ba._close(pg, br);

      return {
        success: result.success,
        timeSpent: result.timeSpent,
        finalUrl: result.finalUrl,
        error: result.error,
      };
    } catch (e) {
      this.log('error', `❌ Social task: ${e.message}`);
      await this.ba._close(pg, br);
      return { success: false, error: e.message };
    }
  }
}

module.exports = { SocialAutomation };
