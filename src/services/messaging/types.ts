/**
 * The messaging seam. Cloud API and a BSP both satisfy this, so the decision
 * between them never reaches the order logic.
 */
export interface TemplateParam { type: 'text'; text: string }

export interface MessagingProvider {
  readonly name: string;
  sendText(to: string, body: string): Promise<void>;
  sendTemplate(to: string, template: string, params: TemplateParam[], lang?: string): Promise<void>;
}

/** Normalised inbound message, whatever the provider's payload looked like. */
export interface InboundMessage {
  waId: string;
  messageId: string;
  text?: string;
  type: string;
  raw: unknown;
}
