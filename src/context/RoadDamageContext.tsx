import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getStoredApiBaseUrl,
  getStoredConnectionMode,
  setStoredApiBaseUrl,
  setStoredConnectionMode,
} from '../services/apiClient';
import {
  checkBackendHealth,
  syncGpsModeWithBackend,
} from '../services/roadDamageService';
import {
  BackendHealthStatus,
  ConnectionMode,
  GpsMode,
} from '../types/roadDamage';

interface RoadDamageContextValue {
  apiBaseUrl: string;
  setApiBaseUrl: (url: string) => void;
  connectionMode: ConnectionMode;
  setConnectionMode: (mode: ConnectionMode) => void;
  gpsMode: GpsMode;
  setGpsMode: (mode: GpsMode) => Promise<void>;
  backendHealth: BackendHealthStatus;
  refreshHealth: (overrideUrl?: string) => Promise<BackendHealthStatus>;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  dataRevision: number;
  bumpDataRevision: () => void;
}

const RoadDamageContext = createContext<RoadDamageContextValue | undefined>(undefined);

export function RoadDamageProvider({ children }: { children: React.ReactNode }) {
  const [apiBaseUrl, setApiBaseUrlState] = useState<string>(() => getStoredApiBaseUrl());
  const [connectionMode, setConnectionModeState] = useState<ConnectionMode>(() =>
    getStoredConnectionMode()
  );
  const [gpsMode, setGpsModeState] = useState<GpsMode>('simulated');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [dataRevision, setDataRevision] = useState(0);
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>({
    connected: false,
    status: 'unreachable',
    model_name: 'YOLO26s',
    database: 'SQLite',
    gps_mode: 'simulated',
    message: 'Not checked yet',
  });

  const refreshHealth = useCallback(
    async (overrideUrl?: string) => {
      const target = overrideUrl ?? apiBaseUrl;
      const status = await checkBackendHealth(target);
      setBackendHealth(status);
      return status;
    },
    [apiBaseUrl]
  );

  useEffect(() => {
    if (connectionMode !== 'preview') {
      void refreshHealth();
    }
  }, [connectionMode, refreshHealth]);

  const setApiBaseUrl = useCallback((url: string) => {
    const saved = setStoredApiBaseUrl(url);
    setApiBaseUrlState(saved);
  }, []);

  const setConnectionMode = useCallback((mode: ConnectionMode) => {
    setStoredConnectionMode(mode);
    setConnectionModeState(mode);
  }, []);

  const setGpsMode = useCallback(async (mode: GpsMode) => {
    setGpsModeState(mode);
    await syncGpsModeWithBackend(mode);
  }, []);

  const bumpDataRevision = useCallback(() => {
    setDataRevision((n) => n + 1);
  }, []);

  return (
    <RoadDamageContext.Provider
      value={{
        apiBaseUrl,
        setApiBaseUrl,
        connectionMode,
        setConnectionMode,
        gpsMode,
        setGpsMode,
        backendHealth,
        refreshHealth,
        isSettingsOpen,
        setIsSettingsOpen,
        dataRevision,
        bumpDataRevision,
      }}
    >
      {children}
    </RoadDamageContext.Provider>
  );
}

export function useRoadDamage() {
  const ctx = useContext(RoadDamageContext);
  if (!ctx) {
    throw new Error('useRoadDamage must be used within RoadDamageProvider');
  }
  return ctx;
}
