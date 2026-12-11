import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import { chartSurface } from '../packages/charts/src/index.ts';
import {
  CollectionPage,
  collectionSurface,
  detailItems,
  detailsSurface,
  metricsSurface,
  tableColumns,
} from '../packages/collections/src/index.ts';
import { contentSurface, viewportSurface } from '../packages/content/src/index.ts';
import {
  FocusPage,
  RecordPage,
  WorkbenchPage,
  WorkspacePage,
  readingSurface,
  sectionsSurface,
  workbenchSurface,
} from '../packages/layout/src/index.ts';
import type { Surface } from '../packages/layout/src/index.ts';
import { verifyMechaneDocument } from '../packages/verify/src/index.ts';

async function createFixtureProject(context: TestContext, files: Readonly<Record<string, string>>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'mechane-01400-'));

  context.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  for (const [name, content] of Object.entries(files)) {
    const target = join(directory, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }

  return directory;
}

type SampleRow = { readonly id: string; readonly name: string; readonly score: number };

const sampleRows: ReadonlyArray<SampleRow> = [
  { id: 'r1', name: 'Baseline', score: 0.72 },
  { id: 'r2', name: 'Candidate', score: 0.84 },
];

const sampleColumns = [
  tableColumns.primary<SampleRow>({ id: 'name', label: 'Model', text: (row) => row.name }),
  tableColumns.percent<SampleRow>({ id: 'score', label: 'Score', value: (row) => row.score }),
];

await describe('0.140.0 sectionsSurface and contentSurface closed composition', async () => {
  await test('sectionsSurface stacks 2-3 closed leaf surfaces with composed placeholders and passes verifyMechaneDocument', () => {
    type Bundle = { readonly summary: string; readonly rows: ReadonlyArray<SampleRow>; readonly code: string };
    const bundle: Bundle = {
      summary: 'Evaluation completed with +12pp gain.',
      rows: sampleRows,
      code: 'export const score = 0.84;\n',
    };

    const stacked = sectionsSurface<Bundle>({
      sections: [
        readingSurface<Bundle>({ title: 'Overview', sections: (data) => [{ body: data.summary }] }),
        collectionSurface<SampleRow, Bundle>({
          title: 'Candidates',
          data: (data) => data.rows,
          columns: sampleColumns,
          getRowId: (row) => row.id,
          rowAction: { kind: 'static', reason: 'Read-only evaluation snapshot table.' },
        }),
        contentSurface<Bundle>({ kind: 'code', code: (data) => data.code, language: 'ts', filename: 'score.ts' }),
      ],
    });

    const readyHtml = renderToStaticMarkup(
      createElement(WorkspacePage<Bundle>, {
        title: 'Release report',
        read: { status: 'ready', data: bundle, resourceKey: 'rep-1' },
        body: { kind: 'single', surface: stacked },
      }),
    );

    assert.match(readyHtml, /data-mechane-surface="sections"/);
    assert.match(readyHtml, /data-mechane-section-index="0"/);
    assert.match(readyHtml, /data-mechane-section-index="1"/);
    assert.match(readyHtml, /data-mechane-section-index="2"/);
    assert.ok(readyHtml.includes('Evaluation completed with +12pp gain.'));
    assert.ok(readyHtml.includes('Candidate'));
    assert.match(readyHtml, /data-mechane-content-kind="code"/);
    // Collection inside sectionsSurface must use flow layout (not fill viewport)
    assert.doesNotMatch(readyHtml, /data-page-layout="collection"/);

    // Cold-start loading composes child placeholders cleanly
    const pendingHtml = renderToStaticMarkup(
      createElement(WorkspacePage<Bundle>, {
        title: 'Release report',
        read: { status: 'pending', resourceKey: 'rep-1' },
        body: { kind: 'single', surface: stacked },
      }),
    );

    assert.match(pendingHtml, /data-mechane-surface="sections"/);
    assert.match(pendingHtml, /data-mechane-content-placeholder="code"/);
    assert.match(pendingHtml, /data-mechane-section-index="0"/);
    assert.match(pendingHtml, /data-mechane-section-index="1"/);
    assert.match(pendingHtml, /data-mechane-section-index="2"/);
  });

  await test('sectionsSurface resets ChartHeaderOwnerContext inside tabs and rejects invalid arity or nesting at runtime', () => {
    const stackedInTab = sectionsSurface({
      sections: [
        chartSurface({
          chart: 'curve',
          title: 'Latency by region',
          props: {
            locale: 'en-US',
            series: [
              {
                id: 'us',
                label: 'US',
                points: [
                  { x: 1, y: 42 },
                  { x: 2, y: 38 },
                ],
              },
            ],
            x: { label: 'Step', format: { maximumFractionDigits: 0 } },
            y: { label: 'Latency', format: { maximumFractionDigits: 0 } },
          },
        }),
        detailsSurface({ fields: [detailItems.text('Region', 'us-east-1')] }),
      ],
    });

    const html = renderToStaticMarkup(
      createElement(RecordPage<void, 'overview' | 'notes'>, {
        title: 'Cluster A',
        body: {
          kind: 'tabs',
          label: 'Cluster views',
          defaultSelectedId: 'overview',
          tabs: [
            { id: 'overview', label: 'Overview', body: { kind: 'single', surface: stackedInTab } },
            {
              id: 'notes',
              label: 'Notes',
              body: { kind: 'single', surface: readingSurface({ sections: [{ body: 'Healthy.' }] }) },
            },
          ],
        },
      }),
    );

    assert.ok(html.includes('Latency by region'), 'Chart inside sectionsSurface in a tab must keep its heading');

    assert.throws(
      () =>
        sectionsSurface({
          sections: [detailsSurface({ fields: [] })] as unknown as readonly [Surface<'detail'>, Surface<'detail'>],
        }),
      RangeError,
    );
    assert.throws(
      () =>
        sectionsSurface({
          sections: [stackedInTab, detailsSurface({ fields: [] })] as unknown as readonly [
            Surface<'detail'>,
            Surface<'detail'>,
          ],
        }),
      TypeError,
    );
  });

  await test('contentSurface renders all 6 /content viewer kinds with geometry-matched placeholders', () => {
    const cases: ReadonlyArray<{
      readonly kind: string;
      readonly surface: Surface<'content', unknown>;
      readonly expectText: string;
    }> = [
      {
        kind: 'code',
        surface: contentSurface({ kind: 'code', code: 'const answer = 42;\n', language: 'ts', filename: 'answer.ts' }),
        expectText: 'answer.ts',
      },
      {
        kind: 'diff',
        surface: contentSurface({
          kind: 'diff',
          label: 'Patch diff',
          source: { patch: '--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-old\n+new\n' },
        }),
        expectText: 'Patch diff',
      },
      {
        kind: 'log',
        surface: contentSurface({ kind: 'log', label: 'Worker logs', output: 'ready in 120ms' }),
        expectText: 'ready in 120ms',
      },
      {
        kind: 'markdown',
        surface: contentSurface({ kind: 'markdown', content: '## Findings\n\nAll checks passed.' }),
        expectText: 'All checks passed.',
      },
      {
        kind: 'json',
        surface: contentSurface({ kind: 'json', label: 'Payload', value: { ok: true, count: 3 } }),
        expectText: 'Payload',
      },
      {
        kind: 'media',
        surface: contentSurface({
          kind: 'media',
          mediaKind: 'image',
          src: 'https://example.com/frame.png',
          label: 'Replay frame',
          widthPixels: 640,
          heightPixels: 360,
        }),
        expectText: 'Replay frame',
      },
    ];

    for (const entry of cases) {
      const readyHtml = renderToStaticMarkup(
        createElement(RecordPage, { title: `View ${entry.kind}`, body: { kind: 'single', surface: entry.surface } }),
      );

      assert.match(readyHtml, new RegExp(`data-mechane-content-kind="${entry.kind}"`));
      assert.ok(
        readyHtml.includes(entry.expectText),
        `Expected "${entry.expectText}" for contentSurface(${entry.kind})`,
      );

      const expectedBleed = entry.kind === 'markdown' ? 'reading' : 'inset';
      assert.match(readyHtml, new RegExp(`data-mechane-bleed="${expectedBleed}"`));

      const pendingHtml = renderToStaticMarkup(
        createElement(RecordPage<unknown>, {
          title: `View ${entry.kind}`,
          read: { status: 'pending', resourceKey: `k-${entry.kind}` },
          body: { kind: 'single', surface: entry.surface },
        }),
      );

      assert.match(pendingHtml, new RegExp(`data-mechane-content-placeholder="${entry.kind}"`));
    }
  });

  await test('verifyMechaneDocument accepts sections:leaf and workbench:content nesting while rejecting invalid nested surfaces', () => {
    type MiniEl = {
      readonly tagName: string;
      readonly attributes: Readonly<Record<string, string>>;
      readonly dataset: Readonly<Record<string, string>>;
      readonly children: ReadonlyArray<MiniEl>;
      readonly textContent: string;
      parentElement: MiniEl | null;
      getAttribute: (name: string) => string | null;
      matches: (selector: string) => boolean;
      closest: (selector: string) => MiniEl | null;
      querySelector: (selector: string) => MiniEl | null;
      querySelectorAll: (selector: string) => ReadonlyArray<MiniEl>;
      getBoundingClientRect: () => DOMRect;
    };

    const matchesSimple = (node: MiniEl, selector: string): boolean => {
      const s = selector.trim();
      if (s.startsWith('[') && s.endsWith(']')) {
        const inner = s.slice(1, -1);
        const eq = inner.indexOf('=');
        if (eq === -1) return Object.hasOwn(node.attributes, inner);
        const key = inner.slice(0, eq).trim();
        const val = inner
          .slice(eq + 1)
          .trim()
          .replace(/^"|"$/g, '');
        return node.attributes[key] === val;
      }
      return node.tagName.toLowerCase() === s.toLowerCase();
    };

    const matchesCompound = (node: MiniEl, compound: string): boolean => {
      const atoms = compound.match(/^[a-z0-9-]+|\[[^\]]+\]/gi) ?? [compound];
      return atoms.every((atom) => matchesSimple(node, atom));
    };

    const matchesSelector = (node: MiniEl, selector: string): boolean =>
      selector.split(',').some((group) => {
        const parts = group.trim().split(/\s+/);
        const last = parts.at(-1) ?? '';
        if (!matchesCompound(node, last)) {
          return false;
        }
        let cursor = node.parentElement;
        for (let i = parts.length - 2; i >= 0; i -= 1) {
          const required = parts[i] ?? '';
          while (cursor !== null && !matchesCompound(cursor, required)) {
            cursor = cursor.parentElement;
          }
          if (cursor === null) {
            return false;
          }
          cursor = cursor.parentElement;
        }
        return true;
      });

    const node = (tag: string, attrs: Record<string, string>, children: MiniEl[] = [], text = ''): MiniEl => {
      const dataset: Record<string, string> = {};
      for (const [k, v] of Object.entries(attrs)) {
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
          dataset[camel] = v;
        }
      }
      const el: MiniEl = {
        tagName: tag.toUpperCase(),
        attributes: attrs,
        dataset,
        children,
        textContent: text || children.map((c) => c.textContent).join(' '),
        parentElement: null,
        getAttribute: (name) => attrs[name] ?? null,
        matches: (selector) => matchesSelector(el, selector),
        closest: (selector) => {
          let cur: MiniEl | null = el;
          while (cur !== null) {
            if (cur.matches(selector)) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        querySelector: (selector) => el.querySelectorAll(selector)[0] ?? null,
        querySelectorAll: (selector) => {
          const out: MiniEl[] = [];
          const visit = (cur: MiniEl): void => {
            for (const child of cur.children) {
              if (child.matches(selector)) out.push(child);
              visit(child);
            }
          };
          visit(el);
          return out;
        },
        getBoundingClientRect: () => ({
          width: 400,
          height: 100,
          top: 0,
          left: 0,
          right: 400,
          bottom: 100,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }),
      };
      for (const child of children) {
        child.parentElement = el;
      }
      return el;
    };

    const validSectionsDoc = node('main', {}, [
      node('div', { 'data-mechane-page': 'workspace' }, [
        node(
          'div',
          {
            'data-mechane-block': 'surface',
            'data-mechane-surface-owner': 'page',
            'data-mechane-surface-kind': 'sections',
          },
          [
            node(
              'section',
              { 'data-mechane-surface-owner': 'section', 'data-mechane-surface-kind': 'content' },
              [],
              'Code',
            ),
            node(
              'section',
              { 'data-mechane-surface-owner': 'section', 'data-mechane-surface-kind': 'collection' },
              [],
              'Rows',
            ),
          ],
        ),
      ]),
    ]);

    const validResult = verifyMechaneDocument(validSectionsDoc as unknown as ParentNode);
    assert.deepEqual(
      validResult.violations.filter(
        (v) => v.code === 'unexpected-nested-surface' || v.code === 'surface-owner-mismatch',
      ),
      [],
    );

    const invalidNestedSectionsDoc = node('main', {}, [
      node('div', { 'data-mechane-page': 'workspace' }, [
        node(
          'div',
          {
            'data-mechane-block': 'surface',
            'data-mechane-surface-owner': 'page',
            'data-mechane-surface-kind': 'sections',
          },
          [
            node(
              'section',
              { 'data-mechane-surface-owner': 'section', 'data-mechane-surface-kind': 'sections' },
              [],
              'Bad',
            ),
          ],
        ),
      ]),
    ]);

    const invalidResult = verifyMechaneDocument(invalidNestedSectionsDoc as unknown as ParentNode);
    assert.ok(invalidResult.violations.some((v) => v.code === 'unexpected-nested-surface'));
  });

  await test('viewportSurface supports closed Surface in below (including placeholder) and preserves ReactNode compatibility', () => {
    const surfaceWithClosedBelow = viewportSurface<{ readonly label: string }>({
      label: 'Canvas',
      render: (data) => createElement('div', null, data.label),
      facts: [{ label: 'Status', value: 'Healthy', tone: 'positive' }],
      below: detailsSurface({ fields: (data) => [detailItems.text('Mode', data.label)] }),
    });

    const readyHtml = renderToStaticMarkup(
      createElement(WorkspacePage<{ readonly label: string }>, {
        title: 'Viewport',
        read: { status: 'ready', data: { label: 'Live replay' }, resourceKey: 'vp-1' },
        body: { kind: 'single', surface: surfaceWithClosedBelow },
      }),
    );

    assert.match(readyHtml, /data-mechane-viewport-below=""/);
    assert.ok(readyHtml.includes('Live replay'));
    assert.match(readyHtml, /data-mechane-fact-tone="positive"/);

    const pendingHtml = renderToStaticMarkup(
      createElement(WorkspacePage<{ readonly label: string }>, {
        title: 'Viewport',
        read: { status: 'pending', resourceKey: 'vp-1' },
        body: { kind: 'single', surface: surfaceWithClosedBelow },
      }),
    );

    assert.match(pendingHtml, /data-mechane-viewport-below=""/);
    assert.match(pendingHtml, /data-mechane-placeholder|aria-hidden="true"/);
  });
});

await describe('0.140.0 P0 silent prop drop & tabbed CollectionPage layout fixes', async () => {
  await test('Fact.tone renders semantic tone attribute across PageHost and FocusPage', () => {
    const pageHtml = renderToStaticMarkup(
      createElement(RecordPage<{ readonly delta: string; readonly failed: number }>, {
        title: 'Run #140',
        read: { status: 'ready', data: { delta: '+4.2%', failed: 2 }, resourceKey: 'run-140' },
        body: {
          kind: 'single',
          facts: [
            { label: 'Delta', value: (d) => d.delta, tone: 'positive' },
            { label: 'Warnings', value: '1', tone: 'warning' },
            { label: 'Failures', value: (d) => d.failed, tone: (d) => (d.failed > 0 ? 'negative' : 'neutral') },
          ],
          surface: readingSurface({ sections: [{ body: 'Done.' }] }),
        },
      }),
    );

    assert.match(pageHtml, /data-mechane-fact-tone="positive"/);
    assert.match(pageHtml, /data-mechane-fact-tone="warning"/);
    assert.match(pageHtml, /data-mechane-fact-tone="negative"/);

    const focusHtml = renderToStaticMarkup(
      createElement(FocusPage, {
        title: 'Confirm deploy',
        body: {
          kind: 'single',
          facts: [{ label: 'Risk', value: 'Elevated', tone: 'warning' }],
          surface: readingSurface({ sections: [{ body: 'Verify target before continuing.' }] }),
        },
      }),
    );

    assert.match(focusHtml, /data-mechane-fact-tone="warning"/);
    assert.ok(focusHtml.includes('Elevated'));
  });

  await test('InspectorBodyView renders facts, summary, and properties on both SingleBody and TabbedBody inspector rails', () => {
    const singleInspectorHtml = renderToStaticMarkup(
      createElement(WorkbenchPage, {
        title: 'Trace viewer',
        body: {
          kind: 'single',
          surface: workbenchSurface({
            surface: readingSurface({ sections: [{ body: 'Main stage' }] }),
            inspector: {
              label: 'Details',
              defaultOpen: true,
              body: {
                kind: 'single',
                facts: [{ label: 'Latency', value: '42ms', tone: 'positive' }],
                summary: metricsSurface({ items: [{ label: 'Tokens', value: 1280 }] }),
                surface: contentSurface({ kind: 'log', label: 'Span log', output: 'span ok' }),
                properties: detailsSurface({ fields: [detailItems.text('Trace ID', 'tr-99')] }),
              },
            },
          }),
        },
      }),
    );

    assert.match(singleInspectorHtml, /data-mechane-fact-tone="positive"/);
    assert.ok(singleInspectorHtml.includes('42ms'));
    assert.ok(singleInspectorHtml.includes('1,280'));
    assert.ok(singleInspectorHtml.includes('span ok'));
    assert.ok(singleInspectorHtml.includes('tr-99'));

    const tabbedInspectorHtml = renderToStaticMarkup(
      createElement(WorkbenchPage, {
        title: 'Trace viewer',
        body: {
          kind: 'single',
          surface: workbenchSurface({
            surface: readingSurface({ sections: [{ body: 'Main stage' }] }),
            inspector: {
              label: 'Inspector',
              defaultOpen: true,
              body: {
                kind: 'tabs',
                label: 'Inspector tabs',
                defaultSelectedId: 'meta',
                tabs: [
                  {
                    id: 'meta',
                    label: 'Summary',
                    body: {
                      kind: 'single',
                      facts: [{ label: 'Errors', value: '3', tone: 'negative' }],
                      summary: metricsSurface({ items: [{ label: 'Retries', value: 2 }] }),
                      surface: readingSurface({ sections: [{ body: 'Tab body' }] }),
                      properties: detailsSurface({ fields: [detailItems.text('Host', 'node-04')] }),
                    },
                  },
                  {
                    id: 'raw',
                    label: 'Logs',
                    body: { kind: 'single', surface: contentSurface({ kind: 'log', label: 'Logs', output: 'ok' }) },
                  },
                ],
              },
            },
          }),
        },
      }),
    );

    assert.match(tabbedInspectorHtml, /data-mechane-fact-tone="negative"/);
    assert.ok(tabbedInspectorHtml.includes('Retries'));
    assert.ok(tabbedInspectorHtml.includes('Tab body'));
    assert.ok(tabbedInspectorHtml.includes('node-04'));
  });

  await test('collectionSurface keeps fill layout inside a tabbed CollectionPage sole surface', () => {
    const html = renderToStaticMarkup(
      createElement(CollectionPage<void, 'active' | 'archived'>, {
        title: 'Runs',
        body: {
          kind: 'tabs',
          label: 'Run lists',
          defaultSelectedId: 'active',
          tabs: [
            {
              id: 'active',
              label: 'Active',
              body: {
                kind: 'single',
                surface: collectionSurface({
                  caption: 'Active runs',
                  data: sampleRows,
                  columns: sampleColumns,
                  getRowId: (row) => row.id,
                  rowAction: { kind: 'static', reason: 'Read-only run listing.' },
                }),
              },
            },
            {
              id: 'archived',
              label: 'Archived',
              body: {
                kind: 'single',
                surface: collectionSurface({
                  caption: 'Archived runs',
                  data: [],
                  columns: sampleColumns,
                  getRowId: (row) => row.id,
                  rowAction: { kind: 'static', reason: 'Read-only archived listing.' },
                }),
              },
            },
          ],
        },
      }),
    );

    assert.match(
      html,
      /data-page-layout="collection"/,
      'Sole collectionSurface in a tabbed CollectionPage must use fill layout',
    );
    assert.ok(html.includes('Candidate'), 'SSR initial row snapshot must render rows in fill layout');
  });
});

await describe('0.140.0 mechane-elements-check P0 rule fixes', async () => {
  await test('exempts no-raw-html-controls and no-inline-style in authoringRoots while still catching raw hex colors in inline styles', async (context) => {
    const directory = await createFixtureProject(context, {
      'packages/ui/src/custom/Meter.tsx': [
        "import * as stylex from '@stylexjs/stylex';",
        "import { Button } from '@mechane-ai/elements';",
        "import { defineSurface } from '@mechane-ai/elements/extend';",
        'export const _keep = [stylex, Button, defineSurface];',
        'export function Meter({ pct }: { pct: number }) {',
        '  return (',
        '    <div>',
        '      <button type="button" style={{ width: `${pct}%` }}>Run</button>',
        '      <input type="range" value={pct} onChange={() => undefined} />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
      'packages/ui/src/custom/HexStyle.tsx': [
        "import { defineSurface } from '@mechane-ai/elements/extend';",
        'export const _keep = defineSurface;',
        'export function HexStyle() {',
        "  return <div style={{ color: '#ff0000' }}>Bad hex</div>;",
        '}',
      ].join('\n'),
    });

    const cleanReport = checkElementsPaths(['packages/ui/src/custom/Meter.tsx'], {
      cwd: directory,
      authoringRoots: ['packages/ui/src/custom'],
    });

    assert.deepEqual(
      cleanReport.errors,
      [],
      `Authoring root must allow raw HTML controls and data-driven inline style, got: ${JSON.stringify(cleanReport.errors)}`,
    );

    const hexReport = checkElementsPaths(['packages/ui/src/custom/HexStyle.tsx'], {
      cwd: directory,
      authoringRoots: ['packages/ui/src/custom'],
    });

    assert.ok(
      hexReport.errors.some((err) => err.rule === 'mechane/no-raw-hex-color'),
      `Authoring root must still reject raw hex color in inline style, got: ${JSON.stringify(hexReport.errors)}`,
    );
    assert.ok(!hexReport.errors.some((err) => err.rule === 'mechane/no-inline-style'));
  });

  await test('enforces no-raw-hex-color on JSX attributes in ALL consumer files (not just authoringRoots)', async (context) => {
    const directory = await createFixtureProject(context, {
      'src/ConsumerChart.tsx': [
        "import { WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function ConsumerChart() {',
        '  return (',
        '    <svg>',
        '      <rect fill="#ff0000" stroke="#112233" />',
        '    </svg>',
        '  );',
        '}',
        'export const _keep = WorkspacePage;',
      ].join('\n'),
    });

    const report = checkElementsPaths(['src/ConsumerChart.tsx'], { cwd: directory });
    const hexErrors = report.errors.filter((err) => err.rule === 'mechane/no-raw-hex-color');

    assert.equal(
      hexErrors.length,
      2,
      `Expected 2 no-raw-hex-color errors in consumer file, got: ${JSON.stringify(report.errors)}`,
    );
  });

  await test('fixes stale diagnostics, REMOVED_PAGE_PROPS (description, header), PAGE_HEADER_HOST_COMPONENTS (RecordPage, FocusPage), and SidebarSwitcher.eyebrow dedupe', async (context) => {
    const directory = await createFixtureProject(context, {
      'src/violations.tsx': [
        "import { Badge, Status } from '@mechane-ai/elements';",
        "import { DataTable } from '@mechane-ai/elements/collections';",
        "import { FocusPage, RecordPage, SidebarSwitcher } from '@mechane-ai/elements/layout';",
        "import { UnsafePanel } from '@mechane-ai/elements/unsafe';",
        'export function Violations() {',
        '  return (',
        '    <div>',
        '      <RecordPage title="R" description="legacy" header="legacy" actions={<Badge>Live</Badge>} body={{} as never} />',
        '      <FocusPage title="F" actions={<Status>Ready</Status>} body={{} as never} />',
        '      <UnsafePanel reason="Legacy panel wrapper for testing diagnostics">',
        '        <DataTable query={{ mode: "local" } as never} />',
        '      </UnsafePanel>',
        '      <SidebarSwitcher label="Org" eyebrow="An overly long removed eyebrow label string" title="Prod" value="a" options={[]} onSelect={() => undefined} />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['src/violations.tsx'], { cwd: directory, allowUnsafe: true });

    const closedErrors = report.errors.filter((e) => e.rule === 'mechane/closed-page-body');
    assert.ok(
      closedErrors.some((e) => e.message.includes('"description"')),
      'Must catch removed description prop',
    );
    assert.ok(
      closedErrors.some((e) => e.message.includes('"header"')),
      'Must catch removed header prop',
    );
    assert.ok(
      closedErrors.some((e) => e.message.includes('SidebarSwitcher.eyebrow')),
      'Must catch SidebarSwitcher.eyebrow',
    );

    const conciseErrors = report.errors.filter((e) => e.rule === 'mechane/concise-ui-labels');
    assert.equal(
      conciseErrors.length,
      0,
      `Must not double-fire concise-ui-labels on SidebarSwitcher.eyebrow, got: ${JSON.stringify(conciseErrors)}`,
    );

    const badgeSoup = report.errors.filter((e) => e.rule === 'mechane/no-header-badge-soup');
    assert.equal(
      badgeSoup.length,
      2,
      `Expected header-badge-soup on RecordPage and FocusPage, got: ${JSON.stringify(badgeSoup)}`,
    );
    assert.ok(badgeSoup.every((e) => e.message.includes('status=') && !e.message.includes('<Details>')));

    const panelBloat = report.errors.find((e) => e.rule === 'mechane/no-panel-card-bloat');
    assert.ok(panelBloat !== undefined);
    assert.ok(
      !panelBloat.message.includes('RecordPage.View'),
      `Stale RecordPage.View in message: ${panelBloat.message}`,
    );
    assert.ok(panelBloat.message.includes('collectionSurface') && panelBloat.message.includes('sectionsSurface'));

    const detachedQuery = report.errors.find((e) => e.rule === 'mechane/no-detached-table-query');
    assert.ok(detachedQuery !== undefined);
    assert.ok(
      detachedQuery.message.includes('collectionSurface') && detachedQuery.message.includes('<CollectionSection>'),
    );
    assert.ok(!detachedQuery.message.includes('<CollectionPage>'));
  });
});
