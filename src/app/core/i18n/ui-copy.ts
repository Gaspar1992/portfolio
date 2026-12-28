export type Locale = 'en' | 'es';

export interface UiCopy {
  app: {
    skipToMain: string;
    mainAriaLabel: string;
    presentationScreenAriaLabel: string;
    reelLabel: string;
    chaptersAriaLabel: string;
    goToReelPrefix: string;
    keysHintPrefix: string;
    shortcutsOff: string;
    sectionUnavailableSuffix: string;
    sectionLoadError: string;
    reloadPage: string;
    endSlideAriaLabel: string;
    endBadge: string;
    endTitle: string;
    endCredits: string;
    rewindReel: string;
    rewindReelSr: string;
  };
  sections: {
    hero: string;
    about: string;
    experience: string;
    projects: string;
    skills: string;
    education: string;
    certifications: string;
    contact: string;
    theEnd: string;
  };
  nav: {
    mainNavAriaLabel: string;
    toggleMenuAriaLabel: string;
    closeMenuAriaLabel: string;
    toggleChapterNavSr: string;
    languageSwitcherAriaLabel: string;
    switchToEnglishAriaLabel: string;
    switchToSpanishAriaLabel: string;
    downloadCv: string;
    downloadCvPdfSr: string;
    pauseEffects: string;
    resumeEffects: string;
    noirLabel: string;
    sepiaLabel: string;
    noirThemeSr: string;
    themeNoirAriaLabel: string;
    themeSepiaAriaLabel: string;
    switchToSepia: string;
    switchToNoir: string;
    cinemaModeLabel: string;
    cinemaShortLabel: string;
    classicShortLabel: string;
    viewModeCinemaAriaLabel: string;
    viewModeClassicAriaLabel: string;
    switchToClassic: string;
    switchToCinema: string;
  };
  hero: {
    sectionAriaLabel: string;
    presents: string;
    downloadCv: string;
    exploreProjects: string;
    scroll: string;
  };
  about: {
    title: string;
    portraitAriaLabel: string;
    photoAltPrefix: string;
    initialsAriaLabel: string;
    bioAriaLabel: string;
    topSkillsAriaLabel: string;
  };
  experience: {
    title: string;
    timelineAriaLabel: string;
    atConnector: string;
    takeLabel: string;
    sceneLabel: string;
    achievementsAriaLabel: string;
    directorsCutLabel: string;
    scopeLabel: string;
    impactLabel: string;
    technologiesAriaLabel: string;
    showLess: string;
    moreSuffix: string;
    showLessTechAriaPrefix: string;
    showMoreTechAriaPrefix: string;
    showMoreTechAriaMiddle: string;
  };
  projects: {
    title: string;
    emptyMessage: string;
    tablistAriaLabel: string;
    prodPrefix: string;
    inspectDiagram: string;
    inspectDiagramAriaPrefix: string;
    challengeLabel: string;
    architectureLabel: string;
    impactLabel: string;
    technologiesAriaLabel: string;
    discussArchitecture: string;
    copyBrief: string;
    briefCopied: string;
    briefCopiedStatus: string;
    briefCopyErrorStatus: string;
    layerLabelPrefix: string;
    layerSelectedSuffix: string;
    adrContext: string;
    adrDecision: string;
    adrTradeoff: string;
    adrAlternatives: string;
    adrEvidence: string;
    adrVerifySource: string;
    adrArtifactsHeading: string;
    adrOpenArtifact: string;
    blueprintHint: string;
    blueprintFallbackSubtitle: string;
    blueprintSvgAriaSuffix: string;
    blueprintSvgHint: string;
    blueprintExpandAriaPrefix: string;
    archiveTitle: string;
    productionSingular: string;
    productionPlural: string;
    archiveGridAriaLabel: string;
    archivedTechAriaLabel: string;
    lightboxKicker: string;
    lightboxFallbackTitle: string;
    lightboxCloseLabel: string;
    lightboxCaption: string;
    exploreGithub: string;
    watchYoutube: string;
    viewProject: string;
    academicArchive: string;
    archivePlatform: string;
  };
  skills: {
    title: string;
    leadingRoles: string;
    leadingAriaLabel: string;
    yrsLabel: string;
    roleSingular: string;
    rolePlural: string;
    starring: string;
    starringAriaLabel: string;
    yearShort: string;
    alsoFeaturing: string;
    additionalAriaLabel: string;
  };
  skillEvidence: {
    titlePrefix: string;
    closeAriaLabel: string;
    experienceHeading: string;
    viewInExperience: string;
    projectsHeading: string;
    viewInProjects: string;
    emptyPrefix: string;
    emptySuffix: string;
    featuredProductionFallback: string;
  };
  education: {
    title: string;
    emptyMessage: string;
    listAriaLabel: string;
    awardedToPrefix: string;
    academicRecord: string;
    courseworkLabel: string;
    gradeSrLabel: string;
  };
  certifications: {
    title: string;
    emptyMessage: string;
    listAriaLabel: string;
    viewCredential: string;
    viewCredentialAriaPrefix: string;
    archivePrefix: string;
    additionalCredentialsSingular: string;
    additionalCredentialsPlural: string;
    archivedListAriaLabel: string;
    honorsHeading: string;
  };
  contact: {
    title: string;
    introText: string;
    fallbackAvailability: string;
    languagesLabel: string;
    downloadCv: string;
    emailFallback: string;
    methodsAriaLabel: string;
    emailLabel: string;
    sendEmailAriaPrefix: string;
    copyEmailAria: string;
    copiedTitle: string;
    copyEmailTitle: string;
    emailCopiedStatus: string;
    emailCopyErrorStatus: string;
    profileSr: string;
    inquiryKicker: string;
    clearContext: string;
    copyArchitectureBrief: string;
    architectureBriefCopied: string;
    architectureBriefCopiedStatus: string;
    architectureBriefCopyErrorStatus: string;
    copyRecruiterBrief: string;
    recruiterBriefCopied: string;
    recruiterBriefCopiedStatus: string;
    recruiterBriefCopyErrorStatus: string;
  };
  footer: {
    estLabel: string;
    credits: string;
    theEnd: string;
    downloadCv: string;
    downloadCvSr: string;
    linkedinSr: string;
    rewindReel: string;
    rewindReelSr: string;
  };
  keyboardShortcuts: {
    showAriaLabel: string;
    hideAriaLabel: string;
    kicker: string;
    standardKicker: string;
    title: string;
    closeLabel: string;
    singleKeyLabel: string;
    singleKeyDescPrefix: string;
    onLabel: string;
    offLabel: string;
    navigationGroup: string;
    prevNextReel: string;
    prevNextSection: string;
    jumpToReel: string;
    jumpToSection: string;
    firstLastReel: string;
    firstLastSection: string;
    focusItems: string;
    activate: string;
    projectionGroup: string;
    controlsGroup: string;
    cinemaMode: string;
    sepiaNoir: string;
    pauseEffects: string;
    togglePanel: string;
    closePanel: string;
  };
  sectionIndicator: {
    ariaLabel: string;
  };
  sectionCopyLink: {
    copyLinkAriaPrefix: string;
    copiedTitle: string;
    failedTitle: string;
    copyLinkTitle: string;
    copiedBadge: string;
    failedBadge: string;
    copiedStatusPrefix: string;
    copiedStatusSuffix: string;
    copyErrorStatusPrefix: string;
  };
  modalDialog: {
    closeText: string;
    defaultCloseLabel: string;
  };
  dateRange: {
    present: string;
  };
}

export const UI_COPY: Record<Locale, UiCopy> = {
  en: {
    app: {
      skipToMain: 'Skip to main content',
      mainAriaLabel: 'Portfolio of Gaspar Rodriguez Valero',
      presentationScreenAriaLabel: 'Portfolio presentation screen',
      reelLabel: 'REEL',
      chaptersAriaLabel: 'Film reel chapters',
      goToReelPrefix: 'Go to Reel ',
      keysHintPrefix: 'KEYS 1-',
      shortcutsOff: 'SHORTCUTS OFF',
      sectionUnavailableSuffix: ' section unavailable',
      sectionLoadError:
        'This section could not be loaded. Check your connection and reload the page to try again.',
      reloadPage: 'Reload page',
      endSlideAriaLabel: 'End of film presentation',
      endBadge: 'MCMXXVI • REEL FINALE',
      endTitle: 'THE END',
      endCredits: 'Designed in the style of the Golden Age of Cinema',
      rewindReel: 'Rewind Reel',
      rewindReelSr: ' to beginning of film',
    },
    sections: {
      hero: 'Home',
      about: 'About',
      experience: 'Experience',
      projects: 'Projects',
      skills: 'Skills',
      education: 'Education',
      certifications: 'Certifications',
      contact: 'Contact',
      theEnd: 'The End',
    },
    nav: {
      mainNavAriaLabel: 'Main navigation',
      toggleMenuAriaLabel: 'Toggle navigation menu',
      closeMenuAriaLabel: 'Close navigation menu',
      toggleChapterNavSr: ' — Toggle chapter navigation',
      languageSwitcherAriaLabel: 'Language selector',
      switchToEnglishAriaLabel: 'Switch language to English',
      switchToSpanishAriaLabel: 'Cambiar idioma a español',
      downloadCv: 'Download CV',
      downloadCvPdfSr: ' (PDF)',
      pauseEffects: 'Pause ambient effects',
      resumeEffects: 'Resume ambient effects',
      noirLabel: 'Noir',
      sepiaLabel: 'Sepia',
      noirThemeSr: ' theme',
      themeNoirAriaLabel: 'Theme: Film Noir. Switch to Sepia',
      themeSepiaAriaLabel: 'Theme: Sepia. Switch to Film Noir',
      switchToSepia: 'Switch to Sepia theme',
      switchToNoir: 'Switch to Film Noir theme',
      cinemaModeLabel: 'Cinema Mode',
      cinemaShortLabel: 'Cinema',
      classicShortLabel: 'Classic',
      viewModeCinemaAriaLabel: 'View mode: Cinema. Switch to Classic',
      viewModeClassicAriaLabel: 'View mode: Classic. Switch to Cinema',
      switchToClassic: 'Switch to classic view',
      switchToCinema: 'Switch to cinema view',
    },
    hero: {
      sectionAriaLabel: 'Main presentation',
      presents: 'PRESENTS',
      downloadCv: 'Download CV',
      exploreProjects: 'Explore Projects',
      scroll: 'SCROLL',
    },
    about: {
      title: 'The Artist',
      portraitAriaLabel: 'Profile photo',
      photoAltPrefix: 'Professional photo of ',
      initialsAriaLabel: 'Name initials',
      bioAriaLabel: 'Biography',
      topSkillsAriaLabel: 'Top skills',
    },
    experience: {
      title: 'Motion Picture Credits',
      timelineAriaLabel: 'Work experience',
      atConnector: ' at ',
      takeLabel: 'TAKE',
      sceneLabel: 'SCENE',
      achievementsAriaLabel: 'Key achievements',
      directorsCutLabel: "Director's Cut · Architectural Notes",
      scopeLabel: 'Scope:',
      impactLabel: 'Impact:',
      technologiesAriaLabel: 'Technologies used',
      showLess: 'SHOW LESS',
      moreSuffix: 'MORE',
      showLessTechAriaPrefix: 'Show less technologies for ',
      showMoreTechAriaPrefix: 'Show ',
      showMoreTechAriaMiddle: ' more technologies for ',
    },
    projects: {
      title: 'Featured Productions',
      emptyMessage: 'No projects available at this time.',
      tablistAriaLabel: 'Featured productions',
      prodPrefix: 'PROD.',
      inspectDiagram: 'Inspect Diagram',
      inspectDiagramAriaPrefix: 'Inspect architecture diagram for ',
      challengeLabel: 'Challenge:',
      architectureLabel: 'Architecture:',
      impactLabel: 'Impact:',
      technologiesAriaLabel: 'Project technologies',
      discussArchitecture: 'Discuss This Architecture',
      copyBrief: 'Copy Brief',
      briefCopied: 'Brief Copied',
      briefCopiedStatus: 'Architecture brief copied to clipboard',
      briefCopyErrorStatus: 'Unable to copy architecture brief',
      layerLabelPrefix: 'Layer ',
      layerSelectedSuffix: ' Selected',
      adrContext: 'Context:',
      adrDecision: 'Decision:',
      adrTradeoff: 'Tradeoff:',
      adrAlternatives: 'Alternatives Discarded:',
      adrEvidence: 'Evidence:',
      adrVerifySource: 'Verify source',
      adrArtifactsHeading: 'Verifiable Artifacts',
      adrOpenArtifact: 'Open',
      blueprintHint: 'Click any layer to inspect · Expand Blueprint',
      blueprintFallbackSubtitle: 'Architecture Blueprint',
      blueprintSvgAriaSuffix: ' interactive architecture blueprint',
      blueprintSvgHint: 'SELECT ANY LAYER WITH CLICK OR ARROW KEYS',
      blueprintExpandAriaPrefix: 'Expand architecture blueprint and ADR inspector for ',
      archiveTitle: 'Early Works & University Archive',
      productionSingular: 'Production',
      productionPlural: 'Productions',
      archiveGridAriaLabel: 'Archived university projects',
      archivedTechAriaLabel: 'Archived project technologies',
      lightboxKicker: 'Architecture Diagram',
      lightboxFallbackTitle: 'Project Architecture',
      lightboxCloseLabel: 'Close diagram lightbox',
      lightboxCaption:
        'Select any architectural layer with click or arrow keys to inspect its ADR decision, tradeoffs, and verifiable evidence.',
      exploreGithub: 'Explore on GitHub',
      watchYoutube: 'Watch on YouTube',
      viewProject: 'View Project',
      academicArchive: 'Academic Archive',
      archivePlatform: 'ARCHIVE',
    },
    skills: {
      title: 'Technical Repertoire',
      leadingRoles: 'LEADING ROLES',
      leadingAriaLabel: 'Leading skills — most consistent and current',
      yrsLabel: 'yrs',
      roleSingular: 'role',
      rolePlural: 'roles',
      starring: 'STARRING',
      starringAriaLabel: 'Core expertise skills',
      yearShort: 'y',
      alsoFeaturing: 'ALSO FEATURING',
      additionalAriaLabel: 'Additional skills',
    },
    skillEvidence: {
      titlePrefix: 'Evidence for ',
      closeAriaLabel: 'Close evidence panel',
      experienceHeading: 'EXPERIENCE',
      viewInExperience: 'View in Experience →',
      projectsHeading: 'PROJECTS',
      viewInProjects: 'View in Projects →',
      emptyPrefix: 'No linked roles or projects recorded for ',
      emptySuffix: ' yet.',
      featuredProductionFallback: 'Featured Production',
    },
    education: {
      title: 'Academy Training',
      emptyMessage: 'No education information available.',
      listAriaLabel: 'Academic education',
      awardedToPrefix: 'Awarded to ',
      academicRecord: 'Academic Record',
      courseworkLabel: 'Coursework & Activities:',
      gradeSrLabel: 'Grade: ',
    },
    certifications: {
      title: 'Credentials',
      emptyMessage: 'No certifications available.',
      listAriaLabel: 'Certifications obtained',
      viewCredential: 'View Credential',
      viewCredentialAriaPrefix: 'View credential for ',
      archivePrefix: 'Archive',
      additionalCredentialsSingular: 'Additional Credential',
      additionalCredentialsPlural: 'Additional Credentials',
      archivedListAriaLabel: 'Archived certifications',
      honorsHeading: 'Honors & Awards',
    },
    contact: {
      title: 'Get In Touch',
      introText:
        'Open to collaborations on challenging projects. Currently accepting new opportunities in architecture and frontend engineering.',
      fallbackAvailability: 'Alicante, Spain · CET · Remote / Hybrid',
      languagesLabel: 'Languages:',
      downloadCv: 'Download CV',
      emailFallback:
        'Direct email is shared upon request. Send a direct message on LinkedIn or explore open-source code on GitHub below.',
      methodsAriaLabel: 'Contact methods',
      emailLabel: 'Email',
      sendEmailAriaPrefix: 'Send email to ',
      copyEmailAria: 'Copy email address',
      copiedTitle: 'Copied!',
      copyEmailTitle: 'Copy email to clipboard',
      emailCopiedStatus: 'Email address copied to clipboard',
      emailCopyErrorStatus: 'Unable to copy email address',
      profileSr: ' profile',
      inquiryKicker: 'Architecture Inquiry Context',
      clearContext: 'Clear Context',
      copyArchitectureBrief: 'Copy Architecture Brief',
      architectureBriefCopied: 'Architecture Brief Copied',
      architectureBriefCopiedStatus: 'Architecture brief copied to clipboard',
      architectureBriefCopyErrorStatus: 'Unable to copy architecture brief',
      copyRecruiterBrief: 'Copy Recruiter Brief',
      recruiterBriefCopied: 'Brief Copied',
      recruiterBriefCopiedStatus: 'Recruiter brief copied to clipboard',
      recruiterBriefCopyErrorStatus: 'Unable to copy recruiter brief',
    },
    footer: {
      estLabel: 'Est.',
      credits: 'Designed in the style of the Golden Age of Cinema',
      theEnd: 'THE END',
      downloadCv: 'Download CV',
      downloadCvSr: ' (PDF)',
      linkedinSr: ' profile',
      rewindReel: 'Rewind Reel',
      rewindReelSr: ' — Back to top',
    },
    keyboardShortcuts: {
      showAriaLabel: 'Show keyboard shortcuts',
      hideAriaLabel: 'Hide keyboard shortcuts',
      kicker: 'Projection Controls',
      standardKicker: 'Keyboard Controls',
      title: 'Keyboard',
      closeLabel: 'Close keyboard shortcuts',
      singleKeyLabel: 'Single-key shortcuts',
      singleKeyDescPrefix: 'Enable 1–',
      onLabel: 'ON',
      offLabel: 'OFF',
      navigationGroup: 'Navigation',
      prevNextReel: 'Prev / Next reel',
      prevNextSection: 'Prev / Next section',
      jumpToReel: 'Jump to reel',
      jumpToSection: 'Jump to section',
      firstLastReel: 'First / Last reel',
      firstLastSection: 'First / Last section',
      focusItems: 'Focus items',
      activate: 'Activate',
      projectionGroup: 'Projection',
      controlsGroup: 'Controls',
      cinemaMode: 'Cinema mode',
      sepiaNoir: 'Sepia / Noir',
      pauseEffects: 'Pause effects',
      togglePanel: 'Toggle panel',
      closePanel: 'Close panel',
    },
    sectionIndicator: {
      ariaLabel: 'Current section',
    },
    sectionCopyLink: {
      copyLinkAriaPrefix: 'Copy link to ',
      copiedTitle: 'Link copied!',
      failedTitle: 'Copy failed',
      copyLinkTitle: 'Copy link',
      copiedBadge: 'Copied',
      failedBadge: 'Copy failed',
      copiedStatusPrefix: 'Link to ',
      copiedStatusSuffix: ' copied to clipboard',
      copyErrorStatusPrefix: 'Unable to copy link to ',
    },
    modalDialog: {
      closeText: 'Close',
      defaultCloseLabel: 'Close dialog',
    },
    dateRange: {
      present: 'Present',
    },
  },
  es: {
    app: {
      skipToMain: 'Saltar al contenido principal',
      mainAriaLabel: 'Portafolio de Gaspar Rodríguez Valero',
      presentationScreenAriaLabel: 'Pantalla de presentación del portafolio',
      reelLabel: 'CARRETE',
      chaptersAriaLabel: 'Capítulos del carrete',
      goToReelPrefix: 'Ir al carrete ',
      keysHintPrefix: 'TECLAS 1-',
      shortcutsOff: 'ATAJOS DESACTIVADOS',
      sectionUnavailableSuffix: ': sección no disponible',
      sectionLoadError:
        'No se pudo cargar esta sección. Comprueba tu conexión y recarga la página para intentarlo de nuevo.',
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
      downloadCv: 'Descargar CV',
      downloadCvPdfSr: ' (PDF)',
      pauseEffects: 'Pausar efectos ambientales',
      resumeEffects: 'Reanudar efectos ambientales',
      noirLabel: 'Noir',
      sepiaLabel: 'Sepia',
      noirThemeSr: ' (tema)',
      themeNoirAriaLabel: 'Tema: Film Noir. Cambiar a Sepia',
      themeSepiaAriaLabel: 'Tema: Sepia. Cambiar a Film Noir',
      switchToSepia: 'Cambiar al tema Sepia',
      switchToNoir: 'Cambiar al tema Film Noir',
      cinemaModeLabel: 'Modo Cine',
      cinemaShortLabel: 'Cine',
      classicShortLabel: 'Clásico',
      viewModeCinemaAriaLabel: 'Modo de vista: Cine. Cambiar a Clásico',
      viewModeClassicAriaLabel: 'Modo de vista: Clásico. Cambiar a Cine',
      switchToClassic: 'Cambiar a vista clásica',
      switchToCinema: 'Cambiar a modo cine',
    },
    hero: {
      sectionAriaLabel: 'Presentación principal',
      presents: 'PRESENTA',
      downloadCv: 'Descargar CV (ES)',
      exploreProjects: 'Explorar Proyectos',
      scroll: 'DESPLAZAR',
    },
    about: {
      title: 'Sobre Mí',
      portraitAriaLabel: 'Foto de perfil',
      photoAltPrefix: 'Foto profesional de ',
      initialsAriaLabel: 'Iniciales del nombre',
      bioAriaLabel: 'Biografía',
      topSkillsAriaLabel: 'Habilidades principales',
    },
    experience: {
      title: 'Experiencia Profesional',
      timelineAriaLabel: 'Experiencia laboral',
      atConnector: ' en ',
      takeLabel: 'TOMA',
      sceneLabel: 'ESCENA',
      achievementsAriaLabel: 'Logros clave',
      directorsCutLabel: 'Notas de Arquitectura',
      scopeLabel: 'Alcance:',
      impactLabel: 'Impacto:',
      technologiesAriaLabel: 'Tecnologías utilizadas',
      showLess: 'VER MENOS',
      moreSuffix: 'MÁS',
      showLessTechAriaPrefix: 'Mostrar menos tecnologías de ',
      showMoreTechAriaPrefix: 'Mostrar ',
      showMoreTechAriaMiddle: ' tecnologías más de ',
    },
    projects: {
      title: 'Proyectos Destacados',
      emptyMessage: 'No hay proyectos disponibles en este momento.',
      tablistAriaLabel: 'Proyectos destacados',
      prodPrefix: 'PROD.',
      inspectDiagram: 'Ver Diagrama',
      inspectDiagramAriaPrefix: 'Ver diagrama de arquitectura de ',
      challengeLabel: 'Reto:',
      architectureLabel: 'Arquitectura:',
      impactLabel: 'Impacto:',
      technologiesAriaLabel: 'Tecnologías del proyecto',
      discussArchitecture: 'Hablar sobre esta Arquitectura',
      copyBrief: 'Copiar resumen',
      briefCopied: 'Resumen copiado',
      briefCopiedStatus: 'Resumen de arquitectura copiado al portapapeles',
      briefCopyErrorStatus: 'No se pudo copiar el resumen de arquitectura',
      layerLabelPrefix: 'Capa ',
      layerSelectedSuffix: ' seleccionada',
      adrContext: 'Contexto:',
      adrDecision: 'Decisión:',
      adrTradeoff: 'Compromiso:',
      adrAlternatives: 'Alternativas descartadas:',
      adrEvidence: 'Evidencia:',
      adrVerifySource: 'Verificar fuente',
      adrArtifactsHeading: 'Artefactos verificables',
      adrOpenArtifact: 'Abrir',
      blueprintHint: 'Haz clic en cualquier capa para inspeccionar · Ampliar plano',
      blueprintFallbackSubtitle: 'Plano de Arquitectura',
      blueprintSvgAriaSuffix: ' — plano de arquitectura interactivo',
      blueprintSvgHint: 'SELECCIONA CUALQUIER CAPA CON CLIC O FLECHAS',
      blueprintExpandAriaPrefix: 'Ampliar plano de arquitectura e inspector ADR de ',
      archiveTitle: 'Archivo Universitario y Primeros Proyectos',
      productionSingular: 'Proyecto',
      productionPlural: 'Proyectos',
      archiveGridAriaLabel: 'Proyectos universitarios archivados',
      archivedTechAriaLabel: 'Tecnologías del proyecto archivado',
      lightboxKicker: 'Diagrama de Arquitectura',
      lightboxFallbackTitle: 'Arquitectura del Proyecto',
      lightboxCloseLabel: 'Cerrar visor de diagrama',
      lightboxCaption:
        'Selecciona cualquier capa arquitectónica con clic o flechas para inspeccionar su decisión ADR, compromisos y evidencia verificable.',
      exploreGithub: 'Explorar en GitHub',
      watchYoutube: 'Ver en YouTube',
      viewProject: 'Ver Proyecto',
      academicArchive: 'Archivo Académico',
      archivePlatform: 'ARCHIVO',
    },
    skills: {
      title: 'Habilidades Técnicas',
      leadingRoles: 'ESPECIALIDADES PRINCIPALES',
      leadingAriaLabel: 'Habilidades principales — más consistentes y actuales',
      yrsLabel: 'años',
      roleSingular: 'puesto',
      rolePlural: 'puestos',
      starring: 'EXPERIENCIA DESTACADA',
      starringAriaLabel: 'Habilidades de experiencia principal',
      yearShort: 'a',
      alsoFeaturing: 'OTRAS TECNOLOGÍAS',
      additionalAriaLabel: 'Habilidades adicionales',
    },
    skillEvidence: {
      titlePrefix: 'Evidencia de ',
      closeAriaLabel: 'Cerrar panel de evidencia',
      experienceHeading: 'EXPERIENCIA',
      viewInExperience: 'Ver en Experiencia →',
      projectsHeading: 'PROYECTOS',
      viewInProjects: 'Ver en Proyectos →',
      emptyPrefix: 'Aún no hay puestos ni proyectos vinculados para ',
      emptySuffix: '.',
      featuredProductionFallback: 'Proyecto Destacado',
    },
    education: {
      title: 'Formación Académica',
      emptyMessage: 'No hay información de formación disponible.',
      listAriaLabel: 'Formación académica',
      awardedToPrefix: 'Otorgado a ',
      academicRecord: 'Expediente Académico',
      courseworkLabel: 'Materias y Actividades:',
      gradeSrLabel: 'Calificación: ',
    },
    certifications: {
      title: 'Certificaciones',
      emptyMessage: 'No hay certificaciones disponibles.',
      listAriaLabel: 'Certificaciones obtenidas',
      viewCredential: 'Ver Credencial',
      viewCredentialAriaPrefix: 'Ver credencial de ',
      archivePrefix: 'Archivo',
      additionalCredentialsSingular: 'Certificación Adicional',
      additionalCredentialsPlural: 'Certificaciones Adicionales',
      archivedListAriaLabel: 'Certificaciones archivadas',
      honorsHeading: 'Reconocimientos y Premios',
    },
    contact: {
      title: 'Contacto',
      introText:
        'Abierto a colaborar en proyectos retadores. Actualmente disponible para nuevas oportunidades en arquitectura e ingeniería frontend.',
      fallbackAvailability: 'Alicante, España · CET · Remoto / Híbrido',
      languagesLabel: 'Idiomas:',
      downloadCv: 'Descargar CV (ES)',
      emailFallback:
        'El correo directo se comparte bajo petición. Envíame un mensaje directo por LinkedIn o explora mi código abierto en GitHub.',
      methodsAriaLabel: 'Métodos de contacto',
      emailLabel: 'Correo',
      sendEmailAriaPrefix: 'Enviar correo a ',
      copyEmailAria: 'Copiar dirección de correo',
      copiedTitle: '¡Copiado!',
      copyEmailTitle: 'Copiar correo al portapapeles',
      emailCopiedStatus: 'Dirección de correo copiada al portapapeles',
      emailCopyErrorStatus: 'No se pudo copiar la dirección de correo',
      profileSr: ' (perfil)',
      inquiryKicker: 'Contexto de consulta de arquitectura',
      clearContext: 'Limpiar contexto',
      copyArchitectureBrief: 'Copiar resumen de arquitectura',
      architectureBriefCopied: 'Resumen de arquitectura copiado',
      architectureBriefCopiedStatus: 'Resumen de arquitectura copiado al portapapeles',
      architectureBriefCopyErrorStatus: 'No se pudo copiar el resumen de arquitectura',
      copyRecruiterBrief: 'Copiar resumen para recruiter',
      recruiterBriefCopied: 'Resumen copiado',
      recruiterBriefCopiedStatus: 'Resumen para recruiter copiado al portapapeles',
      recruiterBriefCopyErrorStatus: 'No se pudo copiar el resumen para recruiter',
    },
    footer: {
      estLabel: 'Desde',
      credits: 'Diseñado al estilo de la Edad de Oro del Cine',
      theEnd: 'FIN',
      downloadCv: 'Descargar CV (ES)',
      downloadCvSr: ' (PDF)',
      linkedinSr: ' (perfil)',
      rewindReel: 'Rebobinar',
      rewindReelSr: ' — Volver arriba',
    },
    keyboardShortcuts: {
      showAriaLabel: 'Mostrar atajos de teclado',
      hideAriaLabel: 'Ocultar atajos de teclado',
      kicker: 'Controles de Proyección',
      standardKicker: 'Controles de Teclado',
      title: 'Teclado',
      closeLabel: 'Cerrar atajos de teclado',
      singleKeyLabel: 'Atajos de una tecla',
      singleKeyDescPrefix: 'Activar 1–',
      onLabel: 'SÍ',
      offLabel: 'NO',
      navigationGroup: 'Navegación',
      prevNextReel: 'Carrete anterior / siguiente',
      prevNextSection: 'Sección anterior / siguiente',
      jumpToReel: 'Ir al carrete',
      jumpToSection: 'Ir a la sección',
      firstLastReel: 'Primer / último carrete',
      firstLastSection: 'Primera / última sección',
      focusItems: 'Enfocar elementos',
      activate: 'Activar',
      projectionGroup: 'Proyección',
      controlsGroup: 'Controles',
      cinemaMode: 'Modo cine',
      sepiaNoir: 'Sepia / Noir',
      pauseEffects: 'Pausar efectos',
      togglePanel: 'Mostrar / ocultar panel',
      closePanel: 'Cerrar panel',
    },
    sectionIndicator: {
      ariaLabel: 'Sección actual',
    },
    sectionCopyLink: {
      copyLinkAriaPrefix: 'Copiar enlace a ',
      copiedTitle: '¡Enlace copiado!',
      failedTitle: 'Error al copiar',
      copyLinkTitle: 'Copiar enlace',
      copiedBadge: 'Copiado',
      failedBadge: 'Error al copiar',
      copiedStatusPrefix: 'Enlace a ',
      copiedStatusSuffix: ' copiado al portapapeles',
      copyErrorStatusPrefix: 'No se pudo copiar el enlace a ',
    },
    modalDialog: {
      closeText: 'Cerrar',
      defaultCloseLabel: 'Cerrar diálogo',
    },
    dateRange: {
      present: 'Actualidad',
    },
  },
};
