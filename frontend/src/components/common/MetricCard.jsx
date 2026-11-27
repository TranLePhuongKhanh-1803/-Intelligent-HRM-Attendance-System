import React from 'react';
import { LuTrendingUp, LuTrendingDown } from 'react-icons/lu';

export const MetricCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendLabel,
  color = 'primary',
  onClick,
  badge,
  className = ''
}) => {
  const isPositive = trend > 0;
  const isNegative = trend < 0;

  const colorStyles = {
    primary: {
      iconBg: 'rgba(99, 102, 241, 0.12)',
      iconColor: '#6366f1',
      borderLeft: '4px solid #6366f1',
    },
    success: {
      iconBg: 'rgba(16, 185, 129, 0.12)',
      iconColor: '#10b981',
      borderLeft: '4px solid #10b981',
    },
    warning: {
      iconBg: 'rgba(245, 158, 11, 0.12)',
      iconColor: '#f59e0b',
      borderLeft: '4px solid #f59e0b',
    },
    danger: {
      iconBg: 'rgba(239, 68, 68, 0.12)',
      iconColor: '#ef4444',
      borderLeft: '4px solid #ef4444',
    },
    info: {
      iconBg: 'rgba(14, 165, 233, 0.12)',
      iconColor: '#0ea5e9',
      borderLeft: '4px solid #0ea5e9',
    },
  }[color] || {
    iconBg: 'rgba(99, 102, 241, 0.12)',
    iconColor: '#6366f1',
    borderLeft: '4px solid #6366f1',
  };

  return (
    <div
      onClick={onClick}
      className={`metric-card-enterprise ${className}`}
      style={{
        background: 'var(--bg-card)',
        borderRadius: 'var(--radius-md)',
        padding: '20px',
        border: '1px solid var(--border-color)',
        ...colorStyles,
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform var(--transition-fast), box-shadow var(--transition-fast)',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {title}
          </span>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', letterSpacing: '-0.02em' }}>
            {value}
          </div>
        </div>

        {Icon && (
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: colorStyles.iconBg,
              color: colorStyles.iconColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Icon size={22} />
          </div>
        )}
      </div>

      {(subtitle || trend !== undefined || badge) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', fontSize: '0.8125rem' }}>
          {subtitle && (
            <span style={{ color: 'var(--text-secondary)' }}>{subtitle}</span>
          )}

          {trend !== undefined && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: 600,
                color: isPositive ? '#10b981' : isNegative ? '#ef4444' : 'var(--text-muted)'
              }}
            >
              {isPositive && <LuTrendingUp size={14} />}
              {isNegative && <LuTrendingDown size={14} />}
              <span>{Math.abs(trend)}%</span>
              {trendLabel && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{trendLabel}</span>}
            </div>
          )}

          {badge && (
            <div>{badge}</div>
          )}
        </div>
      )}
    </div>
  );
};

export default MetricCard;
