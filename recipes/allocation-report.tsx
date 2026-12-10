import { Text } from '@mechane-ai/elements';
import { chartSurface, formatValue } from '@mechane-ai/elements/charts';
import type { ChartTone, ValueFormat } from '@mechane-ai/elements/charts';
import type { BridgeStep, ChartReferenceLine } from '@mechane-ai/elements/charts/cartesian';
import type { FlowLink, FlowNode } from '@mechane-ai/elements/charts/graph';
import { WorkspacePage } from '@mechane-ai/elements/layout';

type AllocationPart = { readonly id: string; readonly label: string; readonly amount: number };

type Commitment = AllocationPart & { readonly tone: ChartTone; readonly parts?: ReadonlyArray<AllocationPart> };

type AllocationProps = {
  readonly title: string;
  readonly headline: string;
  readonly totalLabel: string;
  readonly total: number;
  readonly commitments: ReadonlyArray<Commitment>;
  readonly remainderLabel: string;
  readonly target?: ChartReferenceLine;
  readonly explanation: 'bridge' | 'flow';
  /** How every amount is written, such as `{ style: 'currency', currency: 'USD' }`. */
  readonly valueFormat: ValueFormat;
  /** The locale every amount is written in. */
  readonly locale: string;
};

const REMAINDER_ID = 'remainder';
const REMAINDER_TONE: ChartTone = 'series2';

/**
 * Explain how one total divides among commitments and what remains using closed `WorkspacePage` tabs pairing a
 * `chartSurface` breakdown bar with a bridge or flow diagram. Give each commitment one tone everywhere; the
 * application computes amounts and writes the report's one-sentence headline.
 */
export function AllocationReport({
  title,
  headline,
  totalLabel,
  total,
  commitments,
  remainderLabel,
  target,
  explanation,
  valueFormat,
  locale,
}: AllocationProps) {
  const remainder = total - commitments.reduce((sum, commitment) => sum + commitment.amount, 0);
  const report = { summary: <Text>{headline}</Text> };
  const formattedTotal = formatValue({ value: total, locale, format: valueFormat });
  const formattedRemainder = formatValue({ value: remainder, locale, format: valueFormat });

  const steps: ReadonlyArray<BridgeStep> = [
    { id: 'total', label: totalLabel, kind: 'start', value: total, tone: 'series1' },
    ...commitments.map((commitment): BridgeStep => ({
      id: commitment.id,
      label: commitment.label,
      kind: 'change',
      value: -commitment.amount,
      tone: commitment.tone,
    })),
    { id: REMAINDER_ID, label: remainderLabel, kind: 'total', tone: REMAINDER_TONE },
  ];

  const nodes: ReadonlyArray<FlowNode> = [
    { id: 'total', label: totalLabel, tone: 'series1' },
    ...commitments.flatMap((commitment) => [
      { id: commitment.id, label: commitment.label, tone: commitment.tone },
      ...(commitment.parts ?? []).map((part) => ({ id: part.id, label: part.label, tone: commitment.tone })),
    ]),
    { id: REMAINDER_ID, label: remainderLabel, tone: REMAINDER_TONE },
  ];

  const links: ReadonlyArray<FlowLink> = [
    ...commitments.flatMap((commitment) => [
      { id: `total-${commitment.id}`, sourceId: 'total', targetId: commitment.id, value: commitment.amount },
      ...(commitment.parts ?? []).map((part) => ({
        id: `${commitment.id}-${part.id}`,
        sourceId: commitment.id,
        targetId: part.id,
        value: part.amount,
      })),
    ]),
    { id: `total-${REMAINDER_ID}`, sourceId: 'total', targetId: REMAINDER_ID, value: remainder },
  ];

  const explanationLabel = explanation === 'bridge' ? 'Bridge' : 'Flow';
  const explanationTitle =
    explanation === 'bridge'
      ? `From ${totalLabel.toLowerCase()} to ${remainderLabel.toLowerCase()}`
      : `Where ${totalLabel.toLowerCase()} goes`;

  return (
    <WorkspacePage
      title={title}
      body={{
        kind: 'tabs',
        label: 'Allocation views',
        defaultSelectedId: 'breakdown',
        tabs: [
          {
            id: 'breakdown',
            label: 'Breakdown',
            body: {
              kind: 'single',
              facts: [
                { label: totalLabel, value: formattedTotal },
                { label: remainderLabel, value: formattedRemainder },
              ],
              surface: chartSurface({
                chart: 'breakdown',
                title: `${totalLabel}: ${formattedTotal}`,
                props: {
                  locale,
                  report,
                  items: [
                    ...commitments.map(({ id, label, amount, tone }) => ({ id, label, value: amount, tone })),
                    { id: REMAINDER_ID, label: remainderLabel, value: remainder, tone: REMAINDER_TONE },
                  ],
                  total,
                  valueFormat,
                },
              }),
            },
          },
          {
            id: 'explanation',
            label: explanationLabel,
            body: {
              kind: 'single',
              surface:
                explanation === 'bridge'
                  ? chartSurface({
                      chart: 'bridge',
                      title: explanationTitle,
                      props: {
                        locale,
                        report,
                        steps,
                        valueFormat,
                        referenceLines: target === undefined ? [] : [target],
                      },
                    })
                  : chartSurface({
                      chart: 'flow',
                      title: explanationTitle,
                      props: { locale, report, nodes, links, valueFormat },
                    }),
            },
          },
        ],
      }}
    />
  );
}
