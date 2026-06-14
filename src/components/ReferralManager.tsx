import React, { useMemo, useState } from 'react';
import { useAppStore } from '../store/appStore';
import type { ReferralLink } from '../store/appStore';
import {
  ExternalLink, Plus, Trash2, Link2, Play, Loader2, Globe,
  Users, Image, X, ChevronDown
} from 'lucide-react';

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI;
  return null;
};

interface TestResult {
  referralId: string;
  profileId: string;
  profileShort: string;
  success: boolean;
  error?: string;
  finalUrl?: string;
  screenshot?: string;
  donorScreenshot?: string;
  timeSpent?: number;
  timestamp: number;
}

export const ReferralManager: React.FC = () => {
  const {
    referralLinks, profiles, proxies,
    addReferralLink, removeReferralLink, updateReferralLink, clearReferralLinks, addLog,
  } = useAppStore();

  const [showAddModal, setShowAddModal] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [viewScreenshot, setViewScreenshot] = useState<{ src: string; title: string } | null>(null);
  const [newLink, setNewLink] = useState<Omit<ReferralLink, 'id'>>({
    donorUrl: '', targetDomain: '', linkSelector: '', enabled: true,
  });

  const electronAPI = getElectronAPI();
  const isElectron = !!electronAPI;

  const availableProfiles = useMemo(
    () => profiles.filter(p => p.status === 'new' || p.status === 'ready'),
    [profiles]
  );

  const handleAdd = () => {
    if (!newLink.donorUrl.trim() || !newLink.targetDomain.trim()) {
      addLog({ level: 'error', message: 'Заполните URL донора и домен целевого сайта' }); return;
    }
    addReferralLink({
      donorUrl: newLink.donorUrl.trim(),
      targetDomain: newLink.targetDomain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''),
      linkSelector: (newLink.linkSelector || '').trim(),
      enabled: newLink.enabled,
    });
    setNewLink({ donorUrl: '', targetDomain: '', linkSelector: '', enabled: true });
    setShowAddModal(false);
    addLog({ level: 'success', message: '✅ Реферальная ссылка добавлена' });
  };

  const getProfileForTest = () => {
    if (selectedProfileId) {
      return profiles.find(p => p.id === selectedProfileId);
    }
    return availableProfiles[0] || profiles[0];
  };

  const buildProxy = (profile: any) => {
    const proxy = profile.proxyId ? proxies.find(p => p.id === profile.proxyId) : null;
    return proxy ? { address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type } : null;
  };

  const handleTest = async (referral: ReferralLink) => {
    if (!isElectron) { addLog({ level: 'warn', message: '⚠️ Тест доступен только в Desktop версии' }); return; }
    const profile = getProfileForTest();
    if (!profile) { addLog({ level: 'error', message: '❌ Нет профилей для теста' }); return; }

    setTestingId(referral.id);
    addLog({ level: 'info', message: `🔗 Тест: ${referral.donorUrl} → ${referral.targetDomain}`, profileId: profile.id });

    try {
      const result = await electronAPI.runReferralTask({
        profile: { id: profile.id, userAgent: profile.userAgent, resolution: profile.resolution, language: profile.language },
        referral: { donorUrl: referral.donorUrl, targetDomain: referral.targetDomain, linkSelector: referral.linkSelector || null },
        proxy: buildProxy(profile),
      });

      const testResult: TestResult = {
        referralId: referral.id, profileId: profile.id, profileShort: profile.id.substring(0, 8),
        success: !!result?.success, error: result?.error, finalUrl: result?.finalUrl,
        screenshot: result?.screenshot, donorScreenshot: result?.donorScreenshot,
        timeSpent: result?.timeSpent, timestamp: Date.now(),
      };
      setTestResults(prev => [testResult, ...prev].slice(0, 50));

      if (result?.success) {
        addLog({ level: 'success', message: `✅ Реферальный переход: ${referral.targetDomain} → ${result.finalUrl?.substring(0, 60)}`, profileId: profile.id });
      } else {
        addLog({ level: 'error', message: `❌ Реферальный переход: ${result?.error || 'неизвестная ошибка'}`, profileId: profile.id });
      }
    } catch (e: any) {
      addLog({ level: 'error', message: `❌ ${e.message}`, profileId: profile.id });
    }
    setTestingId(null);
  };

  // === Массовый прогон: все профили через одного донора ===
  const handleBatchRun = async (referral: ReferralLink) => {
    if (!isElectron) { addLog({ level: 'warn', message: '⚠️ Доступно только в Desktop версии' }); return; }
    if (availableProfiles.length === 0) { addLog({ level: 'error', message: '❌ Нет доступных профилей' }); return; }

    setBatchRunning(true);
    const total = availableProfiles.length;
    setBatchProgress({ current: 0, total });
    addLog({ level: 'info', message: `🚀 Массовый прогон: ${total} профилей через ${referral.donorUrl}` });

    for (let i = 0; i < total; i++) {
      const profile = availableProfiles[i];
      setBatchProgress({ current: i + 1, total });

      try {
        const result = await electronAPI.runReferralTask({
          profile: { id: profile.id, userAgent: profile.userAgent, resolution: profile.resolution, language: profile.language },
          referral: { donorUrl: referral.donorUrl, targetDomain: referral.targetDomain, linkSelector: referral.linkSelector || null },
          proxy: buildProxy(profile),
        });

        const testResult: TestResult = {
          referralId: referral.id, profileId: profile.id, profileShort: profile.id.substring(0, 8),
          success: !!result?.success, error: result?.error, finalUrl: result?.finalUrl,
          screenshot: result?.screenshot, donorScreenshot: result?.donorScreenshot,
          timeSpent: result?.timeSpent, timestamp: Date.now(),
        };
        setTestResults(prev => [testResult, ...prev].slice(0, 100));

        addLog({
          level: result?.success ? 'success' : 'warn',
          message: `${result?.success ? '✅' : '⚠️'} [${i + 1}/${total}] ${profile.id.substring(0, 8)}: ${result?.success ? result.finalUrl?.substring(0, 50) : result?.error}`,
          profileId: profile.id,
        });
      } catch (e: any) {
        addLog({ level: 'error', message: `❌ [${i + 1}/${total}] ${profile.id.substring(0, 8)}: ${e.message}` });
      }

      // Пауза между профилями
      if (i < total - 1) await new Promise(r => setTimeout(r, 2000 + Math.random() * 3000));
    }

    addLog({ level: 'success', message: `✅ Массовый прогон завершён: ${total} профилей` });
    setBatchRunning(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ExternalLink className="w-6 h-6 text-pink-400" />Referral Links
          </h1>
          <p className="text-gray-400 text-sm mt-1">Переходы на целевой сайт через сторонние сайты-доноры</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowAddModal(true)} className="flex items-center gap-1.5 bg-pink-600 hover:bg-pink-500 text-white px-4 py-2 rounded-lg text-sm">
            <Plus className="w-4 h-4" /> Добавить
          </button>
          {referralLinks.length > 0 && (
            <button onClick={clearReferralLinks} className="flex items-center gap-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 px-4 py-2 rounded-lg text-sm">
              <Trash2 className="w-4 h-4" /> Очистить
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">Доноров</p>
          <p className="text-lg font-bold text-pink-400">{referralLinks.length}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">Активных</p>
          <p className="text-lg font-bold text-emerald-400">{referralLinks.filter(r => r.enabled).length}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">Профилей</p>
          <p className="text-lg font-bold text-cyan-400">{availableProfiles.length}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">Тестов</p>
          <p className="text-lg font-bold text-amber-400">{testResults.length}</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">Режим</p>
          <p className="text-lg font-bold text-gray-300">{isElectron ? 'Desktop' : 'Web'}</p>
        </div>
      </div>

      {/* Выбор профиля для теста */}
      {isElectron && profiles.length > 0 && (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <Users className="w-4 h-4 text-blue-400" />
            <label className="text-sm text-gray-400">Профиль для теста:</label>
            <div className="relative flex-1 max-w-md">
              <select
                value={selectedProfileId}
                onChange={e => setSelectedProfileId(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-pink-500 focus:outline-none appearance-none pr-8"
              >
                <option value="">Автовыбор (первый доступный)</option>
                {profiles.map(p => (
                  <option key={p.id} value={p.id}>
                    [{p.status}] {p.id.substring(0, 8)} — {p.userAgent.substring(0, 50)}...
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-gray-500 absolute right-2 top-2.5 pointer-events-none" />
            </div>
          </div>
        </div>
      )}

      {/* Batch progress */}
      {batchRunning && (
        <div className="bg-pink-500/10 border border-pink-500/30 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2"><Loader2 className="w-4 h-4 text-pink-400 animate-spin" /><span className="text-pink-400 font-medium text-sm">Массовый прогон...</span></div>
            <span className="text-sm text-gray-400">{batchProgress.current}/{batchProgress.total}</span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
            <div className="h-full bg-pink-500 transition-all duration-300 rounded-full" style={{ width: `${batchProgress.total > 0 ? (batchProgress.current / batchProgress.total) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {!isElectron && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4 text-yellow-200 text-sm">
          Тестирование реферальных переходов работает только в Desktop версии через Electron/Puppeteer.
        </div>
      )}

      {/* Links List */}
      {referralLinks.length === 0 ? (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-12 text-center">
          <ExternalLink className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-400 font-medium">Нет донорских страниц</p>
          <p className="text-gray-600 text-sm mt-1">Добавьте страницу-донор, где есть ссылка на целевой сайт</p>
        </div>
      ) : (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700/50">
                <th className="text-left px-4 py-3 text-gray-400 font-medium">Донор</th>
                <th className="text-left px-4 py-3 text-gray-400 font-medium">Целевой домен</th>
                <th className="text-left px-4 py-3 text-gray-400 font-medium">CSS-селектор</th>
                <th className="text-left px-4 py-3 text-gray-400 font-medium">Статус</th>
                <th className="text-left px-4 py-3 text-gray-400 font-medium">Действия</th>
              </tr>
            </thead>
            <tbody>
              {referralLinks.map(referral => (
                <tr key={referral.id} className="border-b border-gray-700/30 hover:bg-gray-700/20">
                  <td className="px-4 py-3"><div className="flex items-start gap-2"><Globe className="w-4 h-4 text-pink-400 mt-0.5 shrink-0" /><span className="text-white text-xs break-all">{referral.donorUrl}</span></div></td>
                  <td className="px-4 py-3"><div className="flex items-center gap-2"><Link2 className="w-4 h-4 text-cyan-400 shrink-0" /><span className="text-cyan-300 text-xs font-mono">{referral.targetDomain}</span></div></td>
                  <td className="px-4 py-3">
                    {referral.linkSelector ? (<span className="text-gray-300 text-xs font-mono">{referral.linkSelector}</span>) : (<span className="text-gray-600 text-xs">a[href*="{referral.targetDomain}"]</span>)}
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => updateReferralLink(referral.id, { enabled: !referral.enabled })}
                      className={`text-xs px-2 py-1 rounded-full ${referral.enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-700 text-gray-500'}`}>
                      {referral.enabled ? 'Активна' : 'Выключена'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      {/* Тест одного профиля */}
                      <button onClick={() => handleTest(referral)}
                        disabled={!referral.enabled || testingId === referral.id || !isElectron || batchRunning}
                        className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-emerald-400 disabled:opacity-30" title="Тест (1 профиль)">
                        {testingId === referral.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      {/* Массовый прогон */}
                      <button onClick={() => handleBatchRun(referral)}
                        disabled={!referral.enabled || !isElectron || batchRunning || availableProfiles.length === 0}
                        className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-pink-400 disabled:opacity-30" title={`Массовый прогон (${availableProfiles.length} профилей)`}>
                        <Users className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => removeReferralLink(referral.id)}
                        className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400" title="Удалить">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Test Results */}
      {testResults.length > 0 && (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-gray-700/50 flex items-center justify-between">
            <h3 className="text-white font-semibold text-sm flex items-center gap-2">
              <Image className="w-4 h-4 text-cyan-400" /> Результаты тестов ({testResults.length})
            </h3>
            <button onClick={() => setTestResults([])} className="text-xs text-gray-500 hover:text-red-400">Очистить</button>
          </div>
          <div className="max-h-[400px] overflow-y-auto divide-y divide-gray-700/30">
            {testResults.map((r, i) => (
              <div key={i} className="px-4 py-3 hover:bg-gray-700/20">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${r.success ? 'bg-emerald-400' : 'bg-red-400'}`} />
                    <span className="text-xs text-gray-400 font-mono">{r.profileShort}</span>
                    <span className={`text-xs ${r.success ? 'text-emerald-400' : 'text-red-400'}`}>
                      {r.success ? `✅ ${r.timeSpent}с` : `❌ ${r.error?.substring(0, 40)}`}
                    </span>
                  </div>
                  <span className="text-xs text-gray-600">{new Date(r.timestamp).toLocaleTimeString('ru-RU')}</span>
                </div>
                {r.finalUrl && (
                  <p className="text-xs text-cyan-400 font-mono truncate mt-1" title={r.finalUrl}>→ {r.finalUrl}</p>
                )}
                <div className="flex gap-2 mt-2">
                  {r.donorScreenshot && (
                    <button onClick={() => setViewScreenshot({ src: r.donorScreenshot!, title: 'Скриншот донора' })}
                      className="text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 px-2.5 py-1 rounded flex items-center gap-1">
                      <Image className="w-3 h-3" /> Донор
                    </button>
                  )}
                  {r.screenshot && (
                    <button onClick={() => setViewScreenshot({ src: r.screenshot!, title: `Целевой сайт: ${r.finalUrl?.substring(0, 50)}` })}
                      className="text-xs bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 px-2.5 py-1 rounded flex items-center gap-1">
                      <Image className="w-3 h-3" /> Целевой
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Screenshot Viewer */}
      {viewScreenshot && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setViewScreenshot(null)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl max-w-5xl max-h-[90vh] w-full overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h3 className="text-white font-semibold text-sm">{viewScreenshot.title}</h3>
              <button onClick={() => setViewScreenshot(null)} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-2 max-h-[80vh] overflow-auto">
              <img src={`data:image/jpeg;base64,${viewScreenshot.src}`} alt="Screenshot" className="w-full rounded-lg border border-gray-700" />
            </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowAddModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-xl space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Добавить донорскую ссылку</h3>
            <div>
              <label className="text-sm text-gray-400 block mb-1">URL страницы-донора</label>
              <input value={newLink.donorUrl} onChange={e => setNewLink({ ...newLink, donorUrl: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-pink-500 focus:outline-none"
                placeholder="https://example.com/page-with-link" />
            </div>
            <div>
              <label className="text-sm text-gray-400 block mb-1">Домен целевого сайта</label>
              <input value={newLink.targetDomain} onChange={e => setNewLink({ ...newLink, targetDomain: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-pink-500 focus:outline-none"
                placeholder="event72.ru" />
            </div>
            <div>
              <label className="text-sm text-gray-400 block mb-1">CSS-селектор ссылки (опционально)</label>
              <input value={newLink.linkSelector} onChange={e => setNewLink({ ...newLink, linkSelector: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-pink-500 focus:outline-none font-mono"
                placeholder="a.read-more, .post-card__link, #article a[target]" />
              <p className="text-xs text-gray-600 mt-1">Если оставить пустым, поиск пойдёт по a[href*="targetDomain"]</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" checked={newLink.enabled} onChange={e => setNewLink({ ...newLink, enabled: e.target.checked })} />
              Активна сразу после создания
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-gray-400 hover:text-white text-sm">Отмена</button>
              <button onClick={handleAdd} className="px-4 py-2 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-sm">Добавить</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
