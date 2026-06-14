/**
 * BehaviorVisualizer v4.1
 *
 * ✅ ИСПРАВЛЕНО: подключены IPC events из Electron
 *   - automation-screenshot → реальные скриншоты браузера
 *   - automation-action → реальные действия (поиск, клик, скролл)
 *   - automation-log → логи из browser-automation.cjs
 */
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useAppStore } from '../store/appStore';
import { Monitor, Lock } from 'lucide-react';

export const BehaviorVisualizer: React.FC = () => {
  const { workerStatus, currentAction } = useAppStore();
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [scrollPos, setScrollPos] = useState(0);
  const [typingText, setTypingText] = useState('');
  const [clicks, setClicks] = useState<Array<{ x: number; y: number; id: number }>>([]);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [electronAction, setElectronAction] = useState<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI?.isElectron;
  const isActive = workerStatus.isRunning;

  // Подключаем IPC события из Electron
  useEffect(() => {
    if (!isElectron) return;
    const api = (window as any).electronAPI;

    // Скриншоты из реального браузера
    api.onAutomationScreenshot((data: any) => {
      if (data?.image) {
        setScreenshot(`data:image/jpeg;base64,${data.image}`);
      }
    });

    // Действия из browser-automation.cjs
    api.onAutomationAction((data: any) => {
      if (data) {
        setElectronAction(data);
      }
    });

    return () => {
      api.removeAutomationListeners();
    };
  }, [isElectron]);

  // Определяем что показывать — реальные данные из Electron или симуляцию
  const displayAction = electronAction || currentAction;
  const displayUrl = displayAction?.url || currentAction.url;

  // Mouse movement simulation (только в веб-режиме)
  useEffect(() => {
    if (!isActive || isElectron) return;
    const interval = setInterval(() => {
      setMousePos({
        x: 20 + Math.random() * 60,
        y: 10 + Math.random() * 80,
      });
    }, 1500 + Math.random() * 2000);
    return () => clearInterval(interval);
  }, [isActive, isElectron]);

  // Scroll simulation (только в веб-режиме)
  useEffect(() => {
    if (!isActive || isElectron) return;
    const interval = setInterval(() => {
      setScrollPos(prev => {
        const next = prev + (Math.random() * 20 - 5);
        return Math.max(0, Math.min(100, next));
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [isActive, isElectron]);

  // Typing simulation
  useEffect(() => {
    const query = displayAction?.searchQuery || currentAction.searchQuery;
    if (!isActive || displayAction?.type !== 'searching' || !query) {
      setTypingText('');
      return;
    }
    let i = 0;
    setTypingText('');
    const interval = setInterval(() => {
      if (i < query.length) {
        setTypingText(query.slice(0, i + 1));
        i++;
      } else {
        clearInterval(interval);
      }
    }, 80 + Math.random() * 120);
    return () => clearInterval(interval);
  }, [isActive, displayAction?.type, displayAction?.searchQuery, currentAction.searchQuery]);

  // Click simulation (только в веб-режиме)
  useEffect(() => {
    if (!isActive || isElectron) return;
    const interval = setInterval(() => {
      const newClick = { x: 10 + Math.random() * 80, y: 10 + Math.random() * 80, id: Date.now() };
      setClicks(prev => [...prev.slice(-5), newClick]);
      setTimeout(() => {
        setClicks(prev => prev.filter(c => c.id !== newClick.id));
      }, 800);
    }, 4000 + Math.random() * 3000);
    return () => clearInterval(interval);
  }, [isActive, isElectron]);

  // Очищаем скриншот через 30 секунд неактивности
  useEffect(() => {
    if (!screenshot) return;
    const timeout = setTimeout(() => setScreenshot(null), 30000);
    return () => clearTimeout(timeout);
  }, [screenshot]);

  const getActionIcon = () => {
    const type = displayAction?.type || currentAction.type;
    switch (type) {
      case 'searching': return '🔍';
      case 'navigating': return '📄';
      case 'mouse': return '🖱️';
      case 'scroll': return '📜';
      case 'click': return '👆';
      case 'typing': return '⌨️';
      case 'reading': return '👁️';
      case 'warmup': return '🔥';
      case 'direct': return '🔗';
      default: return '⏸️';
    }
  };

  const description = displayAction?.description || currentAction.description;
  const progress = displayAction?.progress || currentAction.progress;

  return (
    <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
      {/* Browser Chrome */}
      <div className="flex items-center justify-between px-4 py-2 bg-gray-900/80 border-b border-gray-700/50">
        <div className="flex items-center gap-2">
          <Monitor className="w-4 h-4 text-gray-500" />
          <span className="text-sm text-gray-400">Просмотр браузера</span>
          <span className={`text-xs px-2 py-0.5 rounded ${isElectron ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-700 text-gray-500'}`}>
            {isElectron ? '🖥️ Desktop' : '🌐 Симуляция'}
          </span>
        </div>
        {isActive && (
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <span>{getActionIcon()}</span>
            <span className="max-w-xs truncate">{description}</span>
          </div>
        )}
      </div>

      {/* URL Bar */}
      <div className="px-4 py-2 bg-gray-900/50 border-b border-gray-700/30">
        <div className="bg-gray-800 rounded-lg px-3 py-1.5 flex items-center gap-2 text-sm">
          <Lock className="w-3 h-3 text-gray-600" />
          <span className="text-gray-400 font-mono text-xs truncate">
            {!workerStatus.isRunning ? (
              'about:blank'
            ) : displayAction?.type === 'typing' || (currentAction.type === 'searching' && typingText) ? (
              <>{(displayUrl || 'https://yandex.ru').replace('https://', '')}/search?text={typingText}<span className="animate-pulse">|</span></>
            ) : (displayAction?.type === 'searching' || currentAction.type === 'searching') && (displayAction?.searchQuery || currentAction.searchQuery) ? (
              <>{(displayUrl || 'https://yandex.ru').replace('https://', '')}/search?q={displayAction?.searchQuery || currentAction.searchQuery}</>
            ) : displayUrl ? (
              <>{displayUrl.replace('https://', '')}</>
            ) : 'about:blank'}
          </span>
        </div>
      </div>

      {/* Browser Content */}
      <div ref={containerRef} className="relative h-64 bg-gray-900/30 overflow-hidden">
        {/* Mouse cursor (только веб-режим) */}
        {workerStatus.isRunning && !isElectron && (
          <div
            className="absolute w-4 h-4 pointer-events-none z-10 transition-all duration-1000 ease-in-out"
            style={{ left: `${mousePos.x}%`, top: `${mousePos.y}%` }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M1 1L6 14L8 8L14 6L1 1Z" fill="white" stroke="black" strokeWidth="0.5" />
            </svg>
          </div>
        )}

        {/* Click indicators (только веб-режим) */}
        {!isElectron && clicks.map(c => (
          <div
            key={c.id}
            className="absolute w-6 h-6 rounded-full border-2 border-cyan-400 animate-ping"
            style={{ left: `${c.x}%`, top: `${c.y}%` }}
          />
        ))}

        {/* Скриншот из Electron */}
        {screenshot && isElectron && workerStatus.isRunning && (
          <img
            src={screenshot}
            alt="Browser screenshot"
            className="absolute inset-0 w-full h-full object-contain"
          />
        )}

        {/* Idle state */}
        {!workerStatus.isRunning && (
          <div className="flex flex-col items-center justify-center h-full text-gray-600">
            <Monitor className="w-12 h-12 mb-3 opacity-30" />
            <p className="text-sm">Нажмите «Запустить» для начала</p>
            <p className="text-xs text-gray-700 mt-1">Здесь будут отображаться действия браузера</p>
          </div>
        )}

        {/* Active state without screenshot */}
        {workerStatus.isRunning && !screenshot && (
          <div className="flex flex-col items-center justify-center h-full text-gray-500 p-4">
            {(displayAction?.type || currentAction.type) === 'idle' ? (
              <p className="text-sm">{description}</p>
            ) : (
              <div className="text-center space-y-2">
                <p className="text-lg">{getActionIcon()}</p>
                <p className="text-sm text-gray-300">{description}</p>
                {displayUrl && <p className="text-xs text-gray-600 font-mono">{displayUrl}</p>}
                {(displayAction?.searchQuery || currentAction.searchQuery) && (
                  <p className="text-xs text-cyan-400">Запрос: {displayAction?.searchQuery || currentAction.searchQuery}</p>
                )}
                {progress > 0 && (
                  <div className="w-48 mx-auto bg-gray-800 rounded-full h-1.5 mt-2">
                    <div className="bg-cyan-500 h-1.5 rounded-full transition-all" style={{ width: `${progress}%` }} />
                  </div>
                )}
                {!isElectron && (
                  <p className="text-xs text-gray-600 mt-2">💡 В Desktop версии здесь будут скриншоты реального браузера</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Scroll indicator (веб-режим) */}
        {workerStatus.isRunning && !isElectron && (
          <div className="absolute right-1 top-0 bottom-0 w-1.5 bg-gray-800/50 rounded-full">
            <div
              className="w-full bg-gray-600 rounded-full transition-all duration-1000"
              style={{ height: '20%', marginTop: `${scrollPos * 0.8}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
