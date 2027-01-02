import type { Locale } from '@core';

export interface WebMcpInspectorCopy {
  kicker: string;
  titlePrefix: string;
  titleSuffix: string;
  closeAriaLabel: string;
  envStandardBrowser: string;
  envModelContextActive: string;
  toolListAriaLabel: string;
  executionPanelAriaLabel: string;
  readOnlyBadge: string;
  interactiveBadge: string;
  noParamsNote: string;
  runTool: string;
  runningTool: string;
  outputHeading: string;
  jsonOutputAriaLabel: string;
  copyJson: string;
  jsonCopied: string;
  goToContact: string;
  interactiveSafeNote: string;
  loadingCatalog: string;
  catalogLoadError: string;
  topicAnyOption: string;
  statusCatalogLoaded: string;
  statusRanPrefix: string;
  statusRanSuffix: string;
  statusRunErrorPrefix: string;
  statusCopied: string;
  statusCopyError: string;
  toolSummaries: Record<string, string>;
  paramPlaceholders: Record<string, string>;
}

const EN_INSPECTOR_COPY: WebMcpInspectorCopy = {
  kicker: 'WebMCP Live Inspector',
  titlePrefix: '',
  titleSuffix: ' Live Agent Tools',
  closeAriaLabel: 'Close WebMCP Live Inspector',
  envStandardBrowser: 'Standard Browser · Local Execution',
  envModelContextActive: 'modelContext Active · Browser Registered',
  toolListAriaLabel: 'Available WebMCP tools',
  executionPanelAriaLabel: 'Tool parameters and structured JSON output',
  readOnlyBadge: 'Read-only',
  interactiveBadge: 'Interactive',
  noParamsNote: 'No input parameters required.',
  runTool: 'Run Tool',
  runningTool: 'Running…',
  outputHeading: 'Structured JSON Response',
  jsonOutputAriaLabel: 'Structured JSON tool response',
  copyJson: 'Copy JSON',
  jsonCopied: 'Copied!',
  goToContact: 'Go to #contact',
  interactiveSafeNote:
    'Interactive tool: navigateToContact defaults to false here so you can inspect the generated draft before navigating.',
  loadingCatalog: 'Loading WebMCP tool catalog…',
  catalogLoadError: 'Unable to load the WebMCP tool catalog right now.',
  topicAnyOption: 'Default (advisory)',
  statusCatalogLoaded: 'WebMCP tool catalog loaded.',
  statusRanPrefix: 'Executed ',
  statusRanSuffix: ' and updated JSON output.',
  statusRunErrorPrefix: 'Unable to execute ',
  statusCopied: 'JSON response copied to clipboard.',
  statusCopyError: 'Unable to copy JSON response to clipboard.',
  toolSummaries: {
    get_profile_summary: 'Returns executive bio, role focus, and availability.',
    get_experience: 'Lists chronological engineering roles and impact.',
    get_skills: 'Queries technical stack grouped by expertise.',
    get_projects: 'Filters featured productions by skill or slug.',
    get_contact_channels: 'Retrieves verified email, GitHub, and LinkedIn links.',
    prepare_contact_inquiry: 'Drafts a structured collaboration or hiring brief.',
  },
  paramPlaceholders: {
    limit: 'e.g. 3',
    category: 'e.g. Angular',
    skill: 'e.g. Angular',
    slugOrId: 'e.g. ai-systems-mcps',
    projectSlugOrId: 'e.g. ai-systems-mcps',
  },
};

const ES_INSPECTOR_COPY: WebMcpInspectorCopy = {
  kicker: 'Inspector WebMCP en Vivo',
  titlePrefix: '',
  titleSuffix: ' Herramientas de Agente',
  closeAriaLabel: 'Cerrar Inspector WebMCP en Vivo',
  envStandardBrowser: 'Navegador estándar · Ejecución local',
  envModelContextActive: 'modelContext activo · Registrado en navegador',
  toolListAriaLabel: 'Herramientas WebMCP disponibles',
  executionPanelAriaLabel: 'Parámetros de la herramienta y respuesta JSON estructurada',
  readOnlyBadge: 'Solo lectura',
  interactiveBadge: 'Interactiva',
  noParamsNote: 'No requiere parámetros de entrada.',
  runTool: 'Ejecutar',
  runningTool: 'Ejecutando…',
  outputHeading: 'Respuesta JSON Estructurada',
  jsonOutputAriaLabel: 'Respuesta JSON estructurada de la herramienta',
  copyJson: 'Copiar JSON',
  jsonCopied: '¡Copiado!',
  goToContact: 'Ir a #contact',
  interactiveSafeNote:
    'Herramienta interactiva: navigateToContact se fija en false por defecto para inspeccionar el borrador sin cerrar el modal.',
  loadingCatalog: 'Cargando catálogo de herramientas WebMCP…',
  catalogLoadError: 'No se pudo cargar el catálogo de herramientas WebMCP en este momento.',
  topicAnyOption: 'Por defecto (advisory)',
  statusCatalogLoaded: 'Catálogo de herramientas WebMCP cargado.',
  statusRanPrefix: 'Ejecutada ',
  statusRanSuffix: ' y salida JSON actualizada.',
  statusRunErrorPrefix: 'No se pudo ejecutar ',
  statusCopied: 'Respuesta JSON copiada al portapapeles.',
  statusCopyError: 'No se pudo copiar la respuesta JSON al portapapeles.',
  toolSummaries: {
    get_profile_summary: 'Devuelve biografía ejecutiva, enfoque de rol y disponibilidad.',
    get_experience: 'Lista roles de ingeniería cronológicos e impacto.',
    get_skills: 'Consulta el stack técnico filtrado por dominio o nivel experto.',
    get_projects: 'Filtra producciones destacadas por habilidad o slug.',
    get_contact_channels: 'Obtiene enlaces verificados de correo, GitHub y LinkedIn.',
    prepare_contact_inquiry: 'Prepara un borrador estructurado de colaboración o contratación.',
  },
  paramPlaceholders: {
    limit: 'ej. 3',
    category: 'ej. Angular',
    skill: 'ej. Angular',
    slugOrId: 'ej. ai-systems-mcps',
    projectSlugOrId: 'ej. ai-systems-mcps',
  },
};

export function getWebMcpInspectorCopy(locale: Locale): WebMcpInspectorCopy {
  return locale === 'es' ? ES_INSPECTOR_COPY : EN_INSPECTOR_COPY;
}
