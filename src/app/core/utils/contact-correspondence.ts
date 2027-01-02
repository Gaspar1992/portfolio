import type { Locale } from '../i18n/ui-copy';
import type { ContactInquiryContext } from '../services/contact-context.service';

export type ContactInquiryTopic = 'advisory' | 'role' | 'ai';

export const CONTACT_INQUIRY_TOPICS: readonly ContactInquiryTopic[] = ['advisory', 'role', 'ai'];

export const DEFAULT_CONTACT_TOPIC: ContactInquiryTopic = 'advisory';

export const MAX_MAILTO_BODY_ENCODED_LENGTH = 1500;
export const MAX_CONTACT_CONTEXT_FIELD_LENGTH = 120;
export const MAX_CONTACT_CUSTOM_NOTE_LENGTH = 360;

export interface ContactDraftContext {
  senderCompany?: string | null;
  roleOrFocus?: string | null;
  customNote?: string | null;
}

export interface ContactCorrespondenceDraft {
  source: 'project' | 'topic';
  topic: ContactInquiryTopic | null;
  subject: string;
  body: string;
  clipboardText: string;
}

export function sanitizeDraftContextText(
  value: string | null | undefined,
  maxLength: number = MAX_CONTACT_CONTEXT_FIELD_LENGTH,
  allowNewlines = false
): string {
  if (typeof value !== 'string' || maxLength <= 0) {
    return '';
  }

  let cleaned = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    const code = value.charCodeAt(i);
    if (allowNewlines && (ch === '\n' || ch === '\r')) {
      cleaned += ch === '\r' ? '\n' : ch;
      continue;
    }
    if (code <= 0x1f || code === 0x7f) {
      cleaned += ' ';
      continue;
    }
    cleaned += ch;
  }

  const normalized = allowNewlines
    ? cleaned.replace(/\n{3,}/g, '\n\n').trim()
    : cleaned.replace(/\s+/g, ' ').trim();
  return normalized.slice(0, maxLength).trim();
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

function formatContextClause(locale: Locale, senderCompany: string, roleOrFocus: string): string {
  if (senderCompany && roleOrFocus) {
    return locale === 'es'
      ? `Contexto: ${roleOrFocus} en ${senderCompany}.`
      : `Context: ${roleOrFocus} at ${senderCompany}.`;
  }
  if (senderCompany) {
    return locale === 'es' ? `Empresa: ${senderCompany}.` : `Company: ${senderCompany}.`;
  }
  if (roleOrFocus) {
    return locale === 'es' ? `Rol / Enfoque: ${roleOrFocus}.` : `Role / Focus: ${roleOrFocus}.`;
  }
  return '';
}

export function composeCorrespondenceDraft(options: {
  locale?: Locale;
  topic?: ContactInquiryTopic;
  inquiryContext?: ContactInquiryContext | null;
  draftContext?: ContactDraftContext | null;
  subjectOverride?: string | null;
  bodyOverride?: string | null;
}): ContactCorrespondenceDraft {
  const locale: Locale = options.locale === 'es' ? 'es' : 'en';
  const ctx = options.inquiryContext ?? null;
  const senderCompany = sanitizeDraftContextText(
    options.draftContext?.senderCompany,
    MAX_CONTACT_CONTEXT_FIELD_LENGTH
  );
  const roleOrFocus = sanitizeDraftContextText(
    options.draftContext?.roleOrFocus,
    MAX_CONTACT_CONTEXT_FIELD_LENGTH
  );
  const customNote = sanitizeDraftContextText(
    options.draftContext?.customNote,
    MAX_CONTACT_CUSTOM_NOTE_LENGTH,
    true
  );
  const subjectContextSuffix = senderCompany
    ? ` — ${senderCompany}`
    : roleOrFocus
      ? ` — ${roleOrFocus}`
      : '';
  const contextClause = formatContextClause(locale, senderCompany, roleOrFocus);

  let source: 'project' | 'topic';
  let resolvedTopic: ContactInquiryTopic | null;
  let generatedSubject: string;
  let generatedBody: string;

  if (ctx) {
    source = 'project';
    resolvedTopic = null;
    const projectName = ctx.projectName.trim();
    const refPart = ctx.adrCode?.trim()
      ? `${ctx.adrCode.trim()}${ctx.adrTitle?.trim() ? ` (${ctx.adrTitle.trim()})` : ''}`
      : ctx.layerCode?.trim()
        ? `${locale === 'es' ? 'Capa' : 'Layer'} ${ctx.layerCode.trim()}`
        : '';

    const baseSubject =
      locale === 'es'
        ? `Consulta de arquitectura: ${projectName}${refPart ? ` · ${refPart}` : ''}`
        : `Architecture Inquiry: ${projectName}${refPart ? ` · ${refPart}` : ''}`;
    generatedSubject = `${baseSubject}${subjectContextSuffix}`;

    const intro =
      locale === 'es'
        ? `Hola Gaspar, me gustaría hablar sobre ${projectName}${refPart ? ` (${refPart})` : ''}.`
        : `Hi Gaspar, I would like to discuss ${projectName}${refPart ? ` (${refPart})` : ''}.`;

    const introWithContext = contextClause ? `${intro} ${contextClause}` : intro;
    const brief = ctx.briefText.trim();
    const bodyParts = [introWithContext];
    if (customNote) {
      bodyParts.push(customNote);
    }
    if (brief) {
      bodyParts.push(brief);
    }
    generatedBody = bodyParts.join('\n\n');
  } else {
    source = 'topic';
    const topic = options.topic ?? DEFAULT_CONTACT_TOPIC;
    resolvedTopic = topic;
    const templates = TOPIC_TEMPLATES[locale] ?? TOPIC_TEMPLATES.en;
    const template = templates[topic] ?? templates[DEFAULT_CONTACT_TOPIC];

    generatedSubject = `${template.subject}${subjectContextSuffix}`;
    const bodyParts = [template.body];
    if (contextClause) {
      bodyParts.push(contextClause);
    }
    if (customNote) {
      bodyParts.push(customNote);
    }
    generatedBody = bodyParts.join('\n\n');
  }

  const subject =
    options.subjectOverride !== null && options.subjectOverride !== undefined
      ? options.subjectOverride
      : generatedSubject;
  const body =
    options.bodyOverride !== null && options.bodyOverride !== undefined
      ? options.bodyOverride
      : generatedBody;

  return {
    source,
    topic: resolvedTopic,
    subject,
    body,
    clipboardText: formatDraftForClipboard(subject, body, locale),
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
