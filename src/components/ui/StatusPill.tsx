import { forwardRef, type HTMLAttributes } from 'react';

export interface StatusPillProps extends HTMLAttributes<HTMLSpanElement> {
  status: 'online' | 'offline' | 'unknown' | 'warning';
  label?: string;
  size?: 'sm' | 'md';
}

const statusConfig: Record<'online' | 'offline' | 'unknown' | 'warning', { color: string; bg: string; label: string }> = {
  online: { color: 'var(--kts-status-running)', bg: 'var(--kts-status-running-bg)', label: 'Online' },
  offline: { color: 'var(--kts-status-stopped)', bg: 'var(--kts-status-stopped-bg)', label: 'Offline' },
  unknown: { color: 'var(--kts-text-secondary)', bg: 'rgba(139,157,179,0.15)', label: 'Unknown' },
  warning: { color: 'var(--kts-status-warning)', bg: 'var(--kts-status-warning-bg)', label: 'Warning' },
};

const sizeStyles: Record<'sm' | 'md', { padding: string; fontSize: string; gap: string; dot: string }> = {
  sm: { padding: '2px 8px', fontSize: '11px', gap: '4px', dot: 'w-2 h-2' },
  md: { padding: '4px 10px', fontSize: '12px', gap: '6px', dot: 'w-2.5 h-2.5' },
};

export const StatusPill = forwardRef<HTMLSpanElement, StatusPillProps>(
  ({ status, label, size = 'md', className = '', ...props }, ref) => {
    const config = statusConfig[status];
    const s = sizeStyles[size];
    const displayLabel = label ?? config.label;
    return (
      <span
        ref={ref}
        className={[
          'inline-flex items-center gap-2',
          'rounded-full',
          'font-[var(--kts-font-mono)] font-medium',
          s.padding,
          s.fontSize,
          'bg-transparent',
          className,
        ].filter(Boolean).join(' ')}
        style={{
          color: config.color,
          backgroundColor: config.bg,
          ...(props as any).style,
        }}
        {...props}
      >
        <span className={`${s.dot} rounded-full`} style={{ backgroundColor: config.color }} aria-hidden="true" />
        {displayLabel}
      </span>
    );
  }
);

StatusPill.displayName = 'StatusPill';
