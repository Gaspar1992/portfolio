import type { Locale } from '@core';

export interface WebMcpParamCopy {
  label: string;
  hint: string;
  placeholder?: string;
  enumLabels?: Record<string, string>;
}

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
  statusRanPrefix: string;
  statusRanSuffix: string;
  statusRunErrorPrefix: string;
  statusCopied: string;
  statusCopyError: string;
  toolSummaries: Record<string, string>;
  toolDescriptions: Record<string, string>;
  params: Record<string, WebMcpParamCopy>;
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
  goToContact: 'Open contact section',
  interactiveSafeNote:
    'Interactive tool: stays open by default so you can review the generated draft before jumping to the contact section.',
  loadingCatalog: 'Loading WebMCP tool catalog…',
  catalogLoadError: 'Unable to load the WebMCP tool catalog right now.',
  statusRanPrefix: 'Executed ',
  statusRanSuffix: ' and updated JSON output.',
  statusRunErrorPrefix: 'Unable to execute ',
  statusCopied: 'JSON response copied to clipboard.',
  statusCopyError: 'Unable to copy JSON response to clipboard.',
  toolSummaries: {
    get_profile_summary: 'Returns executive bio, role focus, and availability.',
    get_experience: 'Lists chronological engineering roles and impact.',
    get_skills: 'Queries technical stack grouped by expertise.',
    get_projects: 'Filters featured productions by skill or identifier.',
    get_contact_channels: 'Retrieves verified email, GitHub, and LinkedIn links.',
    prepare_contact_inquiry: 'Drafts a structured collaboration or hiring brief.',
  },
  toolDescriptions: {
    get_profile_summary:
      'Returns the portfolio summary including name, headline, value proposition, location, active locale, CV links, and public contact channels.',
    get_experience:
      'Returns professional experience entries from the full portfolio profile, optionally limited to the most recent roles.',
    get_skills:
      'Returns featured skills and the full technical skill list, optionally filtered by keyword or expert level.',
    get_projects:
      'Returns portfolio projects with direct links, narratives, architecture layers, design decisions, and technical artifacts. Filter by featured status, skill, or project identifier.',
    get_contact_channels:
      'Returns public contact channels, direct email availability, CV links, and supported inquiry topics.',
    prepare_contact_inquiry:
      'Drafts a structured contact inquiry for a collaboration topic or specific project, and optionally jumps to the contact section.',
  },
  params: {
    limit: {
      label: 'Max entries',
      hint: 'Limit results to the most recent roles.',
      placeholder: 'e.g. 3',
    },
    category: {
      label: 'Skill keyword',
      hint: 'Match skill names containing this text.',
      placeholder: 'e.g. Angular',
    },
    expertOnly: {
      label: 'Expert skills only',
      hint: 'Show only skills marked at expert level.',
    },
    featured: {
      label: 'Featured projects only',
      hint: 'Limit results to highlighted portfolio projects.',
    },
    skill: {
      label: 'Technology or skill',
      hint: 'Filter by stack technology or related skill.',
      placeholder: 'e.g. Angular',
    },
    slugOrId: {
      label: 'Project slug or ID',
      hint: 'Match an exact project slug or identifier.',
      placeholder: 'e.g. ai-systems-mcps',
    },
    topic: {
      label: 'Inquiry topic',
      hint: 'Template used when no project is specified.',
      enumLabels: {
        advisory: 'Architecture Advisory',
        role: 'Engineering Role',
        ai: 'AI Systems & MCPs',
      },
    },
    projectSlugOrId: {
      label: 'Project slug or ID',
      hint: 'Optional project to prefill the inquiry brief.',
      placeholder: 'e.g. ai-systems-mcps',
    },
    navigateToContact: {
      label: 'Open contact section',
      hint: 'Close this dialog and jump to the contact section.',
    },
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
  goToContact: 'Ir a contacto',
  interactiveSafeNote:
    'Herramienta interactiva: mantiene el diálogo abierto por defecto para revisar el borrador antes de ir a la sección de contacto.',
  loadingCatalog: 'Cargando catálogo de herramientas WebMCP…',
  catalogLoadError: 'No se pudo cargar el catálogo de herramientas WebMCP en este momento.',
  statusRanPrefix: 'Ejecutada ',
  statusRanSuffix: ' y salida JSON actualizada.',
  statusRunErrorPrefix: 'No se pudo ejecutar ',
  statusCopied: 'Respuesta JSON copiada al portapapeles.',
  statusCopyError: 'No se pudo copiar la respuesta JSON al portapapeles.',
  toolSummaries: {
    get_profile_summary: 'Devuelve biografía ejecutiva, enfoque de rol y disponibilidad.',
    get_experience: 'Lista roles de ingeniería cronológicos e impacto.',
    get_skills: 'Consulta el stack técnico filtrado por dominio o nivel experto.',
    get_projects: 'Filtra producciones destacadas por habilidad o identificador.',
    get_contact_channels: 'Obtiene enlaces verificados de correo, GitHub y LinkedIn.',
    prepare_contact_inquiry: 'Prepara un borrador estructurado de colaboración o contratación.',
  },
  toolDescriptions: {
    get_profile_summary:
      'Devuelve el resumen del portafolio con nombre, titular, propuesta de valor, ubicación, idioma activo, enlaces al CV y canales públicos de contacto.',
    get_experience:
      'Devuelve la trayectoria profesional del perfil completo, con opción de limitar el resultado a los roles más recientes.',
    get_skills:
      'Devuelve las habilidades destacadas y el listado técnico completo, con opción de filtrar por palabra clave o nivel experto.',
    get_projects:
      'Devuelve los proyectos del portafolio con enlaces directos, narrativa, capas de arquitectura, decisiones técnicas y artefactos. Filtra por destacados, habilidad o identificador.',
    get_contact_channels:
      'Devuelve los canales públicos de contacto, disponibilidad de correo directo, enlaces al CV y temas de consulta disponibles.',
    prepare_contact_inquiry:
      'Prepara un borrador estructurado de consulta por tema de colaboración o proyecto específico, con opción de ir a la sección de contacto.',
  },
  params: {
    limit: {
      label: 'Máx. entradas',
      hint: 'Limita el resultado a los roles más recientes.',
      placeholder: 'ej. 3',
    },
    category: {
      label: 'Palabra clave',
      hint: 'Busca habilidades que incluyan este texto.',
      placeholder: 'ej. Angular',
    },
    expertOnly: {
      label: 'Solo nivel experto',
      hint: 'Muestra solo habilidades de nivel experto.',
    },
    featured: {
      label: 'Solo proyectos destacados',
      hint: 'Limita el resultado a proyectos destacados.',
    },
    skill: {
      label: 'Tecnología o habilidad',
      hint: 'Filtra por tecnología o habilidad relacionada.',
      placeholder: 'ej. Angular',
    },
    slugOrId: {
      label: 'Identificador del proyecto',
      hint: 'Coincidencia exacta por slug o ID de proyecto.',
      placeholder: 'ej. ai-systems-mcps',
    },
    topic: {
      label: 'Tema de consulta',
      hint: 'Plantilla usada si no indicas un proyecto.',
      enumLabels: {
        advisory: 'Asesoría de Arquitectura',
        role: 'Rol de Ingeniería',
        ai: 'Sistemas de IA y MCPs',
      },
    },
    projectSlugOrId: {
      label: 'Identificador del proyecto',
      hint: 'Proyecto opcional para rellenar la consulta.',
      placeholder: 'ej. ai-systems-mcps',
    },
    navigateToContact: {
      label: 'Ir a la sección de contacto',
      hint: 'Cierra el modal y salta a la sección de contacto.',
    },
  },
};

export function getWebMcpInspectorCopy(locale: Locale): WebMcpInspectorCopy {
  return locale === 'es' ? ES_INSPECTOR_COPY : EN_INSPECTOR_COPY;
}
