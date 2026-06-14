import React, { useEffect, useState } from 'react';
import { Shield, Radar, AlertTriangle, CheckCircle2, Monitor, Cpu, Globe, Eye, Scan, History, Trash2, Target } from 'lucide-react';
import { useDetectorStore } from '../store/fingerprintDetectorStore';
import { useFingerprintStore } from '../store/fingerprintStore';

const SectionCard: React.FC<{ icon: React.ReactNode; title: string; color: string; children: React.ReactNode }> = ({ icon, title, color, children }) => (
  <div className={`bg-gray-800/50 border border-${color}-500/20 rounded-xl p-4`}>
    <div className={`flex items-center gap-2 mb-3 text-${color}-400`}>{icon}<h3 className="text-sm font-semibold text-white">{title}</h3></div>
    <div className="space-y-1">{children}</div>
  </div>
);

const InfoRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({ label, value, mono }) => (
  <div className="flex items-start justify-between gap-2 text-xs py-0.5">
    <span className="text-gray-500 shrink-0">{label}</span>
    <span className={`text-gray-300 text-right ${mono ? 'font-mono' : ''} break-all`}>{value}</span>
  </div>
);

export const FingerprintDetectorPanel: React.FC = () => {
  const { currentFingerprint, history, isScanning, lastError, scan, compareWithProfile, clearHistory } = useDetectorStore();
  const { profiles, activeProfileId } = useFingerprintStore();
  const [comparison, setComparison] = useState<any>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(activeProfileId || '');
  const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI?.isElectron;

  useEffect(() => { if (!currentFingerprint) scan(); }, []);

  const handleCompare = async () => {
    const profile = profiles.find(p => p.id === selectedProfileId);
    if (!profile) return;
    const result = await compareWithProfile(profile);
    setComparison(result);
  };

  const ScoreBadge = ({ score }: { score: number }) => {
    const color = score >= 80 ? 'emerald' : score >= 50 ? 'amber' : 'rose';
    const colors = { emerald: 'from-emerald-500 to-green-600', amber: 'from-amber-500 to-orange-600', rose: 'from-rose-500 to-red-600' };
    return (
      <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r ${colors[color as keyof typeof colors]} text-white font-bold shadow-lg`}>
        <Target className="w-5 h-5" /><span className="text-2xl">{score}%</span><span className="text-xs opacity-90">совпадение</span>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Radar className="w-6 h-6 text-cyan-400" /> FingerprintDetector</h1>
          <p className="text-sm text-gray-400 mt-1">Определение реального fingerprint и проверка утечек</p>
        </div>
        <button onClick={() => scan()} disabled={isScanning} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 rounded-lg text-white text-sm flex items-center gap-2">
          <Scan className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />{isScanning ? 'Сканирование...' : 'Сканировать'}
        </button>
      </div>

      {/* Пояснение */}
      <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-4">
        <p className="text-xs text-blue-300 font-medium mb-1">ℹ️ Что это?</p>
        <p className="text-xs text-gray-400">Этот детектор показывает fingerprint <strong className="text-white">окна приложения</strong> (Electron). Для проверки маскировки <strong className="text-white">Puppeteer браузера</strong> (который используется при накрутке) — используйте кнопку «🛡️ Проверить профиль» в разделе Профили → Антидетект (sannysoft).</p>
      </div>

      {lastError && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div><p className="text-sm font-medium text-rose-300">Ошибка сканирования</p><p className="text-xs text-rose-400/80 mt-1">{lastError}</p></div>
        </div>
      )}

      {currentFingerprint && (
        <>
          {/* Comparison */}
          <div className="bg-gradient-to-br from-indigo-900/40 to-purple-900/40 border border-indigo-500/30 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4"><Shield className="w-5 h-5 text-indigo-400" /><h2 className="text-base font-bold text-white">Сравнение с профилем</h2></div>
            <div className="flex items-center gap-3 mb-4">
              <select value={selectedProfileId} onChange={e => setSelectedProfileId(e.target.value)} className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">— Выберите профиль —</option>
                {profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button onClick={handleCompare} disabled={!selectedProfileId} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg text-white text-sm">Сравнить</button>
            </div>
            {comparison && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <ScoreBadge score={comparison.score} />
                  <div className="text-right"><p className="text-xs text-gray-400">Утечек</p><p className={`text-lg font-bold ${comparison.leaks.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{comparison.leaks.length}</p></div>
                </div>
                {comparison.leaks.length > 0 && (
                  <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
                    <p className="text-xs font-semibold text-rose-300 mb-2 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" />Обнаружены утечки:</p>
                    <div className="flex flex-wrap gap-1.5">{comparison.leaks.map((leak: string) => <span key={leak} className="px-2 py-0.5 bg-rose-500/20 border border-rose-500/30 rounded text-xs text-rose-300">{leak}</span>)}</div>
                  </div>
                )}
                {comparison.leaks.length === 0 && comparison.score === 100 && (
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" /><p className="text-sm text-emerald-300">Идеальное совпадение!</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Scan Results */}
          <div className="grid grid-cols-2 gap-3">
            <SectionCard icon={<Monitor className="w-4 h-4" />} title="Браузер" color="cyan">
              <InfoRow label="User-Agent" value={currentFingerprint.userAgent} mono />
              <InfoRow label="Platform" value={currentFingerprint.platform} />
              <InfoRow label="Languages" value={currentFingerprint.languages.join(', ')} />
              <InfoRow label="Timezone" value={`${currentFingerprint.timezone} (UTC${currentFingerprint.timezoneOffset > 0 ? '-' : '+'}${Math.abs(currentFingerprint.timezoneOffset / 60)})`} />
            </SectionCard>
            <SectionCard icon={<Cpu className="w-4 h-4" />} title="Hardware" color="purple">
              <InfoRow label="CPU Cores" value={String(currentFingerprint.hardwareConcurrency)} />
              <InfoRow label="Memory" value={currentFingerprint.deviceMemory ? `${currentFingerprint.deviceMemory} GB` : 'N/A'} />
              <InfoRow label="Screen" value={`${currentFingerprint.screen.width}×${currentFingerprint.screen.height}`} />
              <InfoRow label="Color Depth" value={`${currentFingerprint.screen.colorDepth} bit`} />
            </SectionCard>
            <SectionCard icon={<Globe className="w-4 h-4" />} title="WebGL" color="violet">
              <InfoRow label="Vendor" value={currentFingerprint.webgl.vendor || 'N/A'} />
              <InfoRow label="Renderer" value={currentFingerprint.webgl.renderer || 'N/A'} />
              <InfoRow label="Extensions" value={String(currentFingerprint.webgl.supportedExtensions)} />
            </SectionCard>
            <SectionCard icon={<Eye className="w-4 h-4" />} title="Canvas & Audio" color="amber">
              <InfoRow label="Canvas Hash" value={currentFingerprint.canvas.hash} mono />
              <InfoRow label="Audio Hash" value={currentFingerprint.audio.hash} mono />
              <InfoRow label="WebRTC IPs" value={currentFingerprint.webrtc.leakedIPs.join(', ') || 'None'} />
              <InfoRow label="Fonts" value={`${currentFingerprint.fonts.count} detected`} />
            </SectionCard>
          </div>

          {/* Automation Detection */}
          <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
            <h3 className="text-white text-sm font-semibold mb-3">🤖 Детекция автоматизации</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'WebDriver', detected: currentFingerprint.automation.webdriver },
                { label: 'Navigator.webdriver', detected: currentFingerprint.automation.navigator_webdriver },
                { label: 'Chrome Runtime', detected: currentFingerprint.automation.chrome_runtime },
                { label: 'Автоматизация', detected: currentFingerprint.automation.automation_detected },
              ].map(item => (
                <div key={item.label} className={`rounded-lg p-3 text-center ${item.detected ? 'bg-rose-500/10 border border-rose-500/20' : 'bg-emerald-500/10 border border-emerald-500/20'}`}>
                  <p className="text-xs text-gray-500 mb-1">{item.label}</p>
                  <p className={`text-sm font-medium ${item.detected ? 'text-rose-400' : 'text-emerald-400'}`}>{item.detected ? '⚠️ Обнаружен' : '✅ Чисто'}</p>
                </div>
              ))}
            </div>
          </div>

          {/* History */}
          {history.length > 0 && (
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-white text-sm font-semibold flex items-center gap-2"><History className="w-4 h-4 text-gray-400" /> История ({history.length})</h3>
                <button onClick={clearHistory} className="text-xs text-gray-500 hover:text-gray-400 flex items-center gap-1"><Trash2 className="w-3 h-3" /> Очистить</button>
              </div>
              <div className="space-y-1.5">
                {history.slice(0, 5).map((item, i) => (
                  <div key={i} className="flex items-center justify-between bg-gray-900/30 rounded-lg px-3 py-2">
                    <span className="text-xs text-gray-500">{new Date(item.timestamp).toLocaleString('ru-RU')}</span>
                    {item.comparison && <span className={`text-xs font-medium ${item.comparison.score >= 80 ? 'text-emerald-400' : item.comparison.score >= 50 ? 'text-amber-400' : 'text-rose-400'}`}>{item.comparison.score}%</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
