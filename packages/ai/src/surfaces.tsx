import type { ReactNode } from 'react';
import { EmptyState } from '../../feedback/src/feedback.tsx';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { Conversation, ConversationPlaceholder } from './conversation.tsx';
import { Message } from './message.tsx';
import type { MessageKind, MessageSpeakerTone } from './message.tsx';

export type ConversationSurfaceMessage = {
  readonly id: string;
  readonly kind: MessageKind;
  readonly author: string;
  readonly speaker?: string | undefined;
  readonly speakerTone?: MessageSpeakerTone | undefined;
  readonly timestamp?: string | undefined;
  readonly text: string;
};

export type ConversationSurfaceSpec<Data = unknown> = {
  readonly label?: string | undefined;
  readonly data: Value<Data, ReadonlyArray<ConversationSurfaceMessage>>;
  readonly emptyTitle?: string | undefined;
  readonly emptyMessage?: string | undefined;
};

/**
 * Creates a `Surface<'conversation', Data>` suitable for `WorkbenchPage` inspector rails and conversation panes,
 * automatically deriving a `ConversationPlaceholder` while pending.
 */
export function conversationSurface<Data = unknown>(
  spec: ConversationSurfaceSpec<Data>,
): Surface<'conversation', Data> {
  const label = spec.label ?? 'Conversation';

  return createSurface({
    kind: 'conversation',
    bleed: 'full',
    title: label,
    render: (data): ReactNode => {
      const messages = resolveValue(spec.data, data);

      if (messages.length === 0) {
        return <EmptyState title={spec.emptyTitle ?? 'No messages yet'}>{spec.emptyMessage}</EmptyState>;
      }

      return (
        <Conversation.Root>
          <Conversation.Viewport label={label}>
            <Conversation.Content>
              {messages.map((message) => (
                <Conversation.Item key={message.id} messageId={message.id}>
                  <Message
                    kind={message.kind}
                    author={message.author}
                    {...(message.speaker !== undefined && { speaker: message.speaker })}
                    {...(message.speakerTone !== undefined && { speakerTone: message.speakerTone })}
                    {...(message.timestamp !== undefined && { timestamp: message.timestamp })}
                  >
                    {message.text}
                  </Message>
                </Conversation.Item>
              ))}
            </Conversation.Content>
          </Conversation.Viewport>
        </Conversation.Root>
      );
    },
    renderPlaceholder: () => <ConversationPlaceholder />,
  });
}
