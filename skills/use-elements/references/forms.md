# Forms

Import form transactions and controls from `@mechane-ai/elements/forms`, date controls from `/forms/dates`, and
standalone mutation triggers from `@mechane-ai/elements` or `@mechane-ai/elements/feedback`. The application supplies
initial values, business validation rules, authorization, and persistence; elements owns the edit transaction.

## Host-owned edit transactions: `Form`, `FormDialog`, and `FormField.*`

Start with `Form` (inline or `WorkspacePage` reading surface) or `FormDialog` (modal edit/create flow) paired with
`FormField.{Text,Textarea,Select,Checkbox,Switch,Combobox}`. See the installed catalog's `consequential-form` recipe.

```tsx
import { Form, FormField } from '@mechane-ai/elements/forms';

<Form
  recordKey={projectId}
  initialValue={{ name: project.name, visibility: project.visibility }}
  validate={(values) => (values.name.trim().length === 0 ? { name: 'Enter a project name.' } : undefined)}
  submitLabel="Save changes"
  pendingLabel="Saving…"
  onSubmit={async (values) => {
    await updateProject(projectId, values);
    return { status: 'ok', message: 'Project updated.' };
  }}
>
  <FormField.Text name="name" label="Project name" required />
  <FormField.Select
    name="visibility"
    label="Visibility"
    items={[
      { value: 'team', label: 'Team' },
      { value: 'org', label: 'Organization' },
    ]}
  />
</Form>;
```

- **Draft preservation (`recordKey`):** Refreshes with the same `recordKey` preserve dirty user edits; changing
  `recordKey` resets the draft cleanly to the new `initialValue`.
- **Synchronous double-submit lock & focus return:** Submitting locks concurrent activations synchronously until the
  promise settles. Client validation failures and `{ status: 'field-errors', fieldErrors }` responses preserve the draft
  and move focus to the first invalid registered field in DOM order.
- **Dirty-dismiss protection (`FormDialog`):** Closing a dirty `FormDialog` via Escape, backdrop click, or Cancel
  automatically prompts with a discard confirmation, and dismissal is blocked while submitting.
- **Destructive confirmation:** Pass `consequence="destructive"` with `confirm={{ title, description, confirmLabel, tone: 'negative' }}`
  on `Form` or `FormDialog` to require explicit confirmation before running `onSubmit`.

## Choose the control

| The reader                                           | Use                                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------------------- |
| Edits a record inline or in a modal                  | `Form` / `FormDialog` + `FormField.*`                                  |
| Types a line or several lines                        | `FormField.Text` / `FormField.Textarea` (or `Input`, `Textarea`)       |
| Types a number with steps, or drags a bound          | `NumberField`, `Slider`, both with a `locale`                          |
| Ticks a choice that a later save submits             | `FormField.Checkbox` (or `Checkbox`)                                   |
| Turns on a setting that applies at once              | `FormField.Switch` (or `Switch`)                                       |
| Picks one value in a form                            | `RadioGroup`                                                           |
| Switches between 2–4 fixed views, one always checked | `SegmentedControl` (no dynamic `.map` lists)                           |
| Presses independent options, such as formatting      | `ToggleGroup`                                                          |
| Picks one of several labeled strings                 | `FormField.Select` / `SelectControl`                                   |
| Searches a finite, rich, or remote set of options    | `FormField.Combobox` / `ComboboxControl` (raw `Combobox` in `/unsafe`) |
| Chooses, drops or pastes files                       | `FilePicker`                                                           |
| Picks a date, a day range, a month or months         | `DatePicker`, `DateRangePicker`, `MonthPicker`, `MonthRangePicker`     |

```tsx
<SegmentedControl.Root value={view} onValueChange={setView} aria-label="View">
  <SegmentedControl.Item value="table">Table</SegmentedControl.Item>
  <SegmentedControl.Item value="chart">Chart</SegmentedControl.Item>
</SegmentedControl.Root>
```

Use `Menu` from `/overlays` for commands and immediate choices, not for a form value. `ComboboxControl` provides a
single-prop searchable select with `items`, `value`, `onValueChange`, `query`/`onQueryChange`, `isLoading`, and
`isClearable` without assembling compound parts.

## Standalone mutations & `MutationButton`

For single-click or confirmed writes outside a multi-field form, use `MutationButton` (`@mechane-ai/elements` or
`@mechane-ai/elements/feedback`), `useMutationAction`, or `PageAction` `{ kind: 'mutate' }`:

- Built-in pending lock and synchronous double-submit protection.
- `consequence="destructive"` requires `confirm: ActionConfirmation` at compile time (`title`, `description`,
  `confirmLabel`, optional `requireTypedMatch`), keeping `ConfirmDialog` open with inline errors if the server rejects.
- Unconfirmed errors surface via `toast.error`; successful writes fire optional `successToast`.

## Sensitive fields & low-level composition

- Set `isSensitive` on `FormField.Text`, `FormField.Textarea`, or `Field.Root` for credentials and private drafts so
  labels, values, and validation stay hidden from the agent bridge. Password inputs do this automatically.
- `Dialog.Popup` and `Popover.Popup` reset `QueryFrameContext` automatically so forms and tables inside overlays stay
  isolated from enclosing collections.
- Low-level compound `Field`, `Dialog`, `AlertDialog`, and `Combobox` remain available as escape hatches in
  `@mechane-ai/elements/unsafe` when a custom layout cannot be expressed with `Form`, `FormDialog`, `ConfirmDialog`, or
  `ComboboxControl`.

## Files

`FilePicker` takes `accept`, `multiple`, `maxFiles`, `maxSize` and `minSize`, and reports
`onValueChange(files, details)`. It lists the chosen files and says why one was refused. It never uploads or reads a
file. The application owns storage and progress, and the server still enforces every limit. State the formats and limits
in `Field.Description`.

## Dates

Dates are civil values, `{ year, month, day }` with one-based months. Supply the locale, time zone, today, bounds and
presets explicitly; a picker reads no clock. The app converts an inclusive range to its API's timestamps.

- The day pickers take a typed date, one field per unit. Digits fill a unit and the arrow keys step it.
- A picker keeps a draft in its popup. Apply commits one complete value. Escape and Cancel discard it.
- Use `isClearable={false}` for a required reporting period, and `validateRange` to refuse an unsupported interval.
- `parseCalendarDate`, `serializeCalendarDate`, `addCalendarDays` and their month forms convert and step values.
- `Calendar` is an inline calendar with immediate selection. `EventMonth` is a month grid of the app's own events.

## Settings pages

`SettingsSection` groups settings and `SettingsRow` binds a real `controlId` to its label and description. Settings that
apply at once use `Switch` or a select. Settings saved together use `Form` with `FormField.*`.
