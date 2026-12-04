import { forwardRef, type HTMLAttributes } from 'react';

export interface ProgressBarProps extends HTMLAttributes<HTMLDivElement> {
  value: number; // 0-100
  label?: string;
  showValue?: boolean;
  variant?: 'default' | 'warning' | 'danger';
  size?: 'sm' | 'md';
}

const sizeStyles: Record<'sm' | 'md', { height: string; radius: string }> = {
  sm: { height: 'h-1', radius: 'rounded-full' },
  md: { height: 'h-2', radius: 'rounded-full' },
};

export const ProgressBar = forwardRef<HTMLDivElement, ProgressBarProps>(
  ({ value, label, showValue = true, variant = 'default', size = 'md', className = '', ...props }, ref) => {
    const s = sizeStyles[size];
    const clamped = Math.max(0, Math.min(100, value));
    const isWarning = clamped > 70;
    const isDanger = clamped > 85;
    const barVariant = variant === 'default' ? (isDanger ? 'danger' : isWarning ? 'warning' : 'default') : variant;
    const colorConfig: Record<string, { bg: string }> = {
      default: { bg: 'var(--kts-brand-primary)' },
      warning: { bg: 'var(--kts-color-amber)' },
      danger: { bg: 'var(--kts-status-error)' },
    };
    const barColor = colorConfig[barVariant]?.bg ?? colorConfig.default.bg;

    return (
      <div
        ref={ref}
        className={['flex flex-col gap-1', className].filter(Boolean).join(' ')}
        {...props}
      >
        {label && (
          <div className="flex items-center justify-between mb-1">
            <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] text-[var(--kts-text-secondary)] uppercase tracking-[0.08em]">{label}</span>
            {showValue && (
              <span className="text-[var(--kts-font-size-xs)] font-[var(--kts-font-mono)] font-semibold text-[var(--kts-text-primary)]">{Math.round(clamped)}%</span>
            )}
          </div>
        )}
        <div className={`w-full ${s.height} ${s.radius} bg-[var(--kts-border-default)] overflow-hidden`}>
          <div
            className="h-full transition-all duration-500 ease-out"
            style={{ width: `${clamped}%`, backgroundColor: barColor }}
          />
        </div>
      </div>
    );
  }
);

ProgressBar.displayName = 'ProgressBar';
