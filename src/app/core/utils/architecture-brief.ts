import type { Locale } from '../i18n/ui-copy';
import type {
  ProfileProject,
  ProfileProjectDecision,
  ProfileProjectLayer,
} from '../schemas/profile.schema';

export function resolveProjectLayer(
  project: ProfileProject,
  layerId?: string | null
): ProfileProjectLayer | null {
  const layers = project.layers;
  if (!layers || layers.length === 0) return null;

  if (layerId) {
    const matched = layers.find((layer) => layer.id === layerId);
    if (matched) return matched;
  }

  if (project.defaultLayerId) {
    const defaultLayer = layers.find((layer) => layer.id === project.defaultLayerId);
    if (defaultLayer) return defaultLayer;
  }

  return layers[0] ?? null;
}

export function resolveProjectDecision(
  project: ProfileProject,
  options?: { layerId?: string | null; adrId?: string | null }
): ProfileProjectDecision | null {
  const decisions = project.decisions;
  if (!decisions || decisions.length === 0) return null;

  if (options?.adrId) {
    const matchedById = decisions.find((decision) => decision.id === options.adrId);
    if (matchedById) return matchedById;
  }

  const activeLayer = resolveProjectLayer(project, options?.layerId);
  if (activeLayer) {
    const matchedByLayer = decisions.find(
      (decision) => decision.id === activeLayer.decisionId || decision.layerId === activeLayer.id
    );
    if (matchedByLayer) return matchedByLayer;
  }

  return decisions[0] ?? null;
}

export function formatArchitectureBrief(
  project: ProfileProject,
  layer: ProfileProjectLayer | null,
  adr: ProfileProjectDecision | null,
  locale: Locale = 'en'
): string {
  const layerLabelPrefix = locale === 'es' ? 'Capa ' : 'Layer ';
  const adrTradeoff = locale === 'es' ? 'Compromiso:' : 'Tradeoff:';
  const summary = project.narrative?.architecture || project.description || '';
  const parts = [project.name];
  if (adr) {
    parts.push(`${adr.code} (${adr.title})`);
  } else if (layer) {
    parts.push(`${layerLabelPrefix}${layer.code} (${layer.title})`);
  }
  const header = parts.join(' — ');
  if (adr) {
    return `${header}: ${adr.decision} ${adrTradeoff} ${adr.tradeoff}`;
  }
  return summary ? `${header}: ${summary}` : header;
}
