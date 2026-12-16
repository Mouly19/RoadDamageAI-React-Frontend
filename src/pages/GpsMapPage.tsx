import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, Search } from 'lucide-react';
import { SeverityText } from '../components/SeverityText';
import { useRoadDamage } from '../context/RoadDamageContext';
import { severityColorHex } from '../data/seedData';
import {
  fetchMapPoints,
  getBrowserGpsCoordinate,
} from '../services/roadDamageService';
import { DamageMapPoint, GpsMode, SeverityLevel } from '../types/roadDamage';

export function GpsMapPage() {
  const { dataRevision, gpsMode } = useRoadDamage();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.CircleMarker>>(new Map());

  const [points, setPoints] = useState<DamageMapPoint[]>([]);
  const [severityFilter, setSeverityFilter] = useState<SeverityLevel | 'All'>('All');
  const [modeFilter, setModeFilter] = useState<GpsMode | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [showRouteLine, setShowRouteLine] = useState(true);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const data = await fetchMapPoints();
      if (active) setPoints(data);
    }
    void load();
    return () => {
      active = false;
    };
  }, [dataRevision]);

  const filteredPoints = useMemo(() => {
    return points.filter((p) => {
      if (severityFilter !== 'All' && p.severity !== severityFilter) return false;
      if (modeFilter !== 'all' && p.gps_mode !== modeFilter) return false;
      if (
        searchQuery.trim() &&
        !p.road_name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !p.class_name.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [points, severityFilter, modeFilter, searchQuery]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [47.684, -122.356],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Sync markers and optional video survey route polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    if (showRouteLine) {
      const videoRouteCoords = filteredPoints
        .filter((p) => p.source_type === 'video')
        .map((p) => [p.latitude, p.longitude] as [number, number]);
      if (videoRouteCoords.length >= 2) {
        L.polyline(videoRouteCoords, {
          color: '#0f172a',
          weight: 3,
          opacity: 0.55,
          dashArray: '6, 6',
        }).addTo(layer);
      }
    }

    const bounds: L.LatLngExpression[] = [];

    filteredPoints.forEach((pt) => {
      const color = severityColorHex(pt.severity);
      const isSelected = selectedPointId === pt.id;

      const marker = L.circleMarker([pt.latitude, pt.longitude], {
        radius: isSelected ? 11 : pt.severity === 'Critical' ? 9 : 7,
        fillColor: color,
        color: '#ffffff',
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const popupHtml = `
        <div style="width: 240px; padding: 12px; font-family: 'DM Sans', sans-serif;">
          <div style="font-weight: 600; font-size: 13px; color: #0f172a; margin-bottom: 4px;">
            ${pt.road_name}
          </div>
          <div style="font-size: 12px; color: #475569; margin-bottom: 8px;">
            ${pt.primary_class} · ${pt.class_name}
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; color: #334155; border-top: 1px solid #e2e8f0; padding-top: 6px;">
            <span>Severity: <strong>${pt.severity} (${pt.severity_score})</strong></span>
            <span>${Math.round(pt.confidence * 100)}% conf</span>
          </div>
          <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #64748b; margin-top: 4px;">
            ${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)}
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        setSelectedPointId(pt.id);
      });

      marker.addTo(layer);
      markerMapRef.current.set(pt.id, marker);
      bounds.push([pt.latitude, pt.longitude]);
    });

    if (bounds.length > 0 && !selectedPointId) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 14 });
    }
  }, [filteredPoints, selectedPointId, showRouteLine]);

  const handleSelectPoint = (pt: DamageMapPoint) => {
    setSelectedPointId(pt.id);
    const map = mapInstanceRef.current;
    if (map) {
      map.flyTo([pt.latitude, pt.longitude], 15, { duration: 0.6 });
      const marker = markerMapRef.current.get(pt.id);
      marker?.openPopup();
    }
  };

  const handleLocateVehicle = async () => {
    setLocating(true);
    try {
      const coord = await getBrowserGpsCoordinate(gpsMode, 'Active Survey Position');
      const map = mapInstanceRef.current;
      if (map) {
        map.flyTo([coord.latitude, coord.longitude], 15, { duration: 0.7 });
      }
    } finally {
      setLocating(false);
    }
  };

  const severities: Array<SeverityLevel | 'All'> = [
    'All',
    'Critical',
    'High',
    'Moderate',
    'Low',
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            GPS Road Damage Geospatial Map
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Explore geolocated potholes and cracks across simulated and real-device GPS survey tracks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowRouteLine((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showRouteLine
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Survey Route Track</span>
          </button>

          <button
            type="button"
            onClick={handleLocateVehicle}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{locating ? 'Locating...' : 'Center on GPS'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {severities.map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  severityFilter === sev
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'simulated', 'real'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  modeFilter === m
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'all' ? 'All GPS' : m === 'real' ? 'Real GPS' : 'Simulated'}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full md:w-64">
          <Search
            className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter street or class..."
            className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Map + Synchronized Coordinate Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden relative min-h-[480px]">
          <div ref={mapContainerRef} className="w-full h-[520px]" />

          {/* Map Legend Overlay */}
          <div className="absolute bottom-3 left-3 z-[400] rounded-lg border border-slate-200 bg-white/95 backdrop-blur-sm px-3 py-2 text-xs shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              {(['Critical', 'High', 'Moderate', 'Low'] as SeverityLevel[]).map((sev) => (
                <span key={sev} className="inline-flex items-center gap-1.5 text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: severityColorHex(sev) }}
                    aria-hidden="true"
                  />
                  <span>{sev}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white flex flex-col max-h-[520px]">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Logged Coordinates
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {filteredPoints.length} markers
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredPoints.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No damage coordinates match your current filters.
              </div>
            ) : (
              filteredPoints.map((pt) => {
                const active = selectedPointId === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => handleSelectPoint(pt)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {pt.road_name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono text-slate-700">{pt.primary_class}</span>{' '}
                          · {pt.class_name} · {pt.gps_mode === 'real' ? 'Real GPS' : 'Sim'}
                        </div>
                      </div>
                      <SeverityText severity={pt.severity} showIcon={false} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        {pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)}
                      </span>
                      <span>Score {pt.severity_score}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
