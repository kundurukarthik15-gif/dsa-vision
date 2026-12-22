import { useEffect, useState } from 'react';
import {
  fetchPracticeProblems,
  fetchPracticeSummary,
  type CatalogDifficulty,
  type CatalogPracticeQuestion,
  type PracticeSummaryResponse,
} from '../api';
import {
  LEARNING_PARTS,
  LEARNING_TOPICS,
  type LearningTopic,
} from '../data/learningCatalog';
import PatternsCatalog from './PatternsCatalog';

export type LocalProblemState = 'not_started' | 'attempted' | 'solved';

interface PracticeViewProps {
  onOpenTopic: (topic: LearningTopic, autoGenerate?: boolean) => void;
  onOpenClassicPlayground?: () => void;
}

const STORAGE_KEY = 'dsa_vision_practice_status_v1';

function readLocalStatuses(): Record<string, LocalProblemState> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalProblemState>) : {};
  } catch {
    return {};
  }
}

const OFFLINE_PROBLEMS: CatalogPracticeQuestion[] = LEARNING_TOPICS.map((t) => {
  const cat = LEARNING_PARTS.find((p) => p.id === t.partId);
  return {
    id: `offline-${t.id}`,
    slug: t.id,
    topicSlug: t.id,
    title: t.title,
    category: t.partId,
    categoryTitle: cat?.title ?? t.partId,
    pattern: cat?.title ?? 'Algorithm Pattern',
    difficulty: 'Medium',
    timeComplexity: t.stepsLabel,
    spaceComplexity: 'O(1)',
    description: t.description,
    sampleInput: 'Built-in sample dataset',
    sampleOutput: 'Step-by-step trace',
    hints: ['Open in Studio to generate and inspect each execution step interactively.'],
    starterCode: {
      python: t.code,
      javascript: `// ${t.title}\n${t.code}`,
    },
  };
});

const OFFLINE_SUMMARY: PracticeSummaryResponse = {
  totalProblems: OFFLINE_PROBLEMS.length,
  byCategory: LEARNING_PARTS.map((cat) => ({
    category: cat.id,
    title: cat.title,
    count: OFFLINE_PROBLEMS.filter((p) => p.category === cat.id).length,
  })),
  byPattern: [{ pattern: 'Built-in Catalog', count: OFFLINE_PROBLEMS.length }],
  byDifficulty: { Easy: 0, Medium: OFFLINE_PROBLEMS.length, Hard: 0 },
};

export default function PracticeView({
  onOpenTopic,
  onOpenClassicPlayground,
}: PracticeViewProps) {
  const [problems, setProblems] = useState<CatalogPracticeQuestion[]>([]);
  const [summary, setSummary] = useState<PracticeSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'problems' | 'patterns'>('problems');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | CatalogDifficulty>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [statuses, setStatuses] = useState<Record<string, LocalProblemState>>(readLocalStatuses);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setOfflineNotice(null);
    void Promise.all([fetchPracticeProblems(), fetchPracticeSummary()])
      .then(([loadedProblems, loadedSummary]) => {
        if (cancelled) return;
        setProblems(loadedProblems);
        setSummary(loadedSummary);
      })
      .catch(() => {
        if (!cancelled) {
          setProblems(OFFLINE_PROBLEMS);
          setSummary(OFFLINE_SUMMARY);
          setOfflineNotice('Offline catalog mode — showing built-in starter challenges.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const updateProblemStatus = (slug: string, nextStatus: LocalProblemState) => {
    setStatuses((prev) => {
      const updated = { ...prev, [slug]: nextStatus };
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        }
      } catch {
        // Ignore storage errors in restricted environments
      }
      return updated;
    });
  };

  const handleLaunchProblem = (prob: CatalogPracticeQuestion) => {
    if (!statuses[prob.slug] || statuses[prob.slug] === 'not_started') {
      updateProblemStatus(prob.slug, 'attempted');
    }
    onOpenTopic(
      {
        id: prob.topicSlug,
        partId: prob.category,
        title: prob.title,
        description: prob.description,
        stepsLabel: prob.timeComplexity,
        illustration: 'array',
        language: 'python',
        code: prob.starterCode.python,
      },
      true
    );
  };

  const filtered = problems.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (difficultyFilter !== 'all' && p.difficulty !== difficultyFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (
      q &&
      !p.title.toLowerCase().includes(q) &&
      !p.description.toLowerCase().includes(q) &&
      !p.pattern.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const solvedCount = Object.values(statuses).filter((s) => s === 'solved').length;

  return (
    <section
      aria-label="Practice Problems"
      style={{ display: 'flex', flexDirection: 'column', gap: 22, paddingTop: 12 }}
    >
      <div
        className="editorial-card"
        style={{
          padding: 'clamp(14px, 3vw, 24px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <h1
              className="font-serif-editorial"
              style={{ margin: 0, fontSize: '28px', fontWeight: 500, color: '#F3F5F7' }}
            >
              Guided Practice &amp; Patterns
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#9BA3AE' }}>
              Browse all algorithm patterns or solve guided challenges in Studio and track
              your solved progress locally.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <div
              role="tablist"
              aria-label="Practice mode"
              style={{
                display: 'inline-flex',
                padding: 3,
                borderRadius: 9999,
                backgroundColor: '#0A0C0D',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                gap: 2,
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'problems'}
                onClick={() => setActiveTab('problems')}
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: 9999,
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: activeTab === 'problems' ? '#5B82FF' : 'transparent',
                  color: activeTab === 'problems' ? '#080A0F' : '#9BA3AE',
                }}
              >
                Practice Problems
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'patterns'}
                onClick={() => setActiveTab('patterns')}
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: 9999,
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: activeTab === 'patterns' ? '#5B82FF' : 'transparent',
                  color: activeTab === 'patterns' ? '#080A0F' : '#9BA3AE',
                }}
              >
                Patterns Library
              </button>
            </div>

            {onOpenClassicPlayground && (
              <button
                type="button"
                onClick={onOpenClassicPlayground}
                className="editorial-pill-btn"
                style={{
                  padding: '8px 16px',
                  fontSize: '13px',
                  backgroundColor: '#171B1E',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: '#F3F5F7',
                }}
              >
                Custom Array Playground
              </button>
            )}
          </div>
        </div>

        {activeTab === 'problems' && summary && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: 10,
            }}
          >
            {[
              { label: 'Total Problems', value: summary.totalProblems, color: '#F3F5F7' },
              { label: 'Easy', value: summary.byDifficulty.Easy, color: '#2DD4A7' },
              { label: 'Medium', value: summary.byDifficulty.Medium, color: '#93B0FF' },
              { label: 'Hard', value: summary.byDifficulty.Hard, color: '#F08A4B' },
              { label: 'Solved (Session)', value: solvedCount, color: '#2DD4A7' },
            ].map((stat) => (
              <div
                key={stat.label}
                style={{
                  padding: '10px 14px',
                  borderRadius: 12,
                  backgroundColor: '#0A0C0D',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                <div style={{ fontSize: '11px', color: '#9BA3AE' }}>{stat.label}</div>
                <div
                  style={{
                    fontSize: '20px',
                    fontWeight: 700,
                    fontFamily: 'var(--mono)',
                    color: stat.color,
                  }}
                >
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'problems' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            className="practice-chip-strip"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
          >
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className="editorial-pill-btn"
            style={{
              padding: '6px 14px',
              fontSize: '12px',
              backgroundColor: categoryFilter === 'all' ? '#5B82FF' : '#171B1E',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: categoryFilter === 'all' ? '#080A0F' : '#9BA3AE',
            }}
          >
            All Categories
          </button>
          {(summary?.byCategory ?? []).map((cat) => {
            const active = categoryFilter === cat.category;
            return (
              <button
                key={cat.category}
                type="button"
                onClick={() => setCategoryFilter(cat.category)}
                className="editorial-pill-btn"
                style={{
                  padding: '6px 12px',
                  fontSize: '12px',
                  backgroundColor: active ? '#5B82FF' : '#171B1E',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  color: active ? '#080A0F' : '#9BA3AE',
                }}
              >
                {cat.title} ({cat.count})
              </button>
            );
          })}
          </div>

          <div
            className="practice-filter-controls"
            style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
          >
            <input
              aria-label="Search practice problems"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search problem or pattern..."
              style={{
                padding: '8px 12px',
                borderRadius: 9999,
                border: '1px solid rgba(255, 255, 255, 0.1)',
                backgroundColor: '#0A0C0D',
                color: '#F3F5F7',
                fontSize: '13px',
                minWidth: 0,
                flex: '1 1 200px',
              }}
            />

            <select
              aria-label="Filter practice difficulty"
              value={difficultyFilter}
              onChange={(e) =>
                setDifficultyFilter(e.target.value as 'all' | CatalogDifficulty)
              }
              style={{
                padding: '8px 12px',
                borderRadius: 9999,
                border: '1px solid rgba(255, 255, 255, 0.1)',
                backgroundColor: '#0A0C0D',
                color: '#F3F5F7',
                fontSize: '12px',
              }}
            >
              <option value="all">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>
          </div>
        )}
      </div>

      {activeTab === 'patterns' ? (
        <PatternsCatalog onOpenTopic={onOpenTopic} />
      ) : (
        <>
          {loading && (
            <div className="editorial-card" style={{ padding: 20, color: '#9BA3AE', fontSize: '14px' }}>
              Loading practice problems...
            </div>
          )}

          {offlineNotice && (
            <div
              role="status"
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                backgroundColor: 'rgba(91, 130, 255, 0.12)',
                border: '1px solid rgba(91, 130, 255, 0.3)',
                color: '#93B0FF',
                fontSize: '13px',
              }}
            >
              {offlineNotice}
            </div>
          )}

          {!loading && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
            gap: 14,
          }}
        >
          {filtered.map((prob) => {
            const st = statuses[prob.slug] ?? 'not_started';
            const hintsOpen = Boolean(openHints[prob.id]);
            return (
              <div
                key={prob.id}
                className="editorial-card"
                style={{
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: '16px', color: '#F3F5F7' }}>
                      {prob.title}
                    </strong>
                    <span
                      style={{
                        fontSize: '11px',
                        fontFamily: 'var(--mono)',
                        padding: '2px 8px',
                        borderRadius: 9999,
                        backgroundColor: '#171B1E',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        color:
                          prob.difficulty === 'Easy'
                            ? '#2DD4A7'
                            : prob.difficulty === 'Hard'
                            ? '#F08A4B'
                            : '#93B0FF',
                      }}
                    >
                      {prob.difficulty}
                    </span>
                  </div>

                  <p style={{ margin: 0, fontSize: '13px', color: '#9BA3AE', lineHeight: 1.5 }}>
                    {prob.description}
                  </p>

                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      backgroundColor: '#0A0C0D',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      fontSize: '11px',
                      fontFamily: 'var(--mono)',
                      color: '#9BA3AE',
                    }}
                  >
                    <div>Input: {prob.sampleInput}</div>
                    <div style={{ color: '#2DD4A7' }}>Output: {prob.sampleOutput}</div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 6,
                      fontSize: '11px',
                      fontFamily: 'var(--mono)',
                    }}
                  >
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 9999,
                        backgroundColor: 'rgba(91, 130, 255, 0.14)',
                        color: '#93B0FF',
                      }}
                    >
                      {prob.pattern}
                    </span>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 9999,
                        backgroundColor: '#171B1E',
                        color: '#9BA3AE',
                      }}
                    >
                      {prob.timeComplexity} / {prob.spaceComplexity}
                    </span>
                  </div>

                  {hintsOpen && prob.hints.length > 0 && (
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        backgroundColor: 'rgba(240, 138, 75, 0.12)',
                        border: '1px solid rgba(240, 138, 75, 0.3)',
                        fontSize: '12px',
                        color: '#F3F5F7',
                      }}
                    >
                      Hint: {prob.hints[0]}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingTop: 8,
                    borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenHints((prev) => ({
                          ...prev,
                          [prob.id]: !prev[prob.id],
                        }))
                      }
                      className="editorial-pill-btn"
                      style={{
                        padding: '5px 10px',
                        fontSize: '12px',
                        backgroundColor: '#171B1E',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        color: '#9BA3AE',
                      }}
                    >
                      {hintsOpen ? 'Hide Hint' : 'Hint'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateProblemStatus(
                          prob.slug,
                          st === 'solved' ? 'not_started' : 'solved'
                        )
                      }
                      className="editorial-pill-btn"
                      style={{
                        padding: '5px 10px',
                        fontSize: '12px',
                        backgroundColor:
                          st === 'solved' ? 'rgba(45, 212, 167, 0.16)' : '#171B1E',
                        border:
                          st === 'solved'
                            ? '1px solid rgba(45, 212, 167, 0.4)'
                            : '1px solid rgba(255, 255, 255, 0.1)',
                        color: st === 'solved' ? '#2DD4A7' : '#9BA3AE',
                      }}
                    >
                      {st === 'solved' ? '✓ Solved' : st === 'attempted' ? 'Attempted' : 'Mark Solved'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleLaunchProblem(prob)}
                    className="editorial-pill-btn"
                    style={{
                      padding: '6px 14px',
                      fontSize: '12px',
                      backgroundColor: '#5B82FF',
                      border: '1px solid #5B82FF',
                      color: '#080A0F',
                    }}
                  >
                    Try Solution →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
          )}
        </>
      )}
    </section>
  );
}
