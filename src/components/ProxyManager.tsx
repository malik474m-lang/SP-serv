import React, { useState, useMemo } from 'react';
import { useAppStore, Proxy, ProxyGroup } from '../store/appStore';
import { GEO_LOCALE_MAP } from '../utils/geoLocale';
import {
  Server, Plus, Trash2, RefreshCw, Upload, CheckCircle, XCircle,
  Loader2, Search, Info, FolderPlus, Tag, BarChart3, RotateCcw,
  ChevronDown, ChevronUp, Wifi, ArrowDownToLine, ArrowUpFromLine
} from 'lucide-react';

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI;
  return null;
};

// Форматирование байтов
const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

export const ProxyManager: React.FC = () => {
  const {
    proxies, proxyGroups, addProxy, removeProxy, updateProxy, importProxies, clearProxies,
    checkProxy, checkAllProxies, addLog,
    updateProxyTraffic, resetProxyTraffic, resetAllProxyTraffic,
    addProxyGroup, removeProxyGroup, updateProxyGroup, setProxyGroup, setProxiesGroup,
  } = useAppStore();

  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importType, setImportType] = useState<Proxy['type']>('http');
  const [newProxy, setNewProxy] = useState({ address: '', port: '', login: '', password: '', type: 'http' as Proxy['type'], country: '' });
  const [newGroupName, setNewGroupName] = useState('');
  const [detailedCheck, setDetailedCheck] = useState<Record<string, any>>({});
  const [checkingDetailed, setCheckingDetailed] = useState<string | null>(null);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [selectedProxies, setSelectedProxies] = useState<Set<string>>(new Set());
  const [showTrafficPanel, setShowTrafficPanel] = useState(true);

  // Фильтрация
  const filteredProxies = useMemo(() => {
    if (filterGroup === 'all') return proxies;
    if (filterGroup === 'ungrouped') return proxies.filter(p => !p.groupId);
    return proxies.filter(p => p.groupId === filterGroup);
  }, [proxies, filterGroup]);

  // Статистика по группам
  const groupStats = useMemo(() => {
    const stats: Record<string, { count: number; active: number; totalBytes: number; bytesSent: number; bytesReceived: number; requests: number }> = {};
    // Все прокси
    stats['all'] = { count: proxies.length, active: proxies.filter(p => p.status === 'active').length, totalBytes: 0, bytesSent: 0, bytesReceived: 0, requests: 0 };
    stats['ungrouped'] = { count: 0, active: 0, totalBytes: 0, bytesSent: 0, bytesReceived: 0, requests: 0 };
    proxyGroups.forEach(g => { stats[g.id] = { count: 0, active: 0, totalBytes: 0, bytesSent: 0, bytesReceived: 0, requests: 0 }; });

    proxies.forEach(p => {
      const t = p.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0 };
      stats['all'].totalBytes += t.totalBytes;
      stats['all'].bytesSent += t.bytesSent;
      stats['all'].bytesReceived += t.bytesReceived;
      stats['all'].requests += t.requestCount;

      if (!p.groupId) {
        stats['ungrouped'].count++;
        if (p.status === 'active') stats['ungrouped'].active++;
        stats['ungrouped'].totalBytes += t.totalBytes;
        stats['ungrouped'].bytesSent += t.bytesSent;
        stats['ungrouped'].bytesReceived += t.bytesReceived;
        stats['ungrouped'].requests += t.requestCount;
      } else if (stats[p.groupId]) {
        stats[p.groupId].count++;
        if (p.status === 'active') stats[p.groupId].active++;
        stats[p.groupId].totalBytes += t.totalBytes;
        stats[p.groupId].bytesSent += t.bytesSent;
        stats[p.groupId].bytesReceived += t.bytesReceived;
        stats[p.groupId].requests += t.requestCount;
      }
    });
    return stats;
  }, [proxies, proxyGroups]);

  const handleDetailedCheck = async (proxy: Proxy) => {
    const api = getElectronAPI();
    if (!api) { addLog({ level: 'warn', message: '⚠️ Доступно только в Desktop' }); return; }
    setCheckingDetailed(proxy.id);
    try {
      const r = await api.checkProxyDetailed({ address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type });
      if (r.success) {
        setDetailedCheck(prev => ({ ...prev, [proxy.id]: r }));
        updateProxy(proxy.id, { status: 'active', ip: r.ip, latency: r.latency, country: r.country || proxy.country });
      } else {
        updateProxy(proxy.id, { status: 'inactive' });
      }
    } catch (e: any) { addLog({ level: 'error', message: `❌ ${e.message}` }); }
    setCheckingDetailed(null);
  };

  const handleAdd = () => {
    if (!newProxy.address || !newProxy.port) return;
    addProxy({ ...newProxy, country: newProxy.country || undefined });
    setNewProxy({ address: '', port: '', login: '', password: '', type: 'http', country: '' });
    setShowAddModal(false);
  };

  const handleImport = () => {
    if (!importText.trim()) return;
    importProxies(importText, importType);
    setImportText('');
    setShowImportModal(false);
  };

  const handleAddGroup = () => {
    if (!newGroupName.trim()) return;
    addProxyGroup(newGroupName.trim());
    setNewGroupName('');
    setShowGroupModal(false);
  };

  const handleAssignGroup = (groupId: string | undefined) => {
    if (selectedProxies.size === 0) return;
    setProxiesGroup(Array.from(selectedProxies), groupId);
    setSelectedProxies(new Set());
  };

  const toggleSelect = (id: string) => {
    setSelectedProxies(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const selectAllFiltered = () => {
    if (selectedProxies.size === filteredProxies.length) setSelectedProxies(new Set());
    else setSelectedProxies(new Set(filteredProxies.map(p => p.id)));
  };

  const activeCount = proxies.filter(p => p.status === 'active').length;
  const inactiveCount = proxies.filter(p => p.status === 'inactive').length;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active': return <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />;
      case 'inactive': return <XCircle className="w-3.5 h-3.5 text-red-400" />;
      case 'checking': return <Loader2 className="w-3.5 h-3.5 text-yellow-400 animate-spin" />;
      default: return null;
    }
  };

  const getGroupColor = (groupId?: string) => {
    if (!groupId) return null;
    const group = proxyGroups.find(g => g.id === groupId);
    return group?.color || null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Server className="w-6 h-6 text-purple-400" /> Управление прокси
          </h1>
          <p className="text-gray-400 text-sm mt-1">Прокси, группы и статистика трафика</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowAddModal(true)} className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white px-3 py-2 rounded-lg text-sm"><Plus className="w-4 h-4" /> Добавить</button>
          <button onClick={() => setShowImportModal(true)} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-sm"><Upload className="w-4 h-4" /> Импорт</button>
          <button onClick={() => setShowGroupModal(true)} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-sm"><FolderPlus className="w-4 h-4" /> Группа</button>
          {proxies.length > 0 && (
            <button onClick={checkAllProxies} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-sm"><RefreshCw className="w-4 h-4" /> Проверить</button>
          )}
        </div>
      </div>

      {/* ========== TRAFFIC PANEL ========== */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
        <button onClick={() => setShowTrafficPanel(!showTrafficPanel)}
          className="w-full flex items-center justify-between px-5 py-3 hover:bg-gray-800/80 transition-all">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-cyan-400" />
            <span className="text-white font-semibold text-sm">Статистика трафика</span>
            <span className="text-xs text-gray-500 bg-gray-700/50 px-2 py-0.5 rounded-full">
              {formatBytes(groupStats['all']?.totalBytes || 0)} всего
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={(e) => { e.stopPropagation(); resetAllProxyTraffic(); }} className="text-xs text-gray-500 hover:text-gray-400 flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-700"><RotateCcw className="w-3 h-3" /> Сброс</button>
            {showTrafficPanel ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
          </div>
        </button>

        {showTrafficPanel && (
          <div className="px-5 pb-4 border-t border-gray-700/30">
            {/* Общая статистика */}
            <div className="grid grid-cols-4 gap-3 mt-3 mb-4">
              <div className="bg-gray-900/40 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500 mb-1">Всего трафика</p>
                <p className="text-lg font-bold text-white">{formatBytes(groupStats['all']?.totalBytes || 0)}</p>
              </div>
              <div className="bg-gray-900/40 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500 mb-1 flex items-center justify-center gap-1"><ArrowUpFromLine className="w-3 h-3" /> Отправлено</p>
                <p className="text-lg font-bold text-blue-400">{formatBytes(groupStats['all']?.bytesSent || 0)}</p>
              </div>
              <div className="bg-gray-900/40 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500 mb-1 flex items-center justify-center gap-1"><ArrowDownToLine className="w-3 h-3" /> Получено</p>
                <p className="text-lg font-bold text-emerald-400">{formatBytes(groupStats['all']?.bytesReceived || 0)}</p>
              </div>
              <div className="bg-gray-900/40 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500 mb-1">Запросов</p>
                <p className="text-lg font-bold text-amber-400">{groupStats['all']?.requests || 0}</p>
              </div>
            </div>

            {/* Группы */}
            {proxyGroups.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-gray-500 font-medium mb-2">По группам:</p>
                {proxyGroups.map(group => {
                  const gs = groupStats[group.id] || { count: 0, active: 0, totalBytes: 0, bytesSent: 0, bytesReceived: 0, requests: 0 };
                  return (
                    <div key={group.id} className="flex items-center justify-between bg-gray-900/30 rounded-lg px-3 py-2 hover:bg-gray-900/50">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: group.color }} />
                        <span className="text-sm text-white">{group.name}</span>
                        <span className="text-xs text-gray-500">({gs.count} прокси, {gs.active} акт.)</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-blue-400 flex items-center gap-1"><ArrowUpFromLine className="w-3 h-3" />{formatBytes(gs.bytesSent)}</span>
                        <span className="text-emerald-400 flex items-center gap-1"><ArrowDownToLine className="w-3 h-3" />{formatBytes(gs.bytesReceived)}</span>
                        <span className="text-white font-medium w-20 text-right">{formatBytes(gs.totalBytes)}</span>
                        <span className="text-gray-500 w-16 text-right">{gs.requests} зпр.</span>
                        <button onClick={() => removeProxyGroup(group.id)} className="p-1 hover:bg-gray-700 rounded text-gray-500 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    </div>
                  );
                })}
                {/* Без группы */}
                {(groupStats['ungrouped']?.count || 0) > 0 && (
                  <div className="flex items-center justify-between bg-gray-900/30 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-gray-600" />
                      <span className="text-sm text-gray-400">Без группы</span>
                      <span className="text-xs text-gray-500">({groupStats['ungrouped'].count})</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="text-blue-400">{formatBytes(groupStats['ungrouped'].bytesSent)}</span>
                      <span className="text-emerald-400">{formatBytes(groupStats['ungrouped'].bytesReceived)}</span>
                      <span className="text-white font-medium w-20 text-right">{formatBytes(groupStats['ungrouped'].totalBytes)}</span>
                      <span className="text-gray-500 w-16 text-right">{groupStats['ungrouped'].requests} зпр.</span>
                      <div className="w-6" />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========== FILTERS & GROUP ASSIGNMENT ========== */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 bg-gray-800/50 border border-gray-700/50 rounded-lg p-1">
          <button onClick={() => setFilterGroup('all')} className={`px-3 py-1.5 rounded text-xs transition-all ${filterGroup === 'all' ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
            Все ({proxies.length})
          </button>
          {proxyGroups.map(g => (
            <button key={g.id} onClick={() => setFilterGroup(g.id)}
              className={`px-3 py-1.5 rounded text-xs transition-all flex items-center gap-1.5 ${filterGroup === g.id ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: g.color }} />
              {g.name} ({groupStats[g.id]?.count || 0})
            </button>
          ))}
          {proxies.some(p => !p.groupId) && (
            <button onClick={() => setFilterGroup('ungrouped')} className={`px-3 py-1.5 rounded text-xs transition-all ${filterGroup === 'ungrouped' ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
              Без группы ({groupStats['ungrouped']?.count || 0})
            </button>
          )}
        </div>

        {selectedProxies.size > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">Выбрано: {selectedProxies.size}</span>
            <select onChange={e => { const v = e.target.value; handleAssignGroup(v === 'none' ? undefined : v); e.target.value = ''; }}
              className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs">
              <option value="">Назначить группу...</option>
              <option value="none">— Без группы —</option>
              {proxyGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* ========== TABLE ========== */}
      {filteredProxies.length === 0 ? (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-12 text-center">
          <Server className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-400 font-medium">Нет прокси</p>
          <p className="text-gray-600 text-sm mt-1">Добавьте или импортируйте прокси-серверы</p>
        </div>
      ) : (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-gray-700/30">
            <button onClick={selectAllFiltered} className="text-xs text-gray-500 hover:text-gray-400">
              {selectedProxies.size === filteredProxies.length ? 'Снять все' : 'Выбрать все'}
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">{filteredProxies.length} прокси</span>
              {proxies.length > 0 && <button onClick={clearProxies} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"><Trash2 className="w-3 h-3" /> Удалить все</button>}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700/50 text-gray-400 text-xs">
                  <th className="text-left px-3 py-2 w-8">✓</th>
                  <th className="text-left px-3 py-2">Адрес</th>
                  <th className="text-left px-3 py-2">Порт</th>
                  <th className="text-left px-3 py-2">Тип</th>
                  <th className="text-left px-3 py-2">Статус</th>
                  <th className="text-left px-3 py-2">Группа</th>
                  <th className="text-left px-3 py-2">Страна</th>
                  <th className="text-left px-3 py-2">IP / Инфо</th>
                  <th className="text-right px-3 py-2">↑ Отпр.</th>
                  <th className="text-right px-3 py-2">↓ Получ.</th>
                  <th className="text-right px-3 py-2">Всего</th>
                  <th className="text-right px-3 py-2">Зпр.</th>
                  <th className="text-left px-3 py-2">Действия</th>
                </tr>
              </thead>
              <tbody>
                {filteredProxies.map(proxy => {
                  const t = proxy.traffic || { bytesSent: 0, bytesReceived: 0, totalBytes: 0, requestCount: 0 };
                  const groupColor = getGroupColor(proxy.groupId);
                  const group = proxyGroups.find(g => g.id === proxy.groupId);
                  return (
                    <tr key={proxy.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-3 py-2">
                        <input type="checkbox" checked={selectedProxies.has(proxy.id)} onChange={() => toggleSelect(proxy.id)} />
                      </td>
                      <td className="px-3 py-2 text-white font-mono text-xs">{proxy.address}</td>
                      <td className="px-3 py-2 text-gray-300 font-mono text-xs">{proxy.port}</td>
                      <td className="px-3 py-2"><span className="text-xs px-1.5 py-0.5 rounded bg-gray-700 text-gray-300">{proxy.type.toUpperCase()}</span></td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">{getStatusIcon(proxy.status)}
                          <span className={`text-xs ${proxy.status === 'active' ? 'text-emerald-400' : proxy.status === 'checking' ? 'text-yellow-400' : 'text-red-400'}`}>
                            {proxy.status === 'active' ? 'Акт.' : proxy.status === 'checking' ? '...' : 'Неакт.'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {group ? (
                          <span className="text-xs px-2 py-0.5 rounded-full flex items-center gap-1 w-fit" style={{ backgroundColor: groupColor + '20', color: groupColor || '#9ca3af', borderColor: groupColor + '40', borderWidth: 1 }}>
                            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: groupColor || '#9ca3af' }} />
                            {group.name}
                          </span>
                        ) : <span className="text-gray-600 text-xs">—</span>}
                      </td>
                      <td className="px-3 py-2 text-gray-400 text-xs">{proxy.country ? `${proxy.country} ${GEO_LOCALE_MAP[proxy.country]?.countryName || ''}` : '—'}</td>
                      <td className="px-3 py-2 text-xs">
                        <div className="space-y-0.5">
                          {proxy.ip && <span className="text-cyan-400 font-mono block">{proxy.ip}</span>}
                          {proxy.latency != null && <span className="text-gray-500">{proxy.latency}ms</span>}
                          {detailedCheck[proxy.id] && (
                            <div className="flex flex-wrap gap-1">
                              {detailedCheck[proxy.id].city && <span className="text-gray-400">{detailedCheck[proxy.id].city}</span>}
                              {detailedCheck[proxy.id].org && <span className="text-gray-500 text-[10px]">{detailedCheck[proxy.id].org}</span>}
                              {detailedCheck[proxy.id].proxyType && <span className="text-[10px] px-1 py-0 rounded bg-gray-700 text-gray-400">{detailedCheck[proxy.id].proxyType}</span>}
                              {detailedCheck[proxy.id].blacklisted && <span className="text-[10px] px-1 py-0 rounded bg-red-500/20 text-red-400">blacklist</span>}
                            </div>
                          )}
                          {!proxy.ip && !detailedCheck[proxy.id] && <span className="text-gray-600">—</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-blue-400">{t.bytesSent > 0 ? formatBytes(t.bytesSent) : '—'}</td>
                      <td className="px-3 py-2 text-right text-xs text-emerald-400">{t.bytesReceived > 0 ? formatBytes(t.bytesReceived) : '—'}</td>
                      <td className="px-3 py-2 text-right text-xs text-white font-medium">{t.totalBytes > 0 ? formatBytes(t.totalBytes) : '—'}</td>
                      <td className="px-3 py-2 text-right text-xs text-gray-400">{t.requestCount || '—'}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => checkProxy(proxy.id)} className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-white" title="Проверить"><RefreshCw className="w-3 h-3" /></button>
                          <button onClick={() => handleDetailedCheck(proxy)} disabled={checkingDetailed === proxy.id} className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-cyan-400 disabled:opacity-30" title="Детальная проверка"><Search className="w-3 h-3" /></button>
                          <button onClick={() => resetProxyTraffic(proxy.id)} className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-amber-400" title="Сбросить трафик"><RotateCcw className="w-3 h-3" /></button>
                          <button onClick={() => removeProxy(proxy.id)} className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400" title="Удалить"><Trash2 className="w-3 h-3" /></button>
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

      {/* Info */}
      {proxies.length > 0 && (
        <div className="bg-gray-800/30 border border-gray-700/30 rounded-lg p-4 flex items-start gap-3">
          <Info className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-gray-400 text-sm font-medium">Статистика трафика</p>
            <p className="text-gray-500 text-xs mt-1">Трафик подсчитывается в Desktop режиме при каждом визите через прокси. Группы помогают отслеживать расход по провайдерам/странам.</p>
          </div>
        </div>
      )}

      {/* ========== ADD MODAL ========== */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowAddModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Добавить прокси</h3>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">IP адрес</label><input value={newProxy.address} onChange={e => setNewProxy({ ...newProxy, address: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none font-mono" placeholder="1.2.3.4" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">Порт</label><input value={newProxy.port} onChange={e => setNewProxy({ ...newProxy, port: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none font-mono" placeholder="8080" /></div>
            </div>
            <div><label className="text-xs text-gray-400 block mb-1">Тип</label>
              <select value={newProxy.type} onChange={e => setNewProxy({ ...newProxy, type: e.target.value as any })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm"><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks4">SOCKS4</option><option value="socks5">SOCKS5</option></select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">Логин</label><input value={newProxy.login} onChange={e => setNewProxy({ ...newProxy, login: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="login" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">Пароль</label><input value={newProxy.password} onChange={e => setNewProxy({ ...newProxy, password: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="password" /></div>
            </div>
            <div><label className="text-xs text-gray-400 block mb-1">Страна (ISO)</label><input value={newProxy.country} onChange={e => setNewProxy({ ...newProxy, country: e.target.value.toUpperCase() })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="RU, US, DE..." /></div>
            <div className="flex gap-3">
              <button onClick={() => setShowAddModal(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleAdd} className="flex-1 bg-purple-600 hover:bg-purple-500 text-white py-2 rounded-lg text-sm">Добавить</button>
            </div>
          </div>
        </div>
      )}

      {/* ========== IMPORT MODAL ========== */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImportModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Импорт прокси</h3>
            <div><label className="text-xs text-gray-400 block mb-1">Тип</label>
              <select value={importType} onChange={e => setImportType(e.target.value as any)} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm"><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks4">SOCKS4</option><option value="socks5">SOCKS5</option></select>
            </div>
            <div><label className="text-xs text-gray-400 block mb-1">Список прокси</label>
              <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={8} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm font-mono resize-none" placeholder={"ip:port\nip:port:login:password"} />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowImportModal(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleImport} className="flex-1 bg-purple-600 hover:bg-purple-500 text-white py-2 rounded-lg text-sm">Импорт</button>
            </div>
          </div>
        </div>
      )}

      {/* ========== GROUP MODAL ========== */}
      {showGroupModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowGroupModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-sm space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Создать группу</h3>
            <div><label className="text-xs text-gray-400 block mb-1">Название группы</label>
              <input value={newGroupName} onChange={e => setNewGroupName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleAddGroup(); }}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none" placeholder="Провайдер / Страна / Тариф..." autoFocus />
            </div>
            {proxyGroups.length > 0 && (
              <div>
                <p className="text-xs text-gray-500 mb-2">Существующие группы:</p>
                <div className="space-y-1">
                  {proxyGroups.map(g => (
                    <div key={g.id} className="flex items-center justify-between bg-gray-900/30 rounded px-3 py-1.5">
                      <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: g.color }} /><span className="text-sm text-gray-300">{g.name}</span></div>
                      <button onClick={() => removeProxyGroup(g.id)} className="text-gray-500 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={() => setShowGroupModal(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Закрыть</button>
              <button onClick={handleAddGroup} disabled={!newGroupName.trim()} className="flex-1 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 text-white py-2 rounded-lg text-sm">Создать</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
