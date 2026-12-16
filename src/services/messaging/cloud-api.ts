import { request } from 'undici';
import { config } from '../../config.js';
import type { MessagingProvider, TemplateParam } from './types.js';

export class CloudApiProvider implements MessagingProvider {
  readonly name = 'cloud';

  private get url() {
    return `https://graph.facebook.com/${config.GRAPH_API_VERSION}/${config.WABA_PHONE_NUMBER_ID}/messages`;
  }

  private async post(payload: Record<string, unknown>): Promise<void> {
    const res = await request(this.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.META_SYSTEM_USER_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
    });
    if (res.statusCode >= 400) {
      throw new Error(`WhatsApp send failed (${res.statusCode}): ${JSON.stringify(await res.body.json())}`);
    }
  }

  /** Free-form text only works inside the 24h customer service window. */
  async sendText(to: string, body: string) {
    await this.post({ to, type: 'text', text: { preview_url: false, body } });
  }

  /** Outside 24h - and for every post-payment update - it must be a template. */
  async sendTemplate(to: string, template: string, params: TemplateParam[], lang = 'en') {
    await this.post({
      to,
      type: 'template',
      template: {
        name: template,
        language: { code: lang },
        components: params.length ? [{ type: 'body', parameters: params }] : [],
      },
    });
  }
}
