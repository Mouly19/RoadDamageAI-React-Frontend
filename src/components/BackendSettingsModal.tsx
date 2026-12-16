import { useState } from 'react';
import { CheckCircle2, RefreshCw, RotateCcw, Server, X, XCircle } from 'lucide-react';
import { useRoadDamage } from '../context/RoadDamageContext';
import { resetPreviewWorkspace } from '../services/roadDamageService';
import { ConnectionMode } from '../types/roadDamage';

export function BackendSettingsModal() {
  const {
    isSettingsOpen,
    setIsSettingsOpen,
    apiBaseUrl,
    setApiBaseUrl,
    connectionMode,
    setConnectionMode,
    backendHealth,
    refreshHealth,
    bumpDataRevision,
  } = useRoadDamage();

  const [draftUrl, setDraftUrl] = useState(apiBaseUrl);
  const [testing, setTesting] = useState(false);

  if (!isSettingsOpen) return null;

  const handleSaveAndTest = async () => {
    setTesting(true);
    setApiBaseUrl(draftUrl);
    await refreshHealth(draftUrl);
    setTesting(false);
  };

  const handleResetLocal = () => {
    resetPreviewWorkspace();
    bumpDataRevision();
  };

  const modes: Array<{ value: ConnectionMode; label: string; desc: string }> = [
    {
      value: 'auto',
      label: 'Auto (FastAPI + Preview Fallback)',
      desc: 'Queries FastAPI first; falls back to sample data if local server is offline.',
    },
    {
      value: 'live',
      label: 'Strict FastAPI Live Only',
      desc: 'Requires live FastAPI backend responses for every request.',
    },
    {
      value: 'preview',
      label: 'Local Presentation Preview',
      desc: 'Runs entirely on browser sample data without network calls.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backend-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-slate-700" aria-hidden="true" />
            <h2 id="backend-modal-title" className="text-base font-semibold text-slate-900">
              FastAPI Backend Configuration
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsSettingsOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          <div>
            <label
              htmlFor="fastapi-url-input"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              FastAPI Server Base URL
            </label>
            <div className="flex gap-2">
              <input
                id="fastapi-url-input"
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="http://localhost:8000"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveAndTest}
                disabled={testing}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
                <span>{testing ? 'Testing...' : 'Save & Test'}</span>
              </button>
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-xs">
              {backendHealth.connected ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Connected · {backendHealth.model_name} · {backendHealth.database} ·{' '}
                    <span className="font-mono tabular-nums">{backendHealth.latency_ms} ms</span>
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <XCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>{backendHealth.message}</span>
                </span>
              )}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <p className="text-sm font-medium text-slate-800 mb-2.5">Data Source Mode</p>
            <div className="space-y-2">
              {modes.map((m) => {
                const active = connectionMode === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setConnectionMode(m.value)}
                    className={`w-full text-left rounded-lg border px-3.5 py-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-sm font-medium text-slate-900">{m.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-700 mb-2">
              Expected FastAPI Endpoints
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>GET /health</div>
              <div>POST /api/analyze/image</div>
              <div>POST /api/analyze/video</div>
              <div>GET /api/map/damages</div>
              <div>GET /api/analytics</div>
              <div>GET /api/reports</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 bg-slate-50 rounded-b-xl">
          <button
            type="button"
            onClick={handleResetLocal}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Preview Samples</span>
          </button>
          <button
            type="button"
            onClick={() => setIsSettingsOpen(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
