import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  ScanSearch,
  Upload,
} from 'lucide-react';
import { DetectionOverlayImage } from '../components/DetectionOverlayImage';
import { SeverityText } from '../components/SeverityText';
import { useRoadDamage } from '../context/RoadDamageContext';
import { SAMPLE_ROAD_IMAGES, classColorHex } from '../data/seedData';
import {
  analyzeImage,
  fetchImageInspections,
  getBrowserGpsCoordinate,
} from '../services/roadDamageService';
import { ImageInspectionResult } from '../types/roadDamage';

const SAMPLE_PRESETS = [
  {
    key: 'pothole',
    label: 'Pothole & Fatigue',
    filename: 'greenwood_ave_pothole.jpg',
    roadName: 'Greenwood Ave N · Sector 4',
    url: SAMPLE_ROAD_IMAGES.pothole,
  },
  {
    key: 'alligator',
    label: 'Alligator Cracking',
    filename: 'aurora_alligator_crack.jpg',
    roadName: 'Aurora Ave N · Mile 7.2',
    url: SAMPLE_ROAD_IMAGES.alligator,
  },
  {
    key: 'longitudinal',
    label: 'Longitudinal Crack',
    filename: 'holman_longitudinal_crack.jpg',
    roadName: 'Holman Rd NW · Westbound',
    url: SAMPLE_ROAD_IMAGES.longitudinal,
  },
  {
    key: 'highway',
    label: 'Arterial Intersection',
    filename: 'ballard_arterial_frame.jpg',
    roadName: '15th Ave NW & Market St',
    url: SAMPLE_ROAD_IMAGES.highwayFrame,
  },
];

export function ImageAnalysisPage() {
  const location = useLocation();
  const { gpsMode, bumpDataRevision } = useRoadDamage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [history, setHistory] = useState<ImageInspectionResult[]>([]);
  const [activeResult, setActiveResult] = useState<ImageInspectionResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_ROAD_IMAGES.pothole);
  const [samplePreset, setSamplePreset] = useState(SAMPLE_PRESETS[0]);
  const [roadName, setRoadName] = useState('Greenwood Ave N · Sector 4');
  const [latitude, setLatitude] = useState('47.690420');
  const [longitude, setLongitude] = useState('-122.355410');
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.45);
  const [showBoxes, setShowBoxes] = useState(true);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      const items = await fetchImageInspections();
      if (!active) return;
      setHistory(items);
      const navState = location.state as { inspectionId?: string } | null;
      const target =
        (navState?.inspectionId && items.find((i) => i.id === navState.inspectionId)) ||
        items[0] ||
        null;
      if (target) {
        setActiveResult(target);
        setPreviewUrl(target.image_url);
        setRoadName(target.gps.road_name || '');
        setLatitude(target.gps.latitude.toFixed(6));
        setLongitude(target.gps.longitude.toFixed(6));
      }
    }
    void loadHistory();
    return () => {
      active = false;
    };
  }, [location.state]);

  const handleFileSelected = (file: File) => {
    setSelectedFile(file);
    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && dropped.type.startsWith('image/')) {
      handleFileSelected(dropped);
    }
  };

  const handleSelectPreset = (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setSelectedFile(null);
    setSamplePreset(preset);
    setPreviewUrl(preset.url);
    setRoadName(preset.roadName);
    setErrorMsg(null);
  };

  const handleCaptureGps = async () => {
    setGpsLoading(true);
    try {
      const coord = await getBrowserGpsCoordinate(gpsMode, roadName || 'Survey Corridor');
      setLatitude(coord.latitude.toFixed(6));
      setLongitude(coord.longitude.toFixed(6));
      if (coord.road_name && gpsMode === 'real') {
        setRoadName(coord.road_name);
      }
    } finally {
      setGpsLoading(false);
    }
  };

  const handleRunAnalysis = async () => {
    setAnalyzing(true);
    setErrorMsg(null);
    setSelectedDetectionId(null);
    try {
      const parsedLat = Number.parseFloat(latitude);
      const parsedLng = Number.parseFloat(longitude);
      const gpsCoord =
        Number.isFinite(parsedLat) && Number.isFinite(parsedLng)
          ? {
              latitude: parsedLat,
              longitude: parsedLng,
              road_name: roadName.trim() || 'Survey Road Segment',
              mode: gpsMode,
              timestamp: new Date().toISOString(),
            }
          : await getBrowserGpsCoordinate(gpsMode, roadName);

      const res = await analyzeImage({
        file: selectedFile || undefined,
        sampleImageUrl: selectedFile ? undefined : samplePreset.url,
        sampleFilename: selectedFile ? undefined : samplePreset.filename,
        gpsMode,
        gpsCoordinate: gpsCoord,
        confidenceThreshold,
      });

      setActiveResult(res);
      setPreviewUrl(res.annotated_image_url || res.image_url);
      setHistory((prev) => [res, ...prev.filter((p) => p.id !== res.id)].slice(0, 12));
      bumpDataRevision();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to analyze image. Check FastAPI connection settings.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExportJson = () => {
    if (!activeResult) return;
    const blob = new Blob([JSON.stringify(activeResult, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeResult.id}_detections.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const displayedDetections =
    activeResult && activeResult.image_url === previewUrl ? activeResult.detections : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Single-Frame Pavement Image Analysis
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload a road photograph or pick a survey frame to run YOLO26s damage detection and GPS tagging.
          </p>
        </div>
        {activeResult && (
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4 text-slate-600" />
            <span>Export JSON</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Controls Panel */}
        <section className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-2.5">
              1. Road Frame Input
            </h3>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center hover:border-slate-500 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Upload className="h-5 w-5 mx-auto text-slate-500 mb-1.5" aria-hidden="true" />
              <div className="text-sm font-medium text-slate-800">
                {selectedFile ? selectedFile.name : 'Drop road image or click to browse'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                JPG, PNG, or WEBP · Sent as multipart/form-data
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileSelected(file);
                }}
              />
            </div>

            <div className="mt-3">
              <div className="text-xs font-medium text-slate-500 mb-1.5">
                Or test with survey sample frames:
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SAMPLE_PRESETS.map((preset) => {
                  const active = !selectedFile && samplePreset.key === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors truncate cursor-pointer ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                2. GPS Tagging ({gpsMode === 'real' ? 'Real GPS' : 'Simulated'})
              </h3>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 cursor-pointer whitespace-nowrap"
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>{gpsLoading ? 'Acquiring...' : 'Capture Fix'}</span>
              </button>
            </div>

            <div>
              <label htmlFor="road-name-input" className="block text-xs text-slate-600 mb-1">
                Corridor / Street Segment
              </label>
              <input
                id="road-name-input"
                type="text"
                value={roadName}
                onChange={(e) => setRoadName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="lat-input" className="block text-xs text-slate-600 mb-1">
                  Latitude
                </label>
                <input
                  id="lat-input"
                  type="text"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="lng-input" className="block text-xs text-slate-600 mb-1">
                  Longitude
                </label>
                <input
                  id="lng-input"
                  type="text"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="conf-slider" className="font-medium text-slate-700">
                Confidence Threshold
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {Math.round(confidenceThreshold * 100)}%
              </span>
            </div>
            <input
              id="conf-slider"
              type="range"
              min={0.25}
              max={0.9}
              step={0.05}
              value={confidenceThreshold}
              onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleRunAnalysis}
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Running YOLO26s Detection...</span>
              </>
            ) : (
              <>
                <ScanSearch className="h-4 w-4" />
                <span>Detect Road Damage</span>
              </>
            )}
          </button>
        </section>

        {/* Right Detection Viewport & Findings */}
        <section className="xl:col-span-8 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {activeResult ? activeResult.filename : samplePreset.filename}
                </div>
                {activeResult && (
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums">
                      {activeResult.inference_time_ms} ms
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {activeResult.detections.length} detections
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      <span className="font-mono tabular-nums">
                        {activeResult.gps.latitude.toFixed(5)},{' '}
                        {activeResult.gps.longitude.toFixed(5)}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {activeResult && (
                  <SeverityText
                    severity={activeResult.overall_severity}
                    score={activeResult.severity_score}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setShowBoxes((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  {showBoxes ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide Boxes</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>Show Boxes</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <DetectionOverlayImage
              imageUrl={previewUrl}
              alt={activeResult?.filename || 'Road inspection preview'}
              detections={displayedDetections}
              selectedDetectionId={selectedDetectionId}
              onSelectDetection={setSelectedDetectionId}
              showBoxes={showBoxes}
              aspectClassName="aspect-[16/10]"
            />

            {/* Detections Table */}
            <div className="border-t border-slate-100 pt-4">
              <h4 className="text-xs font-semibold text-slate-700 mb-2.5">
                Detected Damage Instances
              </h4>
              {displayedDetections.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">
                  Click &ldquo;Detect Road Damage&rdquo; to inspect this frame at{' '}
                  {Math.round(confidenceThreshold * 100)}% confidence.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                        <th className="py-2 pr-4">Class</th>
                        <th className="py-2 px-3">Confidence</th>
                        <th className="py-2 px-3">Area Coverage</th>
                        <th className="py-2 pl-3 text-right">Severity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedDetections.map((det) => {
                        const isSelected = selectedDetectionId === det.id;
                        return (
                          <tr
                            key={det.id}
                            onClick={() =>
                              setSelectedDetectionId(isSelected ? null : det.id)
                            }
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2.5 pr-4">
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: classColorHex(det.class_code) }}
                                  aria-hidden="true"
                                />
                                <span className="font-mono text-xs font-semibold text-slate-800">
                                  {det.class_code}
                                </span>
                                <span className="text-slate-800 font-medium">
                                  {det.class_name}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                              {Math.round(det.confidence * 100)}%
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                              {det.area_pct.toFixed(1)}%
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <SeverityText
                                severity={det.severity}
                                score={det.severity_score}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Recent Frame History Strip */}
          {history.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-700 mb-3">
                Recent Analyzed Frames
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {history.slice(0, 4).map((item) => {
                  const isCurrent = activeResult?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveResult(item);
                        setPreviewUrl(item.image_url);
                        setSelectedFile(null);
                        setRoadName(item.gps.road_name || '');
                        setLatitude(item.gps.latitude.toFixed(6));
                        setLongitude(item.gps.longitude.toFixed(6));
                        setSelectedDetectionId(null);
                      }}
                      className={`text-left rounded-lg border p-2 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <img
                        src={item.image_url}
                        alt={item.filename}
                        referrerPolicy="no-referrer"
                        className="h-20 w-full rounded object-cover bg-slate-100"
                      />
                      <div className="mt-2 text-xs font-medium text-slate-900 truncate">
                        {item.filename}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="tabular-nums">{item.detections.length} hits</span>
                        <span>{item.overall_severity}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
