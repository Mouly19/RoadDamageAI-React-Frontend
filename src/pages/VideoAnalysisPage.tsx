import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Film,
  Loader2,
  MapPin,
  Play,
  Upload,
} from 'lucide-react';
import { DetectionOverlayImage } from '../components/DetectionOverlayImage';
import { SeverityText } from '../components/SeverityText';
import { useRoadDamage } from '../context/RoadDamageContext';
import { classColorHex } from '../data/seedData';
import { analyzeVideo, fetchVideoAnalyses } from '../services/roadDamageService';
import {
  DAMAGE_CLASS_LABELS,
  DamageClassCode,
  VideoAnalysisResult,
} from '../types/roadDamage';

export function VideoAnalysisPage() {
  const navigate = useNavigate();
  const { gpsMode, bumpDataRevision } = useRoadDamage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [analyses, setAnalyses] = useState<VideoAnalysisResult[]>([]);
  const [activeVideo, setActiveVideo] = useState<VideoAnalysisResult | null>(null);
  const [selectedFrameIndex, setSelectedFrameIndex] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [frameSkip, setFrameSkip] = useState(5);
  const [confidence, setConfidence] = useState(0.45);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const list = await fetchVideoAnalyses();
      if (!active) return;
      setAnalyses(list);
      if (list[0]) {
        setActiveVideo(list[0]);
        setSelectedFrameIndex(0);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = (file: File) => {
    setUploadedFile(file);
    setErrorMsg(null);
    if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    setLocalVideoUrl(URL.createObjectURL(file));
  };

  const handleRunVideoAnalysis = async () => {
    setProcessing(true);
    setProgress(5);
    setErrorMsg(null);
    try {
      const result = await analyzeVideo({
        file: uploadedFile || undefined,
        sampleName: uploadedFile ? undefined : 'corridor_dashcam_survey.mp4',
        gpsMode,
        frameSkip,
        confidenceThreshold: confidence,
        onProgress: (pct) => setProgress(pct),
      });
      setActiveVideo(result);
      setAnalyses((prev) => [result, ...prev.filter((v) => v.id !== result.id)].slice(0, 10));
      setSelectedFrameIndex(0);
      bumpDataRevision();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to analyze video. Verify FastAPI backend connectivity.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const activeFrame = activeVideo?.frame_events[selectedFrameIndex] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Dashcam Video Corridor Analysis
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Process survey video streams with configurable frame sampling and GPS route correlation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/map')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MapPin className="h-4 w-4 text-slate-600" />
          <span>View Survey Route</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Video Upload & Pipeline Config */}
        <section className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-2.5">
              1. Survey Video Source
            </h3>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center hover:border-slate-500 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Upload className="h-5 w-5 mx-auto text-slate-500 mb-1.5" aria-hidden="true" />
              <div className="text-sm font-medium text-slate-800 truncate">
                {uploadedFile ? uploadedFile.name : 'Select MP4, MOV, or AVI dashcam clip'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Or run sample corridor survey without file upload
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileChange(f);
                }}
              />
            </div>

            {localVideoUrl && (
              <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                <video
                  src={localVideoUrl}
                  controls
                  className="w-full aspect-video object-contain"
                />
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              2. Sampling &amp; Model Parameters
            </h3>

            <div>
              <label htmlFor="frame-skip-select" className="block text-xs text-slate-600 mb-1">
                Frame Sampling Interval
              </label>
              <select
                id="frame-skip-select"
                value={frameSkip}
                onChange={(e) => setFrameSkip(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value={1}>Every frame (highest precision)</option>
                <option value={5}>Every 5 frames (recommended)</option>
                <option value={10}>Every 10 frames (fast pass)</option>
                <option value={15}>Every 15 frames (rapid triage)</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="video-conf-slider" className="text-slate-600">
                  YOLO26s Confidence Threshold
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {Math.round(confidence * 100)}%
                </span>
              </div>
              <input
                id="video-conf-slider"
                type="range"
                min={0.25}
                max={0.9}
                step={0.05}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="w-full accent-slate-900 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
              <span>GPS Coordinate Stream</span>
              <span className="font-mono font-medium text-slate-900">
                {gpsMode === 'real' ? 'Real Device GPS' : 'Simulated Route'}
              </span>
            </div>
          </div>

          {processing && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-700">
                <span>Processing video frames...</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleRunVideoAnalysis}
            disabled={processing}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing Video...</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>{uploadedFile ? 'Analyze Uploaded Video' : 'Run Sample Corridor Scan'}</span>
              </>
            )}
          </button>

          {analyses.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Processed Video Runs
              </div>
              <div className="space-y-1.5">
                {analyses.slice(0, 4).map((run) => {
                  const isSelected = activeVideo?.id === run.id;
                  return (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => {
                        setActiveVideo(run);
                        setSelectedFrameIndex(0);
                      }}
                      className={`w-full text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-900 truncate">
                          {run.filename}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                          {run.total_detections} hits
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {run.duration_sec}s · {run.processed_frames} frames · {run.peak_severity}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right Video Inspection Results */}
        <section className="xl:col-span-8 space-y-5">
          {activeVideo ? (
            <>
              {/* Video Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500">Processed Frames</div>
                  <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {activeVideo.processed_frames}
                    <span className="text-xs font-normal text-slate-500 ml-1">
                      / {activeVideo.total_frames}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500">Total Detections</div>
                  <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {activeVideo.total_detections}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500">Peak Severity</div>
                  <div className="mt-1.5">
                    <SeverityText
                      severity={activeVideo.peak_severity}
                      score={activeVideo.severity_score}
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500">Avg Frame Time</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {activeVideo.avg_inference_ms} ms
                  </div>
                </div>
              </div>

              {/* Active Frame Viewport */}
              {activeFrame && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Frame #{activeFrame.frame_index} ·{' '}
                        <span className="font-mono tabular-nums">
                          {activeFrame.timestamp_sec.toFixed(1)}s
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeFrame.gps.road_name} ·{' '}
                        <span className="font-mono tabular-nums">
                          {activeFrame.gps.latitude.toFixed(5)},{' '}
                          {activeFrame.gps.longitude.toFixed(5)}
                        </span>
                      </div>
                    </div>
                    <SeverityText severity={activeFrame.max_severity} />
                  </div>

                  <DetectionOverlayImage
                    imageUrl={activeFrame.thumbnail_url || ''}
                    alt={`Frame ${activeFrame.frame_index}`}
                    detections={activeFrame.detections}
                    aspectClassName="aspect-[16/9]"
                  />

                  {/* Frame Keyframe Selector */}
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Key Damage Frame Events
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {activeVideo.frame_events.map((fe, idx) => {
                        const selected = idx === selectedFrameIndex;
                        return (
                          <button
                            key={fe.frame_index}
                            type="button"
                            onClick={() => setSelectedFrameIndex(idx)}
                            className={`text-left rounded-lg border p-2 transition-colors cursor-pointer ${
                              selected
                                ? 'border-slate-900 bg-slate-50'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {fe.thumbnail_url && (
                              <img
                                src={fe.thumbnail_url}
                                alt={`Keyframe ${fe.frame_index}`}
                                referrerPolicy="no-referrer"
                                className="h-16 w-full rounded object-cover bg-slate-100"
                              />
                            )}
                            <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums text-slate-900">
                              <span>{fe.timestamp_sec.toFixed(1)}s</span>
                              <span>#{fe.frame_index}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-600 truncate">
                              {fe.max_severity} · {fe.detections.length} hits
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Class Breakdown Summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h4 className="text-xs font-semibold text-slate-700 mb-3">
                  Corridor Detection Totals by Class
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {Object.entries(activeVideo.summary_by_class).map(([code, count]) => {
                    const typedCode = code as DamageClassCode;
                    return (
                      <div
                        key={code}
                        className="rounded-lg border border-slate-200 px-3 py-2.5 bg-slate-50/50"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-800">
                          <span
                            className="h-2 w-2 rounded-sm shrink-0"
                            style={{ backgroundColor: classColorHex(typedCode) }}
                            aria-hidden="true"
                          />
                          <span>{code}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {DAMAGE_CLASS_LABELS[typedCode] || code}
                        </div>
                        <div className="font-display text-xl font-bold text-slate-900 tabular-nums mt-1">
                          {count}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <Film className="h-8 w-8 mx-auto text-slate-400 mb-2" />
              <div className="text-sm font-medium text-slate-900">
                No video analysis runs loaded
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Upload a dashcam clip or start a sample corridor scan from the left panel.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
