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
  onTryPractice: () => void;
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
  onTryPractice,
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
        gap: 56,
        paddingTop: 18,
        paddingBottom: 48,
      }}
    >
      {/* ── Editorial Hero Section ─────────────────────────────────────── */}
      <section
        aria-label="Hero Introduction"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 18,
          maxWidth: 760,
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
            backgroundColor: '#121517',
            border: '1px solid rgba(255, 255, 255, 0.09)',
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
            maxWidth: 620,
          }}
        >
          Calm, visual walkthroughs paired with plain-English explanations, verified execution
          traces, and an AI Co-Developer beside your editor.
        </p>

        <div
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
              backgroundColor: '#121517',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#F3F5F7',
            }}
          >
            Open Studio
          </button>
          <button
            type="button"
            onClick={onTryPractice}
            className="editorial-pill-btn"
            style={{
              padding: '11px 18px',
              fontSize: '14px',
              backgroundColor: 'transparent',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#9BA3AE',
            }}
          >
            Try a quiz
          </button>
        </div>
      </section>

      {/* ── Featured Interactive Hero Visualizer Card ───────────────────── */}
      <section aria-label="Featured Interactive Lesson" style={{ width: '100%' }}>
        <div
          className="editorial-card"
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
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
              paddingBottom: 12,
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
                    gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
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
