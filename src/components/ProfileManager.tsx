import React, { useState } from 'react';
import { useAppStore, INTENT_PROFILES, IntentType, ProfileGender, ProfileAgeGroup, UserAgentProfile } from '../store/appStore';
import { AntidetectCheckModal } from './AntidetectCheckModal';
import { Users, Plus, Trash2, Upload, Shield, Play, Square, Timer, Cookie, Loader2, Eye, Search, Download } from 'lucide-react';

export const ProfileManager: React.FC = () => {
  const {
    profiles, proxies, removeProfile, importUserAgents,
    generateProfiles, clearProfiles, releaseFromSandbox, behaviorSettings,
    startWarmupForProfiles, stopWarmup, warmupStatus, addLog, apiSettings, updateProfile
  } = useAppStore();

  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [generateCount, setGenerateCount] = useState(5);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [checkProfileId, setCheckProfileId] = useState<string | null>(null);
  const [validatingIds, setValidatingIds] = useState<Set<string>>(new Set());

  const checkProfile = profiles.find(p => p.id === checkProfileId) || null;

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const eligibleProfileIds = profiles
    .filter(p => p.warmupCount < behaviorSettings.warmupSitesCount && p.status !== 'working' && p.status !== 'sandbox')
    .map(p => p.id);

  const selectAll = () => {
    if (selectedIds.size === eligibleProfileIds.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(eligibleProfileIds));
  };

  const handleImport = () => {
    if (!importText.trim()) return;
    importUserAgents(importText);
    setImportText('');
    setShowImportModal(false);
  };

  // === ЭКСПОРТ ===
  const getExportProfiles = () => {
    if (selectedIds.size > 0) return profiles.filter(p => selectedIds.has(p.id));
    return profiles;
  };

  const exportTxt = () => {
    const data = getExportProfiles();
    const lines = data.map(p => {
      const parts = [p.userAgent];
      if (p.name) parts.push(`# ${p.name}`);
      if (p.gender && p.gender !== 'unknown') parts.push(`# ${p.gender === 'male' ? 'М' : 'Ж'}`);
      if (p.ageGroup && p.ageGroup !== 'unknown') parts.push(`# ${p.ageGroup}`);
      if (p.intentType && p.intentType !== 'mixed') parts.push(`# ${p.intentType}`);
      return parts.join(' ');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `profiles-${data.length}-${new Date().toISOString().slice(0,10)}.txt`;
    a.click(); URL.revokeObjectURL(url);
    addLog({ level: 'success', message: `💾 Экспорт TXT: ${data.length} профилей` });
  };

  const exportJson = () => {
    const data = getExportProfiles().map(p => ({
      userAgent: p.userAgent, resolution: p.resolution, language: p.language, platform: p.platform,
      gender: p.gender, ageGroup: p.ageGroup, name: p.name, intentType: p.intentType,
      warmupCount: p.warmupCount, totalVisits: p.totalVisits, status: p.status,
      cookies: p.cookies.length, diskCookiesCount: p.diskCookiesCount,
    }));
    const blob = new Blob([JSON.stringify({ version: '4.0', count: data.length, exportedAt: new Date().toISOString(), profiles: data }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `profiles-${data.length}-${new Date().toISOString().slice(0,10)}.json`;
    a.click(); URL.revokeObjectURL(url);
    addLog({ level: 'success', message: `💾 Экспорт JSON: ${data.length} профилей` });
  };

  // === ИМПОРТ ИЗ ФАЙЛА ===
  const importFromFile = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.txt,.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      const ext = file.name.split('.').pop()?.toLowerCase();

      if (ext === 'json') {
        try {
          const data = JSON.parse(text);
          const items = data.profiles || data;
          if (!Array.isArray(items)) { addLog({ level: 'error', message: '❌ JSON: ожидается массив profiles' }); return; }
          const uas = items.map((p: any) => p.userAgent || p.ua || p).filter((u: any) => typeof u === 'string' && u.length > 10);
          if (uas.length === 0) { addLog({ level: 'error', message: '❌ JSON: не найдены User-Agent строки' }); return; }
          importUserAgents(uas.join('\n'));
          // Обновляем доп. поля из JSON
          const { profiles: currentProfiles } = useAppStore.getState();
          const newProfiles = currentProfiles.slice(-uas.length);
          items.forEach((item: any, i: number) => {
            if (newProfiles[i] && typeof item === 'object') {
              const updates: any = {};
              if (item.gender) updates.gender = item.gender;
              if (item.ageGroup) updates.ageGroup = item.ageGroup;
              if (item.name) updates.name = item.name;
              if (item.intentType) updates.intentType = item.intentType;
              if (item.resolution) updates.resolution = item.resolution;
              if (item.language) updates.language = item.language;
              if (Object.keys(updates).length > 0) updateProfile(newProfiles[i].id, updates);
            }
          });
          addLog({ level: 'success', message: `📂 Импорт JSON: ${uas.length} профилей из ${file.name}` });
        } catch (err) { addLog({ level: 'error', message: `❌ Ошибка JSON: ${err}` }); }
      } else {
        // TXT — по одному UA на строку
        const lines = text.split('\n').map(l => l.split('#')[0].trim()).filter(l => l.length > 10);
        if (lines.length === 0) { addLog({ level: 'error', message: '❌ TXT пустой' }); return; }
        importUserAgents(lines.join('\n'));
        addLog({ level: 'success', message: `📂 Импорт TXT: ${lines.length} профилей из ${file.name}` });
      }
    };
    input.click();
  };

  // Валидация одного UA через WhatIsMyBrowser
  const validateUA = async (profileId: string) => {
    const api = (window as any).electronAPI;
    if (!api?.isElectron) { addLog({ level: 'warn', message: '⚠️ Только Desktop' }); return; }
    if (!apiSettings.whatismybrowserApiKey) { addLog({ level: 'error', message: '❌ Нужен API ключ WhatIsMyBrowser (API)' }); return; }

    const profile = profiles.find(p => p.id === profileId);
    if (!profile) return;

    setValidatingIds(prev => new Set(prev).add(profileId));
    try {
      const result = await api.validateUserAgent(apiSettings.whatismybrowserApiKey, profile.userAgent);
      if (result.success) {
        updateProfile(profileId, {
          validation: { status: result.status, reason: result.reason, details: result.details || null, checkedAt: Date.now() },
        });
        addLog({ level: result.status === 'valid' ? 'success' : 'warn', message: `${result.status === 'valid' ? '✅' : '⚠️'} UA [${profileId.slice(0,6)}]: ${result.status} — ${result.reason}` });
      } else {
        const errMsg = result.error || '';
        if (errMsg.toLowerCase().includes('parsed')) {
          updateProfile(profileId, { validation: { status: 'valid', reason: errMsg, details: null, checkedAt: Date.now() } });
          addLog({ level: 'success', message: `✅ UA [${profileId.slice(0,6)}]: valid — ${errMsg}` });
        } else {
          addLog({ level: 'error', message: `❌ WhatIsMyBrowser: ${errMsg}` });
        }
      }
    } catch (e: any) { addLog({ level: 'error', message: `❌ ${e.message}` }); }
    finally { setValidatingIds(prev => { const n = new Set(prev); n.delete(profileId); return n; }); }
  };

  // Пакетная валидация
  const validateSelected = async () => {
    for (const id of Array.from(selectedIds)) {
      await validateUA(id);
      await new Promise(r => setTimeout(r, 1000)); // rate limit
    }
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; color: string }> = {
      'new': { label: 'Новый', color: 'bg-gray-500/20 text-gray-400' },
      'warming': { label: 'Нагул', color: 'bg-orange-500/20 text-orange-400' },
      'sandbox': { label: 'Песочница', color: 'bg-yellow-500/20 text-yellow-400' },
      'ready': { label: 'Готов', color: 'bg-emerald-500/20 text-emerald-400' },
      'working': { label: 'Работает', color: 'bg-blue-500/20 text-blue-400' },
    };
    const s = map[status] || map['new'];
    return <span className={`text-xs px-2 py-0.5 rounded-full ${s.color}`}>{s.label}</span>;
  };

  const getProxyLabel = (proxyId: string | null) => {
    if (!proxyId) return <span className="text-gray-600 text-xs">—</span>;
    const proxy = proxies.find(p => p.id === proxyId);
    if (!proxy) return <span className="text-red-400 text-xs">удалён</span>;
    return <span className="text-gray-300 text-xs font-mono">{proxy.address}:{proxy.port}</span>;
  };

  const formatRemaining = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours}ч ${minutes % 60}м` : `${minutes}м`;
  };

  const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI?.isElectron;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Users className="w-6 h-6 text-blue-400" /> Профили</h1>
          <p className="text-gray-400 text-sm mt-1">User-Agent профили, нагул, валидация и антидетект</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowImportModal(true)} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-xs"><Upload className="w-3.5 h-3.5" /> Текст</button>
          <button onClick={importFromFile} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-xs"><Upload className="w-3.5 h-3.5" /> Файл</button>
          <button onClick={exportJson} className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-2 rounded-lg text-xs"><Download className="w-3.5 h-3.5" /> JSON</button>
          <button onClick={exportTxt} className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-2 rounded-lg text-xs"><Download className="w-3.5 h-3.5" /> TXT</button>
          <div className="flex items-center gap-1 bg-gray-700 rounded-lg px-2">
            <input type="number" value={generateCount} onChange={e => setGenerateCount(Math.max(1, parseInt(e.target.value) || 1))} min={1} max={100} className="w-14 bg-transparent border-none text-white text-sm focus:outline-none py-2 text-center" />
            <button onClick={() => generateProfiles(generateCount)} className="flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded text-xs"><Plus className="w-3 h-3" /> Генерировать</button>
          </div>
        </div>
      </div>

      {/* Warmup + Validation Controls */}
      {profiles.length > 0 && (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h3 className="text-white text-sm font-medium">Действия</h3>
              {warmupStatus.isRunning && (
                <span className="text-xs text-orange-400 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />{warmupStatus.completedCount}/{warmupStatus.totalCount}</span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={selectAll} className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded bg-gray-700 hover:bg-gray-600">
                {selectedIds.size === eligibleProfileIds.length ? 'Снять' : 'Выбрать все'}
              </button>

              {/* Нагул */}
              {!warmupStatus.isRunning ? (
                <button onClick={() => startWarmupForProfiles(Array.from(selectedIds))} disabled={selectedIds.size === 0}
                  className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-3 py-1.5 rounded-lg text-xs">
                  <Play className="w-3.5 h-3.5" /> Нагул ({selectedIds.size})
                </button>
              ) : (
                <button onClick={stopWarmup} className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs">
                  <Square className="w-3.5 h-3.5" /> Стоп нагул
                </button>
              )}

              {/* Валидация UA */}
              <button onClick={validateSelected} disabled={selectedIds.size === 0 || !isElectron || !apiSettings.whatismybrowserApiKey}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-3 py-1.5 rounded-lg text-xs"
                title={!apiSettings.whatismybrowserApiKey ? 'Нужен API ключ WhatIsMyBrowser (API)' : ''}>
                <Eye className="w-3.5 h-3.5" /> Валидация ({selectedIds.size})
              </button>

              {/* Массовая смена intent */}
              {selectedIds.size > 0 && (
                <select onChange={e => {
                  if (!e.target.value) return;
                  Array.from(selectedIds).forEach(id => updateProfile(id, { intentType: e.target.value as IntentType }));
                  addLog({ level: 'success', message: `🎯 Намерение "${INTENT_PROFILES[e.target.value as IntentType]?.label}" для ${selectedIds.size} профилей` });
                  e.target.value = '';
                }} className="bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-xs">
                  <option value="">🎯 Намерение...</option>
                  {Object.values(INTENT_PROFILES).map(ip => (
                    <option key={ip.type} value={ip.type}>{ip.icon} {ip.label}</option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profiles Table */}
      {profiles.length === 0 ? (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-12 text-center">
          <Users className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-400 font-medium">Нет профилей</p>
          <p className="text-gray-600 text-sm mt-1">Генерируйте или импортируйте User-Agent профили</p>
        </div>
      ) : (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700/50">
            <span className="text-sm text-gray-400">Всего: {profiles.length}</span>
            <button onClick={clearProfiles} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"><Trash2 className="w-3 h-3" /> Удалить все</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700/50 text-gray-400 text-xs">
                  <th className="text-left px-3 py-2 w-8">✓</th>
                  <th className="text-left px-3 py-2">User-Agent</th>
                  <th className="text-left px-3 py-2">Прокси</th>
                  <th className="text-left px-3 py-2">Cookies</th>
                  <th className="text-left px-3 py-2">Нагул</th>
                  <th className="text-left px-3 py-2">Персона</th>
                  <th className="text-left px-3 py-2">Намерение</th>
                  <th className="text-left px-3 py-2">Статус</th>
                  <th className="text-left px-3 py-2">Валидация</th>
                  <th className="text-left px-3 py-2">Действия</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map(profile => {
                  const isEligible = eligibleProfileIds.includes(profile.id);
                  const isSelected = selectedIds.has(profile.id);
                  const isSandbox = profile.status === 'sandbox' && profile.sandboxUntil;
                  const remaining = isSandbox ? profile.sandboxUntil! - Date.now() : 0;
                  const isValidating = validatingIds.has(profile.id);

                  return (
                    <tr key={profile.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-3 py-2">
                        <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(profile.id)} disabled={!isEligible || warmupStatus.isRunning} className="rounded border-gray-600 bg-gray-700 disabled:opacity-30" />
                      </td>
                      <td className="px-3 py-2">
                        <div>
                          <p className="text-gray-300 text-xs font-mono truncate max-w-xs">{profile.userAgent.length > 55 ? profile.userAgent.slice(0, 55) + '...' : profile.userAgent}</p>
                          <p className="text-gray-600 text-[10px]">{profile.language} · {profile.platform} · {profile.resolution}</p>
                        </div>
                      </td>
                      <td className="px-3 py-2">{getProxyLabel(profile.proxyId)}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-400 flex items-center gap-1"><Cookie className="w-3 h-3" /> {profile.cookies.length}</span>
                          <span className={`text-xs ${profile.totalVisits > 0 ? 'text-emerald-400' : 'text-gray-600'}`}>{profile.totalVisits || 0} виз.</span>
                        </div>
                      </td>
                      <td className="px-3 py-2"><span className="text-xs text-gray-400">{profile.warmupCount}/{behaviorSettings.warmupSitesCount}</span></td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs">{(profile.gender || 'unknown') === 'male' ? '👨' : (profile.gender || 'unknown') === 'female' ? '👩' : '👤'}</span>
                          <div>
                            <p className="text-xs text-white leading-tight">{profile.name || '—'}</p>
                            <p className="text-[10px] text-gray-500 leading-tight">
                              <select value={profile.gender || 'unknown'} onChange={e => updateProfile(profile.id, { gender: e.target.value as ProfileGender, name: e.target.value === 'male' ? ['Александр','Дмитрий','Максим','Сергей','Андрей'][Math.floor(Math.random()*5)] : e.target.value === 'female' ? ['Анастасия','Мария','Дарья','Анна','Елизавета'][Math.floor(Math.random()*5)] : '' })}
                                className="bg-transparent border-none text-[10px] text-gray-400 p-0 focus:outline-none cursor-pointer">
                                <option value="male">♂ М</option><option value="female">♀ Ж</option><option value="unknown">? —</option>
                              </select>
                              <select value={profile.ageGroup || 'unknown'} onChange={e => updateProfile(profile.id, { ageGroup: e.target.value as ProfileAgeGroup })}
                                className="bg-transparent border-none text-[10px] text-gray-400 p-0 ml-1 focus:outline-none cursor-pointer">
                                <option value="18-24">18-24</option><option value="25-34">25-34</option><option value="35-44">35-44</option><option value="45-54">45-54</option><option value="55+">55+</option><option value="unknown">—</option>
                              </select>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <select value={profile.intentType || 'mixed'}
                          onChange={e => updateProfile(profile.id, { intentType: e.target.value as IntentType })}
                          className="bg-gray-700/50 border border-gray-600/50 rounded px-1.5 py-0.5 text-xs text-gray-300 focus:outline-none focus:border-gray-500 cursor-pointer"
                          style={{ color: INTENT_PROFILES[profile.intentType || 'mixed']?.color }}>
                          {Object.values(INTENT_PROFILES).map(ip => (
                            <option key={ip.type} value={ip.type}>{ip.icon} {ip.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <div className="space-y-0.5">
                          {getStatusBadge(profile.status)}
                          {isSandbox && remaining > 0 && <span className="text-[10px] text-yellow-400 flex items-center gap-0.5"><Timer className="w-3 h-3" />{formatRemaining(remaining)}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {profile.validation ? (
                          <div className="space-y-0.5">
                            <span className={`text-xs font-medium ${
                              profile.validation.status === 'valid' ? 'text-emerald-400' :
                              profile.validation.status === 'abusive' ? 'text-red-400' : 'text-yellow-400'
                            }`}>
                              {profile.validation.status === 'valid' ? '✅' : profile.validation.status === 'abusive' ? '❌' : '⚠️'} {profile.validation.status}
                            </span>
                            {profile.validation.details && (
                              <p className="text-[10px] text-gray-500">{profile.validation.details.browser} {profile.validation.details.os}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-600 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-0.5">
                          {/* Антидетект проверка */}
                          <button onClick={() => setCheckProfileId(profile.id)}
                            className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-emerald-400" title="Проверить профиль (антидетект + валидация)">
                            <Shield className="w-3.5 h-3.5" />
                          </button>
                          {/* Быстрая валидация UA */}
                          <button onClick={() => validateUA(profile.id)} disabled={isValidating || !isElectron}
                            className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-blue-400 disabled:opacity-30" title="Валидация UA (WhatIsMyBrowser)">
                            {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          {/* Песочница */}
                          {profile.status === 'sandbox' && (
                            <button onClick={() => releaseFromSandbox(profile.id)} className="p-1 hover:bg-gray-700 rounded text-yellow-400 hover:text-yellow-300" title="Выпустить"><Play className="w-3.5 h-3.5" /></button>
                          )}
                          {/* Удалить */}
                          <button onClick={() => removeProfile(profile.id)} className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400" title="Удалить"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImportModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Импорт User-Agent</h3>
            <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={10}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none font-mono resize-none" placeholder="По одному User-Agent на строку..." />
            <div className="flex gap-3">
              <button onClick={() => setShowImportModal(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleImport} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-lg text-sm">Импортировать</button>
            </div>
          </div>
        </div>
      )}

      {/* Antidetect Check Modal */}
      <AntidetectCheckModal
        isOpen={!!checkProfileId}
        onClose={() => setCheckProfileId(null)}
        profile={checkProfile}
      />
    </div>
  );
};
