import type { ReactNode } from 'react';
import type { ItemAction } from '../../../foundations/src/action.ts';
import { ChartReadHost } from '../figure/chart-read-host.tsx';
import type { ChartReadProps } from '../figure/chart-read-host.tsx';
import type { ValueFormat } from '../figure/figure-format.ts';
import type { FigureProps, FigureSelectionProps } from '../figure/figure-props.ts';
import type { HeatmapScale } from './heatmap-scale.ts';
import { MatrixFigure } from './matrix-figure.tsx';
import type {
  MatrixAxisItem,
  MatrixCell,
  MatrixCellContext,
  MatrixCellRangeProps,
  MatrixCellValuesProps,
} from './matrix-types.ts';

export type { MatrixAxisItem, MatrixCell, MatrixCellContext } from './matrix-types.ts';

export type MatrixData = {
  readonly rows: ReadonlyArray<MatrixAxisItem>;
  readonly columns: ReadonlyArray<MatrixAxisItem>;
  readonly cells: ReadonlyArray<MatrixCell>;
};

/**
 * Activation mode for `Matrix`: either typed `cellAction` links/actions OR controlled selection — mutually exclusive
 * so ordinary cell activation never conflicts.
 */
export type MatrixActivationProps =
  | { readonly cellAction: ItemAction<MatrixCellContext>; readonly selected?: never; readonly onSelectedChange?: never }
  | (FigureSelectionProps & { readonly cellAction?: never });

type MatrixBaseProps = FigureProps &
  MatrixActivationProps &
  MatrixCellRangeProps &
  MatrixCellValuesProps &
  HeatmapScale & {
    /** What the color measures, with its unit and any normalization the application applied. */
    readonly valueLabel: string;
    readonly valueFormat: ValueFormat;
    /**
     * The values variant draws square cells with short values for exact comparison. The strip variant draws compact
     * intensity rows that fill the width, such as months across categories. Absent means values.
     */
    readonly variant?: 'values' | 'strip' | undefined;
    readonly rowAction?: ItemAction<MatrixAxisItem> | undefined;
    readonly columnAction?: ItemAction<MatrixAxisItem> | undefined;
  };

export type MatrixProps = MatrixBaseProps &
  (
    | (MatrixData & { readonly read?: never })
    | (ChartReadProps<MatrixData> & { readonly rows?: never; readonly columns?: never; readonly cells?: never })
  );

/**
 * Supplied values at explicit row and column identities, colored on a declared domain. Defaults to `cellValues="auto"`
 * (showing numbers only when dense cells fit legibly), applies `axisLabel ?? label` in both modes, and supports
 * first-class `cellAction` / `rowAction` / `columnAction` links.
 */
export function Matrix(props: MatrixProps): ReactNode {
  if (props.read !== undefined) {
    const {
      read,
      resourceKey,
      errorTitle,
      retryLabel,
      variant = 'values',
      emptyLabel = 'No matrix values were supplied.',
      ...rest
    } = props;

    return (
      <ChartReadHost
        title={rest.title}
        locale={rest.locale}
        description={rest.description}
        height="regular"
        read={read}
        resourceKey={resourceKey}
        errorTitle={errorTitle}
        retryLabel={retryLabel}
        render={(data) => (
          <MatrixFigure
            {...rest}
            rows={data.rows}
            columns={data.columns}
            cells={data.cells}
            variant={variant}
            emptyLabel={emptyLabel}
          />
        )}
      />
    );
  }

  const { variant = 'values', emptyLabel = 'No matrix values were supplied.', ...rest } = props;

  return <MatrixFigure {...rest} variant={variant} emptyLabel={emptyLabel} />;
}
