import type { Meta, StoryObj } from '@storybook/react-vite';
import { Folder } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { expect } from 'storybook/test';
import { conversationSurface } from '../../ai/src/index.ts';
import { detailItems, detailsSurface } from '../../collections/src/index.ts';
import { viewportSurface } from '../../content/src/index.ts';
import { Muted } from '../../core/src/index.ts';
import { AppShell } from './app-shell.tsx';
import { readingSurface } from './surfaces.tsx';
import { WorkbenchFooter, WorkbenchPage, WorkbenchScroll, workbenchSurface } from './workbench.tsx';

const meta = {
  title: 'Layout/Workbench',
  component: WorkbenchPage,
  subcomponents: { WorkbenchFooter, WorkbenchScroll },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Supported. WorkbenchPage hosts a closed `workbenchSurface` pairing one primary viewport, chart, collection, or reading surface with an optional resizable inspector rail that defaults to closed. At a workbench width of at most 860px, the open inspector fills the content area while the primary pane stays mounted.',
      },
    },
  },
} satisfies Meta<typeof WorkbenchPage>;

export default meta;
type Story = StoryObj;

const inspectorConversation = conversationSurface({
  label: 'Execution details',
  data: [
    { id: 'request', kind: 'user', author: 'You', text: 'What changed in this release?' },
    {
      id: 'reply',
      kind: 'assistant',
      author: 'Project assistant',
      text: 'The release adds a closed workbench surface with a toggleable inspector rail.',
    },
  ],
});

const summarySurface = readingSurface({
  title: 'Project assistant',
  lead: 'Primary workbench pane paired with a collapsible inspector rail.',
  sections: [
    {
      heading: 'Recorded evidence',
      body: 'Open the inspector rail from the workbench toolbar or header action to review conversation history and execution metadata alongside the primary surface.',
    },
  ],
});

function Example(): ReactNode {
  const [isOpen, setOpen] = useState(false);

  return (
    <AppShell
      appName="Workspace"
      navigation={{
        kind: 'single',
        area: {
          id: 'workspace',
          label: 'Workspace',
          icon: <Folder size={16} aria-hidden />,
          href: '#workspace',
          groups: [
            {
              links: [
                {
                  id: 'workspace',
                  label: 'Workspace',
                  href: '#workspace',
                  icon: <Folder size={16} aria-hidden />,
                  isSelected: true,
                },
              ],
            },
          ],
        },
      }}
    >
      <WorkbenchPage
        title="Conversation"
        actions={[
          {
            kind: 'local',
            label: isOpen ? 'Close inspector' : 'Inspect run',
            onAction: () => setOpen((open) => !open),
          },
        ]}
        body={{
          kind: 'single',
          surface: workbenchSurface({
            surface: summarySurface,
            inspector: {
              label: 'Execution details',
              open: isOpen,
              onOpenChange: setOpen,
              body: { kind: 'single', surface: inspectorConversation },
            },
          }),
        }}
      />
    </AppShell>
  );
}

export const Recommended: Story = { render: () => <Example /> };
export const Narrow: Story = { ...Recommended, globals: { viewport: { value: 'narrow', isRotated: false } } };

const compactWorkbenchSurface = workbenchSurface({
  surface: viewportSurface({
    label: 'Recorded output',
    render: () => <Muted>The main content remains mounted while its inspector is open.</Muted>,
  }),
  inspector: {
    label: 'Execution details',
    defaultOpen: true,
    body: {
      kind: 'single',
      surface: detailsSurface({
        fields: [
          detailItems.text('Operation', 'Prepare release notes'),
          detailItems.text('Layout', 'The inspector uses the full available column at this width.'),
        ],
      }),
    },
  },
});

export const EmbeddedInspector: Story = {
  tags: ['interaction'],
  render: () => (
    <div style={{ width: 720, maxWidth: '100%', height: '100dvh' }}>
      <WorkbenchPage title="Selected operation" body={{ kind: 'single', surface: compactWorkbenchSurface }} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const inspector = canvas.getByRole('complementary', { name: 'Execution details' });

    await expect(canvasElement.querySelectorAll('aside[aria-label="Execution details"]')).toHaveLength(1);
    await expect(inspector).toBeVisible();
    await expect(canvas.queryByRole('region', { name: 'Recorded output' })).toBeNull();
  },
};
