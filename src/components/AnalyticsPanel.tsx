import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store/appStore';
import {
  BarChart3, TrendingUp, Download, Upload, RotateCcw, Calendar,
  ArrowUp, ArrowDown, Activity, Clock, Server, Users, Zap
} from 'lucide-react';

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

const formatTime = (seconds: number): string => {
  if (seconds < 60) return `${seconds}с`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}м`;
  return `${Math.floor(seconds / 3600)}ч ${Math.floor((seconds % 3600) / 60)}м`;
};

// Простой bar chart на CSS
const MiniChart: React.FC<{ data: number[]; labels: string[]; color: string; height?: number }> = ({ data, labels, color, height = 100 }) => {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-1" style={{ height }}>
      {data.map((val, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <span className="text-[9px] text-gray-500">{val > 0 ? val : ''}</span>
          <div className="w-full rounded-t transition-all" style={{
            height: `${Math.max((val / max) * (height - 20), val > 0 ? 3 : 0)}px`,
            backgroundColor: color,
            opacity: i === data.length - 1 ? 1 : 0.6 + (i / data.length) * 0.4,
          }} />
          <span className="text-[8px] text-gray-600 truncate w-full text-center">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
};

export const AnalyticsPanel: React.FC = () => {
  const store = useAppStore();
  const { proxies, profiles, tasks, exportConfig, importConfig, addLog,
    apiSettings, updateApiSettings, sendTelegramNotification
  } = store;
  const statistics = store.statistics || { totalVisits: 0, todayVisits: 0, todayDate: null, totalTimeSpent: 0, dailyHistory: [], consecutiveErrors: 0 } as any;
  const autoRotateUA = store.autoRotateUA || false;
  const rotateUAInterval = store.rotateUAInterval || 20;
  const setAutoRotateUA = store.setAutoRotateUA;
  const [importText, setImportText] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);

  // Последние 14 дней из dailyHistory
  const chartData = useMemo(() => {
    const days: { date: string; visits: number; errors: number }[] = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const hist = (statistics.dailyHistory || []).find(h => h.date === dateStr);
      days.push({
        date: dateStr,
        visits: dateStr === statistics.todayDate ? statistics.todayVisits : (hist?.visits || 0),
        errors: hist?.errors || 0,
      });
    }
    return days;
  }, [statistics]);

  const totalProxyTraffic = proxies.reduce((sum, p) => sum + (p.traffic?.totalBytes || 0), 0);
  const activeProxies = proxies.filter(p => p.status === 'active').length;
  const readyProfiles = profiles.filter(p => p.status === 'ready').length;
  const enabledTasks = tasks.filter(t => t.enabled).length;
  const avgVisitsPerDay = chartData.filter(d => d.visits > 0).length > 0
    ? Math.round(chartData.reduce((s, d) => s + d.visits, 0) / Math.max(chartData.filter(d => d.visits > 0).length, 1))
    : 0;

  const handleExport = () => {
    const json = exportConfig();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `trafficbot-config-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    addLog({ level: 'success', message: '💾 Конфигурация экспортирована' });
  };

  const handleImport = () => {
    if (!importText.trim()) return;
    importConfig(importText);
    setImportText('');
    setShowImportModal(false);
  };

  const handleImportFile = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      importConfig(text);
    };
    input.click();
  };

  const testTelegram = async () => {
    setTestingTelegram(true);
    await sendTelegramNotification(`✅ <b>TrafficBot Pro</b>\nТест уведомлений\n📊 Визитов сегодня: ${statistics.todayVisits}\n🕐 ${new Date().toLocaleString('ru-RU')}`);
    addLog({ level: 'success', message: '📨 Тестовое уведомление отправлено' });
    setTestingTelegram(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-cyan-400" /> Аналитика и настройки
          </h1>
          <p className="text-gray-400 text-sm mt-1">Статистика, графики, экспорт/импорт, уведомления</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs"><Download className="w-3.5 h-3.5" /> Экспорт</button>
          <button onClick={handleImportFile} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-xs"><Upload className="w-3.5 h-3.5" /> Импорт</button>
        </div>
      </div>

      {/* Сводка */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 flex items-center justify-center gap-1"><TrendingUp className="w-3 h-3" /> Всего визитов</p>
          <p className="text-xl font-bold text-white mt-1">{statistics.totalVisits}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 flex items-center justify-center gap-1"><Calendar className="w-3 h-3" /> Сегодня</p>
          <p className="text-xl font-bold text-cyan-400 mt-1">{statistics.todayVisits || 0}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 flex items-center justify-center gap-1"><Activity className="w-3 h-3" /> Ср. в день</p>
          <p className="text-xl font-bold text-emerald-400 mt-1">{avgVisitsPerDay}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 flex items-center justify-center gap-1"><Clock className="w-3 h-3" /> Время</p>
          <p className="text-xl font-bold text-amber-400 mt-1">{formatTime(statistics.totalTimeSpent)}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 flex items-center justify-center gap-1"><Server className="w-3 h-3" /> Трафик</p>
          <p className="text-xl font-bold text-purple-400 mt-1">{formatBytes(totalProxyTraffic)}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 flex items-center justify-center gap-1"><Users className="w-3 h-3" /> Активно</p>
          <p className="text-lg font-bold text-white mt-1">{readyProfiles}👤 {activeProxies}🌐 {enabledTasks}📋</p>
        </div>
      </div>

      {/* График визитов за 14 дней */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-cyan-400" /> Визиты за 14 дней</h3>
        <MiniChart
          data={chartData.map(d => d.visits)}
          labels={chartData.map(d => { const dt = new Date(d.date); return `${dt.getDate()}.${dt.getMonth()+1}`; })}
          color="#06b6d4"
          height={120}
        />
        {chartData.some(d => d.errors > 0) && (
          <div className="mt-3">
            <p className="text-xs text-gray-500 mb-2">Ошибки:</p>
            <MiniChart
              data={chartData.map(d => d.errors)}
              labels={chartData.map(d => { const dt = new Date(d.date); return `${dt.getDate()}.${dt.getMonth()+1}`; })}
              color="#ef4444"
              height={50}
            />
          </div>
        )}
      </div>

      {/* Таблица истории по дням */}
      {(statistics.dailyHistory || []).length > 0 && (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-700/30">
            <h3 className="text-white font-semibold text-sm flex items-center gap-2"><Calendar className="w-4 h-4 text-gray-400" /> История по дням</h3>
          </div>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-gray-700/50 text-gray-400">
                <th className="text-left px-4 py-2">Дата</th>
                <th className="text-right px-4 py-2">Визиты</th>
                <th className="text-right px-4 py-2">Прокси</th>
                <th className="text-right px-4 py-2">Ошибки</th>
              </tr></thead>
              <tbody>
                {(statistics.dailyHistory || []).slice(0, 30).map(day => (
                  <tr key={day.date} className="border-b border-gray-800/30 hover:bg-gray-800/30">
                    <td className="px-4 py-1.5 text-gray-300">{new Date(day.date).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', weekday: 'short' })}</td>
                    <td className="px-4 py-1.5 text-right text-white font-medium">{day.visits}</td>
                    <td className="px-4 py-1.5 text-right text-gray-400">{day.proxiesUsed}</td>
                    <td className={`px-4 py-1.5 text-right ${day.errors > 0 ? 'text-red-400' : 'text-gray-600'}`}>{day.errors || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Авторотация UA */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><RotateCcw className="w-4 h-4 text-amber-400" /> Авторотация User-Agent</h3>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={autoRotateUA} onChange={e => setAutoRotateUA(e.target.checked)} />
            <span className={`text-sm ${autoRotateUA ? 'text-amber-300' : 'text-gray-400'}`}>Автоматически менять UA</span>
          </label>
          {autoRotateUA && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Каждые</span>
              <input type="number" value={rotateUAInterval} min={5} max={100}
                onChange={e => setAutoRotateUA(true, Math.max(5, parseInt(e.target.value) || 20))}
                className="w-16 bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-sm text-center" />
              <span className="text-xs text-gray-500">визитов</span>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-600 mt-2">При каждом N-ном визите профиль получает новый случайный User-Agent. Снижает детекцию по фингерпринту.</p>
      </div>

      {/* Telegram уведомления */}
      <div className={`bg-gray-800/50 border rounded-xl p-5 ${apiSettings.telegramEnabled ? 'border-blue-500/30' : 'border-gray-700/50'}`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold flex items-center gap-2"><Zap className="w-4 h-4 text-blue-400" /> Telegram уведомления</h3>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={apiSettings.telegramEnabled} onChange={e => updateApiSettings({ telegramEnabled: e.target.checked })} />
            <span className={`text-xs ${apiSettings.telegramEnabled ? 'text-blue-400' : 'text-gray-500'}`}>{apiSettings.telegramEnabled ? 'Вкл' : 'Выкл'}</span>
          </label>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-gray-400 block mb-1">Bot Token</label>
              <input value={apiSettings.telegramBotToken} onChange={e => updateApiSettings({ telegramBotToken: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-xs font-mono" placeholder="123456:ABC-DEF..." /></div>
            <div><label className="text-xs text-gray-400 block mb-1">Chat ID</label>
              <input value={apiSettings.telegramChatId} onChange={e => updateApiSettings({ telegramChatId: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-xs font-mono" placeholder="-1001234567890" /></div>
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer"><input type="checkbox" checked={apiSettings.telegramOnError} onChange={e => updateApiSettings({ telegramOnError: e.target.checked })} /> При ошибках</label>
            <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer"><input type="checkbox" checked={apiSettings.telegramOnComplete} onChange={e => updateApiSettings({ telegramOnComplete: e.target.checked })} /> При завершении</label>
            <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer"><input type="checkbox" checked={apiSettings.telegramOnDailyReport} onChange={e => updateApiSettings({ telegramOnDailyReport: e.target.checked })} /> Дневной отчёт</label>
          </div>

          {apiSettings.telegramBotToken && apiSettings.telegramChatId && (
            <button onClick={testTelegram} disabled={testingTelegram}
              className="text-xs bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-3 py-1.5 rounded">
              {testingTelegram ? '📨 Отправка...' : '📨 Тест уведомления'}
            </button>
          )}

          <p className="text-[10px] text-gray-600">
            1. Создайте бота через @BotFather → получите Token<br/>
            2. Добавьте бота в чат/канал → узнайте Chat ID через @userinfobot
          </p>
        </div>
      </div>

      {/* Экспорт/импорт */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><Download className="w-4 h-4 text-emerald-400" /> Экспорт/Импорт конфигурации</h3>
        <div className="flex gap-3 mb-3">
          <button onClick={handleExport} className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm"><Download className="w-4 h-4" /> Экспорт в файл</button>
          <button onClick={handleImportFile} className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm"><Upload className="w-4 h-4" /> Импорт из файла</button>
          <button onClick={() => setShowImportModal(true)} className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm">📋 Импорт из текста</button>
        </div>
        <p className="text-xs text-gray-500">Экспортируются: прокси, профили, задачи, рефералы, настройки поведения, расписание, статистика. API ключи НЕ экспортируются.</p>
      </div>

      {/* Импорт текст модал */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImportModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Импорт конфигурации</h3>
            <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={10}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-xs font-mono resize-none" placeholder='{"version": "4.2", ...}' />
            <div className="flex gap-3">
              <button onClick={() => setShowImportModal(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleImport} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-2 rounded-lg text-sm">Импортировать</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
