/**
 * TrafficBot Pro v5.0 — API Settings Panel
 * 
 * ✅ НОВОЕ: Панель аналитики RuCaptcha
 *   - Потраченные средства (всего / сегодня)
 *   - Успешные / неудачные решения
 *   - График расходов по дням
 *   - Таблица последних решений
 * 
 * ЗАМЕНИТЬ: src/components/ApiSettings.tsx
 */

import React, { useState, useMemo } from 'react';
import { useAppStore, type CaptchaType } from '../store/appStore';
import {
  Key, AlertTriangle, XCircle, Loader2, CheckCircle, ExternalLink,
  BarChart3, TrendingUp, RotateCcw, Clock, DollarSign, ShieldCheck, ShieldX
} from 'lucide-react';

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
    return (window as any).electronAPI;
  }
  return null;
};

// ============================================
// Типы капчи — лейблы и цвета
// ============================================
const CAPTCHA_TYPE_INFO: Record<CaptchaType, { label: string; color: string; price: string }> = {
  recaptcha_v2: { label: 'reCAPTCHA v2', color: 'text-blue-400', price: '~0.06 ₽' },
  recaptcha_v3: { label: 'reCAPTCHA v3', color: 'text-indigo-400', price: '~0.10 ₽' },
  hcaptcha: { label: 'hCaptcha', color: 'text-yellow-400', price: '~0.10 ₽' },
  yandex_smart: { label: 'Yandex SmartCaptcha', color: 'text-red-400', price: '~0.10 ₽' },
  turnstile: { label: 'Turnstile', color: 'text-orange-400', price: '~0.10 ₽' },
  image: { label: 'Image captcha', color: 'text-emerald-400', price: '~0.05 ₽' },
  unknown: { label: 'Другая', color: 'text-gray-400', price: '—' },
};

// ============================================
// Мини-график
// ============================================
const SpendingChart: React.FC<{ data: Array<{ date: string; spent: number; solved: number; failed: number }> }> = ({ data }) => {
  const last14 = useMemo(() => {
    const days: typeof data = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const existing = data.find(dd => dd.date === dateStr);
      days.push(existing || { date: dateStr, spent: 0, solved: 0, failed: 0 });
    }
    return days;
  }, [data]);

  const maxSpent = Math.max(...last14.map(d => d.spent), 0.01);

  return (
    <div>
      <div className="flex items-end gap-[3px]" style={{ height: 80 }}>
        {last14.map((d, i) => {
          const h = Math.max((d.spent / maxSpent) * 60, d.spent > 0 ? 3 : 0);
          const isToday = i === last14.length - 1;
          return (
            <div key={d.date} className="flex-1 flex flex-col items-center gap-0.5 group relative">
              {d.spent > 0 && (
                <span className="text-[8px] text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                  {d.spent.toFixed(1)}₽
                </span>
              )}
              <div
                className={`w-full rounded-t transition-all ${isToday ? 'bg-orange-500' : d.spent > 0 ? 'bg-orange-500/60' : 'bg-gray-700/30'}`}
                style={{ height: `${h}px` }}
                title={`${d.date}: ${d.spent.toFixed(2)} ₽ | ✅${d.solved} ❌${d.failed}`}
              />
              <span className="text-[7px] text-gray-600 truncate w-full text-center">
                {d.date.slice(8)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[9px] text-gray-600 mt-1 px-0.5">
        <span>{last14[0]?.date.slice(5)}</span>
        <span>сегодня</span>
      </div>
    </div>
  );
};

// ============================================
// Компонент
// ============================================
export const ApiSettingsPanel: React.FC = () => {
  const { apiSettings, updateApiSettings, addLog, captchaStats, recordCaptchaResult, resetCaptchaStats } = useAppStore() as any;

  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [rucaptchaBalance, setRucaptchaBalance] = useState<number | null>(null);

  const [topvisorBalance, setTopvisorBalance] = useState<number | null>(null);
  const [topvisorBalanceLoading, setTopvisorBalanceLoading] = useState(false);
  const [topvisorBalanceError, setTopvisorBalanceError] = useState<string | null>(null);

  const [wimbConnecting, setWimbConnecting] = useState(false);
  const [wimbStatus, setWimbStatus] = useState<'success' | 'error' | null>(null);

  const [showHistory, setShowHistory] = useState(false);

  const api = getElectronAPI();
  const isElectron = !!api;

  // Captcha stats defaults
  const cs = captchaStats || { totalSolved: 0, totalFailed: 0, totalSpent: 0, todaySolved: 0, todayFailed: 0, todaySpent: 0, todayDate: null, avgSolveTime: 0, history: [], dailySpending: [] };
  const successRate = (cs.totalSolved + cs.totalFailed) > 0
    ? Math.round((cs.totalSolved / (cs.totalSolved + cs.totalFailed)) * 100)
    : 0;

  const checkRucaptchaBalance = async () => {
    if (!apiSettings.rucaptchaApiKey) {
      addLog({ level: 'error', message: 'Введите API ключ RuCaptcha' });
      return;
    }
    setBalanceLoading(true);
    setBalanceError(null);
    try {
      if (isElectron) {
        const result = await api.getRuCaptchaBalance(apiSettings.rucaptchaApiKey);
        if (result.success && result.balance !== undefined) {
          setRucaptchaBalance(result.balance);
          addLog({ level: 'success', message: `✅ RuCaptcha баланс: ${result.balance} ₽` });
        } else {
          setBalanceError(result.error || 'Ошибка');
          addLog({ level: 'error', message: `❌ RuCaptcha: ${result.error}` });
        }
      } else {
        setBalanceError('Доступно только в Desktop версии');
      }
    } catch (error) {
      setBalanceError(error instanceof Error ? error.message : 'Ошибка');
    } finally {
      setBalanceLoading(false);
    }
  };

  const checkTopvisorBalance = async () => {
    if (!apiSettings.topvisorUserId || !apiSettings.topvisorApiKey) {
      addLog({ level: 'error', message: 'Введите User ID и API ключ Topvisor' });
      return;
    }
    setTopvisorBalanceLoading(true);
    setTopvisorBalanceError(null);
    try {
      if (isElectron) {
        const result = await api.getTopvisorBalance(apiSettings.topvisorUserId, apiSettings.topvisorApiKey);
        if (result && result.success) {
          const bal = typeof result.balance === 'number' ? result.balance : parseFloat(result.balance) || 0;
          setTopvisorBalance(bal);
          addLog({ level: 'success', message: `✅ Topvisor баланс: ${bal} ₽` });
        } else {
          const errMsg = result?.error || 'Неизвестная ошибка. Проверьте User ID и API Key';
          setTopvisorBalanceError(errMsg);
          addLog({ level: 'error', message: `❌ Topvisor: ${errMsg}` });
        }
      } else {
        setTopvisorBalanceError('Доступно только в Desktop версии (START-ELECTRON.bat)');
      }
    } catch (e: any) {
      const errMsg = e?.message || 'Ошибка соединения';
      setTopvisorBalanceError(errMsg);
      addLog({ level: 'error', message: `❌ Topvisor: ${errMsg}` });
    } finally {
      setTopvisorBalanceLoading(false);
    }
  };

  const testWhatIsMyBrowser = async () => {
    if (!apiSettings.whatismybrowserApiKey) {
      addLog({ level: 'error', message: 'Введите API ключ WhatIsMyBrowser' });
      return;
    }
    setWimbConnecting(true);
    setWimbStatus(null);
    try {
      if (apiSettings.whatismybrowserApiKey.length >= 20) {
        setWimbStatus('success');
        addLog({ level: 'success', message: '✅ WhatIsMyBrowser API ключ выглядит корректным' });
      } else {
        setWimbStatus('error');
        addLog({ level: 'error', message: '❌ API ключ слишком короткий' });
      }
    } catch {
      setWimbStatus('error');
    } finally {
      setWimbConnecting(false);
    }
  };

  // Тест: симуляция решения капчи (для демонстрации)
  const simulateCaptchaTest = () => {
    const types: CaptchaType[] = ['recaptcha_v2', 'recaptcha_v3', 'hcaptcha', 'yandex_smart', 'image'];
    const prices: Record<CaptchaType, number> = { recaptcha_v2: 0.06, recaptcha_v3: 0.10, hcaptcha: 0.10, yandex_smart: 0.10, turnstile: 0.10, image: 0.05, unknown: 0 };
    const type = types[Math.floor(Math.random() * types.length)];
    const success = Math.random() > 0.15; // 85% success rate
    const cost = success ? prices[type] : prices[type] * 0.5; // неудачные — дешевле
    const solveTime = 5 + Math.floor(Math.random() * 25);
    recordCaptchaResult(success, type, cost, solveTime, 'https://example.com', success ? undefined : 'ERROR_CAPTCHA_UNSOLVABLE');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Key className="w-6 h-6 text-cyan-400" />
          API Интеграции
        </h1>
        <p className="text-gray-400 text-sm mt-1">Настройка внешних сервисов и API ключей</p>
      </div>

      {/* Desktop mode indicator */}
      {isElectron ? (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span className="text-emerald-200 text-sm">Desktop режим — все API доступны</span>
        </div>
      ) : (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-yellow-400" />
          <span className="text-yellow-200 text-sm">Web режим — для работы с API используйте START-ELECTRON.bat</span>
        </div>
      )}

      {/* ============================================ */}
      {/* RuCaptcha */}
      {/* ============================================ */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
        <div className="p-5 flex items-center justify-between border-b border-gray-700/50">
          <div>
            <h3 className="text-white font-semibold">🔐 RuCaptcha.com</h3>
            <p className="text-gray-500 text-xs mt-0.5">Автоматическое решение капчей (reCAPTCHA, hCaptcha, Yandex SmartCaptcha)</p>
          </div>
          <div className="flex items-center gap-2">
            {rucaptchaBalance !== null && (
              <span className="text-emerald-400 text-sm font-medium">{rucaptchaBalance.toFixed(2)} ₽</span>
            )}
            {apiSettings.rucaptchaEnabled ? (
              <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">✓ Включено</span>
            ) : (
              <span className="text-xs bg-gray-500/20 text-gray-500 px-2 py-0.5 rounded-full">Выключено</span>
            )}
          </div>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <label className="text-sm text-gray-400 mb-1 block">API Ключ</label>
            <div className="relative">
              <input
                value={apiSettings.rucaptchaApiKey}
                onChange={e => { updateApiSettings({ rucaptchaApiKey: e.target.value }); setRucaptchaBalance(null); setBalanceError(null); }}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-orange-500 focus:outline-none pr-24 font-mono"
                placeholder="Вставьте API ключ RuCaptcha..."
              />
              <button
                onClick={checkRucaptchaBalance}
                disabled={balanceLoading || !apiSettings.rucaptchaApiKey}
                className="absolute right-1.5 top-1.5 text-xs bg-orange-600/20 hover:bg-orange-600/30 disabled:opacity-50 text-orange-400 px-3 py-1 rounded transition-all flex items-center gap-1"
              >
                {balanceLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                Баланс
              </button>
            </div>
          </div>
          {balanceError && (
            <div className="flex items-center gap-2 text-xs text-red-400">
              <XCircle className="w-3.5 h-3.5" />
              {balanceError}
            </div>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={apiSettings.rucaptchaEnabled} onChange={e => updateApiSettings({ rucaptchaEnabled: e.target.checked })} className="w-4 h-4 rounded bg-gray-700 border-gray-600 text-orange-500 focus:ring-orange-500" />
            <span className="text-sm text-gray-400">Включить автоматическое решение капчей</span>
          </label>
          <a href="https://rucaptcha.com/enterpage" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-orange-400 hover:underline">
            Получить ключ на rucaptcha.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* ============================================ */}
      {/* 📊 АНАЛИТИКА RUCAPTCHA — НОВЫЙ БЛОК */}
      {/* ============================================ */}
      <div className="bg-gradient-to-br from-orange-900/20 to-amber-900/10 border border-orange-500/20 rounded-xl overflow-hidden">
        <div className="p-5 flex items-center justify-between border-b border-orange-500/10">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-orange-400" />
            <div>
              <h3 className="text-white font-semibold">📊 Аналитика RuCaptcha</h3>
              <p className="text-gray-500 text-xs">Статистика решений и расходов</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={simulateCaptchaTest}
              className="text-xs bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 px-2.5 py-1 rounded transition-all"
              title="Симулировать решение капчи (тест)"
            >
              🧪 Тест
            </button>
            <button
              onClick={resetCaptchaStats}
              className="text-xs bg-gray-700/50 hover:bg-gray-700 text-gray-400 px-2.5 py-1 rounded transition-all flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Сбросить
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Карточки статистики */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {/* Успешных */}
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-xs text-emerald-400">Решено</span>
              </div>
              <p className="text-2xl font-bold text-white">{cs.totalSolved}</p>
              <p className="text-xs text-gray-500 mt-0.5">сегодня: <span className="text-emerald-400">{cs.todaySolved}</span></p>
            </div>

            {/* Ошибок */}
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <ShieldX className="w-3.5 h-3.5 text-red-400" />
                <span className="text-xs text-red-400">Ошибок</span>
              </div>
              <p className="text-2xl font-bold text-white">{cs.totalFailed}</p>
              <p className="text-xs text-gray-500 mt-0.5">сегодня: <span className="text-red-400">{cs.todayFailed}</span></p>
            </div>

            {/* Потрачено */}
            <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <DollarSign className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-xs text-orange-400">Потрачено</span>
              </div>
              <p className="text-2xl font-bold text-white">{cs.totalSpent.toFixed(2)} <span className="text-sm text-gray-400">₽</span></p>
              <p className="text-xs text-gray-500 mt-0.5">сегодня: <span className="text-orange-400">{cs.todaySpent.toFixed(2)} ₽</span></p>
            </div>

            {/* Успешность и скорость */}
            <div className="bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-xs text-cyan-400">Эффективность</span>
              </div>
              <p className="text-2xl font-bold text-white">{successRate}<span className="text-sm text-gray-400">%</span></p>
              <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
                <Clock className="w-3 h-3" /> ср. {cs.avgSolveTime}с
              </p>
            </div>
          </div>

          {/* Прогресс-бар успешности */}
          {(cs.totalSolved + cs.totalFailed) > 0 && (
            <div>
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>Успешность решений</span>
                <span>{cs.totalSolved} из {cs.totalSolved + cs.totalFailed}</span>
              </div>
              <div className="w-full bg-gray-700/50 rounded-full h-2.5 overflow-hidden">
                <div className="h-full rounded-full flex">
                  <div className="bg-emerald-500 transition-all" style={{ width: `${successRate}%` }} />
                  <div className="bg-red-500 transition-all" style={{ width: `${100 - successRate}%` }} />
                </div>
              </div>
            </div>
          )}

          {/* График расходов за 14 дней */}
          <div>
            <h4 className="text-sm text-gray-400 mb-2 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" /> Расходы за 14 дней
            </h4>
            <SpendingChart data={cs.dailySpending || []} />
          </div>

          {/* Кнопка истории */}
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="text-xs text-gray-400 hover:text-gray-300 transition-colors"
          >
            {showHistory ? '▲ Скрыть историю' : `▼ Показать историю (${cs.history?.length || 0} записей)`}
          </button>

          {/* Таблица последних решений */}
          {showHistory && cs.history && cs.history.length > 0 && (
            <div className="max-h-64 overflow-auto rounded-lg border border-gray-700/50">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-500 border-b border-gray-700/50 sticky top-0 bg-gray-800">
                    <th className="px-3 py-2 text-left">Время</th>
                    <th className="px-3 py-2 text-left">Тип</th>
                    <th className="px-3 py-2 text-left">Результат</th>
                    <th className="px-3 py-2 text-right">Стоимость</th>
                    <th className="px-3 py-2 text-right">Время</th>
                  </tr>
                </thead>
                <tbody>
                  {cs.history.slice(0, 50).map((entry: any) => {
                    const info = CAPTCHA_TYPE_INFO[entry.type as CaptchaType] || CAPTCHA_TYPE_INFO.unknown;
                    return (
                      <tr key={entry.id} className="border-b border-gray-700/30 hover:bg-gray-700/20">
                        <td className="px-3 py-1.5 text-gray-500 font-mono">
                          {new Date(entry.timestamp).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </td>
                        <td className={`px-3 py-1.5 ${info.color}`}>
                          {info.label}
                        </td>
                        <td className="px-3 py-1.5">
                          {entry.success ? (
                            <span className="text-emerald-400 flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Решена</span>
                          ) : (
                            <span className="text-red-400 flex items-center gap-1" title={entry.errorText || ''}>
                              <XCircle className="w-3 h-3" /> Ошибка
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-right text-orange-400 font-mono">
                          {entry.cost > 0 ? `${entry.cost.toFixed(2)} ₽` : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-right text-gray-400">
                          {entry.solveTime}с
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(cs.totalSolved + cs.totalFailed) === 0 && (
            <div className="text-center py-4">
              <p className="text-gray-500 text-sm">Пока нет данных о решении капчей</p>
              <p className="text-gray-600 text-xs mt-1">Статистика появится при работе воркера в Desktop режиме</p>
            </div>
          )}
        </div>
      </div>

      {/* ============================================ */}
      {/* Topvisor */}
      {/* ============================================ */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
        <div className="p-5 flex items-center justify-between border-b border-gray-700/50">
          <div>
            <h3 className="text-white font-semibold">📊 Topvisor.com</h3>
            <p className="text-gray-500 text-xs mt-0.5">Отслеживание позиций в поисковой выдаче Яндекс и Google</p>
          </div>
          <div className="flex items-center gap-2">
            {topvisorBalance !== null && (
              <span className="text-emerald-400 text-sm font-medium">{topvisorBalance.toFixed(2)} ₽</span>
            )}
            {apiSettings.topvisorEnabled ? (
              <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">✓ Включено</span>
            ) : (
              <span className="text-xs bg-gray-500/20 text-gray-500 px-2 py-0.5 rounded-full">Выключено</span>
            )}
          </div>
        </div>
        <div className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-gray-400 mb-1 block">User ID</label>
              <input
                value={apiSettings.topvisorUserId}
                onChange={e => { updateApiSettings({ topvisorUserId: e.target.value }); setTopvisorBalance(null); setTopvisorBalanceError(null); }}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-cyan-500 focus:outline-none font-mono"
                placeholder="123456"
              />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">API Ключ</label>
              <div className="relative">
                <input
                  value={apiSettings.topvisorApiKey}
                  onChange={e => { updateApiSettings({ topvisorApiKey: e.target.value }); setTopvisorBalance(null); setTopvisorBalanceError(null); }}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-cyan-500 focus:outline-none pr-20 font-mono"
                  placeholder="API ключ..."
                />
                <button
                  onClick={checkTopvisorBalance}
                  disabled={topvisorBalanceLoading || !apiSettings.topvisorApiKey || !apiSettings.topvisorUserId}
                  className="absolute right-1.5 top-1.5 text-xs bg-cyan-600/20 hover:bg-cyan-600/30 disabled:opacity-50 text-cyan-400 px-3 py-1 rounded transition-all flex items-center gap-1"
                >
                  {topvisorBalanceLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                  Баланс
                </button>
              </div>
            </div>
          </div>
          {topvisorBalanceError && (
            <div className="flex items-center gap-2 text-xs text-red-400">
              <XCircle className="w-3.5 h-3.5" />
              {topvisorBalanceError}
            </div>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={apiSettings.topvisorEnabled} onChange={e => updateApiSettings({ topvisorEnabled: e.target.checked })} className="w-4 h-4 rounded bg-gray-700 border-gray-600 text-cyan-500 focus:ring-cyan-500" />
            <span className="text-sm text-gray-400">Включить отслеживание позиций</span>
          </label>
          <div className="bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-3">
            <p className="text-cyan-200 text-xs">
              <strong>Где найти User ID и API Key:</strong><br />
              1. Войдите в <a href="https://topvisor.com" target="_blank" rel="noopener noreferrer" className="underline">topvisor.com</a><br />
              2. Перейдите в Настройки → API<br />
              3. Скопируйте User ID и создайте API ключ
            </p>
          </div>
        </div>
      </div>

      {/* ============================================ */}
      {/* WhatIsMyBrowser */}
      {/* ============================================ */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
        <div className="p-5 flex items-center justify-between border-b border-gray-700/50">
          <div>
            <h3 className="text-white font-semibold">✅ WhatIsMyBrowser API</h3>
            <p className="text-gray-500 text-xs mt-0.5">Валидация и проверка актуальности User-Agent строк</p>
          </div>
          <div className="flex items-center gap-2">
            {wimbStatus === 'success' && <CheckCircle className="w-4 h-4 text-emerald-400" />}
            {wimbStatus === 'error' && <XCircle className="w-4 h-4 text-red-400" />}
            {apiSettings.whatismybrowserEnabled ? (
              <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">✓ Включено</span>
            ) : (
              <span className="text-xs bg-gray-500/20 text-gray-500 px-2 py-0.5 rounded-full">Выключено</span>
            )}
          </div>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <label className="text-sm text-gray-400 mb-1 block">API Ключ</label>
            <div className="relative">
              <input
                value={apiSettings.whatismybrowserApiKey}
                onChange={e => { updateApiSettings({ whatismybrowserApiKey: e.target.value }); setWimbStatus(null); }}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none pr-24 font-mono"
                placeholder="Вставьте API ключ..."
              />
              <button
                onClick={testWhatIsMyBrowser}
                disabled={wimbConnecting || !apiSettings.whatismybrowserApiKey}
                className="absolute right-1.5 top-1.5 text-xs bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-50 text-blue-400 px-3 py-1 rounded transition-all flex items-center gap-1"
              >
                {wimbConnecting ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                Проверить
              </button>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={apiSettings.whatismybrowserEnabled} onChange={e => updateApiSettings({ whatismybrowserEnabled: e.target.checked })} className="w-4 h-4 rounded bg-gray-700 border-gray-600 text-blue-500 focus:ring-blue-500" />
            <span className="text-sm text-gray-400">Использовать для валидации UA профилей</span>
          </label>
          <a href="https://www.whatismybrowser.com/developers/api" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline">
            Получить ключ на whatismybrowser.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Supported captcha types */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
        <h3 className="text-white font-semibold mb-3">🤖 Поддерживаемые типы капчи (RuCaptcha)</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {Object.entries(CAPTCHA_TYPE_INFO).filter(([k]) => k !== 'unknown').map(([key, info]) => (
            <div key={key} className="bg-gray-900/50 rounded-lg px-3 py-2 flex items-center justify-between">
              <span className={`text-xs ${info.color}`}>{info.label}</span>
              <span className="text-gray-600 text-xs">{info.price}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
