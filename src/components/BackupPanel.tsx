/**
 * TrafficBot Pro v5.1 — Backup Panel
 * 
 * ✅ Автобэкап + ручной бэкап + восстановление
 *
 * НОВЫЙ ФАЙЛ: src/components/BackupPanel.tsx
 *
 * Использование: импортируйте в любую страницу:
 *   import { BackupPanel } from './BackupPanel';
 *   <BackupPanel />
 *
 * Или добавьте в AnalyticsPanel / Dashboard.
 */
import React, { useState, useEffect } from 'react';
import {
  HardDrive, Download, Upload, Trash2, RefreshCw, FolderOpen,
  Clock, CheckCircle, AlertTriangle, Loader2, Shield
} from 'lucide-react';

interface BackupInfo {
  filename: string;
  path: string;
  size: number;
  created: number;
  profiles?: number;
  proxies?: number;
  tasks?: number;
  version?: string;
}

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
    return (window as any).electronAPI;
  }
  return null;
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
};

const formatDate = (ts: number): string => {
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
};

const formatAge = (ts: number): string => {
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}ч назад`;
  const days = Math.floor(hours / 24);
  return `${days}д назад`;
};

export const BackupPanel: React.FC = () => {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [backupPath, setBackupPath] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const api = getElectronAPI();
  const isElectron = !!api;

  const loadBackups = async () => {
    if (!api?.backupList) return;
    setLoading(true);
    try {
      const result = await api.backupList();
      if (result.success) setBackups(result.backups || []);
    } catch {}
    setLoading(false);
  };

  const loadPath = async () => {
    if (!api?.backupGetPath) return;
    try {
      const result = await api.backupGetPath();
      if (result.success) setBackupPath(result.path);
    } catch {}
  };

  useEffect(() => {
    loadBackups();
    loadPath();
  }, []);

  const handleCreate = async () => {
    if (!api?.backupCreate) return;
    setCreating(true);
    setMessage(null);
    try {
      const result = await api.backupCreate();
      if (result.success) {
        setMessage({ type: 'success', text: '💾 Бэкап создан!' });
        setTimeout(() => loadBackups(), 2000); // даём время на запись
      } else {
        setMessage({ type: 'error', text: `❌ Ошибка: ${result.error}` });
      }
    } catch (e: any) {
      setMessage({ type: 'error', text: `❌ ${e.message}` });
    }
    setCreating(false);
  };

  const handleRestore = async (filename: string) => {
    if (!api?.backupRestore) return;
    if (!confirm(`Восстановить из бэкапа "${filename}"?\n\nТекущие данные будут заменены.\nПеред восстановлением автоматически создаётся бэкап текущего состояния.`)) return;
    setRestoring(filename);
    setMessage(null);
    try {
      const result = await api.backupRestore(filename);
      if (result.success) {
        setMessage({ type: 'success', text: '✅ Восстановлено! Страница перезагружается...' });
      } else {
        setMessage({ type: 'error', text: `❌ ${result.error}` });
      }
    } catch (e: any) {
      setMessage({ type: 'error', text: `❌ ${e.message}` });
    }
    setRestoring(null);
  };

  const handleDelete = async (filename: string) => {
    if (!api?.backupDelete) return;
    if (!confirm(`Удалить бэкап "${filename}"?`)) return;
    try {
      await api.backupDelete(filename);
      loadBackups();
    } catch {}
  };

  return (
    <div className="bg-gradient-to-br from-blue-900/20 to-indigo-900/10 border border-blue-500/20 rounded-xl overflow-hidden">
      <div className="p-5 flex items-center justify-between border-b border-blue-500/10">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-blue-400" />
          <div>
            <h3 className="text-white font-semibold">💾 Автобэкап</h3>
            <p className="text-gray-500 text-xs">Автосохранение каждые 30 мин · до 10 копий</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCreate}
            disabled={creating || !isElectron}
            className="text-xs bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-50 text-blue-400 px-3 py-1.5 rounded transition-all flex items-center gap-1.5"
          >
            {creating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
            Создать бэкап
          </button>
          <button
            onClick={loadBackups}
            disabled={loading}
            className="text-xs bg-gray-700/50 hover:bg-gray-700 text-gray-400 px-2.5 py-1.5 rounded transition-all"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-5 space-y-3">
        {!isElectron && (
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-yellow-400" />
            <span className="text-yellow-300 text-xs">Бэкапы доступны только в Desktop версии</span>
          </div>
        )}

        {message && (
          <div className={`rounded-lg p-3 flex items-center gap-2 text-xs ${
            message.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300' : 'bg-red-500/10 border border-red-500/20 text-red-300'
          }`}>
            {message.type === 'success' ? <CheckCircle className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            {message.text}
          </div>
        )}

        {backups.length === 0 ? (
          <div className="text-center py-6">
            <HardDrive className="w-10 h-10 text-gray-700 mx-auto mb-2" />
            <p className="text-gray-500 text-sm">Нет бэкапов</p>
            <p className="text-gray-600 text-xs mt-1">Первый автобэкап создастся через 5 минут после запуска</p>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {backups.map((backup) => (
              <div
                key={backup.filename}
                className="bg-gray-800/50 border border-gray-700/30 rounded-lg p-3 flex items-center justify-between group hover:border-blue-500/20 transition-all"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <HardDrive className="w-4 h-4 text-blue-400/60 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-white text-xs font-mono truncate">{backup.filename}</p>
                    <div className="flex items-center gap-2 mt-0.5 text-gray-500 text-[10px]">
                      <span className="flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" /> {formatAge(backup.created)}</span>
                      <span>{formatSize(backup.size)}</span>
                      {backup.profiles !== undefined && <span>👤{backup.profiles}</span>}
                      {backup.proxies !== undefined && <span>🌐{backup.proxies}</span>}
                      {backup.tasks !== undefined && <span>📋{backup.tasks}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <button
                    onClick={() => handleRestore(backup.filename)}
                    disabled={restoring === backup.filename}
                    className="p-1.5 hover:bg-blue-500/20 rounded text-blue-400 transition-all"
                    title="Восстановить"
                  >
                    {restoring === backup.filename ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => handleDelete(backup.filename)}
                    className="p-1.5 hover:bg-red-500/20 rounded text-red-400/60 hover:text-red-400 transition-all"
                    title="Удалить"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {backupPath && (
          <div className="flex items-center gap-2 text-[10px] text-gray-600 mt-2">
            <FolderOpen className="w-3 h-3" />
            <span className="font-mono truncate">{backupPath}</span>
          </div>
        )}
      </div>
    </div>
  );
};
