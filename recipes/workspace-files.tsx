import {
  CollectionPage,
  collectionSurface,
  detailItems,
  detailsSurface,
  tableColumns,
} from '@mechane-ai/elements/collections';
import type { DataTableColumn } from '@mechane-ai/elements/collections';
import type { PageRead } from '@mechane-ai/elements/feedback';
import { RecordPage } from '@mechane-ai/elements/layout';

export type WorkspaceFile = {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly size: string;
  readonly uploader: string;
  readonly modified: string;
  readonly path: string;
};

export type FileRead =
  | { readonly status: 'pending' }
  | { readonly status: 'failed'; readonly retry: () => void }
  | { readonly status: 'ready'; readonly files: ReadonlyArray<WorkspaceFile> };

type FilesProps = {
  readonly read: FileRead;
  readonly selectedFile?: WorkspaceFile;
  readonly fileHref: (file: WorkspaceFile) => string;
  readonly folderHref: string;
};

const columns = [
  tableColumns.primary<WorkspaceFile>({ id: 'name', label: 'Name', text: (file) => file.name }),
  tableColumns.text<WorkspaceFile>({ id: 'kind', label: 'Type', text: (file) => file.kind }),
  tableColumns.metric<WorkspaceFile>({ id: 'size', label: 'Size', value: (file) => file.size }),
  tableColumns.text<WorkspaceFile>({ id: 'modified', label: 'Modified (UTC)', text: (file) => file.modified }),
  tableColumns.text<WorkspaceFile>({ id: 'uploader', label: 'Uploaded by', text: (file) => file.uploader }),
] satisfies ReadonlyArray<DataTableColumn<WorkspaceFile>>;

function fileReadState(read: FileRead): PageRead<ReadonlyArray<WorkspaceFile>> {
  switch (read.status) {
    case 'pending':
      return { status: 'pending', resourceKey: 'workspace-files' };
    case 'failed':
      return {
        status: 'failed',
        message: 'Could not load workspace files.',
        onRetry: read.retry,
        resourceKey: 'workspace-files',
      };
    case 'ready':
      return { status: 'ready', data: read.files, resourceKey: 'workspace-files' };
  }
}

/**
 * Browse, search and filter workspace files in a `CollectionPage` backed by `collectionSurface`, then inspect file
 * properties in a `RecordPage` backed by `detailsSurface`. The full-width collection shows an empty folder only after
 * a successful read and offers retry on failure.
 */
export function WorkspaceFiles({ read, fileHref, folderHref, selectedFile }: FilesProps) {
  if (selectedFile !== undefined) {
    return (
      <RecordPage
        back={{ label: 'Files', href: folderHref }}
        title={selectedFile.name}
        actions={[{ kind: 'copy', label: 'Copy path', value: selectedFile.path }]}
        body={{
          kind: 'single',
          facts: [
            { label: 'Type', value: selectedFile.kind },
            { label: 'Size', value: selectedFile.size },
          ],
          surface: detailsSurface({
            fields: [
              detailItems.copyId('Path', selectedFile.path),
              detailItems.text('Type', selectedFile.kind),
              detailItems.text('Size', selectedFile.size),
              detailItems.text('Modified (UTC)', selectedFile.modified),
              detailItems.text('Uploaded by', selectedFile.uploader),
            ],
          }),
        }}
      />
    );
  }

  return (
    <CollectionPage
      title="Files"
      read={fileReadState(read)}
      errorTitle="Files unavailable"
      retryLabel="Try again"
      body={{
        kind: 'single',
        surface: collectionSurface<WorkspaceFile, ReadonlyArray<WorkspaceFile>>({
          caption: 'Files',
          data: (files) => files,
          columns,
          getRowId: (file) => file.id,
          query: {
            mode: 'local',
            search: (file) => file.name,
            filters: [{ id: 'kind', label: 'Type', value: (file) => file.kind }],
          },
          emptyTitle: 'This folder is empty.',
          filteredEmptyTitle: 'No files match these filters.',
          rowAction: { kind: 'navigation', href: fileHref, label: (file) => `Open ${file.name}` },
        }),
      }}
    />
  );
}
