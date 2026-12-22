import { useEffect, useState } from 'react';
import {
  fetchCatalog,
  type CatalogCategory,
  type CatalogTopic,
} from '../api';
import {
  HERO_BUBBLE_SORT_CONFIG,
  LEARNING_PARTS,
  LEARNING_TOPICS,
  type IllustrationKind,
  type LearningTopic,
} from '../data/learningCatalog';
import { TopicIllustration } from '../components/TopicIllustration';
import { VisualizerHost } from '../templates/VisualizerHost';

interface LearnHomeProps {
  onOpenTopic: (topic: LearningTopic, autoGenerate?: boolean) => void;
  onOpenStudio: () => void;
  onTryPractice?: () => void;
}

function toLearningTopic(item: CatalogTopic): LearningTopic {
  return {
    id: item.slug,
    partId: item.category,
    title: item.title,
    description: item.description,
    stepsLabel: item.stepsLabel,
    illustration: (item.illustration || 'array') as IllustrationKind,
    language: 'python',
    code: item.sampleCode.python,
    ...(item.instructions ? { instructions: item.instructions } : {}),
  };
}

export default function LearnHome({
  onOpenTopic,
  onOpenStudio,
}: LearnHomeProps) {
  const [parts, setParts] = useState<readonly CatalogCategory[]>(
    LEARNING_PARTS.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      icon: p.icon,
    }))
  );
  const [topics, setTopics] = useState<readonly LearningTopic[]>(LEARNING_TOPICS);

  useEffect(() => {
    let cancelled = false;
    void fetchCatalog()
      .then((res) => {
        if (cancelled) return;
        if (res.categories.length > 0 && res.topics.length > 0) {
          setParts(res.categories);
          setTopics(res.topics.map(toLearningTopic));
        }
      })
      .catch(() => {
        // Retain static learningCatalog fallback silently when offline/test-mocked
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const firstTopic = topics[0] ?? LEARNING_TOPICS[0]!;
  const heroTopic =
    topics.find((t) => t.id === 'bubble-sort') ??
    LEARNING_TOPICS.find((t) => t.id === 'bubble-sort') ??
    firstTopic;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'clamp(28px, 5vw, 48px)',
        paddingTop: 0,
        paddingBottom: 'clamp(24px, 4vw, 48px)',
      }}
    >
      {/* ── Editorial Hero Section (Full First Viewport) ───────────────── */}
      <section
        aria-label="Hero Introduction"
        className="hero-dsa-stage learn-hero-stage"
        style={{
          minHeight: 'calc(100vh - 108px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '28px 16px',
          boxSizing: 'border-box',
        }}
      >
        {/* Ambient DSA Background Layer */}
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <div className="hero-dsa-grid-bg" />
          <div className="hero-orb-a" />
          <div className="hero-orb-b" />
          <div className="hero-orb-c" />

          {/* Top-left floating Binary Tree / Traversal Constellation */}
          <div className="hero-motif-left">
            <svg width="168" height="128" viewBox="0 0 168 128" fill="none">
              <rect
                x="1"
                y="1"
                width="166"
                height="126"
                rx="16"
                fill="rgba(18, 21, 23, 0.72)"
                stroke="rgba(255, 255, 255, 0.08)"
              />
              <line x1="84" y1="30" x2="48" y2="64" stroke="rgba(91,130,255,0.45)" strokeWidth="2" className="hero-edge-animate" />
              <line x1="84" y1="30" x2="120" y2="64" stroke="rgba(240,138,75,0.45)" strokeWidth="2" className="hero-edge-animate" />
              <line x1="48" y1="64" x2="30" y2="98" stroke="rgba(45,212,167,0.45)" strokeWidth="1.75" className="hero-edge-animate" />
              <line x1="48" y1="64" x2="66" y2="98" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
              <line x1="120" y1="64" x2="138" y2="98" stroke="rgba(45,212,167,0.45)" strokeWidth="1.75" className="hero-edge-animate" />

              <circle cx="84" cy="30" r="11" fill="#171B1E" stroke="#5B82FF" strokeWidth="2" className="hero-node-pulse-a" />
              <circle cx="48" cy="64" r="10" fill="#171B1E" stroke="#F08A4B" strokeWidth="2" className="hero-node-pulse-b" />
              <circle cx="120" cy="64" r="10" fill="#171B1E" stroke="#5B82FF" strokeWidth="1.75" />
              <circle cx="30" cy="98" r="8.5" fill="#171B1E" stroke="#2DD4A7" strokeWidth="2" className="hero-node-pulse-c" />
              <circle cx="66" cy="98" r="8.5" fill="#171B1E" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
              <circle cx="138" cy="98" r="8.5" fill="#171B1E" stroke="#2DD4A7" strokeWidth="2" className="hero-node-pulse-b" />
            </svg>
          </div>

          {/* Top-right floating Big-O Growth Curve */}
          <div className="hero-motif-top-right">
            <svg width="144" height="94" viewBox="0 0 144 94" fill="none">
              <rect
                x="1"
                y="1"
                width="142"
                height="92"
                rx="14"
                fill="rgba(18, 21, 23, 0.72)"
                stroke="rgba(255, 255, 255, 0.08)"
              />
              <path d="M18 74 H126" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
              <path d="M18 18 V74" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
              <path
                d="M18 72 C46 70, 82 54, 122 20"
                stroke="#F08A4B"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="hero-edge-animate"
              />
              <path
                d="M18 72 C48 64, 86 58, 122 50"
                stroke="#2DD4A7"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="122" cy="20" r="3.5" fill="#F08A4B" className="hero-node-pulse-a" />
              <circle cx="122" cy="50" r="3.5" fill="#2DD4A7" className="hero-node-pulse-c" />
            </svg>
          </div>

          {/* Bottom-left floating Linked List / Pointer Chain */}
          <div className="hero-motif-bottom-left">
            <svg width="166" height="62" viewBox="0 0 166 62" fill="none">
              <rect
                x="1"
                y="1"
                width="164"
                height="60"
                rx="14"
                fill="rgba(18, 21, 23, 0.7)"
                stroke="rgba(255, 255, 255, 0.08)"
              />
              <rect x="14" y="19" width="28" height="24" rx="6" fill="#171B1E" stroke="#5B82FF" strokeWidth="1.75" className="hero-node-pulse-a" />
              <rect x="68" y="19" width="28" height="24" rx="6" fill="#171B1E" stroke="#F08A4B" strokeWidth="1.75" className="hero-node-pulse-b" />
              <rect x="122" y="19" width="28" height="24" rx="6" fill="#171B1E" stroke="#2DD4A7" strokeWidth="1.75" className="hero-node-pulse-c" />
              <path d="M43 31 H65" stroke="#5B82FF" strokeWidth="2" strokeLinecap="round" className="hero-edge-animate" />
              <path d="M97 31 H119" stroke="#F08A4B" strokeWidth="2" strokeLinecap="round" className="hero-edge-animate" />
            </svg>
          </div>

          {/* Bottom-right floating Animated Sorting Bars + Swap Arc */}
          <div className="hero-motif-right">
            <svg width="170" height="114" viewBox="0 0 170 114" fill="none">
              <rect
                x="1"
                y="1"
                width="168"
                height="112"
                rx="16"
                fill="rgba(18, 21, 23, 0.72)"
                stroke="rgba(255, 255, 255, 0.08)"
              />
              <path
                d="M52 34 C62 18, 92 18, 102 34"
                stroke="#F08A4B"
                strokeWidth="2"
                strokeLinecap="round"
                className="hero-edge-animate"
              />
              <rect x="22" y="64" width="16" height="34" rx="5" fill="rgba(91, 130, 255, 0.35)" stroke="#5B82FF" strokeWidth="1.5" className="hero-bar-anim" />
              <rect x="46" y="42" width="16" height="56" rx="5" fill="rgba(240, 138, 75, 0.38)" stroke="#F08A4B" strokeWidth="1.5" className="hero-bar-anim" style={{ animationDelay: '0.4s' }} />
              <rect x="70" y="54" width="16" height="44" rx="5" fill="rgba(91, 130, 255, 0.35)" stroke="#5B82FF" strokeWidth="1.5" className="hero-bar-anim" style={{ animationDelay: '0.8s' }} />
              <rect x="94" y="38" width="16" height="60" rx="5" fill="rgba(240, 138, 75, 0.38)" stroke="#F08A4B" strokeWidth="1.5" className="hero-bar-anim" style={{ animationDelay: '1.2s' }} />
              <rect x="118" y="32" width="16" height="66" rx="5" fill="rgba(45, 212, 167, 0.35)" stroke="#2DD4A7" strokeWidth="1.5" className="hero-bar-anim" style={{ animationDelay: '1.6s' }} />
              <rect x="142" y="24" width="16" height="74" rx="5" fill="rgba(45, 212, 167, 0.4)" stroke="#2DD4A7" strokeWidth="1.5" />
            </svg>
          </div>
        </div>

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
            maxWidth: 740,
            margin: '0 auto',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 9999,
              backgroundColor: 'rgba(18, 21, 23, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              backdropFilter: 'blur(8px)',
              fontSize: '12px',
              fontWeight: 500,
              color: '#9BA3AE',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 9999,
                backgroundColor: '#2DD4A7',
              }}
            />
            Free forever, no account needed · Pause & rewind anytime
          </span>

          <h1
            className="font-serif-editorial"
            style={{
              margin: 0,
              fontSize: 'clamp(2.25rem, 4.8vw, 3.65rem)',
              fontWeight: 500,
              lineHeight: 1.08,
              color: '#F3F5F7',
              textShadow: '0 8px 32px rgba(10, 12, 13, 0.9)',
            }}
          >
            Learn data structures and algorithms, step by step.
          </h1>

          <p
            style={{
              margin: 0,
              fontSize: '16px',
              lineHeight: 1.65,
              color: '#9BA3AE',
              maxWidth: 600,
            }}
          >
            Calm, visual walkthroughs paired with plain-English explanations, verified execution
            traces, and an AI Co-Developer beside your editor.
          </p>

          <div
            className="learn-hero-ctas"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              marginTop: 6,
            }}
          >
            <button
              type="button"
              onClick={() => onOpenTopic(firstTopic, true)}
              className="editorial-pill-btn"
              style={{
                padding: '11px 22px',
                fontSize: '14px',
                backgroundColor: '#5B82FF',
                border: '1px solid #5B82FF',
                color: '#080A0F',
                boxShadow: '0 10px 28px -8px rgba(91, 130, 255, 0.5)',
              }}
            >
              Start with Big O Notation
            </button>
            <button
              type="button"
              onClick={onOpenStudio}
              className="editorial-pill-btn"
              style={{
                padding: '11px 20px',
                fontSize: '14px',
                backgroundColor: 'rgba(18, 21, 23, 0.9)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                color: '#F3F5F7',
              }}
            >
              Open Studio
            </button>
          </div>

          <a
            href="#featured-bubble-sort"
            aria-label="Scroll to Bubble Sort visualizer"
            className="hero-arrow-bounce"
            style={{
              marginTop: 28,
              width: 36,
              height: 36,
              borderRadius: 9999,
              border: '1px solid rgba(255, 255, 255, 0.14)',
              backgroundColor: 'rgba(18, 21, 23, 0.9)',
              color: '#9BA3AE',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '15px',
            }}
          >
            ↓
          </a>
        </div>
      </section>

      {/* ── Second Fold: Featured Bubble Sort Visualizer Card ────────────── */}
      <section
        id="featured-bubble-sort"
        aria-label="Featured Interactive Lesson"
        style={{ width: '100%', paddingTop: 20 }}
      >
        <div
          className="editorial-card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            boxShadow: '0 24px 60px -28px rgba(0, 0, 0, 0.85)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              paddingBottom: 10,
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 9999,
                  backgroundColor: '#F08A4B',
                }}
              />
              <span
                style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#F3F5F7',
                }}
              >
                Bubble Sort
              </span>
              <span style={{ color: '#9BA3AE', fontSize: '13px' }}>
                · One pass bubbles up the largest
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenTopic(heroTopic, true)}
              className="editorial-pill-btn"
              style={{
                padding: '6px 14px',
                fontSize: '12px',
                backgroundColor: '#171B1E',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#5B82FF',
              }}
            >
              Open this lesson →
            </button>
          </div>

          <VisualizerHost
            config={HERO_BUBBLE_SORT_CONFIG}
            embedded
            displayOptions={{ editorialCompact: true, layout: 'visualizer-only' }}
          />
        </div>

        <div style={{ textAlign: 'center', marginTop: 22 }}>
          <a
            href="#learning-path"
            style={{
              fontSize: '13px',
              color: '#9BA3AE',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            ↓ See the learning path
          </a>
        </div>
      </section>

      {/* ── The Learning Path Grid ─────────────────────────────────────── */}
      <section
        id="learning-path"
        aria-label="The learning path"
        style={{ display: 'flex', flexDirection: 'column', gap: 36 }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 12,
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            paddingBottom: 16,
          }}
        >
          <div>
            <h2
              className="font-serif-editorial"
              style={{
                margin: 0,
                fontSize: 'clamp(1.75rem, 3vw, 2.35rem)',
                fontWeight: 500,
                color: '#F3F5F7',
              }}
            >
              The learning path
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#9BA3AE' }}>
              {topics.length} topics in {parts.length} parts — click any card to inspect its code
              and step through interactively in Studio.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
          {parts.map((part) => {
            const partTopics = topics.filter((t) => t.partId === part.id);
            return (
              <div
                key={part.id}
                style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 9999,
                        backgroundColor: '#121517',
                        border: '1px solid rgba(255, 255, 255, 0.09)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '13px',
                        color: '#5B82FF',
                      }}
                    >
                      {part.icon}
                    </span>
                    <div>
                      <h3
                        className="font-serif-editorial"
                        style={{
                          margin: 0,
                          fontSize: '21px',
                          fontWeight: 500,
                          color: '#F3F5F7',
                        }}
                      >
                        {part.title}
                      </h3>
                      <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#9BA3AE' }}>
                        {part.subtitle}
                      </p>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '12px',
                      fontFamily: 'var(--mono)',
                      color: '#9BA3AE',
                    }}
                  >
                    {partTopics.length} topics
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))',
                    gap: 14,
                  }}
                >
                  {partTopics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => onOpenTopic(topic, true)}
                      className="editorial-card editorial-card-hover"
                      style={{
                        textAlign: 'left',
                        padding: 18,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 12,
                        color: '#F3F5F7',
                      }}
                    >
                      <div
                        style={{
                          borderRadius: 10,
                          backgroundColor: '#0A0C0D',
                          border: '1px solid rgba(255, 255, 255, 0.06)',
                          padding: '10px 8px',
                        }}
                      >
                        <TopicIllustration kind={topic.illustration} />
                      </div>

                      <div>
                        <div
                          style={{
                            fontSize: '16px',
                            fontWeight: 600,
                            color: '#F3F5F7',
                            marginBottom: 4,
                          }}
                        >
                          {topic.title}
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: '13px',
                            lineHeight: 1.5,
                            color: '#9BA3AE',
                          }}
                        >
                          {topic.description}
                        </p>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          fontFamily: 'var(--mono)',
                          color: '#9BA3AE',
                          paddingTop: 8,
                          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                        }}
                      >
                        <span>{topic.stepsLabel}</span>
                        <span style={{ color: '#5B82FF', fontWeight: 600 }}>Explore →</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
