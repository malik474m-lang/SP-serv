/**
 * TopvisorPanel — раздел отслеживания позиций
 *
 * ✨ Добавлено: кликабельная плашка баланса с ручным обновлением
 */

import React, { useEffect, useState, useRef } from 'react';
import { useAppStore } from '../store/appStore';
import {
  BarChart3, RefreshCw, AlertTriangle, CreditCard,
  TrendingUp, Award, Target, Search, Wallet, Settings, ChevronRight,
  Clock, Info, Zap, X, Calculator, History, Calendar
} from 'lucide-react';

interface TopvisorProject {
  id: number;
  name: string;
  site: string;
  on: boolean;
  regions?: any[];
}

interface ProjectSummary {
  date: string;
  dateFrom?: string;
  dateTo?: string;
  availableDates?: string[];
  totalKeywords: number;
  totalChecks: number;
  inTop3: number;
  inTop10: number;
  inTop30: number;
  notFound: number;
  avgPosition: number | null;
  keywords: any[];
  headers: any[];
  regions?: any[];
}

interface HistoryDate {
  date: string;
  meta: any;
}

interface CheckProgress {
  active: boolean;
  startedAt: number;
  message: string;
  attempt: number;
  totalAttempts: number;
}

interface ConfirmDialogData {
  keywordsCount: number;
  regionsCount: number;
  price: number | null;
  priceLoading: boolean;
  priceError: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const TopvisorPanel: React.FC = () => {
  const { apiSettings, setActiveTab, addLog } = useAppStore();
  const [projects, setProjects] = useState<TopvisorProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // ✨ Расширенный state баланса
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [balanceUpdatedAt, setBalanceUpdatedAt] = useState<number | null>(null);

  const [history, setHistory] = useState<HistoryDate[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [checkProgress, setCheckProgress] = useState<CheckProgress | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);

  const apiRef = useRef<any>(null);
  const settingsRef = useRef({
    userId: apiSettings.topvisorUserId,
    apiKey: apiSettings.topvisorApiKey,
    enabled: apiSettings.topvisorEnabled,
  });

  useEffect(() => {
    apiRef.current = (window as any).electronAPI;
    settingsRef.current = {
      userId: apiSettings.topvisorUserId,
      apiKey: apiSettings.topvisorApiKey,
      enabled: apiSettings.topvisorEnabled,
    };
  }, [apiSettings.topvisorUserId, apiSettings.topvisorApiKey, apiSettings.topvisorEnabled]);

  const isElectron = !!apiRef.current?.isElectron;
  const isConfigured =
    !!apiSettings.topvisorUserId && !!apiSettings.topvisorApiKey && apiSettings.topvisorEnabled;

  const loadProjects = async () => {
    const api = apiRef.current;
    const s = settingsRef.current;
    if (!api?.isElectron || !s.enabled || !s.userId || !s.apiKey) return;

    setLoadingProjects(true);
    setProjectsError(null);
    try {
      const result = await api.getTopvisorProjects(s.userId, s.apiKey);
      if (result.success) {
        setProjects(result.projects || []);
        if (result.projects?.length > 0) {
          setSelectedProjectId(prev => prev || result.projects[0].id);
        }
      } else {
        setProjectsError(result.error || 'Не удалось загрузить проекты');
      }
    } catch (e: any) {
      setProjectsError(e?.message || 'Ошибка');
    } finally {
      setLoadingProjects(false);
    }
  };

  const loadSummary = async (projectId: number, date?: string) => {
    const api = apiRef.current;
    const s = settingsRef.current;
    if (!api?.isElectron || !s.enabled || !s.userId || !s.apiKey) return;

    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const result = await api.getTopvisorSummary(s.userId, s.apiKey, projectId, date);
      if (result.success) {
        setSummary(result);
        if (result.availableDates && result.availableDates.length > 0 && !date) {
          setSelectedDate(result.date);
        }
      } else {
        setSummaryError(result.error || 'Не удалось загрузить позиции');
        setSummary(null);
      }
    } catch (e: any) {
      setSummaryError(e?.message || 'Ошибка');
    } finally {
      setLoadingSummary(false);
    }
  };

  const loadHistory = async (projectId: number) => {
    const api = apiRef.current;
    const s = settingsRef.current;
    if (!api?.isElectron || !s.enabled || !s.userId || !s.apiKey) return;

    setLoadingHistory(true);
    try {
      const result = await api.getTopvisorHistory(s.userId, s.apiKey, projectId, 60);
      if (result.success) {
        setHistory(result.dates || []);
        addLog({ level: 'info', message: `📅 Найдено ${result.dates?.length || 0} дат проверок` });
      } else {
        addLog({ level: 'warn', message: `⚠️ История проверок: ${result.error}` });
      }
    } catch (e: any) {
      addLog({ level: 'error', message: `❌ Ошибка истории: ${e?.message || e}` });
    } finally {
      setLoadingHistory(false);
    }
  };

  // ✨ Расширенная проверка баланса (с feedback)
  const checkBalance = async (silent = false) => {
    const api = apiRef.current;
    const s = settingsRef.current;
    if (!api?.isElectron || !s.enabled || !s.userId || !s.apiKey) {
      if (!silent) {
        addLog({ level: 'error', message: '❌ Topvisor API не настроен' });
      }
      return;
    }

    setBalanceLoading(true);
    setBalanceError(null);
    try {
      const result = await api.getTopvisorBalance(s.userId, s.apiKey);
      if (result.success) {
        setBalance(result.balance);
        setBalanceUpdatedAt(Date.now());
        if (!silent) {
          addLog({ level: 'success', message: `💰 Баланс Topvisor: ${result.balance.toFixed(2)} ₽` });
        }
      } else {
        setBalanceError(result.error || 'Ошибка');
        if (!silent) {
          addLog({ level: 'error', message: `❌ Не удалось обновить баланс: ${result.error}` });
        }
      }
    } catch (e: any) {
      const errMsg = e?.message || 'Ошибка';
      setBalanceError(errMsg);
      if (!silent) {
        addLog({ level: 'error', message: `❌ Сбой проверки баланса: ${errMsg}` });
      }
    } finally {
      setBalanceLoading(false);
    }
  };

  useEffect(() => {
    if (isConfigured && isElectron) {
      loadProjects();
      checkBalance(true); // первая загрузка молча
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiSettings.topvisorUserId, apiSettings.topvisorApiKey, apiSettings.topvisorEnabled]);

  useEffect(() => {
    if (selectedProjectId) {
      setSelectedDate(null);
      setHistory([]);
      loadSummary(selectedProjectId);
      loadHistory(selectedProjectId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  const handleSelectDate = (date: string) => {
    if (!selectedProjectId || date === selectedDate) return;
    setSelectedDate(date);
    loadSummary(selectedProjectId, date);
  };

  const handleCheckPositions = async () => {
    if (!selectedProjectId || !selectedProject) return;
    const api = apiRef.current;
    const s = settingsRef.current;
    if (!api?.isElectron) return;

    try {
      const keywordsResult = await api.getTopvisorKeywords(s.userId, s.apiKey, selectedProjectId);
      if (!keywordsResult.success) {
        addLog({ level: 'error', message: `❌ Не удалось получить фразы: ${keywordsResult.error}` });
        return;
      }
      if (!keywordsResult.keywords || keywordsResult.keywords.length === 0) {
        addLog({ level: 'error', message: '❌ У проекта нет ключевых фраз' });
        return;
      }

      const keywordIds = keywordsResult.keywords.map((k: any) => k.id);
      const regionsCount = selectedProject.regions?.length || 0;

      setConfirmDialog({
        keywordsCount: keywordIds.length,
        regionsCount,
        price: null,
        priceLoading: true,
        priceError: null,
        onConfirm: () => {
          setConfirmDialog(null);
          startCheckProcess(keywordIds);
        },
        onCancel: () => setConfirmDialog(null),
      });

      // Параллельно обновляем баланс + получаем цену
      checkBalance(true);

      try {
        const priceResult = await api.getTopvisorCheckerPrice(s.userId, s.apiKey, selectedProjectId, null);
        setConfirmDialog(prev => prev ? {
          ...prev,
          priceLoading: false,
          price: priceResult.success ? priceResult.price : null,
          priceError: priceResult.success ? null : (priceResult.error || 'Не удалось рассчитать'),
        } : null);
        if (priceResult.success) {
          addLog({ level: 'info', message: `💰 Стоимость проверки: ${priceResult.price.toFixed(2)} ₽` });
        }
      } catch (e: any) {
        setConfirmDialog(prev => prev ? {
          ...prev,
          priceLoading: false,
          price: null,
          priceError: e?.message || 'Ошибка',
        } : null);
      }
    } catch (e: any) {
      addLog({ level: 'error', message: `❌ Сбой: ${e?.message || e}` });
    }
  };

  const startCheckProcess = async (keywordIds: number[]) => {
    if (!selectedProjectId || !selectedProject) return;
    const api = apiRef.current;
    const s = settingsRef.current;
    if (!api?.isElectron) return;

    try {
      setCheckProgress({
        active: true,
        startedAt: Date.now(),
        message: 'Отправка задания на проверку...',
        attempt: 0,
        totalAttempts: 18,
      });

      addLog({ level: 'info', message: `🔄 Запуск проверки ${keywordIds.length} фраз...` });

      const checkResult = await api.topvisorCheckOnDemand(
        s.userId, s.apiKey, selectedProjectId, keywordIds, null
      );

      if (!checkResult.success) {
        const errMsg = checkResult.error || 'Неизвестная ошибка';
        addLog({ level: 'error', message: `❌ Ошибка запуска: ${errMsg}` });
        setSummaryError(`Не удалось запустить проверку: ${errMsg}`);
        setCheckProgress(null);
        return;
      }

      addLog({
        level: 'success',
        message: `✅ Задание отправлено${checkResult.checkId ? ` (ID: ${checkResult.checkId})` : ''}. Ожидание...`,
      });

      // Сразу обновляем баланс — деньги уже списались
      await checkBalance(true);

      const MAX_ATTEMPTS = 18;
      const INTERVAL_MS = 20000;
      const initialDate = summary?.date || '';
      const initialKeywordsHash = summary ? JSON.stringify(summary.keywords) : '';

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        setCheckProgress({
          active: true,
          startedAt: Date.now(),
          message: `Ожидание результатов... (${attempt}/${MAX_ATTEMPTS})`,
          attempt,
          totalAttempts: MAX_ATTEMPTS,
        });

        await new Promise(resolve => setTimeout(resolve, INTERVAL_MS));

        try {
          const result = await api.getTopvisorSummary(s.userId, s.apiKey, selectedProjectId);
          if (result.success && result.keywords?.length > 0) {
            const newKeywordsHash = JSON.stringify(result.keywords);
            const dateChanged = result.date !== initialDate;
            const dataChanged = newKeywordsHash !== initialKeywordsHash;
            const hasFreshData = result.totalChecks > 0;

            if ((dateChanged || dataChanged) && hasFreshData) {
              addLog({ level: 'success', message: `✅ Результаты получены! Дата: ${result.date}` });
              setSummary(result);
              setSelectedDate(result.date);
              await checkBalance(true);
              loadHistory(selectedProjectId);
              setCheckProgress(null);
              return;
            }
          }
        } catch (e) {}
      }

      addLog({
        level: 'warn',
        message: '⏱ Превышено время ожидания. Нажмите «Обновить» позже.',
      });
      setCheckProgress(null);
      await loadSummary(selectedProjectId);
      await loadHistory(selectedProjectId);
      await checkBalance(true);
    } catch (e: any) {
      addLog({ level: 'error', message: `❌ Сбой: ${e?.message || e}` });
      setCheckProgress(null);
    }
  };

  const formatBalanceUpdated = () => {
    if (!balanceUpdatedAt) return '';
    const diff = Date.now() - balanceUpdatedAt;
    const sec = Math.floor(diff / 1000);
    if (sec < 60) return 'только что';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min} мин назад`;
    const h = Math.floor(min / 60);
    return `${h} ч назад`;
  };

  if (!isConfigured) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-cyan-400" />
            Позиции в поиске (Topvisor)
          </h1>
          <p className="text-gray-400 text-sm mt-1">Отслеживание позиций в Яндекс и Google</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-8 text-center">
          <BarChart3 className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">Topvisor не настроен</h3>
          <p className="text-gray-400 text-sm mb-6 max-w-md mx-auto">
            Перейдите в раздел «API» и заполните данные.
          </p>
          <div className="flex items-center gap-3 justify-center flex-wrap">
            <button onClick={() => setActiveTab('api')} className="flex items-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white px-5 py-2.5 rounded-lg text-sm font-medium">
              <Settings className="w-4 h-4" /> Перейти в API
            </button>
            <a href="https://topvisor.com/?inv=498106" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 px-5 py-2.5 rounded-lg text-sm font-medium border border-emerald-600/30">
              <CreditCard className="w-4 h-4" /> Зарегистрироваться
            </a>
          </div>
        </div>
      </div>
    );
  }

  const isInsufficientBalance = confirmDialog && confirmDialog.price !== null && balance !== null && balance < confirmDialog.price;

  return (
    <div className="space-y-6">
      {/* Заголовок */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-cyan-400" />
            Позиции в поиске
          </h1>
          <p className="text-gray-400 text-sm mt-1">Данные из Topvisor по вашим проектам</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* ✨ Кликабельная плашка баланса с обновлением */}
          <button
            onClick={() => checkBalance(false)}
            disabled={balanceLoading}
            title={
              balanceError
                ? `Ошибка: ${balanceError}. Нажмите для повторной проверки`
                : balanceUpdatedAt
                  ? `Обновлено ${formatBalanceUpdated()}. Нажмите для обновления`
                  : 'Нажмите для проверки баланса'
            }
            className={`flex items-center gap-2 border rounded-lg px-3 py-1.5 transition-all disabled:cursor-wait ${
              balanceError
                ? 'bg-red-500/10 border-red-500/30 hover:bg-red-500/20'
                : balance !== null
                  ? 'bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20'
                  : 'bg-gray-700/50 border-gray-600/30 hover:bg-gray-700'
            }`}
          >
            {balanceLoading ? (
              <RefreshCw className="w-4 h-4 text-cyan-400 animate-spin" />
            ) : balanceError ? (
              <AlertTriangle className="w-4 h-4 text-red-400" />
            ) : (
              <Wallet className={`w-4 h-4 ${balance !== null ? 'text-emerald-400' : 'text-gray-400'}`} />
            )}
            <div className="text-left">
              <div className={`text-sm font-medium leading-tight ${
                balanceError ? 'text-red-300' : balance !== null ? 'text-emerald-400' : 'text-gray-400'
              }`}>
                {balanceLoading ? 'Проверка...' : balanceError ? 'Ошибка' : balance !== null ? `${balance.toFixed(2)} ₽` : 'Узнать баланс'}
              </div>
              {balanceUpdatedAt && !balanceLoading && !balanceError && (
                <div className="text-[9px] text-gray-500 leading-tight">
                  {formatBalanceUpdated()}
                </div>
              )}
            </div>
            <RefreshCw className={`w-3 h-3 text-gray-500 ${balanceLoading ? 'hidden' : ''}`} />
          </button>

          <a href="https://topvisor.com/?inv=498106" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 px-4 py-2 rounded-lg text-sm font-medium border border-emerald-600/30">
            <CreditCard className="w-4 h-4" /> Пополнить
          </a>
          <button
            onClick={() => {
              loadProjects();
              checkBalance(true);
              if (selectedProjectId) {
                loadSummary(selectedProjectId, selectedDate || undefined);
                loadHistory(selectedProjectId);
              }
            }}
            disabled={loadingProjects || loadingSummary || checkProgress?.active}
            className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-300 px-4 py-2 rounded-lg text-sm"
          >
            <RefreshCw className={`w-4 h-4 ${(loadingProjects || loadingSummary) ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>
      </div>

      {/* Подсказка об ошибке баланса */}
      {balanceError && !balanceLoading && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <p className="text-red-200 font-medium">Не удалось получить баланс Topvisor</p>
            <p className="text-red-200/70 mt-0.5">{balanceError}</p>
            <button
              onClick={() => checkBalance(false)}
              className="mt-2 text-red-300 hover:text-red-200 underline font-medium"
            >
              Попробовать снова
            </button>
          </div>
        </div>
      )}

      {checkProgress?.active && (
        <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-xl p-4">
          <div className="flex items-center gap-3 mb-2">
            <RefreshCw className="w-5 h-5 text-cyan-400 animate-spin" />
            <div className="flex-1">
              <div className="text-cyan-200 font-semibold text-sm">Идёт проверка позиций...</div>
              <div className="text-xs text-cyan-200/70 mt-0.5">{checkProgress.message}</div>
            </div>
            <div className="text-xs text-cyan-300 font-mono">
              {Math.round((Date.now() - checkProgress.startedAt) / 1000)}с
            </div>
          </div>
          <div className="w-full bg-gray-700/50 rounded-full h-1.5 overflow-hidden">
            <div className="bg-cyan-400 h-full transition-all duration-1000" style={{ width: `${Math.min(95, (checkProgress.attempt / checkProgress.totalAttempts) * 100)}%` }} />
          </div>
        </div>
      )}

      {projectsError && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-red-200 font-medium text-sm">Ошибка загрузки проектов</p>
            <p className="text-red-200/70 text-xs mt-1">{projectsError}</p>
          </div>
        </div>
      )}

      {projects.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-1 bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
            <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
              <Target className="w-4 h-4 text-cyan-400" />
              Проекты ({projects.length})
            </h3>
            <div className="space-y-1 max-h-[500px] overflow-y-auto">
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  disabled={checkProgress?.active}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors text-sm flex items-center justify-between disabled:opacity-50 ${
                    selectedProjectId === p.id
                      ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-300'
                      : 'hover:bg-gray-700/50 text-gray-300 border border-transparent'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{p.name}</div>
                    {p.site && p.site !== p.name && (
                      <div className="text-xs text-gray-500 truncate font-mono">{p.site}</div>
                    )}
                  </div>
                  {selectedProjectId === p.id && <ChevronRight className="w-4 h-4 shrink-0 ml-2" />}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 space-y-4">
            {selectedProject && (
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
                <div className="flex items-start justify-between mb-3 gap-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-white font-semibold truncate">{selectedProject.name}</h3>
                    {selectedProject.site && (
                      <p className="text-xs text-gray-500 font-mono mt-0.5 truncate">{selectedProject.site}</p>
                    )}
                  </div>
                  <button
                    onClick={handleCheckPositions}
                    disabled={checkProgress?.active || loadingSummary}
                    className="flex items-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg text-sm font-medium shadow-lg shadow-cyan-600/20 disabled:shadow-none shrink-0"
                  >
                    {checkProgress?.active ? (
                      <><RefreshCw className="w-4 h-4 animate-spin" /> Проверяется...</>
                    ) : (
                      <><Zap className="w-4 h-4" /> Проверить позиции</>
                    )}
                  </button>
                </div>

                {history.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-700/50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-gray-500 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5" />
                        История проверок ({history.length} {history.length === 1 ? 'дата' : 'дат'}):
                      </span>
                      {loadingHistory && <RefreshCw className="w-3 h-3 text-cyan-400 animate-spin" />}
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {history.map((h, i) => {
                        const isActive = (selectedDate || summary?.date) === h.date;
                        const dateObj = new Date(h.date);
                        const day = dateObj.getDate();
                        const month = dateObj.toLocaleDateString('ru-RU', { month: 'short' });
                        return (
                          <button
                            key={i}
                            onClick={() => handleSelectDate(h.date)}
                            disabled={loadingSummary || checkProgress?.active}
                            className={`text-xs px-2.5 py-1 rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed font-mono ${
                              isActive
                                ? 'bg-cyan-500 text-white shadow shadow-cyan-500/30'
                                : 'bg-gray-700/50 hover:bg-gray-700 text-gray-300 border border-gray-600/30'
                            }`}
                            title={`Загрузить данные за ${h.date}`}
                          >
                            <Calendar className="w-3 h-3 inline mr-1" />
                            {day} {month}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {summary?.date && (
                  <p className="text-xs text-gray-500 mt-3 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Отображаются данные на: <span className="text-cyan-400 font-medium ml-1">{summary.date}</span>
                  </p>
                )}

                {selectedProject.regions && selectedProject.regions.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-700/50">
                    <div className="text-xs text-gray-500 mb-1.5">
                      Регионы проверки ({selectedProject.regions.length}):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProject.regions.map((r: any, i: number) => (
                        <span
                          key={i}
                          className={`text-xs px-2 py-0.5 rounded ${
                            r.enabled !== false
                              ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20'
                              : 'bg-gray-700/50 text-gray-500 line-through'
                          }`}
                        >
                          {r.searcher} / {r.name}
                          {r.device === 2 && ' 📱'}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {summaryError && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-red-200 font-medium text-sm">Ошибка загрузки позиций</p>
                  <p className="text-red-200/70 text-xs mt-1 break-words">{summaryError}</p>
                </div>
              </div>
            )}

            {loadingSummary && !summary && (
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-8 text-center">
                <RefreshCw className="w-8 h-8 text-cyan-400 mx-auto mb-2 animate-spin" />
                <p className="text-gray-400 text-sm">Загрузка позиций...</p>
              </div>
            )}

            {summary && (
              <>
                {summary.totalChecks === 0 && history.length === 0 && (
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 flex items-start gap-3">
                    <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-blue-200 font-medium text-sm">Нет данных о позициях</p>
                      <p className="text-blue-200/70 text-xs mt-1">
                        За последние 7 дней нет данных. Нажмите <strong>«⚡ Проверить позиции»</strong> чтобы запустить проверку.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Award className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs text-gray-400 font-medium">ТОП-3</span>
                    </div>
                    <div className="text-2xl font-bold text-emerald-400">{summary.inTop3}</div>
                    <div className="text-[10px] text-gray-500 mt-1">из {summary.totalChecks}</div>
                  </div>
                  <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <TrendingUp className="w-4 h-4 text-blue-400" />
                      <span className="text-xs text-gray-400 font-medium">ТОП-10</span>
                    </div>
                    <div className="text-2xl font-bold text-blue-400">{summary.inTop10}</div>
                    <div className="text-[10px] text-gray-500 mt-1">позиции 4-10</div>
                  </div>
                  <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Search className="w-4 h-4 text-yellow-400" />
                      <span className="text-xs text-gray-400 font-medium">ТОП-30</span>
                    </div>
                    <div className="text-2xl font-bold text-yellow-400">{summary.inTop30}</div>
                    <div className="text-[10px] text-gray-500 mt-1">позиции 11-30</div>
                  </div>
                  <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Target className="w-4 h-4 text-purple-400" />
                      <span className="text-xs text-gray-400 font-medium">Средняя</span>
                    </div>
                    <div className="text-2xl font-bold text-purple-400">
                      {summary.avgPosition !== null ? summary.avgPosition : '—'}
                    </div>
                    <div className="text-[10px] text-gray-500 mt-1">
                      {summary.notFound > 0 ? `${summary.notFound} вне ТОП-100` : 'все в ТОП-100'}
                    </div>
                  </div>
                </div>

                <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-700/50 flex justify-between items-center">
                    <h4 className="text-sm font-medium text-white">
                      Ключевые фразы ({summary.totalKeywords})
                    </h4>
                    {summary.date && (
                      <span className="text-xs text-gray-500">данные на {summary.date}</span>
                    )}
                  </div>
                  {summary.keywords.length === 0 ? (
                    <div className="text-center py-12 text-gray-500 text-sm">
                      В проекте нет ключевых фраз
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-gray-800 z-10">
                          <tr className="border-b border-gray-700/50">
                            <th className="text-left text-xs text-gray-400 font-medium px-4 py-2">Ключевая фраза</th>
                            <th className="text-left text-xs text-gray-400 font-medium px-4 py-2">Позиции</th>
                          </tr>
                        </thead>
                        <tbody>
                          {summary.keywords.map((kw: any, idx: number) => {
                            const positions = kw.positionsData || {};
                            const posEntries = Object.entries(positions);
                            return (
                              <tr key={kw.id || idx} className="border-b border-gray-700/30 hover:bg-gray-700/20">
                                <td className="px-4 py-2.5">
                                  <div className="text-sm text-gray-200">{kw.name || '—'}</div>
                                  {kw.target && (
                                    <div className="text-xs text-gray-500 font-mono truncate max-w-md">{kw.target}</div>
                                  )}
                                </td>
                                <td className="px-4 py-2.5">
                                  {posEntries.length === 0 ? (
                                    <span className="text-xs text-gray-500">—</span>
                                  ) : (
                                    <div className="flex flex-wrap gap-1.5">
                                      {posEntries.slice(0, 6).map(([region, posObj]: [string, any], i) => {
                                        const pos = (posObj && typeof posObj === 'object') ? posObj.position : posObj;
                                        const posNum = parseInt(pos, 10);
                                        const isInTop = posNum && posNum > 0;
                                        let colorClass = 'bg-gray-700/50 text-gray-500';
                                        if (isInTop) {
                                          if (posNum <= 3) colorClass = 'bg-emerald-500/20 text-emerald-400';
                                          else if (posNum <= 10) colorClass = 'bg-blue-500/20 text-blue-400';
                                          else if (posNum <= 30) colorClass = 'bg-yellow-500/20 text-yellow-400';
                                          else colorClass = 'bg-gray-500/20 text-gray-400';
                                        }
                                        return (
                                          <span key={i} className={`text-xs px-2 py-0.5 rounded font-mono ${colorClass}`} title={`Регион ${region}`}>
                                            {isInTop ? `#${posNum}` : '—'}
                                          </span>
                                        );
                                      })}
                                      {posEntries.length > 6 && (
                                        <span className="text-xs text-gray-500">+{posEntries.length - 6}</span>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-4 flex items-start gap-3">
        <CreditCard className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-emerald-200 text-sm font-medium">Нужны деньги на проверки?</p>
          <p className="text-emerald-200/70 text-xs mt-1">
            Каждая проверка позиций списывается с баланса Topvisor.{' '}
            <a href="https://topvisor.com/?inv=498106" target="_blank" rel="noopener noreferrer" className="text-emerald-300 hover:text-emerald-200 underline font-medium">
              Пополнить баланс
            </a>
            .
          </p>
        </div>
      </div>

      {confirmDialog && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-cyan-400" />
                Запустить проверку позиций?
              </h3>
              <button onClick={confirmDialog.onCancel} className="text-gray-500 hover:text-gray-300">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 mb-5">
              <div className="bg-gray-900/50 rounded-lg p-3 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Проект:</span>
                  <span className="text-white font-medium">{selectedProject?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Ключевых фраз:</span>
                  <span className="text-white font-medium">{confirmDialog.keywordsCount}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Регионов:</span>
                  <span className="text-white font-medium">{confirmDialog.regionsCount}</span>
                </div>
                <div className="flex justify-between text-sm pt-2 border-t border-gray-700/50">
                  <span className="text-gray-400 flex items-center gap-1">
                    <Calculator className="w-3.5 h-3.5" />
                    Точная стоимость:
                  </span>
                  {confirmDialog.priceLoading ? (
                    <span className="flex items-center gap-1 text-cyan-400 text-xs">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Расчёт...
                    </span>
                  ) : confirmDialog.priceError ? (
                    <span className="text-yellow-400 text-xs" title={confirmDialog.priceError}>
                      Не удалось рассчитать
                    </span>
                  ) : confirmDialog.price !== null ? (
                    <span className="text-cyan-400 font-bold text-base">
                      {confirmDialog.price.toFixed(2)} ₽
                    </span>
                  ) : (
                    <span className="text-gray-500 text-xs">—</span>
                  )}
                </div>
                {balance !== null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400 flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5" />
                      Текущий баланс:
                    </span>
                    <span className="text-emerald-400 font-medium">{balance.toFixed(2)} ₽</span>
                  </div>
                )}
                {balance !== null && confirmDialog.price !== null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">После списания:</span>
                    <span className={`font-medium ${isInsufficientBalance ? 'text-red-400' : 'text-emerald-400'}`}>
                      {(balance - confirmDialog.price).toFixed(2)} ₽
                    </span>
                  </div>
                )}
              </div>

              {isInsufficientBalance && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-red-200/90 flex-1">
                    <p className="font-medium">Недостаточно средств!</p>
                    <p className="mt-1">
                      Не хватает <strong>{(confirmDialog.price! - balance!).toFixed(2)} ₽</strong>.{' '}
                      <a href="https://topvisor.com/?inv=498106" target="_blank" rel="noopener noreferrer" className="text-red-300 hover:text-red-100 underline">
                        Пополнить баланс
                      </a>
                    </p>
                  </div>
                </div>
              )}

              {!isInsufficientBalance && !confirmDialog.priceError && !confirmDialog.priceLoading && (
                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex items-start gap-2">
                  <Info className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-yellow-200/90">
                    Деньги спишутся автоматически. Проверка занимает <strong>2-6 минут</strong>.
                  </div>
                </div>
              )}

              {confirmDialog.priceError && !confirmDialog.priceLoading && (
                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-yellow-200/90">
                    Не удалось получить точную стоимость: {confirmDialog.priceError}.
                    Можно продолжить — сумма спишется по тарифу.
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button onClick={confirmDialog.onCancel} className="flex-1 bg-gray-700 hover:bg-gray-600 text-gray-300 py-2.5 rounded-lg font-medium text-sm">
                Отмена
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                disabled={confirmDialog.priceLoading || !!isInsufficientBalance}
                className="flex-1 bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white py-2.5 rounded-lg font-medium text-sm flex items-center justify-center gap-2"
              >
                {confirmDialog.priceLoading ? (
                  <><RefreshCw className="w-4 h-4 animate-spin" /> Расчёт...</>
                ) : isInsufficientBalance ? (
                  <>Недостаточно средств</>
                ) : (
                  <><Zap className="w-4 h-4" /> Запустить</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
