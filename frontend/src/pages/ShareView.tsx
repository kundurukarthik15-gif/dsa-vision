import { useEffect, useState } from 'react';
import {
  ApiHttpError,
  buildEmbedSnippet,
  fetchPublicVisualizer,
  type PublicVisualizerRecord,
} from '../api';
import { VisualizerHost } from '../templates/VisualizerHost';

interface ShareViewProps {
  id: string;
}

export default function ShareView({ id }: ShareViewProps) {
  const [record, setRecord] = useState<PublicVisualizerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      setNotFound(false);
      setError(null);

      try {
        const fetched = await fetchPublicVisualizer(id);
        if (!cancelled) {
          setRecord(fetched);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiHttpError && err.status === 404) {
            setNotFound(true);
          } else {
            setError(
              err instanceof Error ? err.message : 'Unable to load shared visualizer.'
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleCopy = async (text: string, notice: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(notice);
      window.setTimeout(() => setCopiedNotice(null), 2000);
    } catch {
      setCopiedNotice('Clipboard unavailable.');
    }
  };

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#0A0C0D',
          color: '#9BA3AE',
          fontSize: '15px',
        }}
      >
        Loading shared lesson...
      </div>
    );
  }

  if (notFound || !record) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          backgroundColor: '#0A0C0D',
          color: '#F3F5F7',
        }}
      >
        <div
          className="editorial-card"
          style={{
            maxWidth: 460,
            width: '100%',
            padding: 30,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h1
            className="font-serif-editorial"
            style={{ margin: 0, fontSize: '26px', fontWeight: 500 }}
          >
            {notFound ? 'Visualizer not found' : 'Unable to load visualizer'}
          </h1>
          <p style={{ margin: 0, fontSize: '14px', color: '#9BA3AE' }}>
            {error ?? 'This share link is invalid, deleted, or set to private.'}
          </p>
          <div style={{ marginTop: 10 }}>
            <a
              href="/"
              className="editorial-pill-btn"
              style={{
                padding: '10px 20px',
                backgroundColor: '#5B82FF',
                color: '#080A0F',
                fontSize: '14px',
                textDecoration: 'none',
              }}
            >
              Open Visual DSA
            </a>
          </div>
        </div>
      </main>
    );
  }

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/v/${record.id}` : `/v/${record.id}`;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0A0C0D', color: '#F3F5F7' }}>
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: 'calc(10px + env(safe-area-inset-top, 0px)) clamp(14px, 3vw, 24px) 12px',
          backgroundColor: 'rgba(18, 21, 23, 0.88)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            className="font-serif-editorial"
            style={{ fontSize: '18px', fontWeight: 500, color: '#F3F5F7' }}
          >
            {record.title}
          </span>
          <span
            style={{
              padding: '2px 10px',
              borderRadius: 9999,
              fontSize: '11px',
              fontFamily: 'var(--mono)',
              backgroundColor: 'rgba(91, 130, 255, 0.14)',
              border: '1px solid rgba(91, 130, 255, 0.3)',
              color: '#93B0FF',
            }}
          >
            {record.algorithm} · {record.language}
          </span>
          <span style={{ fontSize: '12px', color: '#9BA3AE' }}>
            Generated with DSA Vision
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {copiedNotice && (
            <span style={{ color: '#2DD4A7', fontWeight: 600, fontSize: '12px' }}>
              {copiedNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleCopy(shareUrl, 'Share link copied!')}
            className="editorial-pill-btn"
            style={{
              padding: '6px 12px',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              backgroundColor: '#171B1E',
              color: '#F3F5F7',
              fontSize: '12px',
            }}
          >
            Copy Share Link
          </button>
          <button
            type="button"
            onClick={() => void handleCopy(buildEmbedSnippet(record.id), 'Embed code copied!')}
            className="editorial-pill-btn"
            style={{
              padding: '6px 12px',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              backgroundColor: '#171B1E',
              color: '#F3F5F7',
              fontSize: '12px',
            }}
          >
            Copy Embed
          </button>
          <a
            href="/"
            className="editorial-pill-btn"
            style={{
              padding: '6px 14px',
              backgroundColor: '#5B82FF',
              border: '1px solid #5B82FF',
              color: '#080A0F',
              fontSize: '12px',
              textDecoration: 'none',
            }}
          >
            Create Your Own
          </a>
        </div>
      </header>

      <main
        style={{
          maxWidth: 1240,
          margin: '0 auto',
          padding: 'clamp(14px, 3vw, 22px) clamp(12px, 3vw, 24px) calc(40px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <VisualizerHost config={record.config} />
      </main>
    </div>
  );
}
