import type { Locale } from '../i18n/ui-copy';
import type { ContactInquiryContext } from '../services/contact-context.service';

export type ContactInquiryTopic = 'advisory' | 'role' | 'ai';

export const CONTACT_INQUIRY_TOPICS: readonly ContactInquiryTopic[] = ['advisory', 'role', 'ai'];

export const DEFAULT_CONTACT_TOPIC: ContactInquiryTopic = 'advisory';

export const MAX_MAILTO_BODY_ENCODED_LENGTH = 1500;

export interface ContactCorrespondenceDraft {
  source: 'project' | 'topic';
  topic: ContactInquiryTopic | null;
  subject: string;
  body: string;
  clipboardText: string;
}

interface TopicTemplate {
  subject: string;
  body: string;
}

const TOPIC_TEMPLATES: Record<Locale, Record<ContactInquiryTopic, TopicTemplate>> = {
  en: {
    advisory: {
      subject: 'Architecture Advisory Inquiry',
      body: 'Hi Gaspar, I would like to discuss frontend architecture advisory and system design for an upcoming initiative. Happy to share context on LinkedIn.',
    },
    role: {
      subject: 'Staff / Principal Role Inquiry',
      body: 'Hi Gaspar, we are exploring a Staff or Principal Frontend Engineering role and would love to share the scope and architectural challenges with you.',
    },
    ai: {
      subject: 'AI & MCP Systems Inquiry',
      body: 'Hi Gaspar, I would like to connect regarding AI-assisted developer workflows, MCP server architecture, and agentic UI systems.',
    },
  },
  es: {
    advisory: {
      subject: 'Consulta sobre consultoría de arquitectura',
      body: 'Hola Gaspar, me gustaría conversar sobre consultoría de arquitectura frontend y diseño de sistemas para una próxima iniciativa. Encantado de compartir contexto por LinkedIn.',
    },
    role: {
      subject: 'Oportunidad de rol Staff / Principal',
      body: 'Hola Gaspar, estamos valorando un rol Staff o Principal de Ingeniería Frontend y nos encantaría compartir contigo el alcance y los retos de arquitectura.',
    },
    ai: {
      subject: 'Consulta sobre sistemas de IA y MCP',
      body: 'Hola Gaspar, me gustaría conectar para hablar sobre flujos de desarrollo asistidos por IA, arquitectura de servidores MCP y sistemas de interfaz agéntica.',
    },
  },
};

export function formatDraftForClipboard(
  subject: string,
  body: string,
  locale: Locale = 'en'
): string {
  const subjectPrefix = locale === 'es' ? 'Asunto:' : 'Subject:';
  const normalizedSubject = subject.trim();
  const normalizedBody = body.trim();

  if (normalizedSubject && normalizedBody) {
    return `${subjectPrefix} ${normalizedSubject}\n\n${normalizedBody}`;
  }
  return normalizedSubject ? `${subjectPrefix} ${normalizedSubject}` : normalizedBody;
}

export function composeCorrespondenceDraft(options: {
  locale?: Locale;
  topic?: ContactInquiryTopic;
  inquiryContext?: ContactInquiryContext | null;
}): ContactCorrespondenceDraft {
  const locale: Locale = options.locale === 'es' ? 'es' : 'en';
  const ctx = options.inquiryContext ?? null;

  if (ctx) {
    const projectName = ctx.projectName.trim();
    const refPart = ctx.adrCode?.trim()
      ? `${ctx.adrCode.trim()}${ctx.adrTitle?.trim() ? ` (${ctx.adrTitle.trim()})` : ''}`
      : ctx.layerCode?.trim()
        ? `${locale === 'es' ? 'Capa' : 'Layer'} ${ctx.layerCode.trim()}`
        : '';

    const subject =
      locale === 'es'
        ? `Consulta de arquitectura: ${projectName}${refPart ? ` · ${refPart}` : ''}`
        : `Architecture Inquiry: ${projectName}${refPart ? ` · ${refPart}` : ''}`;

    const intro =
      locale === 'es'
        ? `Hola Gaspar, me gustaría hablar sobre ${projectName}${refPart ? ` (${refPart})` : ''}.`
        : `Hi Gaspar, I would like to discuss ${projectName}${refPart ? ` (${refPart})` : ''}.`;

    const brief = ctx.briefText.trim();
    const body = brief ? `${intro}\n\n${brief}` : intro;

    return {
      source: 'project',
      topic: null,
      subject,
      body,
      clipboardText: formatDraftForClipboard(subject, body, locale),
    };
  }

  const topic = options.topic ?? DEFAULT_CONTACT_TOPIC;
  const templates = TOPIC_TEMPLATES[locale] ?? TOPIC_TEMPLATES.en;
  const template = templates[topic] ?? templates[DEFAULT_CONTACT_TOPIC];

  return {
    source: 'topic',
    topic,
    subject: template.subject,
    body: template.body,
    clipboardText: formatDraftForClipboard(template.subject, template.body, locale),
  };
}

/**
 * Truncates plain text cleanly on code-point boundaries so that its
 * `encodeURIComponent` output stays within `maxEncodedLength` characters.
 */
export function truncateForEncodedLimit(text: string, maxEncodedLength: number): string {
  const trimmed = text.trim();
  if (maxEncodedLength <= 0 || !trimmed) {
    return '';
  }

  if (encodeURIComponent(trimmed).length <= maxEncodedLength) {
    return trimmed;
  }

  const ellipsis = '…';
  const ellipsisEncodedLength = encodeURIComponent(ellipsis).length;
  if (maxEncodedLength <= ellipsisEncodedLength) {
    return '';
  }

  const budget = maxEncodedLength - ellipsisEncodedLength;
  const codePoints = Array.from(trimmed);
  let low = 0;
  let high = codePoints.length;

  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = codePoints.slice(0, mid).join('').trimEnd();
    if (encodeURIComponent(candidate).length <= budget) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  const truncated = codePoints.slice(0, low).join('').trimEnd();
  return truncated ? `${truncated}${ellipsis}` : '';
}

/**
 * Builds a safe `mailto:` URL with `encodeURIComponent`-encoded `subject` and
 * length-clamped `body` parameters.
 */
export function buildMailtoHref(
  email: string | null | undefined,
  subject: string,
  body: string,
  maxEncodedBodyLength: number = MAX_MAILTO_BODY_ENCODED_LENGTH
): string | null {
  const trimmedEmail = email?.trim();
  if (!trimmedEmail) {
    return null;
  }

  const params: string[] = [];
  const trimmedSubject = subject.trim();
  if (trimmedSubject) {
    params.push(`subject=${encodeURIComponent(trimmedSubject)}`);
  }

  const clampedBody = truncateForEncodedLimit(body, maxEncodedBodyLength);
  if (clampedBody) {
    params.push(`body=${encodeURIComponent(clampedBody)}`);
  }

  return params.length > 0
    ? `mailto:${trimmedEmail}?${params.join('&')}`
    : `mailto:${trimmedEmail}`;
}
