import { useEffect, useState } from 'react';
import {
  fetchCatalog,
  type CatalogCategory,
  type CatalogTopic,
} from '../api';
import {
  LEARNING_PARTS,
  LEARNING_TOPICS,
  type IllustrationKind,
  type LearningTopic,
} from '../data/learningCatalog';
import { TopicIllustration } from '../components/TopicIllustration';

interface PatternsCatalogProps {
  onOpenTopic: (topic: LearningTopic, autoGenerate?: boolean) => void;
}

interface PatternDisplayItem {
  topic: LearningTopic;
  timeComplexity: string;
  spaceComplexity: string;
  template: string;
  difficulty: string;
  pattern: string;
}

function fromCatalogTopic(t: CatalogTopic): PatternDisplayItem {
  return {
    topic: {
      id: t.slug,
      partId: t.category,
      title: t.title,
      description: t.description,
      stepsLabel: t.stepsLabel,
      illustration: (t.illustration || 'array') as IllustrationKind,
      language: 'python',
      code: t.sampleCode.python,
      ...(t.instructions ? { instructions: t.instructions } : {}),
    },
    timeComplexity: t.timeComplexity,
    spaceComplexity: t.spaceComplexity,
    template: t.template,
    difficulty: t.difficulty,
    pattern: t.pattern,
  };
}

export default function PatternsCatalog({ onOpenTopic }: PatternsCatalogProps) {
  const [selectedPart, setSelectedPart] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [categories, setCategories] = useState<readonly CatalogCategory[]>(
    LEARNING_PARTS.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      icon: p.icon,
    }))
  );
  const [items, setItems] = useState<PatternDisplayItem[]>(() =>
    LEARNING_TOPICS.map((t) => ({
      topic: t,
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
      template: 'array-scan',
      difficulty: 'Medium',
      pattern: t.partId,
    }))
  );

  useEffect(() => {
    let cancelled = false;
    void fetchCatalog()
      .then((res) => {
        if (cancelled) return;
        if (res.categories.length > 0 && res.topics.length > 0) {
          setCategories(res.categories);
          setItems(res.topics.map(fromCatalogTopic));
        }
      })
      .catch(() => {
        // Keep local catalog fallback if backend catalog cannot be reached
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = items.filter((entry) => {
    const matchesPart =
      selectedPart === 'all' || entry.topic.partId === selectedPart;
    const matchesDiff =
      selectedDifficulty === 'all' ||
      entry.difficulty.toLowerCase() === selectedDifficulty.toLowerCase();
    const q = search.trim().toLowerCase();
    const matchesQuery =
      q === '' ||
      entry.topic.title.toLowerCase().includes(q) ||
      entry.topic.description.toLowerCase().includes(q) ||
      entry.pattern.toLowerCase().includes(q);
    return matchesPart && matchesDiff && matchesQuery;
  });

  return (
    <section
      aria-label="Algorithm Patterns Catalog"
      style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingTop: 12 }}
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
              Algorithm Patterns Library
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#9BA3AE' }}>
              Filter by category or complexity pattern, then open directly in Studio with
              verified execution traces.
            </p>
          </div>

          <div
            className="practice-filter-controls"
            style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
          >
            <select
              aria-label="Filter patterns by difficulty"
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: 9999,
                border: '1px solid rgba(255, 255, 255, 0.1)',
                backgroundColor: '#0A0C0D',
                color: '#F3F5F7',
                fontSize: '12px',
              }}
            >
              <option value="all">All Levels</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <input
              aria-label="Filter patterns"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pattern or algorithm..."
              style={{
                padding: '8px 14px',
                borderRadius: 9999,
                border: '1px solid rgba(255, 255, 255, 0.1)',
                backgroundColor: '#0A0C0D',
                color: '#F3F5F7',
                fontSize: '13px',
                minWidth: 0,
                flex: '1 1 200px',
              }}
            />
          </div>
        </div>

        <div
          className="practice-chip-strip"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
        >
          <button
            type="button"
            onClick={() => setSelectedPart('all')}
            className="editorial-pill-btn"
            style={{
              padding: '6px 14px',
              fontSize: '12px',
              backgroundColor: selectedPart === 'all' ? '#5B82FF' : '#171B1E',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: selectedPart === 'all' ? '#080A0F' : '#9BA3AE',
            }}
          >
            All ({items.length})
          </button>
          {categories.map((part) => {
            const active = selectedPart === part.id;
            return (
              <button
                key={part.id}
                type="button"
                onClick={() => setSelectedPart(part.id)}
                className="editorial-pill-btn"
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  backgroundColor: active ? '#5B82FF' : '#171B1E',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  color: active ? '#080A0F' : '#9BA3AE',
                }}
              >
                {part.title}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
          gap: 14,
        }}
      >
        {filtered.map((entry) => (
          <button
            key={entry.topic.id}
            type="button"
            onClick={() => onOpenTopic(entry.topic, true)}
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
              <TopicIllustration kind={entry.topic.illustration} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: '16px', fontWeight: 600 }}>
                  {entry.topic.title}
                </span>
                <span
                  style={{
                    fontSize: '10px',
                    fontFamily: 'var(--mono)',
                    padding: '2px 7px',
                    borderRadius: 9999,
                    backgroundColor: '#171B1E',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color:
                      entry.difficulty === 'Easy'
                        ? '#2DD4A7'
                        : entry.difficulty === 'Hard'
                        ? '#F08A4B'
                        : '#93B0FF',
                  }}
                >
                  {entry.difficulty}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: '#9BA3AE', lineHeight: 1.5 }}>
                {entry.topic.description}
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: '11px', fontFamily: 'var(--mono)' }}>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 9999,
                  backgroundColor: 'rgba(91, 130, 255, 0.12)',
                  color: '#93B0FF',
                  border: '1px solid rgba(91, 130, 255, 0.25)',
                }}
              >
                {entry.timeComplexity} · {entry.spaceComplexity}
              </span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 9999,
                  backgroundColor: '#171B1E',
                  color: '#9BA3AE',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                {entry.template}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '12px',
                fontFamily: 'var(--mono)',
                color: '#5B82FF',
                paddingTop: 8,
                borderTop: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              <span style={{ color: '#9BA3AE' }}>{entry.topic.stepsLabel}</span>
              <span>Open in Studio →</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
