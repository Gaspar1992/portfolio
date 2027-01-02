import { describe, expect, it } from 'vitest';
import type { ContactInquiryContext } from '../services/contact-context.service';
import {
  buildMailtoHref,
  composeCorrespondenceDraft,
  MAX_MAILTO_BODY_ENCODED_LENGTH,
  truncateForEncodedLimit,
} from './contact-correspondence';

describe('contact-correspondence', () => {
  const sampleInquiryContext: ContactInquiryContext = {
    projectId: 'proj-004',
    projectSlug: 'angular-helpers',
    projectName: 'Angular-helpers',
    projectCategory: 'Open Source',
    layerId: 'ah-layer-2',
    layerCode: 'L2',
    layerTitle: 'Web Worker Sandbox',
    adrId: 'ah-adr-02',
    adrCode: 'ADR-02',
    adrTitle: 'Web Worker ReDoS Sandbox',
    briefText:
      'Angular-helpers — ADR-02 (Web Worker ReDoS Sandbox): Dispatch untrusted regexes to a worker. Tradeoff: Structured-clone payloads.',
  };

  it('composes English drafts for all three topics', () => {
    const advisory = composeCorrespondenceDraft({ locale: 'en', topic: 'advisory' });
    expect(advisory.source).toBe('topic');
    expect(advisory.topic).toBe('advisory');
    expect(advisory.subject).toBe('Architecture Advisory Inquiry');
    expect(advisory.body).toContain('frontend architecture advisory');
    expect(advisory.clipboardText).toContain('Subject: Architecture Advisory Inquiry');

    const role = composeCorrespondenceDraft({ locale: 'en', topic: 'role' });
    expect(role.subject).toBe('Staff / Principal Role Inquiry');
    expect(role.body).toContain('Staff or Principal Frontend Engineering');

    const ai = composeCorrespondenceDraft({ locale: 'en', topic: 'ai' });
    expect(ai.subject).toBe('AI & MCP Systems Inquiry');
    expect(ai.body).toContain('MCP server architecture');
  });

  it('composes Spanish drafts for all three topics', () => {
    const advisory = composeCorrespondenceDraft({ locale: 'es', topic: 'advisory' });
    expect(advisory.subject).toBe('Consulta sobre consultoría de arquitectura');
    expect(advisory.body).toContain('consultoría de arquitectura frontend');
    expect(advisory.clipboardText).toContain('Asunto: Consulta sobre consultoría de arquitectura');

    const role = composeCorrespondenceDraft({ locale: 'es', topic: 'role' });
    expect(role.subject).toBe('Oportunidad de rol Staff / Principal');

    const ai = composeCorrespondenceDraft({ locale: 'es', topic: 'ai' });
    expect(ai.subject).toBe('Consulta sobre sistemas de IA y MCP');
  });

  it('prioritizes active project and ADR context over selected topic in EN and ES', () => {
    const enDraft = composeCorrespondenceDraft({
      locale: 'en',
      topic: 'ai',
      inquiryContext: sampleInquiryContext,
    });
    expect(enDraft.source).toBe('project');
    expect(enDraft.topic).toBeNull();
    expect(enDraft.subject).toBe(
      'Architecture Inquiry: Angular-helpers · ADR-02 (Web Worker ReDoS Sandbox)'
    );
    expect(enDraft.body).toContain('Angular-helpers');
    expect(enDraft.body).toContain('ADR-02');
    expect(enDraft.body).toContain('Structured-clone payloads.');

    const esDraft = composeCorrespondenceDraft({
      locale: 'es',
      topic: 'advisory',
      inquiryContext: sampleInquiryContext,
    });
    expect(esDraft.subject).toContain('Consulta de arquitectura: Angular-helpers · ADR-02');
    expect(esDraft.clipboardText).toContain('Asunto:');
  });

  it('builds encoded mailto hrefs with subject and body and returns null when email is absent', () => {
    expect(buildMailtoHref(null, 'Hello', 'Body')).toBeNull();
    expect(buildMailtoHref('   ', 'Hello', 'Body')).toBeNull();

    const href = buildMailtoHref(
      'john.doe@example.com',
      'AI & MCP Systems Inquiry',
      'Hi Gaspar,\nLet us talk about MCP & Angular.'
    );
    expect(href).toBe(
      `mailto:john.doe@example.com?subject=${encodeURIComponent('AI & MCP Systems Inquiry')}&body=${encodeURIComponent('Hi Gaspar,\nLet us talk about MCP & Angular.')}`
    );
  });

  it('clamps encoded mailto body within MAX_MAILTO_BODY_ENCODED_LENGTH without breaking Unicode', () => {
    const longUnicodeBody = 'Arquitectura & diseño de sistemas — '.repeat(120);
    const href = buildMailtoHref('john.doe@example.com', 'Subject', longUnicodeBody);
    expect(href).toBeTruthy();

    const bodyParam = href?.split('&body=')[1] ?? '';
    expect(bodyParam.length).toBeLessThanOrEqual(MAX_MAILTO_BODY_ENCODED_LENGTH);
    expect(() => decodeURIComponent(bodyParam)).not.toThrow();
    expect(decodeURIComponent(bodyParam).endsWith('…')).toBe(true);
  });

  it('handles small encoded limits gracefully in truncateForEncodedLimit', () => {
    expect(truncateForEncodedLimit('Hello world', 0)).toBe('');
    expect(truncateForEncodedLimit('   ', 100)).toBe('');
    expect(truncateForEncodedLimit('Short', 100)).toBe('Short');
  });

  it('interpolates senderCompany, roleOrFocus, and customNote in EN and ES for topic and project drafts', () => {
    const enTopic = composeCorrespondenceDraft({
      locale: 'en',
      topic: 'advisory',
      draftContext: {
        senderCompany: 'Acme FinTech',
        roleOrFocus: 'Staff Frontend Architect',
        customNote: 'Targeting Q3 launch.',
      },
    });
    expect(enTopic.subject).toBe('Architecture Advisory Inquiry — Acme FinTech');
    expect(enTopic.body).toContain('Context: Staff Frontend Architect at Acme FinTech.');
    expect(enTopic.body).toContain('Targeting Q3 launch.');
    expect(enTopic.clipboardText).toContain(
      'Subject: Architecture Advisory Inquiry — Acme FinTech'
    );

    const esProject = composeCorrespondenceDraft({
      locale: 'es',
      inquiryContext: sampleInquiryContext,
      draftContext: {
        senderCompany: 'Banco Solar',
        roleOrFocus: 'Plataforma Angular',
        customNote: 'Nos gustaría revisar el sandbox de workers.',
      },
    });
    expect(esProject.subject).toContain('— Banco Solar');
    expect(esProject.body).toContain('Contexto: Plataforma Angular en Banco Solar.');
    expect(esProject.body).toContain('Nos gustaría revisar el sandbox de workers.');
    expect(esProject.body).toContain(sampleInquiryContext.briefText);
  });

  it('applies manual subject and body overrides while keeping clipboardText synchronized', () => {
    const overridden = composeCorrespondenceDraft({
      locale: 'en',
      topic: 'role',
      draftContext: { senderCompany: 'IgnoredCo' },
      subjectOverride: 'Custom Telegraph Subject',
      bodyOverride: 'Custom telegraph message body.',
    });

    expect(overridden.subject).toBe('Custom Telegraph Subject');
    expect(overridden.body).toBe('Custom telegraph message body.');
    expect(overridden.clipboardText).toBe(
      'Subject: Custom Telegraph Subject\n\nCustom telegraph message body.'
    );
  });
});
