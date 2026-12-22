import type { IllustrationKind } from '../data/learningCatalog';

interface TopicIllustrationProps {
  kind: IllustrationKind;
}

export function TopicIllustration({ kind }: TopicIllustrationProps) {
  switch (kind) {
    case 'big-o':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          <path d="M16 54 L16 10 M16 54 L164 54" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
          <path d="M18 52 Q 80 48, 158 14" stroke="#F08A4B" strokeWidth="2.2" fill="none" />
          <path d="M18 50 L158 26" stroke="#5B82FF" strokeWidth="2" fill="none" strokeDasharray="4 3" />
          <path d="M18 44 Q 90 42, 158 40" stroke="#2DD4A7" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'recursion':
    case 'stack':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          <line x1="90" y1="16" x2="54" y2="42" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          <line x1="90" y1="16" x2="126" y2="42" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          <rect x="66" y="6" width="48" height="18" rx="6" fill="#171B1E" stroke="#F08A4B" strokeWidth="1.6" />
          <rect x="30" y="38" width="48" height="18" rx="6" fill="#171B1E" stroke="#5B82FF" strokeWidth="1.4" />
          <rect x="102" y="38" width="48" height="18" rx="6" fill="#171B1E" stroke="#2DD4A7" strokeWidth="1.4" />
        </svg>
      );
    case 'linked-list':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          {[20, 74, 128].map((x, idx) => (
            <g key={x}>
              <rect
                x={x}
                y="20"
                width="34"
                height="24"
                rx="6"
                fill="#171B1E"
                stroke={idx === 1 ? '#F08A4B' : 'rgba(255,255,255,0.22)'}
                strokeWidth="1.6"
              />
              <line x1={x + 22} y1="20" x2={x + 22} y2="44" stroke="rgba(255,255,255,0.14)" />
              {idx < 2 && (
                <path
                  d={`M${x + 34} 32 L${x + 52} 32`}
                  stroke="#5B82FF"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}
            </g>
          ))}
        </svg>
      );
    case 'sort':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          {[
            { x: 28, h: 24, c: '#171B1E', s: 'rgba(255,255,255,0.2)' },
            { x: 56, h: 38, c: 'rgba(240,138,75,0.25)', s: '#F08A4B' },
            { x: 84, h: 30, c: 'rgba(240,138,75,0.25)', s: '#F08A4B' },
            { x: 112, h: 46, c: 'rgba(45,212,167,0.22)', s: '#2DD4A7' },
            { x: 140, h: 52, c: 'rgba(45,212,167,0.22)', s: '#2DD4A7' },
          ].map((b) => (
            <rect
              key={b.x}
              x={b.x}
              y={56 - b.h}
              width="20"
              height={b.h}
              rx="5"
              fill={b.c}
              stroke={b.s}
              strokeWidth="1.6"
            />
          ))}
        </svg>
      );
    case 'tree':
    case 'heap':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          <line x1="90" y1="16" x2="54" y2="44" stroke="rgba(255,255,255,0.22)" strokeWidth="1.6" />
          <line x1="90" y1="16" x2="126" y2="44" stroke="rgba(255,255,255,0.22)" strokeWidth="1.6" />
          <circle cx="90" cy="16" r="10" fill="#171B1E" stroke="#5B82FF" strokeWidth="1.8" />
          <circle cx="54" cy="44" r="10" fill="rgba(240,138,75,0.22)" stroke="#F08A4B" strokeWidth="1.8" />
          <circle cx="126" cy="44" r="10" fill="rgba(45,212,167,0.2)" stroke="#2DD4A7" strokeWidth="1.8" />
        </svg>
      );
    case 'graph':
    case 'dijkstra':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          <line x1="36" y1="32" x2="88" y2="14" stroke="#2DD4A7" strokeWidth="2" />
          <line x1="88" y1="14" x2="142" y2="32" stroke="#2DD4A7" strokeWidth="2" />
          <line x1="36" y1="32" x2="88" y2="50" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          <line x1="88" y1="50" x2="142" y2="32" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          <circle cx="36" cy="32" r="9" fill="#171B1E" stroke="#5B82FF" strokeWidth="1.8" />
          <circle cx="88" cy="14" r="9" fill="rgba(240,138,75,0.22)" stroke="#F08A4B" strokeWidth="1.8" />
          <circle cx="88" cy="50" r="9" fill="#171B1E" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
          <circle cx="142" cy="32" r="9" fill="rgba(45,212,167,0.22)" stroke="#2DD4A7" strokeWidth="1.8" />
        </svg>
      );
    case 'queens':
    case 'dp':
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3].map((c) => {
              const highlight =
                (kind === 'queens' && ((r === 0 && c === 1) || (r === 1 && c === 3) || (r === 2 && c === 0) || (r === 3 && c === 2))) ||
                (kind === 'dp' && r === 3 && c === 3);
              return (
                <rect
                  key={`${r}-${c}`}
                  x={52 + c * 19}
                  y={6 + r * 13}
                  width="16"
                  height="11"
                  rx="2.5"
                  fill={
                    highlight
                      ? 'rgba(45,212,167,0.25)'
                      : r === 1 && c === 1
                      ? 'rgba(240,138,75,0.25)'
                      : '#171B1E'
                  }
                  stroke={
                    highlight
                      ? '#2DD4A7'
                      : r === 1 && c === 1
                      ? '#F08A4B'
                      : 'rgba(255,255,255,0.12)'
                  }
                />
              );
            })
          )}
        </svg>
      );
    case 'array':
    case 'string':
    case 'search':
    case 'two-pointer':
    default:
      return (
        <svg viewBox="0 0 180 64" width="100%" height="56" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((idx) => {
            const active = idx === 2 || (kind === 'two-pointer' && (idx === 0 || idx === 4));
            const found = kind === 'array' && idx === 3;
            return (
              <rect
                key={idx}
                x={20 + idx * 29}
                y="18"
                width="24"
                height="26"
                rx="6"
                fill={
                  active
                    ? 'rgba(240,138,75,0.22)'
                    : found
                    ? 'rgba(45,212,167,0.22)'
                    : '#171B1E'
                }
                stroke={
                  active
                    ? '#F08A4B'
                    : found
                    ? '#2DD4A7'
                    : 'rgba(255,255,255,0.18)'
                }
                strokeWidth="1.6"
              />
            );
          })}
        </svg>
      );
  }
}
