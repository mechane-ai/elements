import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WorkbenchPage, readingSurface, workbenchSurface } from '../packages/layout/src/index.ts';
import { buildCompactOverflowItems, isPinnedTabTool } from '../packages/layout/src/page-host.tsx';

const REPO_ROOT = resolve(import.meta.dirname, '..');

await describe('0.141.0 double-bar editorial workbench primitives', async () => {
  await test('WorkbenchPage renders plain identityStatus, document-owned breadcrumb title, quiet/icon actions, and untabbed tools', () => {
    const html = renderToStaticMarkup(
      createElement(WorkbenchPage, {
        title: 'Dec 11',
        identityStatus: 'Draft',
        titleOwnership: 'document',
        back: { label: 'Reports', href: '/reports' },
        actions: [
          { kind: 'local', label: 'Share', emphasis: 'quiet', onAction: () => {} },
          {
            kind: 'menu',
            label: 'More actions',
            presentation: 'icon',
            emphasis: 'quiet',
            items: [{ id: 'copy', label: 'Copy…', onSelect: () => {} }],
          },
        ],
        body: {
          kind: 'single',
          surface: workbenchSurface({
            surface: readingSurface({ title: 'Report', sections: [{ body: 'Body text.' }] }),
          }),
          tools: [
            { kind: 'note', label: 'Saved' },
            { kind: 'local', label: 'Edit', emphasis: 'quiet', onAction: () => {} },
          ],
        },
      }),
    );

    assert.match(html, /data-mechane-identity-status=""[^>]*>Draft</);
    assert.match(html, /data-mechane-view-tools=""/);
    assert.match(html, /aria-label="More actions"/);
    assert.match(html, />Share</);
    assert.match(html, />Saved</);
    assert.match(html, />Edit</);
    assert.doesNotMatch(html, /<h1[^>]*>Dec 11<\/h1>/);

    const constantsSource = readFileSync(resolve(REPO_ROOT, 'bin/check/constants.mjs'), 'utf8');
    assert.match(constantsSource, /'identityStatus'/);
    const verifySource = readFileSync(resolve(REPO_ROOT, 'packages/verify/src/verify-page.ts'), 'utf8');
    assert.match(verifySource, /closest\('\[data-mechane-view-tools\]'\)\s*===\s*null/);
  });

  await test('WorkbenchPage supports menu-navigated inspector rail with single header and responsive tab-bar container query', () => {
    const html = renderToStaticMarkup(
      createElement(WorkbenchPage, {
        title: 'Dec 11',
        back: { label: 'Reports', href: '/reports' },
        body: {
          kind: 'tabs',
          label: 'Weekly review views',
          defaultSelectedId: 'report',
          tabs: [
            {
              id: 'report',
              label: 'Report',
              body: {
                kind: 'single',
                surface: workbenchSurface({
                  surface: readingSurface({ title: 'Report', sections: [{ body: 'Body text.' }] }),
                  inspector: {
                    label: 'Review',
                    open: true,
                    onOpenChange: () => {},
                    hideToggle: true,
                    navigationStyle: 'menu',
                    body: {
                      kind: 'tabs',
                      label: 'Review sections',
                      defaultSelectedId: 'comments',
                      tabs: [
                        {
                          id: 'comments',
                          label: 'Comments (1)',
                          body: {
                            kind: 'single',
                            surface: readingSurface({ title: 'Comments', sections: [{ body: 'Thread' }] }),
                          },
                        },
                        {
                          id: 'todos',
                          label: 'TODOs (7)',
                          body: {
                            kind: 'single',
                            surface: readingSurface({ title: 'TODOs', sections: [{ body: 'Item' }] }),
                          },
                        },
                      ],
                    },
                  },
                }),
                tools: [
                  {
                    kind: 'menu',
                    label: 'Rev 7',
                    emphasis: 'quiet',
                    items: [{ id: 'r7', label: 'Rev 7', isSelected: true, onSelect: () => {} }],
                  },
                  { kind: 'local', label: 'Edit', emphasis: 'quiet', onAction: () => {} },
                ],
              },
            },
            {
              id: 'facts',
              label: 'Facts',
              body: {
                kind: 'single',
                surface: workbenchSurface({
                  surface: readingSurface({ title: 'Facts', sections: [{ body: 'Rows' }] }),
                }),
              },
            },
          ],
        },
      }),
    );

    assert.match(html, /data-mechane-inspector="open"/);
    assert.match(html, /Comments \(1\)/);
    assert.doesNotMatch(html, /role="tablist"[^>]*aria-label="Review sections"/);

    const navSource = readFileSync(resolve(REPO_ROOT, 'packages/navigation/src/page-navigation.tsx'), 'utf8');
    assert.match(navSource, /containerName:\s*'tab-bar'/);
    const hostSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/page-host.tsx'), 'utf8');
    assert.match(hostSource, /@container tab-bar \(max-width: 560px\)/);
  });

  await test('compact tab tools keep mutate and copy tools pinned and propagate disabled state from collapsed menus', () => {
    assert.equal(isPinnedTabTool({ kind: 'mutate', label: 'Publish', emphasis: 'quiet', onRun: async () => {} }), true);
    assert.equal(isPinnedTabTool({ kind: 'copy', label: 'Copy link', value: 'https://example.com' }), true);
    assert.equal(isPinnedTabTool({ kind: 'local', label: 'Edit', emphasis: 'quiet', onAction: () => {} }), false);

    const overflow = buildCompactOverflowItems([
      {
        kind: 'menu',
        label: 'Revisions',
        isDisabled: true,
        items: [
          { id: 'r1', label: 'Rev 1', onSelect: () => {} },
          { id: 'r2', label: 'Rev 2', isDisabled: false, onSelect: () => {} },
        ],
      },
      { kind: 'local', label: 'Edit', onAction: () => {} },
    ]);

    assert.equal(overflow.length, 3);
    assert.equal(overflow[0]?.isDisabled, true);
    assert.equal(overflow[1]?.isDisabled, true);
    assert.equal(overflow[2]?.label, 'Edit');
    assert.equal(overflow[2]?.isDisabled, undefined);
  });
});
