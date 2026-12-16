import { AlertOctagon, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { SeverityLevel } from '../types/roadDamage';

interface SeverityTextProps {
  severity: SeverityLevel;
  score?: number;
  showIcon?: boolean;
}

export function SeverityText({ severity, score, showIcon = true }: SeverityTextProps) {
  const config: Record<
    SeverityLevel,
    { textClass: string; Icon: typeof AlertOctagon }
  > = {
    Critical: { textClass: 'text-red-700', Icon: AlertOctagon },
    High: { textClass: 'text-orange-700', Icon: ShieldAlert },
    Moderate: { textClass: 'text-amber-700', Icon: AlertTriangle },
    Low: { textClass: 'text-emerald-700', Icon: CheckCircle2 },
  };

  const { textClass, Icon } = config[severity];

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${textClass}`}>
      {showIcon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{severity}</span>
      {typeof score === 'number' && (
        <span className="font-mono text-xs text-slate-500 tabular-nums">({score})</span>
      )}
    </span>
  );
}
