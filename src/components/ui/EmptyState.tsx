import { forwardRef, type HTMLAttributes } from 'react';

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  icon?: string;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeStyles: Record<'sm' | 'md' | 'lg', { icon: string; title: string; subtitle: string }> = {
  sm: { icon: 'text-2xl', title: 'text-sm', subtitle: 'text-xs' },
  md: { icon: 'text-3xl', title: 'text-base', subtitle: 'text-sm' },
  lg: { icon: 'text-4xl', title: 'text-lg', subtitle: 'text-base' },
};

export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ icon = '📭', title, subtitle, size = 'md', className = '', ...props }, ref) => {
    const s = sizeStyles[size];
    return (
      <div
        ref={ref}
        className={[
          'flex flex-col items-center justify-center text-center',
          'py-6',
          className,
        ].filter(Boolean).join(' ')}
        {...props}
      >
        <div className={`${s.icon} mb-2`} aria-hidden="true">{icon}</div>
        <h3 className={`${s.title} font-[var(--kts-font-heading)] font-semibold text-[var(--kts-text-primary)]`}>{title}</h3>
        {subtitle && (
          <p className={`${s.subtitle} text-[var(--kts-text-secondary)]`}>{subtitle}</p>
        )}
      </div>
    );
  }
);

EmptyState.displayName = 'EmptyState';
