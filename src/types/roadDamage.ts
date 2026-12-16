export type DamageClassCode = 'D00' | 'D10' | 'D20' | 'D40' | 'D43' | 'D44';

export type SeverityLevel = 'Low' | 'Moderate' | 'High' | 'Critical';

export type GpsMode = 'simulated' | 'real';

export type ConnectionMode = 'auto' | 'live' | 'preview';

export interface BoundingBox {
  /** Normalized 0..1 coordinates relative to image dimensions */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Detection {
  id: string;
  class_code: DamageClassCode;
  class_name: string;
  confidence: number;
  severity: SeverityLevel;
  severity_score: number;
  bbox: BoundingBox;
  area_pct: number;
}

export interface GpsCoordinate {
  latitude: number;
  longitude: number;
  accuracy_m?: number;
  road_name?: string;
  mode: GpsMode;
  timestamp: string;
}

export interface ImageInspectionResult {
  id: string;
  filename: string;
  image_url: string;
  annotated_image_url?: string;
  width: number;
  height: number;
  detections: Detection[];
  overall_severity: SeverityLevel;
  severity_score: number;
  inference_time_ms: number;
  gps: GpsCoordinate;
  created_at: string;
  source: 'live-api' | 'preview-sim';
}

export interface VideoFrameEvent {
  frame_index: number;
  timestamp_sec: number;
  thumbnail_url?: string;
  detections: Detection[];
  gps: GpsCoordinate;
  max_severity: SeverityLevel;
}

export interface VideoAnalysisResult {
  id: string;
  filename: string;
  duration_sec: number;
  total_frames: number;
  processed_frames: number;
  fps: number;
  total_detections: number;
  peak_severity: SeverityLevel;
  severity_score: number;
  avg_inference_ms: number;
  frame_events: VideoFrameEvent[];
  summary_by_class: Record<string, number>;
  gps_route: GpsCoordinate[];
  created_at: string;
  source: 'live-api' | 'preview-sim';
}

export interface DamageMapPoint {
  id: string;
  inspection_id: string;
  source_type: 'image' | 'video';
  road_name: string;
  latitude: number;
  longitude: number;
  primary_class: DamageClassCode;
  class_name: string;
  severity: SeverityLevel;
  severity_score: number;
  detection_count: number;
  confidence: number;
  gps_mode: GpsMode;
  thumbnail_url?: string;
  detected_at: string;
}

export interface CorridorMetric {
  corridor: string;
  segments_scanned: number;
  damage_count: number;
  avg_severity_score: number;
  potholes: number;
  cracks: number;
  condition_label: 'Good' | 'Fair' | 'Poor' | 'Critical';
}

export interface TimelinePoint {
  date: string;
  inspections: number;
  damages: number;
  critical: number;
  avg_severity: number;
}

export interface AnalyticsSummary {
  total_inspections: number;
  total_damages: number;
  critical_hotspots: number;
  avg_confidence: number;
  avg_inference_ms: number;
  road_health_index: number;
  class_breakdown: Array<{
    code: DamageClassCode;
    name: string;
    count: number;
    avg_severity: number;
  }>;
  severity_breakdown: Array<{
    severity: SeverityLevel;
    count: number;
    percentage: number;
  }>;
  timeline: TimelinePoint[];
  corridors: CorridorMetric[];
}

export interface InspectionReport {
  id: string;
  title: string;
  corridor: string;
  generated_at: string;
  total_inspections: number;
  total_damages: number;
  critical_count: number;
  high_count: number;
  moderate_count: number;
  low_count: number;
  avg_severity_score: number;
  gps_mode: GpsMode;
  status: 'Finalized' | 'Draft';
  notes: string;
  items: DamageMapPoint[];
}

export interface BackendHealthStatus {
  connected: boolean;
  status: 'online' | 'unreachable';
  model_name: string;
  database: string;
  gps_mode: GpsMode;
  latency_ms?: number;
  message: string;
}

export const DAMAGE_CLASS_LABELS: Record<DamageClassCode, string> = {
  D00: 'Longitudinal Crack',
  D10: 'Transverse Crack',
  D20: 'Alligator Crack',
  D40: 'Pothole',
  D43: 'Crosswalk Blur',
  D44: 'White Line Blur',
};

export const SEVERITY_ORDER: Record<SeverityLevel, number> = {
  Low: 1,
  Moderate: 2,
  High: 3,
  Critical: 4,
};
