import { request } from 'undici';
import { config } from '../../config.js';
import type { MessagingProvider, TemplateParam } from './types.js';

/**
 * Generic BSP adapter (AiSensy / Wati / Interakt / 360dialog).
 * Only the two methods below change per vendor - adjust paths and body shape
 * to match whichever is chosen. Nothing outside this file needs to know.
 */
export class BspProvider implements MessagingProvider {
  readonly name = 'bsp';

  private async post(path: string, payload: Record<string, unknown>): Promise<void> {
    const res = await request(`${config.BSP_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.BSP_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (res.statusCode >= 400) {
      throw new Error(`BSP ${path} failed (${res.statusCode}): ${JSON.stringify(await res.body.json())}`);
    }
  }

  async sendText(to: string, body: string) {
    await this.post('/messages/text', { to, message: body });
  }

  async sendTemplate(to: string, template: string, params: TemplateParam[], lang = 'en') {
    await this.post('/messages/template', {
      to,
      templateName: template,
      language: lang,
      parameters: params.map((p) => p.text),
    });
  }
}
