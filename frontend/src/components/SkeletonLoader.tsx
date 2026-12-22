import { memo } from 'react';

export interface SkeletonBlockProps {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  tone?: 'light' | 'dark';
  style?: React.CSSProperties;
  className?: string;
}

/**
 * Reusable animated placeholder block supporting light and dark panel surfaces.
 */
export const SkeletonBlock = memo(
  ({
    width = '100%',
    height = 16,
    borderRadius = 6,
    tone = 'dark',
    style,
    className,
  }: SkeletonBlockProps) => {
    const toneClass = tone === 'dark' ? 'dsa-skeleton-dark' : 'dsa-skeleton';
    const combinedClassName = className ? `${toneClass} ${className}` : toneClass;

    return (
      <div
        className={combinedClassName}
        aria-hidden="true"
        style={{
          width,
          height,
          borderRadius,
          backgroundColor: tone === 'dark' ? '#2e303a' : '#e5e7eb',
          flexShrink: 0,
          ...style,
        }}
      />
    );
  }
);

export interface VisualizationDashboardSkeletonProps {
  label?: string;
}

const CODE_LINE_WIDTHS = ['58%', '76%', '42%', '84%', '66%', '72%', '48%', '80%', '62%', '36%'];

/**
 * Full-workspace dashboard skeleton matching the exact dimensions and responsive
 * grids of the active VEP player to prevent layout shifts while loading traces.
 */
export const VisualizationDashboardSkeleton = memo(
  ({ label = 'Loading algorithm visualization' }: VisualizationDashboardSkeletonProps) => {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          width: '100%',
        }}
      >
        {/* Title and Description Placeholder */}
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <SkeletonBlock width="280px" height={24} borderRadius={6} />
          <SkeletonBlock width="420px" height={16} borderRadius={4} style={{ maxWidth: '100%' }} />
        </section>

        {/* Main Workspace Skeleton */}
        <main
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            width: '100%',
          }}
        >
          {/* Top Split Grid: Light Visualization Canvas + Dark Source Code Panel */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
              gap: 16,
              width: '100%',
            }}
          >
            {/* Visualization Canvas Skeleton */}
            <div
              style={{
                width: '100%',
                height: '600px',
                border: '1px solid #1e293b',
                borderRadius: 8,
                backgroundColor: '#0f172a',
                boxSizing: 'border-box',
                padding: 24,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 24,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 20,
                  flexWrap: 'wrap',
                }}
              >
                <SkeletonBlock width={72} height={72} borderRadius={10} />
                <SkeletonBlock width={36} height={4} borderRadius={2} />
                <SkeletonBlock width={72} height={72} borderRadius={10} />
                <SkeletonBlock width={36} height={4} borderRadius={2} />
                <SkeletonBlock width={72} height={72} borderRadius={10} />
              </div>
              <SkeletonBlock width={180} height={14} borderRadius={4} />
            </div>

            {/* Source Code Panel Skeleton (Dark) */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                height: '600px',
                backgroundColor: '#16171d',
                border: '1px solid #2e303a',
                borderRadius: 8,
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              {/* Dark Panel Titlebar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  backgroundColor: '#1f2028',
                  borderBottom: '1px solid #2e303a',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <SkeletonBlock width={8} height={8} borderRadius="50%" tone="dark" />
                  <SkeletonBlock width={130} height={14} borderRadius={4} tone="dark" />
                  <SkeletonBlock width={48} height={16} borderRadius={4} tone="dark" />
                </div>
                <SkeletonBlock width={54} height={18} borderRadius={9999} tone="dark" />
              </div>

              {/* Dark Code Lines */}
              <div
                style={{
                  flex: 1,
                  padding: '18px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                {CODE_LINE_WIDTHS.map((lineWidth, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <SkeletonBlock width={20} height={12} borderRadius={3} tone="dark" />
                    <SkeletonBlock width={lineWidth} height={14} borderRadius={4} tone="dark" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Progress Indicator Skeleton */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: '10px 16px',
              backgroundColor: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              boxSizing: 'border-box',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <SkeletonBlock width={80} height={14} borderRadius={4} />
              <SkeletonBlock width={110} height={16} borderRadius={9999} />
            </div>
            <SkeletonBlock width="100%" height={8} borderRadius={9999} />
          </div>

          {/* Playback Controls Skeleton */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              padding: '10px 16px',
              backgroundColor: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              boxSizing: 'border-box',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <SkeletonBlock width={62} height={30} borderRadius={6} />
              <SkeletonBlock width={76} height={30} borderRadius={6} />
              <SkeletonBlock width={58} height={30} borderRadius={6} />
              <SkeletonBlock width={64} height={30} borderRadius={6} />
              <SkeletonBlock width={58} height={30} borderRadius={6} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <SkeletonBlock width={100} height={28} borderRadius={6} />
              <SkeletonBlock width={84} height={28} borderRadius={6} />
            </div>
          </div>

          {/* Step Scrubber Skeleton */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              padding: '12px 16px',
              backgroundColor: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              boxSizing: 'border-box',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <SkeletonBlock width={110} height={14} borderRadius={4} />
              <SkeletonBlock width={76} height={20} borderRadius={4} />
            </div>
            <SkeletonBlock width="100%" height={6} borderRadius={9999} />
          </div>

          {/* Bottom Split Grid: Variable Watch Panel + Step Explanation */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
              gap: 16,
              width: '100%',
              alignItems: 'start',
            }}
          >
            {/* Variables Card Skeleton */}
            <div
              style={{
                padding: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
                borderRadius: 8,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingBottom: 8,
                  borderBottom: '1px solid #1e293b',
                }}
              >
                <SkeletonBlock width={90} height={16} borderRadius={4} />
                <SkeletonBlock width={24} height={16} borderRadius={9999} />
              </div>
              <SkeletonBlock width="100%" height={30} borderRadius={6} />
              <SkeletonBlock width="100%" height={30} borderRadius={6} />
              <SkeletonBlock width="100%" height={30} borderRadius={6} />
            </div>

            {/* Step Explanation Card Skeleton */}
            <div
              style={{
                padding: '12px 16px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
                borderRadius: 8,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <SkeletonBlock width={140} height={14} borderRadius={4} />
                <SkeletonBlock width={52} height={14} borderRadius={4} />
              </div>
              <SkeletonBlock width="94%" height={14} borderRadius={4} />
              <SkeletonBlock width="72%" height={14} borderRadius={4} />
            </div>
          </div>

          {/* Complexity Analysis Panel Skeleton */}
          <div
            style={{
              padding: '12px 16px',
              backgroundColor: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              width: '100%',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                paddingBottom: 8,
                borderBottom: '1px solid #1e293b',
              }}
            >
              <SkeletonBlock width={140} height={16} borderRadius={4} />
              <SkeletonBlock width={80} height={18} borderRadius={9999} />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
                gap: 10,
                width: '100%',
              }}
            >
              <SkeletonBlock width="100%" height={54} borderRadius={6} />
              <SkeletonBlock width="100%" height={54} borderRadius={6} />
              <SkeletonBlock width="100%" height={54} borderRadius={6} />
              <SkeletonBlock width="100%" height={54} borderRadius={6} />
            </div>
            <SkeletonBlock width="100%" height={34} borderRadius={6} />
          </div>
        </main>
      </div>
    );
  }
);

export default VisualizationDashboardSkeleton;
