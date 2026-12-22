import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import VisualizationDashboardSkeleton, {
  SkeletonBlock,
} from '../SkeletonLoader.js';

describe('SkeletonLoader Components', () => {
  it('renders accessible loading status attributes with default and custom labels', () => {
    const defaultHtml = renderToStaticMarkup(
      React.createElement(VisualizationDashboardSkeleton)
    );
    expect(defaultHtml).toContain('role="status"');
    expect(defaultHtml).toContain('aria-busy="true"');
    expect(defaultHtml).toContain('aria-label="Loading algorithm visualization"');

    const customHtml = renderToStaticMarkup(
      React.createElement(VisualizationDashboardSkeleton, {
        label: 'Generating custom visualization',
      })
    );
    expect(customHtml).toContain('aria-label="Generating custom visualization"');
  });

  it('renders unified dark dashboard and source-code skeleton sections', () => {
    const html = renderToStaticMarkup(
      React.createElement(VisualizationDashboardSkeleton)
    );

    // Unified dark slate dashboard & source-code surfaces
    expect(html).toContain('class="dsa-skeleton-dark"');
    expect(html).toContain('background-color:#0f172a');
    expect(html).toContain('background-color:#16171d');
    expect(html).toContain('background-color:#1f2028');
  });

  it('matches responsive dashboard grids and 600px panel heights to prevent layout shifts', () => {
    const html = renderToStaticMarkup(
      React.createElement(VisualizationDashboardSkeleton)
    );

    // Top split grid for canvas + source code
    expect(html).toContain('repeat(auto-fit, minmax(min(100%, 460px), 1fr))');
    // Fixed 600px height matching VisualizationCanvas & SourceCodePanel
    expect(html).toContain('height:600px');
    // Bottom split grid for variables + explanation
    expect(html).toContain('repeat(auto-fit, minmax(min(100%, 320px), 1fr))');
    // Complexity metric grid
    expect(html).toContain('repeat(auto-fit, minmax(min(100%, 150px), 1fr))');
  });

  it('supports reusable SkeletonBlock with light and dark tones and aria-hidden', () => {
    const lightBlock = renderToStaticMarkup(
      React.createElement(SkeletonBlock, {
        width: '120px',
        height: 20,
        tone: 'light',
      })
    );
    expect(lightBlock).toContain('class="dsa-skeleton"');
    expect(lightBlock).toContain('aria-hidden="true"');
    expect(lightBlock).toContain('width:120px');
    expect(lightBlock).toContain('height:20px');
    expect(lightBlock).toContain('background-color:#e5e7eb');

    const darkBlock = renderToStaticMarkup(
      React.createElement(SkeletonBlock, {
        width: '80%',
        height: 14,
        tone: 'dark',
      })
    );
    expect(darkBlock).toContain('class="dsa-skeleton-dark"');
    expect(darkBlock).toContain('background-color:#2e303a');
  });

  it('defines pulse animation and prefers-reduced-motion media query in index.css', () => {
    const css = readFileSync(
      new URL('../../index.css', import.meta.url),
      'utf-8'
    );

    expect(css).toContain('@keyframes dsa-skeleton-pulse');
    expect(css).toContain('.dsa-skeleton');
    expect(css).toContain('.dsa-skeleton-dark');
    expect(css).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
    expect(css).toContain('animation: none');
  });
});
