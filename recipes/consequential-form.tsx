import { Form, FormDialog, FormField } from '@mechane-ai/elements/forms';
import type { FormSubmitResult } from '@mechane-ai/elements/forms';
import { WorkspacePage } from '@mechane-ai/elements/layout';

type ArchiveRequest = { readonly projectId: string; readonly reason: string };
type ArchiveValues = { readonly reason: string };

type ArchiveProps = {
  readonly projectId: string;
  readonly project: string;
  readonly onArchive: (request: ArchiveRequest) => Promise<void>;
};

type ArchiveDialogProps = ArchiveProps & { readonly isOpen: boolean; readonly onOpenChange: (isOpen: boolean) => void };

function validateArchive(values: ArchiveValues) {
  if (values.reason.trim().length === 0) {
    return { reason: 'Enter a reason before archiving.' };
  }

  return undefined;
}

async function submitArchive(
  projectId: string,
  project: string,
  values: ArchiveValues,
  onArchive: ArchiveProps['onArchive'],
): Promise<FormSubmitResult<ArchiveValues>> {
  try {
    await onArchive({ projectId, reason: values.reason.trim() });

    return { status: 'ok', message: `${project} archived.` };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : `Could not archive ${project}.` };
  }
}

/**
 * Build a form for a consequential mutation with Form, FormField.*, business validation, destructive confirmation,
 * pending state, double-submit locking, and inline retry. The application authorizes the mutation and resolves it
 * only after the server acknowledges success.
 */
export function ConsequentialForm({ projectId, project, onArchive }: ArchiveProps) {
  return (
    <WorkspacePage
      title="Archive project"
      body={{
        kind: 'single',
        bleed: 'reading',
        surface: (
          <Form<ArchiveValues>
            recordKey={projectId}
            initialValue={{ reason: '' }}
            validate={validateArchive}
            submitLabel="Archive project"
            pendingLabel="Archiving…"
            consequence="destructive"
            confirm={{
              title: `Archive ${project}?`,
              description: 'Members will lose write access to this project.',
              confirmLabel: 'Archive project',
              tone: 'negative',
            }}
            onSubmit={(values) => submitArchive(projectId, project, values, onArchive)}
          >
            <FormField.Text
              name="reason"
              label={`Reason for archiving ${project}`}
              hint="Recorded in the project audit log."
              required
            />
          </Form>
        ),
      }}
    />
  );
}

/**
 * Dialog form variant backed by FormDialog with dirty-draft dismissal protection, business validation, destructive
 * confirmation, and focus restoration.
 */
export function ConsequentialFormDialog({ projectId, project, isOpen, onOpenChange, onArchive }: ArchiveDialogProps) {
  return (
    <FormDialog<ArchiveValues>
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      recordKey={projectId}
      title={`Archive ${project}`}
      description="Explain why this project is being archived before confirming."
      initialValue={{ reason: '' }}
      validate={validateArchive}
      submitLabel="Archive project"
      pendingLabel="Archiving…"
      consequence="destructive"
      confirm={{
        title: `Archive ${project}?`,
        description: 'Members will lose write access to this project.',
        confirmLabel: 'Archive project',
        tone: 'negative',
      }}
      onSubmit={(values) => submitArchive(projectId, project, values, onArchive)}
    >
      <FormField.Text
        name="reason"
        label={`Reason for archiving ${project}`}
        hint="Recorded in the project audit log."
        required
      />
    </FormDialog>
  );
}
