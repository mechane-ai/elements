import type { SyncVoid } from '../../foundations/src/action.ts';
import type { NonRefreshLabel } from '../../foundations/src/labels.ts';

export type PageActionMenuItem<Label extends string = string> = {
  readonly id: string;
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onSelect: () => SyncVoid;
  readonly isDisabled?: boolean | undefined;
};
