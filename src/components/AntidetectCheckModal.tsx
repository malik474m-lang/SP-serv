import React, { useState } from 'react';
import { useAppStore, UserAgentProfile, Proxy } from '../store/appStore';
import { Shield, X, Loader2, CheckCircle, XCircle, AlertTriangle, Camera, BarChart3, Eye, RefreshCw } from 'lucide-react';

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI;
  return null;
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
  profile: UserAgentProfile | null;
}

interface AntidetectResult {
  sannysoft?: string;
  sannysoftScore?: { pass: number; fail: number; total: number };
}

interface ValidationResult {
  status: string;
  reason: string;
  details?: {
    browser: string; browserVersion: string; browserFull: string;
    os: string; osVersion: string; osFull: string;
    engine: string; engineVersion: string; hardwareType: string; isAbusive: boolean;
  };
}

export const AntidetectCheckModal: React.FC<Props> = ({ isOpen, onClose, profile }) => {
  const { proxies, apiSettings, updateProfile, addLog } = useAppStore();

  const [checking, setChecking] = useState(false);
  const [validating, setValidating] = useState(false);
  const [antidetectResult, setAntidetectResult] = useState<AntidetectResult | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [antidetectError, setAntidetectError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [screenshotZoom, setScreenshotZoom] = useState(false);

  if (!isOpen || !profile) return null;

  const api = getElectronAPI();
  const isElectron = !!api;
  const proxy = profile.proxyId ? proxies.find(p => p.id === profile.proxyId && p.status === 'active') : null;

  // ============================================================
  // Антидетект проверка — sannysoft
  // ============================================================
  const runAntidetectCheck = async () => {
    if (!isElectron) { addLog({ level: 'warn', message: '⚠️ Доступно только в Desktop' }); return; }
    setChecking(true);
    setAntidetectResult(null);
    setAntidetectError(null);

    try {
      addLog({ level: 'info', message: `🛡️ Антидетект проверка: ${profile.userAgent.substring(0, 50)}...` });

      const result = await api.checkAntidetect({
        profile: {
          id: profile.id,
          userAgent: profile.userAgent,
          resolution: profile.resolution,
          language: profile.language,
        },
        proxy: proxy ? {
          address: proxy.address, port: proxy.port,
          login: proxy.login, password: proxy.password, type: proxy.type,
        } : null,
      });

      if (result.success && result.results) {
        setAntidetectResult(result.results);
        const score = result.results.sannysoftScore;
        if (score) {
          const pct = score.total > 0 ? Math.round((score.pass / score.total) * 100) : 0;
          addLog({ level: pct >= 80 ? 'success' : 'warn', message: `🛡️ Антидетект: ${score.pass}/${score.total} тестов пройдено (${pct}%)` });
        }
      } else {
        setAntidetectError(result.error || 'Неизвестная ошибка');
        addLog({ level: 'error', message: `❌ Антидетект: ${result.error}` });
      }
    } catch (e: any) {
      setAntidetectError(e.message);
      addLog({ level: 'error', message: `❌ ${e.message}` });
    } finally {
      setChecking(false);
    }
  };

  // ============================================================
  // WhatIsMyBrowser — валидация UA
  // ============================================================
  const runValidation = async () => {
    if (!isElectron) { addLog({ level: 'warn', message: '⚠️ Доступно только в Desktop' }); return; }
    if (!apiSettings.whatismybrowserApiKey) { addLog({ level: 'error', message: '❌ Нужен API ключ WhatIsMyBrowser (раздел API)' }); return; }

    setValidating(true);
    setValidationResult(null);
    setValidationError(null);

    try {
      addLog({ level: 'info', message: `✅ Валидация UA: ${profile.userAgent.substring(0, 50)}...` });

      const result = await api.validateUserAgent(apiSettings.whatismybrowserApiKey, profile.userAgent);

      if (result.success) {
        setValidationResult({ status: result.status, reason: result.reason, details: result.details });
        updateProfile(profile.id, {
          validation: { status: result.status as any, reason: result.reason, details: result.details || null, checkedAt: Date.now() },
        });
        const emoji = result.status === 'valid' ? '✅' : result.status === 'abusive' ? '❌' : '⚠️';
        addLog({ level: result.status === 'valid' ? 'success' : 'warn', message: `${emoji} UA: ${result.status} — ${result.reason}` });
      } else {
        // Если error содержит "parsed successfully" — это на самом деле успех, API просто не вернул parse
        const errMsg = result.error || '';
        if (errMsg.toLowerCase().includes('parsed successfully') || errMsg.toLowerCase().includes('parsed')) {
          setValidationResult({ status: 'valid', reason: errMsg, details: undefined });
          updateProfile(profile.id, {
            validation: { status: 'valid', reason: errMsg, details: null, checkedAt: Date.now() },
          });
          addLog({ level: 'success', message: `✅ UA: valid — ${errMsg}` });
        } else {
          setValidationError(errMsg || 'Ошибка API');
          addLog({ level: 'error', message: `❌ WhatIsMyBrowser: ${errMsg}` });
        }
      }
    } catch (e: any) {
      setValidationError(e.message);
    } finally {
      setValidating(false);
    }
  };

  const score = antidetectResult?.sannysoftScore;
  const scorePct = score && score.total > 0 ? Math.round((score.pass / score.total) * 100) : null;
  const scoreColor = scorePct !== null ? (scorePct >= 80 ? 'emerald' : scorePct >= 50 ? 'amber' : 'rose') : 'gray';

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 overflow-y-auto py-4" onClick={onClose}>
      <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-2xl mx-4" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-700/50">
          <div>
            <h3 className="text-white font-semibold flex items-center gap-2"><Shield className="w-5 h-5 text-emerald-400" /> Проверка профиля</h3>
            <p className="text-xs text-gray-500 mt-1 font-mono truncate max-w-md">{profile.userAgent.substring(0, 70)}...</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-5">
          {/* Профиль инфо */}
          <div className="grid grid-cols-4 gap-3 text-xs">
            <div className="bg-gray-900/40 rounded-lg p-2.5 text-center"><p className="text-gray-500">Платформа</p><p className="text-white font-medium mt-0.5">{profile.platform}</p></div>
            <div className="bg-gray-900/40 rounded-lg p-2.5 text-center"><p className="text-gray-500">Разрешение</p><p className="text-white font-medium mt-0.5">{profile.resolution}</p></div>
            <div className="bg-gray-900/40 rounded-lg p-2.5 text-center"><p className="text-gray-500">Язык</p><p className="text-white font-medium mt-0.5">{profile.language}</p></div>
            <div className="bg-gray-900/40 rounded-lg p-2.5 text-center"><p className="text-gray-500">Прокси</p><p className="text-white font-medium mt-0.5">{proxy ? `${proxy.address}:${proxy.port}` : 'Нет'}</p></div>
          </div>

          {!isElectron && (
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4 flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0" />
              <div>
                <p className="text-yellow-200 text-sm font-medium">Только в Desktop режиме</p>
                <p className="text-yellow-200/70 text-xs">Запустите через START-ELECTRON.bat для проверки</p>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* Кнопки проверок */}
          {/* ============================================================ */}
          <div className="flex gap-3">
            <button onClick={runAntidetectCheck} disabled={checking || !isElectron}
              className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-700 disabled:text-gray-500 text-white py-2.5 rounded-lg text-sm font-medium transition-all">
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              {checking ? 'Проверяю...' : '🛡️ Антидетект (sannysoft)'}
            </button>
            <button onClick={runValidation} disabled={validating || !isElectron || !apiSettings.whatismybrowserApiKey}
              className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white py-2.5 rounded-lg text-sm font-medium transition-all">
              {validating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
              {validating ? 'Проверяю...' : '✅ Валидация UA'}
            </button>
          </div>

          {/* ============================================================ */}
          {/* Результат антидетекта */}
          {/* ============================================================ */}
          {antidetectError && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-center gap-3">
              <XCircle className="w-5 h-5 text-red-400 shrink-0" />
              <div><p className="text-red-300 text-sm font-medium">Ошибка проверки</p><p className="text-red-300/70 text-xs mt-1">{antidetectError}</p></div>
            </div>
          )}

          {antidetectResult && (
            <div className="space-y-4">
              {/* Оценка */}
              {score && (
                <div className={`bg-${scoreColor}-500/10 border border-${scoreColor}-500/20 rounded-xl p-5`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`text-4xl font-bold text-${scoreColor}-400`}>{scorePct}%</div>
                      <div>
                        <p className={`text-${scoreColor}-300 font-semibold`}>
                          {scorePct! >= 80 ? '🛡️ Отличная маскировка' : scorePct! >= 50 ? '⚠️ Средний уровень' : '❌ Плохая маскировка'}
                        </p>
                        <p className="text-gray-400 text-xs mt-0.5">bot.sannysoft.com</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-emerald-400 flex items-center gap-1"><CheckCircle className="w-4 h-4" /> {score.pass}</span>
                        <span className="text-red-400 flex items-center gap-1"><XCircle className="w-4 h-4" /> {score.fail}</span>
                        <span className="text-gray-400">/ {score.total}</span>
                      </div>
                    </div>
                  </div>

                  {/* Прогресс бар */}
                  <div className="mt-3 h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div className={`h-full bg-gradient-to-r from-${scoreColor}-500 to-${scoreColor}-400 rounded-full transition-all duration-500`}
                      style={{ width: `${scorePct}%` }} />
                  </div>
                </div>
              )}

              {/* Скриншот */}
              {antidetectResult.sannysoft && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-gray-500 flex items-center gap-1"><Camera className="w-3 h-3" /> Скриншот bot.sannysoft.com</p>
                    <button onClick={() => setScreenshotZoom(!screenshotZoom)} className="text-xs text-gray-400 hover:text-white">
                      {screenshotZoom ? 'Уменьшить' : 'Увеличить'}
                    </button>
                  </div>
                  <div className={`border border-gray-700/50 rounded-lg overflow-hidden ${screenshotZoom ? '' : 'max-h-64'}`}>
                    <img src={`data:image/png;base64,${antidetectResult.sannysoft}`}
                      alt="Sannysoft result" className="w-full object-contain" />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================ */}
          {/* Результат валидации UA */}
          {/* ============================================================ */}
          {validationError && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-center gap-3">
              <XCircle className="w-5 h-5 text-red-400 shrink-0" />
              <div><p className="text-red-300 text-sm font-medium">Ошибка валидации</p><p className="text-red-300/70 text-xs mt-1">{validationError}</p></div>
            </div>
          )}

          {validationResult && (
            <div className={`border rounded-xl p-5 ${
              validationResult.status === 'valid' ? 'bg-emerald-500/10 border-emerald-500/20' :
              validationResult.status === 'abusive' ? 'bg-red-500/10 border-red-500/20' :
              'bg-yellow-500/10 border-yellow-500/20'
            }`}>
              <div className="flex items-center gap-3 mb-3">
                {validationResult.status === 'valid' ? <CheckCircle className="w-6 h-6 text-emerald-400" /> :
                 validationResult.status === 'abusive' ? <XCircle className="w-6 h-6 text-red-400" /> :
                 <AlertTriangle className="w-6 h-6 text-yellow-400" />}
                <div>
                  <p className={`font-semibold ${
                    validationResult.status === 'valid' ? 'text-emerald-300' :
                    validationResult.status === 'abusive' ? 'text-red-300' : 'text-yellow-300'
                  }`}>
                    {validationResult.status === 'valid' ? '✅ UA валиден' :
                     validationResult.status === 'abusive' ? '❌ Подозрительный UA' :
                     validationResult.status === 'outdated' ? '⚠️ Устаревший UA' : '❓ Неизвестный статус'}
                  </p>
                  <p className="text-gray-400 text-xs mt-0.5">{validationResult.reason}</p>
                </div>
              </div>

              {validationResult.details && (
                <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                  <div className="bg-gray-900/30 rounded px-3 py-2 flex justify-between"><span className="text-gray-500">Браузер</span><span className="text-white">{validationResult.details.browser} {validationResult.details.browserVersion}</span></div>
                  <div className="bg-gray-900/30 rounded px-3 py-2 flex justify-between"><span className="text-gray-500">ОС</span><span className="text-white">{validationResult.details.os} {validationResult.details.osVersion}</span></div>
                  <div className="bg-gray-900/30 rounded px-3 py-2 flex justify-between"><span className="text-gray-500">Движок</span><span className="text-white">{validationResult.details.engine} {validationResult.details.engineVersion}</span></div>
                  <div className="bg-gray-900/30 rounded px-3 py-2 flex justify-between"><span className="text-gray-500">Тип</span><span className="text-white">{validationResult.details.hardwareType || 'Computer'}</span></div>
                  {validationResult.details.isAbusive && (
                    <div className="col-span-2 bg-red-500/10 rounded px-3 py-2 text-red-400">⚠️ Помечен как абузивный</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Предыдущая валидация из профиля */}
          {!validationResult && profile.validation && (
            <div className="bg-gray-900/30 border border-gray-700/30 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-2">Последняя валидация — {new Date(profile.validation.checkedAt).toLocaleString('ru-RU')}</p>
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium ${
                  profile.validation.status === 'valid' ? 'text-emerald-400' :
                  profile.validation.status === 'abusive' ? 'text-red-400' : 'text-yellow-400'
                }`}>
                  {profile.validation.status === 'valid' ? '✅' : profile.validation.status === 'abusive' ? '❌' : '⚠️'} {profile.validation.status}
                </span>
                <span className="text-xs text-gray-400">{profile.validation.reason}</span>
              </div>
              {profile.validation.details && (
                <p className="text-xs text-gray-500 mt-1">{profile.validation.details.browser} {profile.validation.details.browserVersion} / {profile.validation.details.os}</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end p-4 border-t border-gray-700/50">
          <button onClick={onClose} className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm">Закрыть</button>
        </div>
      </div>
    </div>
  );
};
