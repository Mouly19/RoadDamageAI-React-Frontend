import {
  INITIAL_IMAGE_INSPECTIONS,
  INITIAL_MAP_POINTS,
  INITIAL_REPORTS,
  INITIAL_VIDEO_ANALYSES,
  SAMPLE_ROAD_IMAGES,
  severityFromScore,
} from '../data/seedData';
import {
  AnalyticsSummary,
  BackendHealthStatus,
  ConnectionMode,
  DAMAGE_CLASS_LABELS,
  DamageClassCode,
  DamageMapPoint,
  Detection,
  GpsCoordinate,
  GpsMode,
  ImageInspectionResult,
  InspectionReport,
  SEVERITY_ORDER,
  SeverityLevel,
  VideoAnalysisResult,
} from '../types/roadDamage';
import { createApiClient, getStoredApiBaseUrl, getStoredConnectionMode } from './apiClient';

const STORAGE_KEY_IMAGES = 'roaddamageai_images_v1';
const STORAGE_KEY_VIDEOS = 'roaddamageai_videos_v1';
const STORAGE_KEY_MAP = 'roaddamageai_map_v1';
const STORAGE_KEY_REPORTS = 'roaddamageai_reports_v1';

function readStore<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStore<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors on large data URLs
  }
}

function shouldUsePreviewOnly(): boolean {
  return getStoredConnectionMode() === 'preview';
}

function isLiveStrict(): boolean {
  return getStoredConnectionMode() === 'live';
}

export async function checkBackendHealth(baseUrl?: string): Promise<BackendHealthStatus> {
  const targetUrl = (baseUrl || getStoredApiBaseUrl()).replace(/\/+$/, '');
  const client = createApiClient(targetUrl);
  const start = performance.now();
  try {
    const res = await client.get('/health', { timeout: 4000 });
    const latency = Math.round(performance.now() - start);
    const data = res.data || {};
    return {
      connected: true,
      status: 'online',
      model_name: data.model || data.model_name || 'YOLO26s',
      database: data.database || 'SQLite',
      gps_mode: data.gps_mode === 'real' ? 'real' : 'simulated',
      latency_ms: latency,
      message: `Connected to FastAPI at ${targetUrl}`,
    };
  } catch {
    return {
      connected: false,
      status: 'unreachable',
      model_name: 'YOLO26s',
      database: 'SQLite',
      gps_mode: 'simulated',
      message: `FastAPI server not reachable at ${targetUrl}`,
    };
  }
}

export async function syncGpsModeWithBackend(mode: GpsMode): Promise<void> {
  if (shouldUsePreviewOnly()) return;
  try {
    const client = createApiClient();
    await client.post('/api/gps/mode', { mode }, { timeout: 3000 });
  } catch {
    // Local state stays updated even when previewing offline
  }
}

export async function getBrowserGpsCoordinate(
  mode: GpsMode,
  fallbackRoadName = 'Greenwood Ave N Survey Route'
): Promise<GpsCoordinate> {
  if (mode === 'real' && typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 10000,
        });
      });
      return {
        latitude: Number(position.coords.latitude.toFixed(6)),
        longitude: Number(position.coords.longitude.toFixed(6)),
        accuracy_m: Math.round(position.coords.accuracy),
        road_name: 'Live Device GPS Fix',
        mode: 'real',
        timestamp: new Date().toISOString(),
      };
    } catch {
      // Fall back to deterministic coordinate if browser permission denied
    }
  }

  // Simulated survey route jitter around North Seattle arterial
  const jitterLat = (Math.random() - 0.5) * 0.012;
  const jitterLng = (Math.random() - 0.5) * 0.014;
  return {
    latitude: Number((47.6885 + jitterLat).toFixed(6)),
    longitude: Number((-122.3565 + jitterLng).toFixed(6)),
    accuracy_m: 3.5,
    road_name: fallbackRoadName,
    mode,
    timestamp: new Date().toISOString(),
  };
}

export async function fetchImageInspections(): Promise<ImageInspectionResult[]> {
  if (!shouldUsePreviewOnly()) {
    try {
      const client = createApiClient();
      const res = await client.get<ImageInspectionResult[]>('/api/inspections/images');
      if (Array.isArray(res.data)) {
        return res.data;
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }
  return readStore<ImageInspectionResult[]>(STORAGE_KEY_IMAGES, INITIAL_IMAGE_INSPECTIONS);
}

export async function fetchVideoAnalyses(): Promise<VideoAnalysisResult[]> {
  if (!shouldUsePreviewOnly()) {
    try {
      const client = createApiClient();
      const res = await client.get<VideoAnalysisResult[]>('/api/inspections/videos');
      if (Array.isArray(res.data)) {
        return res.data;
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }
  return readStore<VideoAnalysisResult[]>(STORAGE_KEY_VIDEOS, INITIAL_VIDEO_ANALYSES);
}

export async function fetchMapPoints(): Promise<DamageMapPoint[]> {
  if (!shouldUsePreviewOnly()) {
    try {
      const client = createApiClient();
      const res = await client.get<DamageMapPoint[]>('/api/map/damages');
      if (Array.isArray(res.data)) {
        return res.data;
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }
  return readStore<DamageMapPoint[]>(STORAGE_KEY_MAP, INITIAL_MAP_POINTS);
}

function buildSimulatedDetections(
  filename: string,
  confidenceThreshold: number
): Detection[] {
  const lower = filename.toLowerCase();
  const candidates: Detection[] = [];

  if (lower.includes('pothole')) {
    candidates.push(
      {
        id: `det-${Date.now()}-1`,
        class_code: 'D40',
        class_name: DAMAGE_CLASS_LABELS.D40,
        confidence: 0.94,
        severity: 'Critical',
        severity_score: 90,
        area_pct: 12.1,
        bbox: { x1: 0.45, y1: 0.49, x2: 0.77, y2: 0.78 },
      },
      {
        id: `det-${Date.now()}-2`,
        class_code: 'D20',
        class_name: DAMAGE_CLASS_LABELS.D20,
        confidence: 0.86,
        severity: 'High',
        severity_score: 75,
        area_pct: 8.6,
        bbox: { x1: 0.32, y1: 0.56, x2: 0.82, y2: 0.91 },
      }
    );
  } else if (lower.includes('alligator') || lower.includes('fatigue')) {
    candidates.push(
      {
        id: `det-${Date.now()}-1`,
        class_code: 'D20',
        class_name: DAMAGE_CLASS_LABELS.D20,
        confidence: 0.92,
        severity: 'High',
        severity_score: 80,
        area_pct: 28.4,
        bbox: { x1: 0.27, y1: 0.06, x2: 0.74, y2: 0.95 },
      },
      {
        id: `det-${Date.now()}-2`,
        class_code: 'D44',
        class_name: DAMAGE_CLASS_LABELS.D44,
        confidence: 0.78,
        severity: 'Moderate',
        severity_score: 46,
        area_pct: 5.9,
        bbox: { x1: 0.76, y1: 0.05, x2: 0.96, y2: 0.94 },
      }
    );
  } else if (lower.includes('longitudinal')) {
    candidates.push(
      {
        id: `det-${Date.now()}-1`,
        class_code: 'D00',
        class_name: DAMAGE_CLASS_LABELS.D00,
        confidence: 0.91,
        severity: 'Moderate',
        severity_score: 56,
        area_pct: 6.0,
        bbox: { x1: 0.43, y1: 0.19, x2: 0.56, y2: 0.97 },
      },
      {
        id: `det-${Date.now()}-2`,
        class_code: 'D10',
        class_name: DAMAGE_CLASS_LABELS.D10,
        confidence: 0.74,
        severity: 'Low',
        severity_score: 34,
        area_pct: 2.2,
        bbox: { x1: 0.1, y1: 0.34, x2: 0.42, y2: 0.45 },
      }
    );
  } else {
    // Deterministic hash based on filename for custom uploads
    const seed = filename.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const classPool: DamageClassCode[] = ['D40', 'D20', 'D10', 'D00', 'D43'];
    const primaryCode = classPool[seed % classPool.length];
    const secondaryCode = classPool[(seed + 2) % classPool.length];
    const primaryScore = primaryCode === 'D40' ? 86 : primaryCode === 'D20' ? 76 : 58;
    const secondaryScore = 44 + (seed % 20);

    candidates.push(
      {
        id: `det-${Date.now()}-1`,
        class_code: primaryCode,
        class_name: DAMAGE_CLASS_LABELS[primaryCode],
        confidence: Number((0.83 + (seed % 14) * 0.01).toFixed(2)),
        severity: severityFromScore(primaryScore),
        severity_score: primaryScore,
        area_pct: Number((5.2 + (seed % 11)).toFixed(1)),
        bbox: { x1: 0.34, y1: 0.46, x2: 0.68, y2: 0.81 },
      },
      {
        id: `det-${Date.now()}-2`,
        class_code: secondaryCode,
        class_name: DAMAGE_CLASS_LABELS[secondaryCode],
        confidence: Number((0.71 + (seed % 18) * 0.01).toFixed(2)),
        severity: severityFromScore(secondaryScore),
        severity_score: secondaryScore,
        area_pct: Number((2.8 + (seed % 6)).toFixed(1)),
        bbox: { x1: 0.16, y1: 0.58, x2: 0.45, y2: 0.79 },
      }
    );
  }

  return candidates.filter((d) => d.confidence >= confidenceThreshold);
}

export async function analyzeImage(params: {
  file?: File;
  sampleImageUrl?: string;
  sampleFilename?: string;
  gpsMode: GpsMode;
  gpsCoordinate: GpsCoordinate;
  confidenceThreshold: number;
  connectionMode?: ConnectionMode;
}): Promise<ImageInspectionResult> {
  const {
    file,
    sampleImageUrl,
    sampleFilename,
    gpsMode,
    gpsCoordinate,
    confidenceThreshold,
  } = params;

  if (!shouldUsePreviewOnly() && file) {
    try {
      const client = createApiClient();
      const formData = new FormData();
      formData.append('file', file);
      formData.append('gps_mode', gpsMode);
      formData.append('latitude', String(gpsCoordinate.latitude));
      formData.append('longitude', String(gpsCoordinate.longitude));
      formData.append('confidence', String(confidenceThreshold));

      const res = await client.post<ImageInspectionResult>('/api/analyze/image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      });
      if (res.data && res.data.id) {
        return { ...res.data, source: 'live-api' };
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }

  // Local preview / simulation mode (also supports sample images directly)
  await new Promise((r) => setTimeout(r, 650));

  const filename = file?.name || sampleFilename || 'road_survey_sample.jpg';
  const imageUrl = file
    ? await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      })
    : sampleImageUrl || SAMPLE_ROAD_IMAGES.pothole;

  const detections = buildSimulatedDetections(filename, confidenceThreshold);
  const maxScore = detections.reduce((max, d) => Math.max(max, d.severity_score), 18);
  const overallSeverity = severityFromScore(maxScore);

  const result: ImageInspectionResult = {
    id: `insp-${Date.now().toString().slice(-5)}`,
    filename,
    image_url: imageUrl,
    width: 1200,
    height: 900,
    detections,
    overall_severity: overallSeverity,
    severity_score: maxScore,
    inference_time_ms: Number((18.5 + Math.random() * 6.5).toFixed(1)),
    gps: gpsCoordinate,
    created_at: new Date().toISOString(),
    source: 'preview-sim',
  };

  // Persist to local store & map points so Dashboard, Map, Analytics, and Reports reflect it immediately
  const existingImages = readStore<ImageInspectionResult[]>(
    STORAGE_KEY_IMAGES,
    INITIAL_IMAGE_INSPECTIONS
  );
  writeStore(STORAGE_KEY_IMAGES, [result, ...existingImages].slice(0, 30));

  if (detections.length > 0) {
    const primary = [...detections].sort(
      (a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]
    )[0];
    const mapPoint: DamageMapPoint = {
      id: `map-${Date.now().toString().slice(-5)}`,
      inspection_id: result.id,
      source_type: 'image',
      road_name: gpsCoordinate.road_name || 'Survey Segment',
      latitude: gpsCoordinate.latitude,
      longitude: gpsCoordinate.longitude,
      primary_class: primary.class_code,
      class_name: primary.class_name,
      severity: result.overall_severity,
      severity_score: result.severity_score,
      detection_count: detections.length,
      confidence: primary.confidence,
      gps_mode: gpsMode,
      thumbnail_url: imageUrl.startsWith('data:') ? undefined : imageUrl,
      detected_at: result.created_at,
    };
    const existingMap = readStore<DamageMapPoint[]>(STORAGE_KEY_MAP, INITIAL_MAP_POINTS);
    writeStore(STORAGE_KEY_MAP, [mapPoint, ...existingMap]);
  }

  return result;
}

export async function analyzeVideo(params: {
  file?: File;
  sampleName?: string;
  gpsMode: GpsMode;
  frameSkip: number;
  confidenceThreshold: number;
  onProgress?: (pct: number) => void;
}): Promise<VideoAnalysisResult> {
  const { file, sampleName, gpsMode, frameSkip, confidenceThreshold, onProgress } = params;

  if (!shouldUsePreviewOnly() && file) {
    try {
      const client = createApiClient();
      const formData = new FormData();
      formData.append('file', file);
      formData.append('gps_mode', gpsMode);
      formData.append('frame_skip', String(frameSkip));
      formData.append('confidence', String(confidenceThreshold));

      const res = await client.post<VideoAnalysisResult>('/api/analyze/video', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
        onUploadProgress: (evt) => {
          if (evt.total && onProgress) {
            onProgress(Math.min(90, Math.round((evt.loaded / evt.total) * 90)));
          }
        },
      });
      if (res.data && res.data.id) {
        onProgress?.(100);
        return { ...res.data, source: 'live-api' };
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }

  // Simulated frame-by-frame YOLO26s video pipeline
  for (const pct of [18, 42, 68, 89, 100]) {
    onProgress?.(pct);
    await new Promise((r) => setTimeout(r, 260));
  }

  const baseLat = gpsMode === 'real' ? 47.6742 : 47.6901;
  const baseLng = gpsMode === 'real' ? -122.3712 : -122.3584;

  const sampleThumbs = [
    SAMPLE_ROAD_IMAGES.longitudinal,
    SAMPLE_ROAD_IMAGES.alligator,
    SAMPLE_ROAD_IMAGES.pothole,
    SAMPLE_ROAD_IMAGES.highwayFrame,
  ];

  const classes: DamageClassCode[] = ['D00', 'D20', 'D40', 'D10'];
  const frameEvents = classes.map((code, idx) => {
    const score = code === 'D40' ? 91 : code === 'D20' ? 78 : code === 'D10' ? 54 : 49;
    const sev = severityFromScore(score);
    const det: Detection = {
      id: `vdet-${Date.now()}-${idx}`,
      class_code: code,
      class_name: DAMAGE_CLASS_LABELS[code],
      confidence: Number((0.84 + idx * 0.025).toFixed(2)),
      severity: sev,
      severity_score: score,
      area_pct: Number((4.5 + idx * 3.1).toFixed(1)),
      bbox:
        code === 'D40'
          ? { x1: 0.45, y1: 0.5, x2: 0.76, y2: 0.78 }
          : { x1: 0.28, y1: 0.25, x2: 0.68, y2: 0.85 },
    };

    const gps: GpsCoordinate = {
      latitude: Number((baseLat + idx * 0.0014).toFixed(6)),
      longitude: Number((baseLng + idx * 0.0021).toFixed(6)),
      accuracy_m: 3.8,
      road_name: `Survey Segment #${idx + 1}`,
      mode: gpsMode,
      timestamp: new Date(Date.now() + idx * 8000).toISOString(),
    };

    return {
      frame_index: (idx + 1) * frameSkip * 18,
      timestamp_sec: Number(((idx + 1) * 9.5).toFixed(1)),
      thumbnail_url: sampleThumbs[idx],
      detections: det.confidence >= confidenceThreshold ? [det] : [],
      gps,
      max_severity: sev,
    };
  });

  const totalDetections = frameEvents.reduce((sum, fe) => sum + fe.detections.length, 0) + 11;
  const result: VideoAnalysisResult = {
    id: `vid-${Date.now().toString().slice(-4)}`,
    filename: file?.name || sampleName || 'dashcam_corridor_inspection.mp4',
    duration_sec: 42,
    total_frames: 1260,
    processed_frames: Math.round(1260 / Math.max(1, frameSkip)),
    fps: 30,
    total_detections: totalDetections,
    peak_severity: 'Critical',
    severity_score: 91,
    avg_inference_ms: 20.8,
    frame_events: frameEvents,
    summary_by_class: {
      D00: 4,
      D10: 3,
      D20: 4,
      D40: 3,
      D43: 1,
    },
    gps_route: frameEvents.map((fe) => fe.gps),
    created_at: new Date().toISOString(),
    source: 'preview-sim',
  };

  const existingVideos = readStore<VideoAnalysisResult[]>(
    STORAGE_KEY_VIDEOS,
    INITIAL_VIDEO_ANALYSES
  );
  writeStore(STORAGE_KEY_VIDEOS, [result, ...existingVideos].slice(0, 20));

  // Add peak event to map
  const peakFrame = frameEvents[2];
  const existingMap = readStore<DamageMapPoint[]>(STORAGE_KEY_MAP, INITIAL_MAP_POINTS);
  const newPoint: DamageMapPoint = {
    id: `map-vid-${Date.now().toString().slice(-4)}`,
    inspection_id: result.id,
    source_type: 'video',
    road_name: `${result.filename.replace(/\.[^/.]+$/, '')} · Frame ${peakFrame.frame_index}`,
    latitude: peakFrame.gps.latitude,
    longitude: peakFrame.gps.longitude,
    primary_class: 'D40',
    class_name: 'Pothole',
    severity: 'Critical',
    severity_score: 91,
    detection_count: result.total_detections,
    confidence: 0.91,
    gps_mode: gpsMode,
    thumbnail_url: peakFrame.thumbnail_url,
    detected_at: result.created_at,
  };
  writeStore(STORAGE_KEY_MAP, [newPoint, ...existingMap]);

  return result;
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  if (!shouldUsePreviewOnly()) {
    try {
      const client = createApiClient();
      const res = await client.get<AnalyticsSummary>('/api/analytics');
      if (res.data && Array.isArray(res.data.class_breakdown)) {
        return res.data;
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }

  const mapPoints = await fetchMapPoints();
  const images = await fetchImageInspections();
  const videos = await fetchVideoAnalyses();

  const totalInspections = images.length + videos.length;
  const totalDamages = mapPoints.reduce((acc, p) => acc + p.detection_count, 0);
  const criticalHotspots = mapPoints.filter((p) => p.severity === 'Critical').length;
  const avgConfidence =
    mapPoints.length > 0
      ? Number(
          (mapPoints.reduce((sum, p) => sum + p.confidence, 0) / mapPoints.length).toFixed(2)
        )
      : 0.89;
  const avgInferenceMs =
    images.length > 0
      ? Number(
          (images.reduce((sum, i) => sum + i.inference_time_ms, 0) / images.length).toFixed(1)
        )
      : 20.4;

  const avgSeverity =
    mapPoints.length > 0
      ? mapPoints.reduce((sum, p) => sum + p.severity_score, 0) / mapPoints.length
      : 62;
  const roadHealthIndex = Math.max(12, Math.min(96, Math.round(100 - avgSeverity * 0.65)));

  const classMap = new Map<DamageClassCode, { count: number; totalSev: number }>();
  (['D00', 'D10', 'D20', 'D40', 'D43', 'D44'] as DamageClassCode[]).forEach((c) => {
    classMap.set(c, { count: 0, totalSev: 0 });
  });
  mapPoints.forEach((p) => {
    const entry = classMap.get(p.primary_class);
    if (entry) {
      entry.count += p.detection_count;
      entry.totalSev += p.severity_score * p.detection_count;
    }
  });

  const classBreakdown = (Array.from(classMap.entries()) as Array<
    [DamageClassCode, { count: number; totalSev: number }]
  >).map(([code, val]) => ({
    code,
    name: DAMAGE_CLASS_LABELS[code],
    count: val.count || (code === 'D44' ? 2 : 0),
    avg_severity: val.count > 0 ? Math.round(val.totalSev / val.count) : 44,
  }));

  const sevCounts: Record<SeverityLevel, number> = {
    Critical: 0,
    High: 0,
    Moderate: 0,
    Low: 0,
  };
  mapPoints.forEach((p) => {
    sevCounts[p.severity] += 1;
  });
  const totalPts = Math.max(1, mapPoints.length);
  const severityBreakdown: AnalyticsSummary['severity_breakdown'] = (
    ['Critical', 'High', 'Moderate', 'Low'] as SeverityLevel[]
  ).map((sev) => ({
    severity: sev,
    count: sevCounts[sev],
    percentage: Math.round((sevCounts[sev] / totalPts) * 100),
  }));

  return {
    total_inspections: totalInspections,
    total_damages: totalDamages,
    critical_hotspots: criticalHotspots,
    avg_confidence: avgConfidence,
    avg_inference_ms: avgInferenceMs,
    road_health_index: roadHealthIndex,
    class_breakdown: classBreakdown,
    severity_breakdown: severityBreakdown,
    timeline: [
      { date: 'Dec 09', inspections: 4, damages: 9, critical: 1, avg_severity: 52 },
      { date: 'Dec 10', inspections: 6, damages: 14, critical: 2, avg_severity: 61 },
      { date: 'Dec 11', inspections: 5, damages: 12, critical: 2, avg_severity: 66 },
      { date: 'Dec 12', inspections: 7, damages: 16, critical: 1, avg_severity: 58 },
      { date: 'Dec 13', inspections: 8, damages: 19, critical: 3, avg_severity: 69 },
      { date: 'Dec 14', inspections: 9, damages: 21, critical: 3, avg_severity: 64 },
      { date: 'Dec 15', inspections: totalInspections + 5, damages: totalDamages, critical: criticalHotspots, avg_severity: Math.round(avgSeverity) },
    ],
    corridors: [
      {
        corridor: 'Greenwood Ave N',
        segments_scanned: 14,
        damage_count: 9,
        avg_severity_score: 81,
        potholes: 4,
        cracks: 5,
        condition_label: 'Critical',
      },
      {
        corridor: 'NW 85th St Arterial',
        segments_scanned: 22,
        damage_count: 13,
        avg_severity_score: 74,
        potholes: 3,
        cracks: 10,
        condition_label: 'Poor',
      },
      {
        corridor: 'Aurora Ave N',
        segments_scanned: 18,
        damage_count: 7,
        avg_severity_score: 66,
        potholes: 1,
        cracks: 6,
        condition_label: 'Poor',
      },
      {
        corridor: '15th Ave NW / Market',
        segments_scanned: 16,
        damage_count: 5,
        avg_severity_score: 54,
        potholes: 1,
        cracks: 4,
        condition_label: 'Fair',
      },
      {
        corridor: 'N 46th St & Stone Way',
        segments_scanned: 11,
        damage_count: 2,
        avg_severity_score: 33,
        potholes: 0,
        cracks: 2,
        condition_label: 'Good',
      },
    ],
  };
}

export async function fetchReports(): Promise<InspectionReport[]> {
  if (!shouldUsePreviewOnly()) {
    try {
      const client = createApiClient();
      const res = await client.get<InspectionReport[]>('/api/reports');
      if (Array.isArray(res.data)) {
        return res.data;
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }
  return readStore<InspectionReport[]>(STORAGE_KEY_REPORTS, INITIAL_REPORTS);
}

export async function generateReport(params: {
  title: string;
  corridor: string;
  gpsMode: GpsMode;
  severityFilter: SeverityLevel | 'All';
  notes: string;
}): Promise<InspectionReport> {
  if (!shouldUsePreviewOnly()) {
    try {
      const client = createApiClient();
      const res = await client.post<InspectionReport>('/api/reports/generate', params);
      if (res.data && res.data.id) {
        return res.data;
      }
    } catch (err) {
      if (isLiveStrict()) throw err;
    }
  }

  const allPoints = await fetchMapPoints();
  const filtered =
    params.severityFilter === 'All'
      ? allPoints
      : allPoints.filter((p) => p.severity === params.severityFilter);

  const items = filtered.length > 0 ? filtered : allPoints;
  const criticalCount = items.filter((i) => i.severity === 'Critical').length;
  const highCount = items.filter((i) => i.severity === 'High').length;
  const moderateCount = items.filter((i) => i.severity === 'Moderate').length;
  const lowCount = items.filter((i) => i.severity === 'Low').length;
  const totalDamages = items.reduce((sum, i) => sum + i.detection_count, 0);
  const avgScore =
    items.length > 0
      ? Math.round(items.reduce((sum, i) => sum + i.severity_score, 0) / items.length)
      : 0;

  const newReport: InspectionReport = {
    id: `rep-${Date.now().toString().slice(-6)}`,
    title: params.title.trim() || 'Pavement Inspection Summary',
    corridor: params.corridor.trim() || 'All Surveyed Corridors',
    generated_at: new Date().toISOString(),
    total_inspections: items.length,
    total_damages: totalDamages,
    critical_count: criticalCount,
    high_count: highCount,
    moderate_count: moderateCount,
    low_count: lowCount,
    avg_severity_score: avgScore,
    gps_mode: params.gpsMode,
    status: 'Finalized',
    notes:
      params.notes.trim() ||
      'Automated inspection summary generated from YOLO26s detections and GPS survey coordinates.',
    items,
  };

  const existing = readStore<InspectionReport[]>(STORAGE_KEY_REPORTS, INITIAL_REPORTS);
  writeStore(STORAGE_KEY_REPORTS, [newReport, ...existing]);
  return newReport;
}

export function resetPreviewWorkspace(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY_IMAGES);
  localStorage.removeItem(STORAGE_KEY_VIDEOS);
  localStorage.removeItem(STORAGE_KEY_MAP);
  localStorage.removeItem(STORAGE_KEY_REPORTS);
}
