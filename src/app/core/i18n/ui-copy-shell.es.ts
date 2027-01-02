import type { UiCopy } from './ui-copy';

export interface UiShellCopy {
  app: UiCopy['app'];
  sections: UiCopy['sections'];
  nav: UiCopy['nav'];
  hero: UiCopy['hero'];
  footer: UiCopy['footer'];
  sectionIndicator: UiCopy['sectionIndicator'];
  sectionState: UiCopy['sectionState'];
  deferredFallback: UiCopy['deferredFallback'];
  webMcpInspector: UiCopy['webMcpInspector'];
  playbill: Pick<
    UiCopy['playbill'],
    | 'kicker'
    | 'closeAriaLabel'
    | 'downloadCvEn'
    | 'downloadCvEs'
    | 'loadingDialog'
    | 'dialogErrorTitle'
    | 'dialogErrorDescription'
  >;
  keyboardShortcuts: Pick<
    UiCopy['keyboardShortcuts'],
    | 'showAriaLabel'
    | 'hideAriaLabel'
    | 'title'
    | 'closeLabel'
    | 'loadingDialog'
    | 'dialogErrorTitle'
  >;
  reelIndex: Pick<
    UiCopy['reelIndex'],
    | 'openTriggerSr'
    | 'title'
    | 'loadingDialog'
    | 'dialogErrorTitle'
    | 'dialogErrorDescription'
    | 'closeDialogButton'
  >;
  contact: Pick<
    UiCopy['contact'],
    | 'profileSr'
    | 'copyRecruiterBrief'
    | 'recruiterBriefCopied'
    | 'recruiterBriefCopiedStatus'
    | 'recruiterBriefCopyErrorStatus'
  >;
}

export const ES_UI_SHELL_COPY: UiShellCopy = {
  app: {
    skipToMain: 'Saltar al contenido principal',
    mainAriaLabel: 'Portafolio de Gaspar Rodríguez Valero',
    presentationScreenAriaLabel: 'Pantalla de presentación del portafolio',
    reelLabel: 'CARRETE',
    actLabel: 'ACTO',
    finaleLabel: 'FINAL',
    chaptersAriaLabel: 'Capítulos del carrete',
    goToReelPrefix: 'Ir al carrete ',
    keysHintPrefix: 'TECLAS 1-',
    shortcutsOff: 'ATAJOS DESACTIVADOS',
    sectionUnavailableSuffix: ': sección no disponible',
    sectionLoadError:
      'No se pudo cargar esta sección. Comprueba tu conexión y recarga la página para intentarlo de nuevo.',
    sectionPrintPlaceholderNote:
      'Cargando para impresión — espera un momento y vuelve a imprimir para obtener el portafolio completo.',
    reloadPage: 'Recargar página',
    endSlideAriaLabel: 'Fin de la presentación',
    endBadge: 'MCMXXVI • FIN DE CARRETE',
    endTitle: 'FIN',
    endCredits: 'Diseñado al estilo de la Edad de Oro del Cine',
    rewindReel: 'Rebobinar carrete',
    rewindReelSr: ' al inicio de la presentación',
  },
  sections: {
    hero: 'Inicio',
    about: 'Sobre mí',
    experience: 'Experiencia',
    projects: 'Proyectos',
    skills: 'Habilidades',
    education: 'Formación',
    certifications: 'Certificaciones',
    contact: 'Contacto',
    theEnd: 'Fin',
  },
  nav: {
    mainNavAriaLabel: 'Navegación principal',
    toggleMenuAriaLabel: 'Alternar menú de navegación',
    closeMenuAriaLabel: 'Cerrar menú de navegación',
    toggleChapterNavSr: ' — Alternar navegación por capítulos',
    languageSwitcherAriaLabel: 'Selector de idioma',
    switchToEnglishAriaLabel: 'Cambiar idioma a inglés',
    switchToSpanishAriaLabel: 'Cambiar idioma a español',
    downloadCv: 'Ver y descargar CV',
    pauseEffects: 'Pausar efectos ambientales',
    resumeEffects: 'Reanudar efectos ambientales',
    noirLabel: 'Noir',
    sepiaLabel: 'Sepia',
    noirThemeSr: ' (tema)',
    switchToSepia: 'Cambiar al tema Sepia',
    switchToNoir: 'Cambiar al tema Film Noir',
    switchToNoirPrefix: 'Cambiar al tema ',
    switchToNoirSuffix: '',
    filmNoirTerm: 'Film Noir',
    cinemaModeLabel: 'Modo Cine',
    cinemaShortLabel: 'Cine',
    classicShortLabel: 'Clásico',
    switchToClassic: 'Cambiar a vista clásica',
    switchToCinema: 'Cambiar a modo cine',
    reelIndexLabel: 'Índice',
  },
  hero: {
    sectionAriaLabel: 'Presentación principal',
    presents: 'PRESENTA',
    roleLensHeading: 'PROGRAMA DE EVALUACIÓN',
    roleLensGroupAriaLabel: 'Seleccionar lente de evaluación por rol',
    roleLensCopyLink: 'Copiar enlace',
    roleLensCopied: 'Copiado',
    roleLensCopyFailed: 'Error al copiar',
    roleLensCopyAriaPrefix: 'Copiar enlace compartible para ',
    roleLensStatusPrefix: 'Enfoque de evaluación cambiado a ',
    roleLensCopiedStatus: 'Enlace compartible del enfoque copiado al portapapeles',
    roleLensCopyErrorStatus: 'No se pudo copiar el enlace compartible del enfoque',
    roleLensDescriptions: {
      'frontend-architecture':
        'Diseñando plataformas Angular escalables, monorepos Nx y sistemas de componentes resilientes a escala empresarial.',
      'staff-engineering':
        'Liderando estándares frontend entre equipos, gobierno arquitectónico, mentoría y entrega técnica de alto impacto.',
      'ai-mcp-systems':
        'Enfocado en flujos de ingeniería asistidos por IA, integraciones MCP y arquitectura Angular escalable.',
    },
    proofStripAriaLabel: 'Hitos profesionales',
    proofExperienceActionSr: 'Ver trayectoria profesional en Experiencia',
    proofArchitectActionSr: 'Ver rol de Arquitecto Front End en Experiencia',
    proofProjectsActionSr: 'Ver proyectos destacados en Proyectos',
    downloadCv: 'Ver y descargar CV',
    exploreProjects: 'Explorar Proyectos',
    scroll: 'DESPLAZAR',
    scrollToAboutSr: ' a la sección Sobre mí',
  },
  footer: {
    estLabel: 'Desde',
    credits: 'Diseñado al estilo de la Edad de Oro del Cine',
    theEnd: 'FIN',
    rewindReel: 'Rebobinar',
    rewindReelSr: ' — Volver arriba',
    openPlaybill: 'Dossier Playbill',
    productionCredits: {
      toggleLabel: 'Créditos de Producción',
      runtimeLabel: 'Entorno',
      runtimeValue: 'Angular 22 Zoneless · Auto CSP',
      themingLabel: 'Temas',
      themingValue: 'Sepia y Film Noir · 19 tokens light-dark()',
      qualityLabel: 'Calidad',
      qualityValue: 'WCAG AA · Playwright y axe-core',
      agentLabel: 'Agentes',
      agentValue: 'llms.txt · 6 herramientas WebMCP',
      sourceLinkLabel: 'Ver código fuente (Gaspar1992/portfolio)',
      llmsLinkLabel: 'Manifiesto de Agentes (llms.txt)',
      inspectWebMcpLabel: 'Inspeccionar 6 herramientas WebMCP',
      externalLinkSr: ' (abre en una nueva pestaña)',
    },
  },
  sectionIndicator: {
    ariaLabel: 'Sección actual',
  },
  sectionState: {
    loadingLabel: 'Cargando sección',
    loadingAnnouncementPrefix: 'Cargando ',
    loadingSubtitle: 'Recuperando los detalles del portafolio…',
    errorTitlePrefix: 'No se pudo cargar ',
    errorDescription:
      'Los datos del portafolio no se pudieron cargar en este momento. Comprueba tu conexión y reintenta para restaurar esta sección.',
    retryButton: 'Reintentar carga',
    retryingButton: 'Reintentando…',
    reloadPage: 'Recargar página',
    localeSwitchBannerTitle: 'No se pudieron cargar los detalles en español',
    localeSwitchBannerDescription:
      'Se muestra temporalmente la versión cargada anteriormente. Reintenta para cargar esta sección en español.',
    localeSwitchRetryButton: 'Reintentar',
  },
  deferredFallback: {
    errorDescription: 'No se pudo cargar esta vista ahora. Reintenta o recarga la página.',
    retryButton: 'Reintentar',
    reloadPage: 'Recargar página',
    closeButton: 'Cerrar',
  },
  webMcpInspector: {
    kicker: 'Inspector WebMCP en Vivo',
    closeAriaLabel: 'Cerrar Inspector WebMCP en Vivo',
    loadingDialog: 'Preparando el Inspector WebMCP en Vivo…',
    dialogErrorTitle: 'No se pudo abrir el Inspector WebMCP en Vivo',
    dialogErrorDescription:
      'El inspector interactivo de herramientas no se pudo cargar ahora. Reintenta o recarga la página.',
  },
  playbill: {
    kicker: 'Playbill para Recruiter',
    closeAriaLabel: 'Cerrar dossier Playbill para recruiter',
    downloadCvEn: 'Descargar CV (PDF EN)',
    downloadCvEs: 'Descargar CV (PDF ES)',
    loadingDialog: 'Preparando el Playbill para Recruiter…',
    dialogErrorTitle: 'No se pudo abrir el Playbill',
    dialogErrorDescription:
      'No se pudo cargar el dossier interactivo ahora. Reintenta, recarga o descarga los PDF del CV abajo.',
  },
  keyboardShortcuts: {
    showAriaLabel: 'Mostrar atajos de teclado',
    hideAriaLabel: 'Ocultar atajos de teclado',
    title: 'Teclado',
    closeLabel: 'Cerrar atajos de teclado',
    loadingDialog: 'Cargando atajos de teclado…',
    dialogErrorTitle: 'No se pudieron abrir los atajos de teclado',
  },
  reelIndex: {
    openTriggerSr: 'Abrir Programa de Proyección e Índice de Carretes',
    title: 'Programa de Proyección · Índice de Carretes',
    loadingDialog: 'Preparando el Programa de Proyección e Índice de Carretes…',
    dialogErrorTitle: 'No se pudo abrir el Índice de Carretes',
    dialogErrorDescription:
      'El diálogo del Programa de Proyección no se pudo cargar en este momento. Recarga la página para restaurar la navegación.',
    closeDialogButton: 'Cerrar',
  },
  contact: {
    profileSr: ' (perfil)',
    copyRecruiterBrief: 'Copiar resumen para selección',
    recruiterBriefCopied: 'Resumen copiado',
    recruiterBriefCopiedStatus: 'Resumen para selección copiado al portapapeles',
    recruiterBriefCopyErrorStatus: 'No se pudo copiar el resumen para selección',
  },
};
