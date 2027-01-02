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
  retryAction: string;
  dismissAction: string;
  featuredAllOption: string;
  featuredOnlyOption: string;
  featuredArchiveOption: string;
  emptyOutputHint: string;
  runningOutputHint: string;
  interactiveEmptyOutputHint: string;
  topicAnyOption: string;
  statusCatalogLoaded: string;
  statusRanPrefix: string;
  statusRanSuffix: string;
  statusRunErrorPrefix: string;
  statusCopied: string;
  statusCopyError: string;
  toolSummaries: Record<string, string>;
  toolDescriptions: Record<string, string>;
  paramLabels: Record<string, string>;
  enumLabels: Record<string, Record<string, string>>;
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
  retryAction: 'Retry',
  dismissAction: 'Dismiss',
  featuredAllOption: 'All',
  featuredOnlyOption: 'Featured',
  featuredArchiveOption: 'Archive',
  emptyOutputHint: 'Run this tool to inspect its structured JSON response.',
  runningOutputHint: 'Executing tool and formatting structured JSON response…',
  interactiveEmptyOutputHint:
    'Configure the parameters above and select Run Tool to preview the structured draft without leaving this modal.',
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
  toolDescriptions: {
    get_profile_summary:
      'Returns the portfolio owner summary including name, headline, value proposition, location, active locale, CV URLs, and public contact channels.',
    get_experience:
      'Returns professional experience entries from the full portfolio profile, optionally limited to the most recent entries.',
    get_skills:
      'Returns featured skills and the full skill list, optionally filtered by keyword/category or expert status.',
    get_projects:
      'Returns portfolio projects including canonical #projects/<slug> deep links, narratives, architecture layers, architecture decisions (ADRs), and technical artifacts, with optional featured, skill, and slugOrId filters.',
    get_contact_channels:
      'Returns public contact channels, direct email availability, CV URLs, and supported correspondence inquiry topics.',
    prepare_contact_inquiry:
      'Prepares a structured contact inquiry draft in the interactive correspondence desk for a topic (advisory, role, ai) or specific project, and optionally navigates to the #contact section.',
  },
  paramLabels: {
    limit: 'Limit',
    category: 'Category',
    expertOnly: 'Expert only',
    featured: 'Featured only',
    skill: 'Skill',
    slugOrId: 'Slug or ID',
    topic: 'Topic',
    projectSlugOrId: 'Project slug or ID',
    navigateToContact: 'Navigate to #contact',
  },
  enumLabels: {
    topic: {
      advisory: 'Architecture Advisory',
      role: 'Staff / Principal Role',
      ai: 'AI & MCP Systems',
    },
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
  retryAction: 'Reintentar',
  dismissAction: 'Cerrar',
  featuredAllOption: 'Todos',
  featuredOnlyOption: 'Destacados',
  featuredArchiveOption: 'Archivo',
  emptyOutputHint: 'Ejecuta esta herramienta para inspeccionar su respuesta JSON estructurada.',
  runningOutputHint: 'Ejecutando herramienta y formateando respuesta JSON estructurada…',
  interactiveEmptyOutputHint:
    'Configura los parámetros anteriores y pulsa Ejecutar para previsualizar el borrador estructurado sin salir de este modal.',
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
  toolDescriptions: {
    get_profile_summary:
      'Devuelve el resumen del titular del portafolio, incluyendo nombre, titular, propuesta de valor, ubicación, idioma activo, URLs del CV y canales públicos de contacto.',
    get_experience:
      'Devuelve las entradas de experiencia profesional del perfil completo del portafolio, opcionalmente limitadas a las más recientes.',
    get_skills:
      'Devuelve las habilidades destacadas y el listado completo de habilidades, opcionalmente filtrado por palabra clave/categoría o nivel experto.',
    get_projects:
      'Devuelve los proyectos del portafolio, incluyendo enlaces directos canónicos #projects/<slug>, narrativas, capas de arquitectura, decisiones de arquitectura (ADR) y artefactos técnicos, con filtros opcionales por destacado, habilidad o identificador.',
    get_contact_channels:
      'Devuelve los canales públicos de contacto, disponibilidad de correo directo, URLs del CV y temas de consulta compatibles para correspondencia.',
    prepare_contact_inquiry:
      'Prepara un borrador estructurado de consulta de contacto en el escritorio interactivo de correspondencia para un tema (consultoría, rol o IA) o un proyecto específico, y opcionalmente navega a la sección #contact.',
  },
  paramLabels: {
    limit: 'Límite',
    category: 'Categoría',
    expertOnly: 'Solo nivel experto',
    featured: 'Solo destacados',
    skill: 'Habilidad',
    slugOrId: 'Slug o ID',
    topic: 'Tema',
    projectSlugOrId: 'Slug o ID del proyecto',
    navigateToContact: 'Navegar a #contact',
  },
  enumLabels: {
    topic: {
      advisory: 'Consultoría de Arquitectura',
      role: 'Rol Staff / Principal',
      ai: 'Sistemas de IA y MCP',
    },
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
