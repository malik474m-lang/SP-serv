import React from 'react';
import { useAppStore } from '../store/appStore';
import {
  MousePointer2, Scroll, MousePointerClick, Keyboard, Eye, Settings,
  Timer, Gauge, Wifi, WifiOff, AlertTriangle, Calendar, Clock, ShieldAlert, BarChart3
} from 'lucide-react';

const ToggleCard: React.FC<{ icon: React.ReactNode; title: string; description: string; enabled: boolean; onChange: (v: boolean) => void; color: string }> = ({ icon, title, description, enabled, onChange, color }) => {
  const colors: Record<string, string> = {
    blue: 'border-blue-500/30 bg-blue-500/5', purple: 'border-purple-500/30 bg-purple-500/5',
    amber: 'border-amber-500/30 bg-amber-500/5', emerald: 'border-emerald-500/30 bg-emerald-500/5',
    red: 'border-red-500/30 bg-red-500/5', cyan: 'border-cyan-500/30 bg-cyan-500/5',
  };
  return (
    <div className={`border rounded-lg p-4 cursor-pointer transition-all ${enabled ? colors[color] || colors.blue : 'border-gray-700/30 bg-gray-800/20 opacity-50'}`} onClick={() => onChange(!enabled)}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">{icon}<span className="text-sm text-white font-medium">{title}</span></div>
        <div className={`w-8 h-4 rounded-full transition-all ${enabled ? 'bg-emerald-500' : 'bg-gray-600'}`}>
          <div className={`w-3.5 h-3.5 rounded-full bg-white transition-all ${enabled ? 'ml-4' : 'ml-0.5'} mt-[1px]`} />
        </div>
      </div>
      <p className="text-xs text-gray-500">{description}</p>
    </div>
  );
};

const RangeSlider: React.FC<{ label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <div>
    <div className="flex justify-between text-sm mb-2"><span className="text-gray-400">{label}</span><span className="text-white font-medium">{value}{unit}</span></div>
    <input type="range" value={value} min={min} max={max} step={step} onChange={e => onChange(parseInt(e.target.value))} className="w-full" />
  </div>
);

const DAY_NAMES = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

const DEFAULT_SCHEDULE_UI = {
  enabled: false, activeDays: [false, true, true, true, true, true, false],
  startHour: 8, endHour: 22, minPauseBetweenVisits: 30, maxPauseBetweenVisits: 120,
  maxVisitsPerDay: 100, maxVisitsPerProxy: 30, stopAfterConsecutiveErrors: 5,
};

export const BehaviorSettingsPanel: React.FC = () => {
  const store = useAppStore();
  const { behaviorSettings, updateBehaviorSettings, proxies } = store;
  const scheduleSettings = store.scheduleSettings || DEFAULT_SCHEDULE_UI;
  const updateScheduleSettings = store.updateScheduleSettings;
  const statistics = store.statistics || { todayVisits: 0, consecutiveErrors: 0 };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Settings className="w-6 h-6 text-emerald-400" /> Поведенческие настройки</h1>
        <p className="text-gray-400 text-sm mt-1">Имитация поведения реального пользователя</p>
      </div>

      {/* ========== РАСПИСАНИЕ И ЛИМИТЫ ========== */}
      <div className={`bg-gray-800/50 border rounded-xl p-6 ${scheduleSettings.enabled ? 'border-cyan-500/30' : 'border-gray-700/50'}`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold flex items-center gap-2"><Calendar className="w-4 h-4 text-cyan-400" />Расписание и лимиты</h3>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className={`text-xs ${scheduleSettings.enabled ? 'text-cyan-400' : 'text-gray-500'}`}>{scheduleSettings.enabled ? 'Активно' : 'Выключено'}</span>
            <input type="checkbox" checked={scheduleSettings.enabled} onChange={e => updateScheduleSettings({ enabled: e.target.checked })} />
          </label>
        </div>

        {scheduleSettings.enabled && (
          <div className="space-y-4">
            {/* Дни недели */}
            <div>
              <label className="text-sm text-gray-400 block mb-2">Дни работы</label>
              <div className="flex gap-1.5">
                {DAY_NAMES.map((day, i) => (
                  <button key={i} onClick={() => {
                    const days = [...scheduleSettings.activeDays];
                    days[i] = !days[i];
                    updateScheduleSettings({ activeDays: days });
                  }} className={`w-10 h-10 rounded-lg text-xs font-medium transition-all ${scheduleSettings.activeDays[i] ? 'bg-cyan-500/20 border border-cyan-500/40 text-cyan-400' : 'bg-gray-700/30 border border-gray-700/30 text-gray-500'}`}>
                    {day}
                  </button>
                ))}
              </div>
            </div>

            {/* Часы работы */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-gray-400 block mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Начало</label>
                <select value={scheduleSettings.startHour} onChange={e => updateScheduleSettings({ startHour: parseInt(e.target.value) })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm">
                  {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i.toString().padStart(2, '0')}:00</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm text-gray-400 block mb-1">Конец</label>
                <select value={scheduleSettings.endHour} onChange={e => updateScheduleSettings({ endHour: parseInt(e.target.value) })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm">
                  {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i.toString().padStart(2, '0')}:00</option>)}
                </select>
              </div>
            </div>

            {/* Пауза между визитами */}
            <div className="grid grid-cols-2 gap-4">
              <RangeSlider label="Пауза мин." value={scheduleSettings.minPauseBetweenVisits} min={5} max={300} unit=" с" onChange={v => updateScheduleSettings({ minPauseBetweenVisits: v })} />
              <RangeSlider label="Пауза макс." value={scheduleSettings.maxPauseBetweenVisits} min={10} max={600} unit=" с" onChange={v => updateScheduleSettings({ maxPauseBetweenVisits: v })} />
            </div>

            {/* Лимиты */}
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="text-sm text-gray-400 block mb-1 flex items-center gap-1"><BarChart3 className="w-3 h-3" /> Визитов/день</label>
                <input type="number" value={scheduleSettings.maxVisitsPerDay} min={1} max={10000}
                  onChange={e => updateScheduleSettings({ maxVisitsPerDay: parseInt(e.target.value) || 100 })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div>
                <label className="text-sm text-gray-400 block mb-1">Визитов/прокси</label>
                <input type="number" value={scheduleSettings.maxVisitsPerProxy} min={1} max={1000}
                  onChange={e => updateScheduleSettings({ maxVisitsPerProxy: parseInt(e.target.value) || 30 })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div>
                <label className="text-sm text-gray-400 block mb-1 flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> Автостоп ошибок</label>
                <input type="number" value={scheduleSettings.stopAfterConsecutiveErrors} min={1} max={50}
                  onChange={e => updateScheduleSettings({ stopAfterConsecutiveErrors: parseInt(e.target.value) || 5 })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>

            {/* Текущий статус */}
            <div className="bg-gray-900/30 rounded-lg p-3 text-xs text-gray-400">
              <p>📊 Сегодня: <strong className="text-white">{statistics.todayVisits || 0}</strong> / {scheduleSettings.maxVisitsPerDay} визитов
              {statistics.consecutiveErrors > 0 && <span className="text-red-400 ml-2">⚠️ {statistics.consecutiveErrors} ошибок подряд</span>}</p>
              <p className="mt-1">🕐 Рабочие часы: {scheduleSettings.startHour}:00 — {scheduleSettings.endHour}:00 | Дни: {DAY_NAMES.filter((_, i) => scheduleSettings.activeDays[i]).join(', ')}</p>
            </div>
          </div>
        )}

        {!scheduleSettings.enabled && (
          <p className="text-xs text-gray-500">Включите расписание для автоматического управления визитами: рабочие часы, дни недели, лимиты в день, автостоп при ошибках.</p>
        )}
      </div>

      {/* Proxy Mode */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><Wifi className="w-4 h-4 text-purple-400" />Режим работы с прокси</h3>
        <div className="flex items-start gap-4">
          <div className={`flex-1 p-4 rounded-lg border cursor-pointer transition-all ${behaviorSettings.useProxies ? 'bg-purple-500/10 border-purple-500/30' : 'bg-gray-700/20 border-gray-700/30 hover:border-gray-600/50'}`} onClick={() => updateBehaviorSettings({ useProxies: true })}>
            <div className="flex items-center gap-2 mb-2"><Wifi className="w-4 h-4 text-purple-400" /><span className="text-white text-sm font-medium">Через прокси</span>{behaviorSettings.useProxies && <span className="ml-auto text-xs bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded-full">Активно</span>}</div>
            <p className="text-xs text-gray-500">Каждый профиль использует отдельный прокси для смены IP.</p>
            {behaviorSettings.useProxies && proxies.length === 0 && <div className="mt-2 flex items-center gap-1.5 text-xs text-yellow-400"><AlertTriangle className="w-3 h-3" />Загрузите прокси в разделе «Прокси»</div>}
            {behaviorSettings.useProxies && proxies.length > 0 && <div className="mt-2 text-xs text-emerald-400">✓ Загружено {proxies.length} прокси</div>}
          </div>
          <div className={`flex-1 p-4 rounded-lg border cursor-pointer transition-all ${!behaviorSettings.useProxies ? 'bg-orange-500/10 border-orange-500/30' : 'bg-gray-700/20 border-gray-700/30 hover:border-gray-600/50'}`} onClick={() => updateBehaviorSettings({ useProxies: false })}>
            <div className="flex items-center gap-2 mb-2"><WifiOff className="w-4 h-4 text-orange-400" /><span className="text-white text-sm font-medium">Без прокси</span>{!behaviorSettings.useProxies && <span className="ml-auto text-xs bg-orange-500/20 text-orange-400 px-2 py-0.5 rounded-full">Активно</span>}</div>
            <p className="text-xs text-gray-500">Использовать локальный IP. Подходит для тестирования или VPN.</p>
            {!behaviorSettings.useProxies && <div className="mt-2 flex items-center gap-1.5 text-xs text-orange-400"><AlertTriangle className="w-3 h-3" />Все запросы идут с вашего IP</div>}
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {/* Direct Traffic */}
          <div className="bg-gray-700/20 border border-gray-700/30 rounded-lg p-4">
            <RangeSlider label="Прямые заходы (Direct Traffic)" value={behaviorSettings.directTrafficPercent} min={0} max={100} step={5} unit="%" onChange={v => updateBehaviorSettings({ directTrafficPercent: v })} />
            <div className="flex justify-between text-xs text-gray-500 mt-2"><span>🔍 Поиск: {100 - behaviorSettings.directTrafficPercent}%</span><span>🔗 Прямой: {behaviorSettings.directTrafficPercent}%</span></div>
          </div>

          {/* Referral Traffic */}
          <div className="bg-gray-700/20 border border-gray-700/30 rounded-lg p-4">
            <RangeSlider label="Реферальный трафик" value={behaviorSettings.referralTrafficPercent} min={0} max={80} step={5} unit="%" onChange={v => updateBehaviorSettings({ referralTrafficPercent: v })} />
            <div className="mt-3 bg-gray-800/50 rounded p-2 text-xs text-gray-400">
              📊 Итого: 🔍 Поиск <strong className="text-white">{Math.max(0, 100 - behaviorSettings.directTrafficPercent - behaviorSettings.referralTrafficPercent)}%</strong> · 🔗 Прямой <strong className="text-white">{behaviorSettings.directTrafficPercent}%</strong> · 🌐 Реферал <strong className="text-white">{behaviorSettings.referralTrafficPercent}%</strong>
            </div>
          </div>

          {/* Parallel Profiles */}
          <div>
            <label className="text-sm text-gray-400 mb-2 block">Параллельных профилей (потоков)</label>
            <input type="number" value={behaviorSettings.parallelProfiles} onChange={e => updateBehaviorSettings({ parallelProfiles: Math.max(1, parseInt(e.target.value) || 1) })} min={1} max={50} className="w-32 bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none" />
          </div>
        </div>
      </div>

      {/* Behavior Actions */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6">
        <h3 className="text-white font-semibold mb-4">Имитация действий</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <ToggleCard icon={<MousePointer2 className="w-5 h-5" />} title="Движение мыши" description="Беспорядочное движение курсора" enabled={behaviorSettings.enableMouseMovement} onChange={v => updateBehaviorSettings({ enableMouseMovement: v })} color="blue" />
          <ToggleCard icon={<Scroll className="w-5 h-5" />} title="Скроллинг" description="Прокрутка страницы с разной скоростью" enabled={behaviorSettings.enableScrolling} onChange={v => updateBehaviorSettings({ enableScrolling: v })} color="purple" />
          <ToggleCard icon={<MousePointerClick className="w-5 h-5" />} title="Клики" description="Клики по кнопкам и ссылкам" enabled={behaviorSettings.enableClicking} onChange={v => updateBehaviorSettings({ enableClicking: v })} color="amber" />
          <ToggleCard icon={<Keyboard className="w-5 h-5" />} title="Ввод текста" description="Печать в полях форм" enabled={behaviorSettings.enableTyping} onChange={v => updateBehaviorSettings({ enableTyping: v })} color="emerald" />
          <ToggleCard icon={<Eye className="w-5 h-5" />} title="Чтение страницы" description="Имитация чтения контента" enabled={behaviorSettings.enablePageReading} onChange={v => updateBehaviorSettings({ enablePageReading: v })} color="red" />
        </div>
      </div>

      {/* Detailed Settings */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><Gauge className="w-4 h-4 text-cyan-400" />Параметры поведения</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <RangeSlider label="Скорость скролла (мин)" value={behaviorSettings.scrollSpeedMin} min={10} max={500} unit=" px/s" onChange={v => updateBehaviorSettings({ scrollSpeedMin: v })} />
          <RangeSlider label="Скорость скролла (макс)" value={behaviorSettings.scrollSpeedMax} min={10} max={500} unit=" px/s" onChange={v => updateBehaviorSettings({ scrollSpeedMax: v })} />
          <RangeSlider label="Интенсивность мыши" value={behaviorSettings.mouseMovementIntensity} min={1} max={10} onChange={v => updateBehaviorSettings({ mouseMovementIntensity: v })} />
          <RangeSlider label="Вероятность клика" value={behaviorSettings.clickProbability} min={0} max={100} unit="%" onChange={v => updateBehaviorSettings({ clickProbability: v })} />
          <RangeSlider label="Пауза чтения (мин)" value={behaviorSettings.readingPauseMin} min={1} max={30} unit=" с" onChange={v => updateBehaviorSettings({ readingPauseMin: v })} />
          <RangeSlider label="Пауза чтения (макс)" value={behaviorSettings.readingPauseMax} min={1} max={60} unit=" с" onChange={v => updateBehaviorSettings({ readingPauseMax: v })} />
        </div>
      </div>

      {/* Warmup Settings */}
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><Timer className="w-4 h-4 text-orange-400" />Настройки нагула</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <RangeSlider label="Сайтов для нагула" value={behaviorSettings.warmupSitesCount} min={3} max={30} onChange={v => updateBehaviorSettings({ warmupSitesCount: v })} />
          <RangeSlider label="Время в песочнице" value={behaviorSettings.sandboxDuration} min={1} max={48} unit=" ч" onChange={v => updateBehaviorSettings({ sandboxDuration: v })} />
          <RangeSlider label="Реферальный нагул" value={behaviorSettings.referralWarmupPercent} min={0} max={100} unit="%" onChange={v => updateBehaviorSettings({ referralWarmupPercent: v })} />
        </div>
      </div>
    </div>
  );
};
