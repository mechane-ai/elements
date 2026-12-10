import { CopyValue, Identifier, Status, TextLink } from '../../core/src/index.ts';
import { createDetailItems } from './detail-items-model.ts';
import type {
  DetailCopyIdOptions,
  DetailCurrencyOptions,
  DetailFallbackOptions,
  DetailItemsBuilder,
  DetailLinkOptions,
  DetailPercentOptions,
  DetailStatusTone,
  DetailTimestampOptions,
} from './detail-items-model.ts';
import { Timestamp } from './timestamp.tsx';

export type {
  DetailCopyIdOptions,
  DetailCurrencyOptions,
  DetailFallbackOptions,
  DetailItemsBuilder,
  DetailLinkOptions,
  DetailPercentOptions,
  DetailStatusTone,
  DetailTimestampOptions,
};

/**
 * Typed `DetailItem` builders for `<Details items={[...]} />`. Reuses the exact `column-formatters` functions and
 * scale guards used by `tableColumns.*`.
 */
export const detailItems: DetailItemsBuilder = createDetailItems({
  CopyValue,
  Identifier,
  Status,
  Timestamp,
  TextLink,
});
