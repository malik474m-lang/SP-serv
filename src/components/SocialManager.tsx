import React, { useState } from 'react';
import { useAppStore, SocialAccount, SocialTask, SocialPlatform } from '../store/appStore';
import {
  MessageCircle, Plus, Trash2, Play, Square, Eye, EyeOff, Shield,
  Clock, AlertTriangle, CheckCircle, XCircle, Loader2, Users, Link, Settings
} from 'lucide-react';

const PLATFORMS: Record<SocialPlatform, { label: string; icon: string; color: string; domain: string }> = {
  vk: { label: 'ВКонтакте', icon: '💬', color: '#0077FF', domain: 'vk.com' },
  mailru: { label: 'Mail.ru', icon: '📧', color: '#FF9E00', domain: 'my.mail.ru' },
};

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI;
  return null;
};

export const SocialManager: React.FC = () => {
  const store = useAppStore();
  const {
    proxies, profiles,
    addSocialAccount, removeSocialAccount, updateSocialAccount,
    addSocialTask, removeSocialTask, updateSocialTask, addLog,
  } = store;
  // Защита от undefined при первой загрузке (старый localStorage)
  const socialAccounts = store.socialAccounts || [];
  const socialTasks = store.socialTasks || [];

  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [showPasswords, setShowPasswords] = useState<Set<string>>(new Set());
  const [testingId, setTestingId] = useState<string | null>(null);

  const [newAccount, setNewAccount] = useState({
    platform: 'vk' as SocialPlatform, login: '', password: '', name: '',
    proxyId: '' as string, profileId: '' as string, notes: '',
    maxVisitsPerDay: 10, minPauseBetweenVisits: 300, maxPauseBetweenVisits: 900,
  });

  const [newTask, setNewTask] = useState({
    platform: 'vk' as SocialPlatform, postUrl: '', targetDomain: '',
    linkSelector: '', minTimeOnTarget: 30, maxTimeOnTarget: 120,
    minTimeOnPost: 5, maxTimeOnPost: 20, enabled: true, accountIds: [] as string[],
  });

  const isElectron = !!getElectronAPI();

  const handleAddAccount = () => {
    if (!newAccount.login || !newAccount.password) { addLog({ level: 'error', message: 'Введите логин и пароль' }); return; }
    addSocialAccount({
      ...newAccount,
      name: newAccount.name || `${PLATFORMS[newAccount.platform].icon} ${newAccount.login}`,
      proxyId: newAccount.proxyId || null,
      profileId: newAccount.profileId || null,
    });
    setNewAccount({ platform: 'vk', login: '', password: '', name: '', proxyId: '', profileId: '', notes: '', maxVisitsPerDay: 10, minPauseBetweenVisits: 300, maxPauseBetweenVisits: 900 });
    setShowAddAccount(false);
    addLog({ level: 'success', message: `✅ Аккаунт ${PLATFORMS[newAccount.platform].label} добавлен` });
  };

  const handleAddTask = () => {
    if (!newTask.postUrl || !newTask.targetDomain) { addLog({ level: 'error', message: 'Введите URL поста и домен' }); return; }
    addSocialTask(newTask);
    setNewTask({ platform: 'vk', postUrl: '', targetDomain: '', linkSelector: '', minTimeOnTarget: 30, maxTimeOnTarget: 120, minTimeOnPost: 5, maxTimeOnPost: 20, enabled: true, accountIds: [] });
    setShowAddTask(false);
    addLog({ level: 'success', message: `✅ Задача ${PLATFORMS[newTask.platform].label} создана` });
  };

  const testLogin = async (account: SocialAccount) => {
    const api = getElectronAPI();
    if (!api) { addLog({ level: 'warn', message: '⚠️ Только Desktop' }); return; }
    setTestingId(account.id);
    addLog({ level: 'info', message: `🔐 Тест входа: ${PLATFORMS[account.platform].label} ${account.login}` });
    try {
      const proxy = account.proxyId ? proxies.find(p => p.id === account.proxyId) : null;
      const profile = account.profileId ? profiles.find(p => p.id === account.profileId) : null;
      const result = await api.socialLogin({
        platform: account.platform,
        login: account.login,
        password: account.password,
        accountId: account.id,
        proxy: proxy ? { address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type } : null,
        profile: profile ? { id: profile.id, userAgent: profile.userAgent, resolution: profile.resolution, language: profile.language } : null,
      });
      if (result.success) {
        updateSocialAccount(account.id, { status: 'active', lastLogin: Date.now() });
        addLog({ level: 'success', message: `✅ Вход ${account.login}: OK` });
      } else {
        const status = result.captcha ? 'captcha' : result.banned ? 'banned' : 'error';
        updateSocialAccount(account.id, { status });
        addLog({ level: 'error', message: `❌ ${account.login}: ${result.error}` });
      }
    } catch (e: any) {
      updateSocialAccount(account.id, { status: 'error' });
      addLog({ level: 'error', message: `❌ ${e.message}` });
    }
    setTestingId(null);
  };

  const togglePassword = (id: string) => {
    setShowPasswords(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
      active: { label: 'Активен', color: 'bg-emerald-500/20 text-emerald-400', icon: <CheckCircle className="w-3 h-3" /> },
      banned: { label: 'Бан', color: 'bg-red-500/20 text-red-400', icon: <XCircle className="w-3 h-3" /> },
      captcha: { label: 'Капча', color: 'bg-yellow-500/20 text-yellow-400', icon: <AlertTriangle className="w-3 h-3" /> },
      cooldown: { label: 'Пауза', color: 'bg-blue-500/20 text-blue-400', icon: <Clock className="w-3 h-3" /> },
      error: { label: 'Ошибка', color: 'bg-gray-500/20 text-gray-400', icon: <AlertTriangle className="w-3 h-3" /> },
    };
    const s = map[status] || map.error;
    return <span className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 w-fit ${s.color}`}>{s.icon}{s.label}</span>;
  };

  const vkAccounts = socialAccounts.filter(a => a.platform === 'vk');
  const mailAccounts = socialAccounts.filter(a => a.platform === 'mailru');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-blue-400" /> Соцсети
          </h1>
          <p className="text-gray-400 text-sm mt-1">VK и Mail.ru — аккаунты, задачи, переходы на целевой сайт</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowAddAccount(true)} className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-lg text-xs"><Plus className="w-3.5 h-3.5" /> Аккаунт</button>
          <button onClick={() => setShowAddTask(true)} className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-white px-3 py-2 rounded-lg text-xs"><Link className="w-3.5 h-3.5" /> Задача</button>
        </div>
      </div>

      {/* Anti-ban info */}
      <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4">
        <h3 className="text-emerald-400 text-sm font-semibold flex items-center gap-2 mb-2"><Shield className="w-4 h-4" /> Антибан защита</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-gray-400">
          <div>🕐 Паузы 5-15 мин между визитами</div>
          <div>📊 Лимит 10-15 визитов/день на аккаунт</div>
          <div>🔄 Привязка прокси к аккаунту (один IP)</div>
          <div>📖 Чтение ленты 30-60с перед переходом</div>
        </div>
      </div>

      {!isElectron && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 text-yellow-400 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> Авторизация и переходы работают только в Desktop версии
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3">
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">💬 VK</p>
          <p className="text-lg font-bold text-blue-400">{vkAccounts.length}</p>
          <p className="text-[10px] text-gray-600">{vkAccounts.filter(a => a.status === 'active').length} актив.</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">📧 Mail.ru</p>
          <p className="text-lg font-bold text-orange-400">{mailAccounts.length}</p>
          <p className="text-[10px] text-gray-600">{mailAccounts.filter(a => a.status === 'active').length} актив.</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">📋 Задач</p>
          <p className="text-lg font-bold text-amber-400">{socialTasks.length}</p>
          <p className="text-[10px] text-gray-600">{socialTasks.filter(t => t.enabled).length} актив.</p>
        </div>
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500">✅ Визитов</p>
          <p className="text-lg font-bold text-emerald-400">{socialTasks.reduce((s, t) => s + t.completedRuns, 0)}</p>
        </div>
      </div>

      {/* ========== ACCOUNTS TABLE ========== */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-700/30 flex items-center justify-between">
          <h3 className="text-white font-semibold text-sm flex items-center gap-2"><Users className="w-4 h-4 text-blue-400" /> Аккаунты ({socialAccounts.length})</h3>
        </div>
        {socialAccounts.length === 0 ? (
          <div className="p-8 text-center"><MessageCircle className="w-10 h-10 text-gray-700 mx-auto mb-2" /><p className="text-gray-500 text-sm">Нет аккаунтов</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-700/50 text-gray-400 text-xs">
                <th className="text-left px-3 py-2">Платформа</th>
                <th className="text-left px-3 py-2">Логин</th>
                <th className="text-left px-3 py-2">Пароль</th>
                <th className="text-left px-3 py-2">Статус</th>
                <th className="text-left px-3 py-2">Прокси</th>
                <th className="text-right px-3 py-2">Визиты</th>
                <th className="text-right px-3 py-2">Сегодня</th>
                <th className="text-left px-3 py-2">Лимиты</th>
                <th className="text-left px-3 py-2">Действия</th>
              </tr></thead>
              <tbody>
                {socialAccounts.map(acc => {
                  const plat = PLATFORMS[acc.platform];
                  const proxy = acc.proxyId ? proxies.find(p => p.id === acc.proxyId) : null;
                  const isCooldown = acc.cooldownUntil && acc.cooldownUntil > Date.now();
                  const today = new Date().toISOString().slice(0, 10);
                  const todayVisits = acc.todayDate === today ? acc.todayVisits : 0;

                  return (
                    <tr key={acc.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-3 py-2">
                        <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: plat.color + '20', color: plat.color }}>
                          {plat.icon} {plat.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-white text-xs font-mono">{acc.login}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-gray-400 font-mono">{showPasswords.has(acc.id) ? acc.password : '••••••••'}</span>
                          <button onClick={() => togglePassword(acc.id)} className="p-0.5 text-gray-500 hover:text-gray-300">
                            {showPasswords.has(acc.id) ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2">{getStatusBadge(isCooldown ? 'cooldown' : acc.status)}</td>
                      <td className="px-3 py-2 text-xs text-gray-400 font-mono">{proxy ? `${proxy.address}:${proxy.port}` : '—'}</td>
                      <td className="px-3 py-2 text-right text-xs text-white">{acc.totalVisits}</td>
                      <td className="px-3 py-2 text-right text-xs"><span className={`${todayVisits >= acc.maxVisitsPerDay ? 'text-red-400' : 'text-emerald-400'}`}>{todayVisits}/{acc.maxVisitsPerDay}</span></td>
                      <td className="px-3 py-2 text-[10px] text-gray-500">{Math.floor(acc.minPauseBetweenVisits / 60)}-{Math.floor(acc.maxPauseBetweenVisits / 60)} мин</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => testLogin(acc)} disabled={testingId === acc.id || !isElectron}
                            className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-blue-400 disabled:opacity-30" title="Тест входа">
                            {testingId === acc.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                          </button>
                          <button onClick={() => removeSocialAccount(acc.id)} className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400" title="Удалить">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========== TASKS ========== */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-700/30">
          <h3 className="text-white font-semibold text-sm flex items-center gap-2"><Link className="w-4 h-4 text-amber-400" /> Задачи переходов ({socialTasks.length})</h3>
        </div>
        {socialTasks.length === 0 ? (
          <div className="p-8 text-center"><Link className="w-10 h-10 text-gray-700 mx-auto mb-2" /><p className="text-gray-500 text-sm">Нет задач</p></div>
        ) : (
          <div className="divide-y divide-gray-800/30">
            {socialTasks.map(task => {
              const plat = PLATFORMS[task.platform];
              const taskAccounts = socialAccounts.filter(a => task.accountIds.includes(a.id));
              return (
                <div key={task.id} className={`p-4 ${task.enabled ? '' : 'opacity-50'}`}>
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: plat.color + '20', color: plat.color }}>{plat.icon} {plat.label}</span>
                        <span className="text-white text-sm font-medium">→ {task.targetDomain}</span>
                        <span className="text-xs text-gray-500">✅ {task.completedRuns} визитов</span>
                      </div>
                      <p className="text-xs text-cyan-400 font-mono truncate max-w-md">{task.postUrl}</p>
                      <div className="flex items-center gap-3 mt-1 text-[10px] text-gray-500">
                        <span>📖 На посте: {task.minTimeOnPost}-{task.maxTimeOnPost}с</span>
                        <span>🎯 На сайте: {task.minTimeOnTarget}-{task.maxTimeOnTarget}с</span>
                        <span>👥 Аккаунтов: {taskAccounts.length}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateSocialTask(task.id, { enabled: !task.enabled })} className="p-1.5 hover:bg-gray-700 rounded">
                        {task.enabled ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-gray-500" />}
                      </button>
                      <button onClick={() => removeSocialTask(task.id)} className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========== ADD ACCOUNT MODAL ========== */}
      {showAddAccount && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 overflow-y-auto py-4" onClick={() => setShowAddAccount(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Добавить аккаунт</h3>

            <div>
              <label className="text-xs text-gray-400 block mb-1">Платформа</label>
              <div className="flex gap-2">
                {(Object.entries(PLATFORMS) as [SocialPlatform, typeof PLATFORMS['vk']][]).map(([key, plat]) => (
                  <button key={key} onClick={() => setNewAccount({ ...newAccount, platform: key })}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${newAccount.platform === key ? 'text-white border-2' : 'text-gray-400 border border-gray-700 hover:border-gray-600'}`}
                    style={newAccount.platform === key ? { borderColor: plat.color, backgroundColor: plat.color + '15' } : {}}>
                    {plat.icon} {plat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">Логин / Email / Телефон</label>
                <input value={newAccount.login} onChange={e => setNewAccount({ ...newAccount, login: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="+79..." /></div>
              <div><label className="text-xs text-gray-400 block mb-1">Пароль</label>
                <input type="password" value={newAccount.password} onChange={e => setNewAccount({ ...newAccount, password: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" /></div>
            </div>

            <div><label className="text-xs text-gray-400 block mb-1">Имя (для отображения)</label>
              <input value={newAccount.name} onChange={e => setNewAccount({ ...newAccount, name: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="Мой VK аккаунт" /></div>

            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">Прокси (привязка)</label>
                <select value={newAccount.proxyId} onChange={e => setNewAccount({ ...newAccount, proxyId: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm">
                  <option value="">Без прокси</option>
                  {proxies.filter(p => p.status === 'active').map(p => <option key={p.id} value={p.id}>{p.address}:{p.port}</option>)}
                </select>
              </div>
              <div><label className="text-xs text-gray-400 block mb-1">Профиль UA</label>
                <select value={newAccount.profileId} onChange={e => setNewAccount({ ...newAccount, profileId: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm">
                  <option value="">Случайный</option>
                  {profiles.slice(0, 20).map(p => <option key={p.id} value={p.id}>{p.userAgent.slice(0, 40)}...</option>)}
                </select>
              </div>
            </div>

            {/* Антибан лимиты */}
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 space-y-2">
              <p className="text-xs text-emerald-400 font-medium flex items-center gap-1"><Shield className="w-3 h-3" /> Антибан лимиты</p>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Визитов/день</label>
                  <input type="number" value={newAccount.maxVisitsPerDay} min={1} max={50} onChange={e => setNewAccount({ ...newAccount, maxVisitsPerDay: parseInt(e.target.value) || 10 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs" /></div>
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Пауза мин (с)</label>
                  <input type="number" value={newAccount.minPauseBetweenVisits} min={60} max={3600} onChange={e => setNewAccount({ ...newAccount, minPauseBetweenVisits: parseInt(e.target.value) || 300 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs" /></div>
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Пауза макс (с)</label>
                  <input type="number" value={newAccount.maxPauseBetweenVisits} min={120} max={7200} onChange={e => setNewAccount({ ...newAccount, maxPauseBetweenVisits: parseInt(e.target.value) || 900 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs" /></div>
              </div>
            </div>

            <div><label className="text-xs text-gray-400 block mb-1">Заметки</label>
              <input value={newAccount.notes} onChange={e => setNewAccount({ ...newAccount, notes: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="Доп. информация" /></div>

            <div className="flex gap-3">
              <button onClick={() => setShowAddAccount(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleAddAccount} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-lg text-sm">Добавить</button>
            </div>
          </div>
        </div>
      )}

      {/* ========== ADD TASK MODAL ========== */}
      {showAddTask && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 overflow-y-auto py-4" onClick={() => setShowAddTask(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold text-lg">Задача перехода из соцсети</h3>

            <div>
              <label className="text-xs text-gray-400 block mb-1">Платформа</label>
              <div className="flex gap-2">
                {(Object.entries(PLATFORMS) as [SocialPlatform, typeof PLATFORMS['vk']][]).map(([key, plat]) => (
                  <button key={key} onClick={() => setNewTask({ ...newTask, platform: key })}
                    className={`flex-1 py-2 rounded-lg text-sm ${newTask.platform === key ? 'text-white border-2' : 'text-gray-400 border border-gray-700'}`}
                    style={newTask.platform === key ? { borderColor: plat.color, backgroundColor: plat.color + '15' } : {}}>
                    {plat.icon} {plat.label}
                  </button>
                ))}
              </div>
            </div>

            <div><label className="text-xs text-gray-400 block mb-1">URL поста со ссылкой</label>
              <input value={newTask.postUrl} onChange={e => setNewTask({ ...newTask, postUrl: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm font-mono" placeholder="https://vk.com/wall-123_456" /></div>

            <div><label className="text-xs text-gray-400 block mb-1">Домен целевого сайта</label>
              <input value={newTask.targetDomain} onChange={e => setNewTask({ ...newTask, targetDomain: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" placeholder="example.com" /></div>

            <div><label className="text-xs text-gray-400 block mb-1">CSS селектор ссылки (опционально)</label>
              <input value={newTask.linkSelector} onChange={e => setNewTask({ ...newTask, linkSelector: e.target.value })} className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-xs font-mono" placeholder='a[href*="example.com"]' /></div>

            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">📖 На посте (мин с)</label><input type="number" value={newTask.minTimeOnPost} min={3} onChange={e => setNewTask({ ...newTask, minTimeOnPost: parseInt(e.target.value) || 5 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">📖 На посте (макс с)</label><input type="number" value={newTask.maxTimeOnPost} min={5} onChange={e => setNewTask({ ...newTask, maxTimeOnPost: parseInt(e.target.value) || 20 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-400 block mb-1">🎯 На сайте (мин с)</label><input type="number" value={newTask.minTimeOnTarget} min={10} onChange={e => setNewTask({ ...newTask, minTimeOnTarget: parseInt(e.target.value) || 30 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
              <div><label className="text-xs text-gray-400 block mb-1">🎯 На сайте (макс с)</label><input type="number" value={newTask.maxTimeOnTarget} min={15} onChange={e => setNewTask({ ...newTask, maxTimeOnTarget: parseInt(e.target.value) || 120 })} className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" /></div>
            </div>

            {/* Выбор аккаунтов */}
            <div>
              <label className="text-xs text-gray-400 block mb-1">Аккаунты для задачи</label>
              {socialAccounts.filter(a => a.platform === newTask.platform).length === 0 ? (
                <p className="text-xs text-gray-600">Нет аккаунтов {PLATFORMS[newTask.platform].label}. Добавьте сначала.</p>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {socialAccounts.filter(a => a.platform === newTask.platform).map(acc => (
                    <label key={acc.id} className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer hover:bg-gray-700/30 rounded px-2 py-1">
                      <input type="checkbox" checked={newTask.accountIds.includes(acc.id)}
                        onChange={e => setNewTask({ ...newTask, accountIds: e.target.checked ? [...newTask.accountIds, acc.id] : newTask.accountIds.filter(id => id !== acc.id) })} />
                      {acc.name || acc.login}
                    </label>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[10px] text-gray-600">💡 Профиль входит в аккаунт → читает ленту → находит пост → кликает ссылку → проводит время на целевом сайте. Между визитами — пауза 5-15 минут.</p>

            <div className="flex gap-3">
              <button onClick={() => setShowAddTask(false)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg text-sm">Отмена</button>
              <button onClick={handleAddTask} className="flex-1 bg-amber-600 hover:bg-amber-500 text-white py-2 rounded-lg text-sm">Создать</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
