/**
 * TrafficBot Pro v5.2 — Task Manager с A/B тестированием фраз
 *
 * ✅ НОВОЕ: Статистика по каждой фразе
 *   - Найден / не найден / капча
 *   - % эффективности
 *   - Автоотключение неэффективных
 *   - Таблица рейтинга фраз
 *
 * ЗАМЕНИТЬ: src/components/TaskManager.tsx
 */
import React, { useState } from 'react';
import { useAppStore } from '../store/appStore';
import {
  ListChecks, Plus, Trash2, Search, Clock, FileText, ToggleLeft, ToggleRight,
  Users, Zap, X, BarChart3, TrendingUp, TrendingDown, ChevronDown, ChevronUp,
  RotateCcw, AlertTriangle, CheckCircle, XCircle, Shield
} from 'lucide-react';

export const TaskManager: React.FC = () => {
  const { tasks, addTask, removeTask, updateTask, addLog } = useAppStore();
  const [showAddModal, setShowAddModal] = useState(false);
  const [editCompetitorId, setEditCompetitorId] = useState<string | null>(null);
  const [showStatsId, setShowStatsId] = useState<string | null>(null);
  const [newTask, setNewTask] = useState({
    targetUrl: '', searchPhrases: '', searchEngine: 'both' as 'yandex' | 'google' | 'both',
    minTimeOnSite: 60, maxTimeOnSite: 300, maxSearchPages: 5, enabled: true,
    competitorSurfing: true, competitorCount: 2, competitorMinTime: 3, competitorMaxTime: 8,
    competitorExclude: '' as string, priority: 5,
    aliceEnabled: false, alicePercent: 20, alicePrompt: '',
  });

  const handleAdd = () => {
    if (!newTask.targetUrl || !newTask.searchPhrases.trim()) {
      addLog({ level: 'error', message: 'Заполните URL сайта и поисковые фразы' });
      return;
    }
    addTask({
      ...newTask,
      searchPhrases: newTask.searchPhrases.split('\n').map(l => l.trim()).filter(Boolean),
      competitorExclude: (newTask.competitorExclude || '').split('\n').map(l => l.trim()).filter(Boolean),
    });
    setNewTask({
      targetUrl: '', searchPhrases: '', searchEngine: 'both', minTimeOnSite: 60, maxTimeOnSite: 300,
      maxSearchPages: 5, enabled: true, competitorSurfing: true, competitorCount: 2,
      competitorMinTime: 3, competitorMaxTime: 8, competitorExclude: '', priority: 5,
      aliceEnabled: false, alicePercent: 20, alicePrompt: '',
    });
    setShowAddModal(false);
    addLog({ level: 'success', message: `Задача для ${newTask.targetUrl} создана` });
  };

  const toggleTask = (id: string, enabled: boolean) => { updateTask(id, { enabled: !enabled }); };
  const togglePhraseDisabled = (taskId: string, phrase: string, currentDisabled: boolean) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const stats = { ...(task.phraseStats || {}) };
    stats[phrase] = { ...(stats[phrase] || { phrase, totalUses: 0, found: 0, notFound: 0, captchaCount: 0, avgTimeOnSite: 0, lastUsed: null, disabled: false }), disabled: !currentDisabled, disabledReason: !currentDisabled ? 'Вручную' : undefined };
    updateTask(taskId, { phraseStats: stats });
  };
  const resetPhraseStats = (taskId: string) => { updateTask(taskId, { phraseStats: {} }); addLog({ level: 'info', message: '📊 Статистика фраз сброшена' }); };
  const enableAllPhrases = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task?.phraseStats) return;
    const stats = { ...task.phraseStats };
    Object.keys(stats).forEach(k => { stats[k] = { ...stats[k], disabled: false, disabledReason: undefined }; });
    updateTask(taskId, { phraseStats: stats });
    addLog({ level: 'info', message: '✅ Все фразы включены' });
  };

  const getEngineLabel = (e: string) => { switch (e) { case 'yandex': return 'Яндекс'; case 'google': return 'Google'; case 'both': return 'Оба'; default: return e; } };
  const getEngineColor = (e: string) => { switch (e) { case 'yandex': return 'bg-red-500/20 text-red-400'; case 'google': return 'bg-blue-500/20 text-blue-400'; case 'both': return 'bg-purple-500/20 text-purple-400'; default: return 'bg-gray-500/20 text-gray-400'; } };

  // Подсчёт статистики по задаче
  const getTaskPhrasesSummary = (task: any) => {
    const stats = task.phraseStats || {};
    const entries = Object.values(stats) as any[];
    if (entries.length === 0) return null;
    const totalUses = entries.reduce((s: number, e: any) => s + e.totalUses, 0);
    const totalFound = entries.reduce((s: number, e: any) => s + e.found, 0);
    const totalCaptcha = entries.reduce((s: number, e: any) => s + e.captchaCount, 0);
    const disabledCount = entries.filter((e: any) => e.disabled).length;
    const successRate = totalUses > 0 ? Math.round((totalFound / totalUses) * 100) : 0;
    return { totalUses, totalFound, totalCaptcha, disabledCount, successRate, count: entries.length };
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><ListChecks className="w-6 h-6 text-amber-400" /> Поисковые задачи</h1>
          <p className="text-gray-400 text-sm mt-1">Поисковые фразы, A/B тестирование и конкурентный серфинг</p>
        </div>
        <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-lg text-sm"><Plus className="w-4 h-4" /> Создать задачу</button>
      </div>

      {tasks.length === 0 ? (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-12 text-center">
          <ListChecks className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-400 font-medium">Нет поисковых задач</p>
          <p className="text-gray-600 text-sm mt-1">Создайте задачу с поисковыми фразами и целевым URL</p>
        </div>
      ) : (
        <div className="space-y-4">
          {tasks.map(task => {
            const phraseSummary = getTaskPhrasesSummary(task);
            const isStatsOpen = showStatsId === task.id;

            return (
            <div key={task.id} className={`bg-gray-800/50 border rounded-xl p-5 ${task.enabled ? 'border-gray-700/50' : 'border-gray-800/50 opacity-60'}`}>
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Search className="w-4 h-4 text-amber-400" />
                    <span className="text-white font-medium">{task.targetUrl}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${getEngineColor(task.searchEngine)}`}>{getEngineLabel(task.searchEngine)}</span>
                    {task.status === 'running' && <span className="text-xs text-emerald-400 flex items-center gap-1"><div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />Работает</span>}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{task.minTimeOnSite}—{task.maxTimeOnSite}с</span>
                    <span className="flex items-center gap-1"><FileText className="w-3 h-3" />До {task.maxSearchPages} стр.</span>
                    <span>✅ {task.completedRuns} визитов</span>
                    <span>⚡ {task.priority || 5}/10</span>
                    {task.aliceEnabled && <span className="text-violet-400">🤖 Алиса {task.alicePercent || 20}%</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => toggleTask(task.id, task.enabled)} className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-white">
                    {task.enabled ? <ToggleRight className="w-5 h-5 text-emerald-400" /> : <ToggleLeft className="w-5 h-5" />}
                  </button>
                  <button onClick={() => removeTask(task.id)} className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>

              {/* Competitor Surfing Badge */}
              <div className="flex items-center gap-3 mb-3">
                {task.competitorSurfing ? (
                  <div className="flex items-center gap-2 bg-orange-500/10 border border-orange-500/20 rounded-lg px-3 py-1.5">
                    <Users className="w-3.5 h-3.5 text-orange-400" />
                    <span className="text-xs text-orange-300">Конкуренты: <strong>{task.competitorCount}</strong> × <strong>{task.competitorMinTime}—{task.competitorMaxTime}с</strong></span>
                    <button onClick={() => setEditCompetitorId(editCompetitorId === task.id ? null : task.id)} className="text-xs text-orange-400 hover:text-orange-300 ml-1">✏️</button>
                    <button onClick={() => updateTask(task.id, { competitorSurfing: false })} className="text-orange-500 hover:text-orange-300"><X className="w-3 h-3" /></button>
                  </div>
                ) : (
                  <button onClick={() => updateTask(task.id, { competitorSurfing: true, competitorCount: 2, competitorMinTime: 3, competitorMaxTime: 8, competitorExclude: [] })}
                    className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-orange-400 bg-gray-700/30 hover:bg-orange-500/10 border border-gray-700/30 hover:border-orange-500/20 rounded-lg px-3 py-1.5 transition-all">
                    <Users className="w-3.5 h-3.5" /> + Конкурентный серфинг
                  </button>
                )}
              </div>

              {/* Competitor Edit Panel */}
              {editCompetitorId === task.id && task.competitorSurfing && (
                <div className="bg-orange-500/5 border border-orange-500/15 rounded-lg p-4 mb-3 space-y-3">
                  <p className="text-xs text-orange-400 font-medium flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" /> Настройки конкурентного серфинга</p>
                  <div className="grid grid-cols-3 gap-3">
                    <div><label className="text-xs text-gray-400 block mb-1">Кол-во</label><input type="number" value={task.competitorCount} min={1} max={10} onChange={e => updateTask(task.id, { competitorCount: Math.max(1, Math.min(10, parseInt(e.target.value) || 1)) })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm focus:border-orange-500 focus:outline-none" /></div>
                    <div><label className="text-xs text-gray-400 block mb-1">Мин. (с)</label><input type="number" value={task.competitorMinTime} min={1} max={60} onChange={e => updateTask(task.id, { competitorMinTime: Math.max(1, parseInt(e.target.value) || 3) })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
                    <div><label className="text-xs text-gray-400 block mb-1">Макс. (с)</label><input type="number" value={task.competitorMaxTime} min={1} max={120} onChange={e => updateTask(task.id, { competitorMaxTime: Math.max(1, parseInt(e.target.value) || 8) })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
                  </div>
                  <div><label className="text-xs text-gray-400 block mb-1">Исключить домены</label><textarea value={(task.competitorExclude || []).join('\n')} onChange={e => updateTask(task.id, { competitorExclude: e.target.value.split('\n').map((l: string) => l.trim()).filter(Boolean) })} rows={2} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-xs font-mono resize-none" placeholder={"example.com\ncompetitor.ru"} /></div>
                </div>
              )}

              {/* ============================================ */}
              {/* ✅ v5.2: A/B ТЕСТИРОВАНИЕ ФРАЗ */}
              {/* ============================================ */}

              {/* Фразы + кнопка статистики */}
              <div className="bg-gray-900/30 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs text-gray-500">Поисковые фразы: {task.searchPhrases.length}
                    {phraseSummary && phraseSummary.disabledCount > 0 && (
                      <span className="text-yellow-400 ml-1">({phraseSummary.disabledCount} откл.)</span>
                    )}
                  </p>
                  <div className="flex items-center gap-2">
                    {phraseSummary && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`${phraseSummary.successRate >= 50 ? 'text-emerald-400' : phraseSummary.successRate >= 30 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {phraseSummary.successRate}% успех
                        </span>
                        <span className="text-gray-600">|</span>
                        <span className="text-gray-400">{phraseSummary.totalUses} попыток</span>
                      </div>
                    )}
                    <button
                      onClick={() => setShowStatsId(isStatsOpen ? null : task.id)}
                      className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-1 rounded transition-all"
                    >
                      <BarChart3 className="w-3 h-3" />
                      {isStatsOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      A/B
                    </button>
                  </div>
                </div>

                {/* Фразы бейджи */}
                <div className="flex flex-wrap gap-1.5">
                  {task.searchPhrases.slice(0, isStatsOpen ? 100 : 15).map((phrase: string, i: number) => {
                    const ps = task.phraseStats?.[phrase];
                    const isDisabled = ps?.disabled;
                    const successRate = ps && ps.totalUses > 0 ? Math.round((ps.found / ps.totalUses) * 100) : null;
                    let badgeColor = 'bg-gray-700/50 text-gray-300';
                    if (isDisabled) badgeColor = 'bg-red-500/10 text-red-400/60 line-through';
                    else if (successRate !== null && successRate >= 70) badgeColor = 'bg-emerald-500/15 text-emerald-300';
                    else if (successRate !== null && successRate >= 40) badgeColor = 'bg-yellow-500/10 text-yellow-300';
                    else if (successRate !== null && successRate > 0) badgeColor = 'bg-red-500/10 text-red-300';

                    return (
                      <span key={i} className={`text-xs px-2 py-0.5 rounded ${badgeColor} cursor-default`}
                        title={ps ? `Использований: ${ps.totalUses} | Найден: ${ps.found} | Не найден: ${ps.notFound} | Капча: ${ps.captchaCount}${isDisabled ? ' | ОТКЛЮЧЕНА' : ''}` : 'Нет данных'}>
                        {phrase}
                        {ps && ps.totalUses > 0 && <span className="ml-1 opacity-60">{successRate}%</span>}
                      </span>
                    );
                  })}
                  {!isStatsOpen && task.searchPhrases.length > 15 && <span className="text-xs text-gray-500">+{task.searchPhrases.length - 15} ещё</span>}
                </div>
              </div>

              {/* ============================================ */}
              {/* ТАБЛИЦА A/B СТАТИСТИКИ */}
              {/* ============================================ */}
              {isStatsOpen && (
                <div className="mt-3 bg-gradient-to-br from-cyan-900/10 to-blue-900/5 border border-cyan-500/15 rounded-lg overflow-hidden">
                  <div className="p-3 flex items-center justify-between border-b border-cyan-500/10">
                    <h4 className="text-sm text-white font-semibold flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-cyan-400" /> A/B тестирование фраз
                    </h4>
                    <div className="flex items-center gap-2">
                      <button onClick={() => enableAllPhrases(task.id)} className="text-[10px] text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded">
                        ✅ Включить все
                      </button>
                      <button onClick={() => resetPhraseStats(task.id)} className="text-[10px] text-gray-400 hover:text-gray-300 bg-gray-700/50 px-2 py-0.5 rounded flex items-center gap-0.5">
                        <RotateCcw className="w-2.5 h-2.5" /> Сброс
                      </button>
                    </div>
                  </div>

                  {!task.phraseStats || Object.keys(task.phraseStats).length === 0 ? (
                    <div className="p-6 text-center">
                      <BarChart3 className="w-8 h-8 text-gray-700 mx-auto mb-2" />
                      <p className="text-gray-500 text-xs">Нет данных. Статистика появится после запуска воркера.</p>
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-gray-500 border-b border-gray-700/50 sticky top-0 bg-gray-800/90">
                            <th className="px-3 py-2 text-left">Фраза</th>
                            <th className="px-2 py-2 text-center w-16">Попытки</th>
                            <th className="px-2 py-2 text-center w-16">Найден</th>
                            <th className="px-2 py-2 text-center w-16">Не найд.</th>
                            <th className="px-2 py-2 text-center w-16">Капча</th>
                            <th className="px-2 py-2 text-center w-20">Успех %</th>
                            <th className="px-2 py-2 text-center w-16">Ср. время</th>
                            <th className="px-2 py-2 text-center w-12">Вкл</th>
                          </tr>
                        </thead>
                        <tbody>
                          {task.searchPhrases.map((phrase: string) => {
                            const ps = task.phraseStats?.[phrase];
                            const totalUses = ps?.totalUses || 0;
                            const found = ps?.found || 0;
                            const notFound = ps?.notFound || 0;
                            const captcha = ps?.captchaCount || 0;
                            const successRate = totalUses > 0 ? Math.round((found / totalUses) * 100) : -1;
                            const avgTime = ps?.avgTimeOnSite || 0;
                            const disabled = ps?.disabled || false;

                            let rateColor = 'text-gray-500';
                            let rateBg = '';
                            if (successRate >= 70) { rateColor = 'text-emerald-400'; rateBg = 'bg-emerald-500/10'; }
                            else if (successRate >= 40) { rateColor = 'text-yellow-400'; rateBg = 'bg-yellow-500/5'; }
                            else if (successRate >= 0) { rateColor = 'text-red-400'; rateBg = 'bg-red-500/5'; }

                            return (
                              <tr key={phrase} className={`border-b border-gray-700/20 hover:bg-gray-700/10 ${disabled ? 'opacity-40' : ''}`}>
                                <td className={`px-3 py-1.5 ${disabled ? 'line-through text-gray-500' : 'text-gray-300'}`}>
                                  {phrase}
                                  {disabled && ps?.disabledReason && (
                                    <span className="ml-1 text-[9px] text-red-400/60">({ps.disabledReason})</span>
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-center text-gray-400">{totalUses || '—'}</td>
                                <td className="px-2 py-1.5 text-center text-emerald-400">{found || '—'}</td>
                                <td className="px-2 py-1.5 text-center text-red-400">{notFound || '—'}</td>
                                <td className="px-2 py-1.5 text-center text-yellow-400">{captcha || '—'}</td>
                                <td className={`px-2 py-1.5 text-center font-bold ${rateColor} ${rateBg} rounded`}>
                                  {successRate >= 0 ? (
                                    <span className="flex items-center justify-center gap-0.5">
                                      {successRate >= 70 ? <TrendingUp className="w-3 h-3" /> : successRate < 40 && successRate >= 0 ? <TrendingDown className="w-3 h-3" /> : null}
                                      {successRate}%
                                    </span>
                                  ) : '—'}
                                </td>
                                <td className="px-2 py-1.5 text-center text-gray-400">{avgTime > 0 ? `${avgTime}с` : '—'}</td>
                                <td className="px-2 py-1.5 text-center">
                                  <button
                                    onClick={() => togglePhraseDisabled(task.id, phrase, disabled)}
                                    className={`p-0.5 rounded ${disabled ? 'text-red-400 hover:text-emerald-400' : 'text-emerald-400 hover:text-red-400'}`}
                                    title={disabled ? 'Включить фразу' : 'Отключить фразу'}
                                  >
                                    {disabled ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Настройка автоотключения */}
                  <div className="p-3 border-t border-cyan-500/10 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[10px] text-gray-500">
                      <Shield className="w-3 h-3" />
                      <span>Автоотключение при ≥{task.autoDisableThreshold || 80}% неудач (мин. 5 попыток)</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <label className="text-[10px] text-gray-500">Порог %:</label>
                      <input
                        type="number" min={50} max={100}
                        value={task.autoDisableThreshold || 80}
                        onChange={e => updateTask(task.id, { autoDisableThreshold: Math.max(50, Math.min(100, parseInt(e.target.value) || 80)) })}
                        className="w-14 bg-gray-700 border border-gray-600 rounded px-1.5 py-0.5 text-white text-[10px] text-center"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );})}
        </div>
      )}

      {/* ========== ADD MODAL ========== */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 overflow-y-auto py-8" onClick={() => setShowAddModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Создать задачу</h3>
            <div><label className="text-xs text-gray-400 block mb-1">Целевой сайт (URL)</label><input value={newTask.targetUrl} onChange={e => setNewTask({ ...newTask, targetUrl: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-amber-500 focus:outline-none" placeholder="example.com" /></div>
            <div><label className="text-xs text-gray-400 block mb-1">Поисковая система</label><select value={newTask.searchEngine} onChange={e => setNewTask({ ...newTask, searchEngine: e.target.value as any })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm"><option value="both">Яндекс + Google</option><option value="yandex">Только Яндекс</option><option value="google">Только Google</option></select></div>
            <div><label className="text-xs text-gray-400 block mb-1">Поисковые фразы (по одной на строку)</label><textarea value={newTask.searchPhrases} onChange={e => setNewTask({ ...newTask, searchPhrases: e.target.value })} rows={5} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm font-mono resize-none focus:border-amber-500 focus:outline-none" placeholder="купить кроссовки&#10;лучшие кроссовки 2024" />{newTask.searchPhrases.trim() && <p className="text-xs text-gray-500 mt-1">Фраз: {newTask.searchPhrases.split('\n').filter(l => l.trim()).length}</p>}</div>
            <div className="grid grid-cols-4 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">Мин. время (с)</label><input type="number" value={newTask.minTimeOnSite} onChange={e => setNewTask({ ...newTask, minTimeOnSite: parseInt(e.target.value) || 30 })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">Макс. время (с)</label><input type="number" value={newTask.maxTimeOnSite} onChange={e => setNewTask({ ...newTask, maxTimeOnSite: parseInt(e.target.value) || 300 })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">Стр. поиска</label><input type="number" value={newTask.maxSearchPages} onChange={e => setNewTask({ ...newTask, maxSearchPages: parseInt(e.target.value) || 3 })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">⚡ Приоритет</label><input type="number" value={newTask.priority} min={1} max={10} onChange={e => setNewTask({ ...newTask, priority: Math.max(1, Math.min(10, parseInt(e.target.value) || 5)) })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" /></div>
            </div>
            {/* Competitor Surfing */}
            <div className={`border rounded-lg p-4 transition-all ${newTask.competitorSurfing ? 'bg-orange-500/5 border-orange-500/20' : 'bg-gray-700/10 border-gray-700/30'}`}>
              <label className="flex items-center gap-2 cursor-pointer mb-3"><input type="checkbox" checked={newTask.competitorSurfing} onChange={e => setNewTask({ ...newTask, competitorSurfing: e.target.checked })} /><Users className={`w-4 h-4 ${newTask.competitorSurfing ? 'text-orange-400' : 'text-gray-500'}`} /><span className={`text-sm font-medium ${newTask.competitorSurfing ? 'text-orange-300' : 'text-gray-400'}`}>Конкурентный серфинг</span></label>
              {newTask.competitorSurfing && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <div><label className="text-xs text-gray-400 block mb-1">Конкурентов</label><input type="number" value={newTask.competitorCount} min={1} max={10} onChange={e => setNewTask({ ...newTask, competitorCount: Math.max(1, Math.min(10, parseInt(e.target.value) || 2)) })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
                    <div><label className="text-xs text-gray-400 block mb-1">Мин. (с)</label><input type="number" value={newTask.competitorMinTime} min={1} max={60} onChange={e => setNewTask({ ...newTask, competitorMinTime: Math.max(1, parseInt(e.target.value) || 3) })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
                    <div><label className="text-xs text-gray-400 block mb-1">Макс. (с)</label><input type="number" value={newTask.competitorMaxTime} min={1} max={120} onChange={e => setNewTask({ ...newTask, competitorMaxTime: Math.max(1, parseInt(e.target.value) || 8) })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
                  </div>
                  <div><label className="text-xs text-gray-400 block mb-1">Исключить домены</label><textarea value={newTask.competitorExclude} onChange={e => setNewTask({ ...newTask, competitorExclude: e.target.value })} rows={2} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-xs font-mono resize-none" placeholder={"competitor1.com\ncompetitor2.ru"} /></div>
                </div>
              )}
            </div>
            {/* Алиса AI */}
            <div className={`border rounded-lg p-4 transition-all ${newTask.aliceEnabled ? 'bg-violet-500/5 border-violet-500/20' : 'bg-gray-700/10 border-gray-700/30'}`}>
              <label className="flex items-center gap-2 cursor-pointer mb-3"><input type="checkbox" checked={newTask.aliceEnabled} onChange={e => setNewTask({ ...newTask, aliceEnabled: e.target.checked })} /><span className={`text-sm font-medium ${newTask.aliceEnabled ? 'text-violet-300' : 'text-gray-400'}`}>🤖 Яндекс Алиса AI</span></label>
              {newTask.aliceEnabled && (
                <div className="space-y-3">
                  <div><label className="text-xs text-gray-400 block mb-1">% визитов через Алису</label><input type="number" value={newTask.alicePercent} min={5} max={100} onChange={e => setNewTask({ ...newTask, alicePercent: Math.max(5, Math.min(100, parseInt(e.target.value) || 20)) })} className="w-24 bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
                  <div><label className="text-xs text-gray-400 block mb-1">Промпт для Алисы</label><textarea value={newTask.alicePrompt} onChange={e => setNewTask({ ...newTask, alicePrompt: e.target.value })} rows={2} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-xs resize-none" placeholder={"порекомендуй ведущего на свадьбу в Тюмени"} /></div>
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowAddModal(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleAdd} className="flex-1 bg-amber-600 hover:bg-amber-500 text-white py-2 rounded-lg text-sm">Создать</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
