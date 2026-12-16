import * as stylex from '@stylexjs/stylex';
import { Button as SdkButton } from '@ui-sdk/react/button';
import type { ButtonState } from '@ui-sdk/react/button';
import { Check, CircleAlert, Copy } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import { mergeStyles } from '../../foundations/src/style-composition.ts';
import { colors, controls, typography } from '../../foundations/src/tokens.stylex.ts';

const styles = stylex.create({
  button: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'maxWidth': '100%',
    'minHeight': { default: typography.bodyLineHeight, [conditions.coarsePointer]: controls.coarseTarget },
    'gap': controls.gap,
    'padding': 0,
    'borderWidth': 0,
    'backgroundColor': 'transparent',
    'color': colors.muted,
    'fontFamily': typography.fontFamily,
    'fontWeight': typography.regularWeight,
    'WebkitFontSmoothing': 'antialiased',
    'fontSize': typography.bodySize,
    'lineHeight': typography.bodyLineHeight,
    'textAlign': 'start',
    'cursor': 'pointer',
    ':hover:not([data-disabled])': { color: { [conditions.hoverPointer]: colors.ink } },
    ':active:not([data-disabled])': { color: colors.ink },
    ':is([data-disabled]):not([aria-busy="true"])': { opacity: controls.disabledOpacity, cursor: 'default' },
    ':is([aria-busy="true"])': { cursor: 'progress' },
    ':focus-visible': {
      outlineColor: colors.focus,
      outlineStyle: 'solid',
      outlineWidth: controls.focusWidth,
      outlineOffset: 2,
    },
  },
  labels: { display: 'inline-grid', minWidth: 0 },
  value: {
    gridArea: '1 / 1',
    minWidth: 0,
    overflowWrap: 'anywhere',
    fontVariantNumeric: 'tabular-nums',
    userSelect: 'text',
  },
  visible: {},
  hidden: { visibility: 'hidden' },
  icon: { flexShrink: 0 },
});

const FEEDBACK_MS = 1600;
type CopyStatus = 'idle' | 'pending' | 'copied' | 'failed';
const feedbackStates: ReadonlySet<CopyStatus> = new Set(['copied', 'failed']);
const copyIcons = { idle: Copy, pending: Copy, copied: Check, failed: CircleAlert };
type CopySource = string | (() => string);
type CopyFeedback = { readonly value: CopySource; readonly status: CopyStatus };

const valueVisibility = {
  idle: styles.visible,
  pending: styles.visible,
  copied: styles.hidden,
  failed: styles.visible,
} satisfies Record<CopyStatus, stylex.StyleXStyles>;

const copiedVisibility = {
  idle: styles.hidden,
  pending: styles.hidden,
  copied: styles.visible,
  failed: styles.hidden,
} satisfies Record<CopyStatus, stylex.StyleXStyles>;

type CopyValueProps = Omit<ComponentProps<typeof SdkButton>, 'value' | 'children'> & {
  readonly value: CopySource;
  readonly label: string;
  readonly copiedLabel?: string | undefined;
  readonly children?: ReactNode;
  readonly display?: 'value' | 'icon';
};

export function CopyValue(props: CopyValueProps): ReactNode {
  return <CopyButton {...props} />;
}

type CopyButtonProps = Omit<CopyValueProps, 'display'> & { readonly display?: CopyValueProps['display'] | 'action' };

export function CopyButton({
  value,
  label,
  copiedLabel = 'Copied',
  display = 'value',
  children,
  className,
  style,
  disabled = false,
  onClick,
  render,
  ...props
}: CopyButtonProps): ReactNode {
  const [feedback, setFeedback] = useState<CopyFeedback>({ value, status: 'idle' });
  const operation = useRef(0);
  const id = useId();
  const actionLabel = display === 'action' ? label : `Copy ${label}`;
  const status = feedback.value === value ? feedback.status : 'idle';

  useEffect(
    () => () => {
      operation.current += 1;
    },
    [value],
  );

  useEffect(() => {
    if (!feedbackStates.has(feedback.status)) {
      return;
    }

    const timer = globalThis.setTimeout(() => {
      setFeedback((current) => (current === feedback ? { value, status: 'idle' } : current));
    }, FEEDBACK_MS);

    return () => globalThis.clearTimeout(timer);
  }, [feedback, value]);

  async function copy(): Promise<void> {
    operation.current += 1;
    const request = operation.current;

    setFeedback({ value, status: 'pending' });

    try {
      await navigator.clipboard.writeText(typeof value === 'string' ? value : value());

      if (operation.current === request) {
        setFeedback({ value, status: 'copied' });
      }
    } catch {
      if (operation.current === request) {
        setFeedback({ value, status: 'failed' });
      }
    }
  }

  const Icon = copyIcons[status];
  const visibleValue = children ?? (typeof value === 'string' ? value : label);
  const selectable = display === 'value' && visibleValue === value;

  const messages = {
    idle: '',
    pending: '',
    copied: display === 'action' ? copiedLabel : `${label} copied`,
    failed: selectable ? `Could not copy ${label}. Select and copy the value.` : 'Could not copy. Try again.',
  } satisfies Record<CopyStatus, string>;

  return (
    <SdkButton
      {...props}
      {...(render !== undefined && { render })}
      onClick={(event, details) => {
        onClick?.(event, details);

        if (!event.defaultPrevented) {
          void copy();
        }
      }}
      {...mergeStyles<ButtonState>({ className, style, styles: stylex.props(render === undefined && styles.button) })}
      type="button"
      aria-label={display === 'value' ? undefined : actionLabel}
      aria-labelledby={props['aria-labelledby'] ?? (display === 'value' ? `${id}-action ${id}-display` : undefined)}
      aria-busy={status === 'pending' || props['aria-busy']}
      disabled={disabled || status === 'pending'}
      focusableWhenDisabled={status === 'pending' || props.focusableWhenDisabled === true}
    >
      {display !== 'icon' && (
        <span id={`${id}-display`} {...stylex.props(styles.labels)}>
          <span aria-hidden={status === 'copied'} {...stylex.props(styles.value, valueVisibility[status])}>
            {display === 'action' ? label : visibleValue}
          </span>
          <span aria-hidden={status !== 'copied'} {...stylex.props(styles.value, copiedVisibility[status])}>
            {copiedLabel}
          </span>
        </span>
      )}
      {display === 'value' && (
        <span id={`${id}-action`} data-mechane-sr-only="" {...stylex.props(accessibility.hidden)}>
          {actionLabel}
        </span>
      )}
      <Icon size={display === 'icon' ? 16 : 12} aria-hidden {...stylex.props(styles.icon)} />
      <span role="status" data-mechane-sr-only="" {...stylex.props(accessibility.hidden)}>
        {messages[status]}
      </span>
    </SdkButton>
  );
}
