import type { NonRefreshLabel } from '../../foundations/src/labels.ts';

export type PageActionMenuItem<Label extends string = string> = {
  readonly id: string;
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onSelect: () => void;
  readonly isDisabled?: boolean | undefined;
};
