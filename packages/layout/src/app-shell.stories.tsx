import type { Meta, StoryObj } from '@storybook/react-vite';
import { Archive, FileText, Folder, LayoutGrid, LogOut, Plus, RefreshCw, Server, Settings } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { expect, within } from 'storybook/test';
import { Avatar, Button, Heading, Muted, Stack } from '../../core/src/index.ts';
import { Panel } from '../../core/src/surfaces.tsx';
import { Menu } from '../../overlays/src/index.ts';
import { AppShell } from './app-shell.tsx';
import type { AppArea, ShellScopeSwitcher } from './app-shell.tsx';
import { DevToolsBar } from './devtools-bar.tsx';
import { NavigationRail } from './navigation-rail.tsx';
import { PageLayout } from './page-layout.tsx';
import { PageToolbar, ToolbarAction } from './page-toolbar.tsx';
import { ReadingColumn } from './reading-column.tsx';
import {
  Navigation,
  NavigationItem,
  NavigationLink,
  NavigationSection,
  SidebarFooter,
  SidebarLabel,
  SidebarSwitcher,
} from './sidebar.tsx';

const meta = {
  title: 'Layout/AppShell',
  component: AppShell,
  subcomponents: {
    PageToolbar,
    ToolbarAction,
    ReadingColumn,
    Navigation,
    NavigationItem,
    NavigationLink,
    NavigationSection,
    SidebarSwitcher,
    SidebarLabel,
    SidebarFooter,
    NavigationRail,
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Supported. AppShell owns the expanded sidebar, collapsed rail, and phone drawer. Pass coupled `navigation` (`single` or `areas`), optional `scope` for workspace switching, and `accountFooter` for a pinned account menu.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj;

const workspaceOptions = [
  { value: 'example', label: 'Example collection', detail: '18 collections' },
  { value: 'personal', label: 'Personal collection', detail: '4 collections' },
] as const;

type WorkspaceOption = (typeof workspaceOptions)[number]['value'];

function useWorkspaceScope(): ShellScopeSwitcher<WorkspaceOption> {
  const [workspace, setWorkspace] = useState<WorkspaceOption>('example');
  const current = workspaceOptions.find((option) => option.value === workspace) ?? workspaceOptions[0];

  return {
    label: 'Workspace',
    title: current.label,
    icon: <Avatar label={current.label} fallback="EC" size="sm" />,
    value: workspace,
    options: workspaceOptions,
    onSelect: setWorkspace,
  };
}

function CollectionShell({
  hasHeaderControl = false,
  bottomBar,
}: {
  readonly hasHeaderControl?: boolean;
  readonly bottomBar?: ReactNode;
}): ReactNode {
  const [view, setView] = useState('Release notes');
  const scope = useWorkspaceScope();

  return (
    <AppShell
      appName="Example collection"
      scope={hasHeaderControl ? scope : undefined}
      bottomBar={bottomBar}
      onNavigate={(href) => {
        if (href === '#release-notes') {
          setView('Release notes');
        } else if (href === '#archive') {
          setView('Archive');
        }
      }}
      navigation={{
        kind: 'single',
        area: {
          id: 'collection',
          label: 'Collection',
          icon: <Folder size={16} aria-hidden />,
          href: '#release-notes',
          groups: [
            {
              links: [
                {
                  id: 'release-notes',
                  label: 'Release notes',
                  href: '#release-notes',
                  icon: <FileText size={16} aria-hidden />,
                  isSelected: view === 'Release notes',
                },
                {
                  id: 'archive',
                  label: 'Archive',
                  href: '#archive',
                  icon: <Archive size={16} aria-hidden />,
                  isSelected: view === 'Archive',
                },
                {
                  id: 'shared-collection',
                  label: 'Shared collection with a long descriptive name',
                  href: '#shared-collection',
                  icon: <Folder size={16} aria-hidden />,
                },
              ],
            },
          ],
        },
      }}
    >
      <PageLayout
        title={view}
        actions={
          <>
            <ToolbarAction aria-label="Refresh items">
              <RefreshCw size={16} aria-hidden />
            </ToolbarAction>
            <ToolbarAction icon={<Plus size={16} aria-hidden />}>Create item</ToolbarAction>
          </>
        }
      >
        <ReadingColumn>
          <Stack>
            <Heading>{view}</Heading>
            <Panel>
              <Stack isCompact>
                <Muted>
                  This content remains readable when the sidebar collapses or the navigation moves into a drawer.
                </Muted>
                <div>
                  <Button>View details</Button>
                </div>
              </Stack>
            </Panel>
          </Stack>
        </ReadingColumn>
      </PageLayout>
    </AppShell>
  );
}

export const Recommended: Story = { render: () => <CollectionShell /> };
export const HeaderControl: Story = { render: () => <CollectionShell hasHeaderControl /> };
export const PhoneNavigation: Story = { ...Recommended, globals: { viewport: { value: 'narrow', isRotated: false } } };

const areaSpecs = [
  {
    id: 'workspace',
    label: 'Workspace',
    icon: <LayoutGrid size={16} aria-hidden />,
    pages: ['Overview', 'People', 'Tools'],
  },
  {
    id: 'infra',
    label: 'Infra',
    icon: <Server size={16} aria-hidden />,
    pages: ['Systems', 'Previews', ...Array.from({ length: 16 }, (_, index) => `Environment ${index + 1}`)],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: <Settings size={16} aria-hidden />,
    pages: ['My profile', 'Preferences', 'Connected accounts'],
  },
] as const;

type AreaId = (typeof areaSpecs)[number]['id'];

function slugifyPage(name: string): string {
  return name.toLowerCase().replaceAll(' ', '-');
}

function AreaShell(): ReactNode {
  const [areaId, setAreaId] = useState<AreaId>('workspace');
  const [page, setPage] = useState<string>(areaSpecs[0].pages[0]);
  const [shouldFocus, setShouldFocus] = useState(false);
  const [isSignedOut, setIsSignedOut] = useState(false);

  if (isSignedOut) {
    return <Button onClick={() => setIsSignedOut(false)}>Return to workspace</Button>;
  }

  const area = areaSpecs.find((item) => item.id === areaId) ?? areaSpecs[0];

  const shellAreas = areaSpecs.map((item): AppArea<AreaId> => ({
    id: item.id,
    label: item.label,
    icon: item.icon,
    href: `#area/${item.id}`,
    groups: [
      {
        links: item.pages.map((name) => ({
          id: `${item.id}-${slugifyPage(name)}`,
          label: name,
          href: `#page/${item.id}/${slugifyPage(name)}`,
          icon: <FileText size={16} aria-hidden />,
          isSelected: item.id === area.id && page === name,
        })),
      },
    ],
  }));

  const [firstArea, secondArea, ...restAreas] = shellAreas;

  return (
    <AppShell<AreaId>
      appName={area.label}
      shouldFocus={shouldFocus}
      onNavigate={(href) => {
        if (href.startsWith('#area/')) {
          const nextId = href.slice('#area/'.length) as AreaId;
          const nextArea = areaSpecs.find((item) => item.id === nextId);

          if (nextArea !== undefined) {
            setAreaId(nextArea.id);
            setPage(nextArea.pages[0]);
          }

          return;
        }

        if (href.startsWith('#page/')) {
          const [, nextId, slug] = href.split('/');
          const nextArea = areaSpecs.find((item) => item.id === nextId);
          const nextPage = nextArea?.pages.find((name) => slugifyPage(name) === slug);

          if (nextArea !== undefined && nextPage !== undefined) {
            setAreaId(nextArea.id);
            setPage(nextPage);
          }
        }
      }}
      navigation={{ kind: 'areas', currentAreaId: area.id, areas: [firstArea!, secondArea!, ...restAreas] }}
      accountFooter={{
        menu: {
          label: 'Account menu, PO',
          icon: <Avatar label="Preview Operator" fallback="PO" size="sm" shape="circle" />,
          children: (
            <Menu.Group>
              <Menu.GroupLabel>Preview Operator</Menu.GroupLabel>
              <Menu.Separator />
              <Menu.Item onSelect={() => setIsSignedOut(true)}>
                <LogOut size={16} aria-hidden />
                Sign out
              </Menu.Item>
            </Menu.Group>
          ),
        },
      }}
    >
      <PageLayout
        title={page}
        leading={
          page !== area.pages[0] && (
            <ToolbarAction onClick={() => setPage(area.pages[0])}>Back to {area.pages[0]}</ToolbarAction>
          )
        }
        actions={
          <ToolbarAction onClick={() => setShouldFocus((value) => !value)}>
            {shouldFocus ? 'Leave focus mode' : 'Enter focus mode'}
          </ToolbarAction>
        }
      >
        <ReadingColumn>
          <Muted>Switch areas, collapse the page list, or open navigation on a phone.</Muted>
        </ReadingColumn>
      </PageLayout>
    </AppShell>
  );
}

export const AreaNavigation: Story = { render: () => <AreaShell /> };

export const PhoneAreaNavigation: Story = {
  ...AreaNavigation,
  tags: ['interaction'],
  globals: { viewport: { value: 'narrow', isRotated: false } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const phone = canvas.queryByRole('button', { name: 'Open navigation' });

    if (phone !== null) {
      await userEvent.click(phone);
    }

    const navigation =
      phone === null ? canvas : within(await within(canvasElement.ownerDocument.body).findByRole('dialog'));

    await expect(navigation.getByRole('link', { name: 'People' })).toBeVisible();
    await userEvent.click(navigation.getByRole('link', { name: 'People' }));

    const toggleName = phone === null ? 'Collapse navigation' : 'Open navigation';

    await expect(await canvas.findByRole('button', { name: 'Back to Overview' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: toggleName })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Enter focus mode' }));
    await expect(canvas.queryByRole('button', { name: toggleName })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Leave focus mode' }));
    await expect(canvas.getByRole('button', { name: toggleName })).toBeVisible();
  },
};

export const ToolbarWithoutNavigation: Story = {
  render: () => (
    <PageToolbar
      title="An item with a long descriptive name and a bounded toolbar"
      actions={<ToolbarAction icon={<Plus size={16} aria-hidden />}>Create item</ToolbarAction>}
    />
  ),
};

export const ToolbarWithManyActions: Story = {
  render: () => (
    <PageToolbar
      title="Connected accounts"
      actions={
        <>
          <ToolbarAction>Find</ToolbarAction>
          <ToolbarAction>Filter</ToolbarAction>
          <ToolbarAction>Display</ToolbarAction>
          <ToolbarAction>Create account</ToolbarAction>
        </>
      }
    />
  ),
};

function PersistentNavigationShell(): ReactNode {
  const scope = useWorkspaceScope();

  return (
    <AppShell
      appName="Example collection"
      scope={scope}
      navigation={{
        kind: 'single',
        area: {
          id: 'collections',
          label: 'Collections',
          icon: <Folder size={16} aria-hidden />,
          href: '#Collection-1',
          groups: [
            {
              links: Array.from({ length: 18 }, (_, index) => {
                const label = `Collection ${index + 1}`;

                return {
                  id: `collection-${index + 1}`,
                  label,
                  icon: <Folder size={16} aria-hidden />,
                  href: `#${label.replaceAll(' ', '-')}`,
                };
              }),
            },
          ],
        },
      }}
      accountFooter={{
        menu: {
          label: 'Account',
          icon: <Avatar label="Alex Rivera" fallback="AR" size="sm" />,
          children: (
            <>
              <Menu.LinkItem href="#account-settings">Account settings</Menu.LinkItem>
              <Menu.Separator />
              <Menu.Item>Sign out</Menu.Item>
            </>
          ),
        },
      }}
    >
      <PageLayout title="Collections">
        <ReadingColumn>
          <Muted>The switcher and rail-free account menu stay pinned while the collection list scrolls.</Muted>
        </ReadingColumn>
      </PageLayout>
    </AppShell>
  );
}

export const PersistentNavigation: Story = {
  tags: ['interaction'],
  render: () => <PersistentNavigationShell />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const phone = canvas.queryByRole('button', { name: 'Open navigation' });

    if (phone !== null) {
      await userEvent.click(phone);
    }

    const navigation =
      phone === null ? canvas : within(await within(canvasElement.ownerDocument.body).findByRole('dialog'));

    const switcher = navigation.getByRole('button', { name: 'Workspace' });
    const account = navigation.getByRole('button', { name: 'Account' });

    await expect(switcher).toBeVisible();
    await expect(account).toBeVisible();

    if (phone === null) {
      await userEvent.click(canvas.getByRole('button', { name: 'Collapse navigation' }));
      await userEvent.click(canvas.getByRole('button', { name: 'Expand navigation' }));
    } else {
      await userEvent.click(navigation.getByRole('button', { name: 'Close navigation' }));
    }
  },
};

export const WithBottomBar: Story = { render: () => <CollectionShell bottomBar={<DevToolsBar />} /> };

export const ActiveBottomBar: Story = {
  render: () => (
    <CollectionShell
      bottomBar={
        <DevToolsBar tone="accent" actions="Operator session">
          Acting as a member
        </DevToolsBar>
      }
    />
  ),
};
