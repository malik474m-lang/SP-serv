/**
 * captcha-solver.cjs v3.0
 * Обёртка для RuCaptcha (2captcha) API
 */
const RUCAPTCHA = 'https://api.rucaptcha.com';
const POLL = 5000;
const MAX = 180000;

let _f = null;
async function gf() {
  if (_f) return _f;
  if (typeof globalThis.fetch === 'function') { _f = globalThis.fetch; return _f; }
  try { const m = await import('node-fetch'); _f = m.default || m; } catch { _f = require('node-fetch'); }
  return _f;
}

class CaptchaSolver {
  constructor(key, o = {}) {
    this.key = key;
    this.log = o.onLog || (() => {});
    this.sdk = null;
    try {
      const T = require('@2captcha/captcha-solver');
      this.sdk = new T.Solver(key, POLL);
      this.log('info', '✅ SDK @2captcha/captcha-solver загружен');
    } catch {
      this.log('info', '⚠️ SDK не установлен, HTTP fallback');
    }
  }

  async getBalance() {
    if (this.sdk) {
      try { return { success: true, balance: parseFloat(await this.sdk.balance()) }; }
      catch (e) { return { success: false, error: String(e) }; }
    }
    return this._post('/getBalance', { clientKey: this.key }).then(d => {
      if (d.errorId > 0) return { success: false, error: d.errorCode };
      return { success: true, balance: d.balance };
    }).catch(e => ({ success: false, error: e.message }));
  }

  async recaptchaV2(siteKey, pageUrl, proxy) {
    this.log('info', `📤 reCAPTCHA v2 → RuCaptcha`);
    if (this.sdk) {
      try {
        const p = { pageurl: pageUrl, googlekey: siteKey };
        if (proxy?.address) { p.proxy = this._px(proxy); p.proxytype = (proxy.type || 'http').toUpperCase(); }
        const r = await this.sdk.recaptcha(p);
        this.log('success', `✅ reCAPTCHA v2 решена (${r.id})`);
        return { ok: true, token: r.data };
      } catch (e) { this.log('error', `❌ reCAPTCHA: ${e}`); return { ok: false, error: String(e) }; }
    }
    return this._solve('RecaptchaV2TaskProxyless', { websiteURL: pageUrl, websiteKey: siteKey });
  }

  async yandexSmart(siteKey, pageUrl, proxy) {
    this.log('info', `📤 Yandex SmartCaptcha → RuCaptcha`);
    if (this.sdk) {
      try {
        const p = { pageurl: pageUrl, sitekey: siteKey };
        const r = await this.sdk.yandexSmart(p);
        this.log('success', `✅ SmartCaptcha решена (${r.id})`);
        return { ok: true, token: r.data };
      } catch (e) { this.log('error', `❌ SmartCaptcha: ${e}`); return { ok: false, error: String(e) }; }
    }
    return this._solve('YandexSmartCaptchaTaskProxyless', { websiteURL: pageUrl, websiteKey: siteKey });
  }

  async hcaptcha(siteKey, pageUrl, proxy) {
    if (this.sdk) {
      try {
        const p = { pageurl: pageUrl, sitekey: siteKey };
        if (proxy?.address) { p.proxy = this._px(proxy); p.proxytype = (proxy.type || 'http').toUpperCase(); }
        const r = await this.sdk.hcaptcha(p);
        return { ok: true, token: r.data };
      } catch (e) { return { ok: false, error: String(e) }; }
    }
    return this._solve('HCaptchaTaskProxyless', { websiteURL: pageUrl, websiteKey: siteKey });
  }

  async turnstile(siteKey, pageUrl, proxy) {
    if (this.sdk) {
      try {
        const p = { pageurl: pageUrl, sitekey: siteKey };
        const r = await this.sdk.cloudflareTurnstile(p);
        return { ok: true, token: r.data };
      } catch (e) { return { ok: false, error: String(e) }; }
    }
    return this._solve('TurnstileTaskProxyless', { websiteURL: pageUrl, websiteKey: siteKey });
  }

  async _solve(type, params) {
    try {
      const cr = await this._post('/createTask', { clientKey: this.key, task: { type, ...params } });
      if (cr.errorId > 0) return { ok: false, error: cr.errorCode };
      const id = cr.taskId;
      const start = Date.now();
      while (Date.now() - start < MAX) {
        await new Promise(r => setTimeout(r, POLL));
        const gr = await this._post('/getTaskResult', { clientKey: this.key, taskId: id });
        if (gr.errorId > 0) return { ok: false, error: gr.errorCode };
        if (gr.status === 'ready') {
          const t = gr.solution?.gRecaptchaResponse || gr.solution?.token || gr.solution?.text;
          return { ok: true, token: t };
        }
      }
      return { ok: false, error: 'timeout' };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  async _post(path, body) {
    const f = await gf();
    const r = await f(RUCAPTCHA + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json();
  }

  _px(p) { return p ? `${p.login ? p.login+':'+p.password+'@' : ''}${p.address}:${p.port}` : ''; }
}

module.exports = { CaptchaSolver };
