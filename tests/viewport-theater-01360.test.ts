import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import { viewportSurface } from '../packages/content/src/index.ts';
import type {
  ViewportAspectRatio,
  ViewportRailSpec,
  ViewportRailWidth,
  ViewportSurfaceSpec,
} from '../packages/content/src/index.ts';
import { isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import { RecordPage } from '../packages/layout/src/index.ts';

type ReplayData = {
  readonly id: string;
  readonly title: string;
  readonly showFeed: boolean;
  readonly messages: readonly string[];
  readonly summary: string;
};

export type ViewportTheater01360TypeContracts = readonly [
  ViewportAspectRatio,
  ViewportRailSpec,
  ViewportRailWidth,
  ViewportSurfaceSpec<ReplayData>,
];

const sampleReplay: ReplayData = {
  id: 'match-136',
  title: 'Alpha vs Beta — Round 4',
  showFeed: true,
  messages: ['Turn 1: Alpha opened center', 'Turn 2: Beta countered flank'],
  summary: 'Final score: Alpha 18 — Beta 14',
};

await describe('0.136.0 viewportSurface theater layout (intrinsic, rail, below)', async () => {
  await test('preserves existing viewportSurface({ aspectRatio: "fill", render }) behavior unchanged', () => {
    const surface = viewportSurface<ReplayData>({
      label: 'Canvas stage',
      aspectRatio: 'fill',
      render: (data) => createElement('canvas', { 'data-match': data.id }),
    });

    assert.equal(isSurface(surface), true);

    const record = resolveSurfaceRecord(surface);

    assert.equal(record.kind, 'viewport');
    assert.equal(record.bleed, 'full');
    assert.equal(record.title, 'Canvas stage');

    const html = renderToStaticMarkup(
      record.render(sampleReplay, { surfaceId: 'vp-fill', owner: 'page', isTabSoleSurface: false }),
    );

    assert.match(html, /data-mechane-viewport-surface=""/);
    assert.match(html, /data-aspect-ratio="fill"/);
    assert.match(html, /data-mechane-viewport-stage=""/);
    assert.match(html, /data-match="match-136"/);
    assert.doesNotMatch(html, /data-mechane-viewport-theater=""/);
    assert.doesNotMatch(html, /data-mechane-viewport-rail=""/);
    assert.doesNotMatch(html, /data-mechane-viewport-below=""/);
  });

  await test('renders intrinsic theater with height-matched rail (header, body, footer) and full-width below inside RecordPage', () => {
    const surface = viewportSurface<ReplayData>({
      label: 'Match replay',
      aspectRatio: 'intrinsic',
      render: (data) => createElement('div', { 'data-replay-stage': data.id }, 'Interactive player stage'),
      rail: (data) => ({
        label: 'Match commentary',
        width: 'lg',
        header: createElement('span', null, 'Commentary feed'),
        body: createElement(
          'ul',
          null,
          data.messages.map((message, index) => createElement('li', { key: index }, message)),
        ),
        footer: createElement('span', null, `${data.messages.length} events`),
      }),
      below: (data) => createElement('section', { 'data-scoreboard': '' }, data.summary),
    });

    const html = renderToStaticMarkup(
      createElement(RecordPage<ReplayData>, {
        title: (data) => data.title,
        back: { label: 'Matches', href: '/matches' },
        read: { status: 'ready', data: sampleReplay, resourceKey: sampleReplay.id },
        body: { kind: 'single', surface },
      }),
    );

    assert.match(html, /data-mechane-surface-kind="viewport"/);
    assert.match(html, /data-aspect-ratio="intrinsic"/);
    assert.match(html, /data-mechane-viewport-theater=""[^>]*data-rail-width="lg"/);
    assert.match(html, /<aside[^>]*aria-label="Match commentary"[^>]*data-mechane-viewport-rail=""/);
    assert.match(html, /data-mechane-viewport-rail-header=""/);
    assert.match(html, /data-mechane-viewport-rail-body=""/);
    assert.match(html, /data-mechane-viewport-rail-footer=""/);
    assert.match(html, /data-mechane-viewport-below=""/);
    assert.ok(html.includes('Interactive player stage'));
    assert.ok(html.includes('Commentary feed'));
    assert.ok(html.includes('Turn 1: Alpha opened center'));
    assert.ok(html.includes('2 events'));
    assert.ok(html.includes('Final score: Alpha 18 — Beta 14'));
  });

  await test('omits <aside> cleanly when rail returns null, defaults to intrinsic when theater slots are present, and honors explicit colon aspect ratios', () => {
    const toggleableSurface = viewportSurface<ReplayData>({
      label: 'Toggleable theater',
      render: (data) => createElement('div', null, data.title),
      rail: (data) => (data.showFeed ? { label: 'Activity', body: createElement('p', null, 'Live events') } : null),
      below: (data) => createElement('div', null, data.summary),
    });

    const record = resolveSurfaceRecord(toggleableSurface);

    const hiddenRailHtml = renderToStaticMarkup(
      record.render(
        { ...sampleReplay, showFeed: false },
        { surfaceId: 'vp-hidden', owner: 'page', isTabSoleSurface: false },
      ),
    );

    assert.match(hiddenRailHtml, /data-aspect-ratio="intrinsic"/);
    assert.doesNotMatch(hiddenRailHtml, /<aside/);
    assert.doesNotMatch(hiddenRailHtml, /data-mechane-viewport-theater=""/);
    assert.match(hiddenRailHtml, /data-mechane-viewport-below=""/);
    assert.ok(hiddenRailHtml.includes('Final score: Alpha 18 — Beta 14'));

    const visibleDefaultWidthHtml = renderToStaticMarkup(
      record.render(sampleReplay, { surfaceId: 'vp-visible', owner: 'page', isTabSoleSurface: false }),
    );

    // Verify stable React wrapper depth between visible rail and hidden rail so stage iframes never unmount on toggle.
    const countOpenDivsBeforeStage = (markup: string): number => {
      const stageIdx = markup.indexOf('data-mechane-viewport-stage=""');
      assert.ok(stageIdx > 0, 'stage marker should be present');
      return (markup.slice(0, stageIdx).match(/<div\b/g) ?? []).length;
    };
    assert.equal(countOpenDivsBeforeStage(hiddenRailHtml), countOpenDivsBeforeStage(visibleDefaultWidthHtml));

    assert.match(visibleDefaultWidthHtml, /data-rail-width="md"/);
    assert.match(visibleDefaultWidthHtml, /<aside[^>]*aria-label="Activity"/);
    assert.doesNotMatch(visibleDefaultWidthHtml, /data-mechane-viewport-rail-header=""/);
    assert.doesNotMatch(visibleDefaultWidthHtml, /data-mechane-viewport-rail-footer=""/);

    // Explicit fixed aspect ratio (colon syntax) is respected even with rail active.
    const fixedRatioSurface = viewportSurface<ReplayData>({
      label: 'Fixed ratio theater',
      aspectRatio: '16:9',
      render: () => createElement('canvas'),
      rail: () => ({ label: 'Feed', width: 'sm', body: createElement('p', null, 'Events') }),
    });
    const fixedRecord = resolveSurfaceRecord(fixedRatioSurface);
    const fixedHtml = renderToStaticMarkup(
      fixedRecord.render(sampleReplay, { surfaceId: 'vp-fixed', owner: 'page', isTabSoleSurface: false }),
    );

    assert.match(fixedHtml, /data-aspect-ratio="16:9"/);
    assert.match(fixedHtml, /data-rail-width="sm"/);

    // Cold placeholder stays pending cleanly without rendering rail/below.
    const placeholderHtml = renderToStaticMarkup(
      fixedRecord.renderPlaceholder({ surfaceId: 'vp-placeholder', owner: 'page', isTabSoleSurface: false }),
    );

    assert.match(placeholderHtml, /data-state="pending"/);
    assert.doesNotMatch(placeholderHtml, /<aside/);
  });

  await test('theater MatchReplayPage passes mechane-elements-check with zero errors and zero unsafe refs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mechane-01360-check-'));

    try {
      const pagePath = join(dir, 'MatchReplayPage.tsx');

      writeFileSync(
        pagePath,
        [
          "import { Text } from '@mechane-ai/elements';",
          "import { viewportSurface } from '@mechane-ai/elements/content';",
          "import type { PageRead } from '@mechane-ai/elements/feedback';",
          "import { RecordPage } from '@mechane-ai/elements/layout';",
          '',
          'type MatchReplay = {',
          '  readonly id: string;',
          '  readonly title: string;',
          '  readonly showFeed: boolean;',
          '  readonly summary: string;',
          '};',
          '',
          'export function MatchReplayPage({ read }: { readonly read: PageRead<MatchReplay> }) {',
          '  return (',
          '    <RecordPage',
          "      back={{ label: 'Matches', href: '/matches' }}",
          '      title={(match) => match.title}',
          '      read={read}',
          '      body={{',
          "        kind: 'single',",
          '        surface: viewportSurface<MatchReplay>({',
          "          label: 'Match replay stage',",
          "          aspectRatio: 'intrinsic',",
          '          render: (match) => <canvas aria-label={match.title} />,',
          '          rail: (match) =>',
          '            match.showFeed',
          '              ? {',
          "                  label: 'Match feed',",
          "                  width: 'md',",
          '                  header: <Text>Live feed</Text>,',
          '                  body: <Text>{match.summary}</Text>,',
          '                }',
          '              : null,',
          '          below: (match) => <Text>{match.summary}</Text>,',
          '        }),',
          '      }}',
          '    />',
          '  );',
          '}',
          '',
        ].join('\n'),
      );

      const report = checkElementsPaths([pagePath], { maxUnsafe: 0 });

      assert.deepEqual(report.errors, []);
      assert.deepEqual(report.unsafeRefs, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
