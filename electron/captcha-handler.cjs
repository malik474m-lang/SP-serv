/**
 * captcha-handler.cjs v3.0
 * Автодетект reCAPTCHA / hCaptcha / Turnstile на ОБЫЧНЫХ сайтах.
 * НЕ трогает Google sorry и Яндекс showcaptcha — они обрабатываются в browser-automation.
 */
const INTERVAL = 6000;
const COOLDOWN = 120000;

async function setupCaptchaHandler(page, opts = {}) {
  const { solver, proxy, onLog = () => {}, autoSolve = true } = opts;
  if (!solver) return;
  const done = new Map();

  const scan = async () => {
    if (page.isClosed()) return;
    const url = page.url();
    // Пропускаем — обрабатывается в browser-automation
    if (url.includes('showcaptcha') || url.includes('checkcaptcha') || url.includes('google.com/sorry')) return;
    // Яндекс капча на главной (без redirect) — тоже пропускаем
    const yaCaptcha = await page.evaluate(() => !!(
      document.querySelector('#captcha-container, [data-testid="captcha-container"], .CheckboxCaptcha, .SmartCaptcha') ||
      (document.querySelector('[data-testid="unique-key"]') && !document.querySelector('input[name="text"]'))
    )).catch(() => false);
    if (yaCaptcha) return;

    const info = await page.evaluate(() => {
      const rc = document.querySelector('.g-recaptcha[data-sitekey]');
      if (rc) return { t: 'recaptcha', k: rc.getAttribute('data-sitekey') };
      const fr = document.querySelector('iframe[src*="recaptcha/api2"]');
      if (fr) { const m = (fr.src || '').match(/[?&]k=([^&]+)/); if (m) return { t: 'recaptcha', k: m[1] }; }
      const hc = document.querySelector('.h-captcha[data-sitekey]');
      if (hc) return { t: 'hcaptcha', k: hc.getAttribute('data-sitekey') };
      const ts = document.querySelector('.cf-turnstile[data-sitekey]');
      if (ts) return { t: 'turnstile', k: ts.getAttribute('data-sitekey') };
      return null;
    }).catch(() => null);

    if (!info || !autoSolve) return;
    const ck = info.t + ':' + info.k;
    if (done.has(ck) && Date.now() - done.get(ck) < COOLDOWN) return;
    done.set(ck, Date.now());

    onLog('info', `🤖 [handler] ${info.t} на ${url.substring(0, 50)}`);
    let res;
    if (info.t === 'recaptcha') res = await solver.recaptchaV2(info.k, url, proxy);
    else if (info.t === 'hcaptcha') res = await solver.hcaptcha(info.k, url, proxy);
    else if (info.t === 'turnstile') res = await solver.turnstile(info.k, url, proxy);

    if (res?.ok) {
      await page.evaluate((tok, type) => {
        if (type === 'recaptcha') document.querySelectorAll('#g-recaptcha-response,textarea[name="g-recaptcha-response"]').forEach(e => { e.value = tok; });
        if (type === 'hcaptcha') document.querySelectorAll('textarea[name="h-captcha-response"]').forEach(e => { e.value = tok; });
        if (type === 'turnstile') { const i = document.querySelector('input[name="cf-turnstile-response"]'); if (i) i.value = tok; }
        const f = document.querySelector('form'); if (f) try { f.submit(); } catch {}
      }, res.token, info.t);
      onLog('success', `✅ [handler] ${info.t} решена`);
    } else {
      done.delete(ck);
    }
  };

  page.on('domcontentloaded', () => setTimeout(scan, 2000));
  const iv = setInterval(() => { if (page.isClosed()) clearInterval(iv); else scan(); }, INTERVAL);
  page.once('close', () => clearInterval(iv));
}

module.exports = { setupCaptchaHandler };
