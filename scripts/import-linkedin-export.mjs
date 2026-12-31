/**
 * Script para transformar datos exportados de LinkedIn al formato del portfolio
 *
 * LinkedIn permite exportar tus datos en:
 * Settings & Privacy → Data privacy → Get a copy of your data
 *
 * Este script lee los archivos CSV/JSON exportados y los transforma al formato
 * estandarizado del portfolio.
 *
 * Uso:
 *   1. Descarga tu data de LinkedIn
 *   2. Copia el ZIP a la raíz del proyecto (o descomprime a scripts/linkedin-export/)
 *   3. npm run import:linkedin
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLinkedInProfile } from '../src/app/core/schemas/profile.schema.ts';
import { sanitizeSyncedProfile } from '../src/app/core/utils/profile-sanitizer.mjs';
import { isSafeHttpUrl } from '../src/app/core/utils/url-validation.mjs';
import {
  allocateUniqueProjectId,
  buildDeterministicProjectId,
  normalizeLocation,
  parseLinkedInDate,
} from './linkedin-normalizers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Rutas
const EXPORT_DIR = join(__dirname, 'linkedin-export');
const OUTPUT_DIR = join(__dirname, '..', 'src', 'assets', 'data');
const OUTPUT_FILE = join(OUTPUT_DIR, 'profile.synced.json');

/**
 * Parsea un archivo CSV completo según RFC 4180 (BOM UTF-8, CRLF/LF, comillas multilínea y comillas escapadas).
 * Devuelve un array de objetos indexados por los nombres de cabecera.
 */
export function parseCSVRows(content) {
  if (typeof content !== 'string') return [];

  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  if (!normalized.trim()) return [];

  const rows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    const nextChar = normalized[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else if (char === '\r' && nextChar === '\n') {
        currentField += '\n';
        i += 1;
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"' && currentField.trim() === '') {
      currentField = '';
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && nextChar === '\n') {
        i += 1;
      }
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((row) => row.some((cell) => cell !== ''));
  if (nonEmptyRows.length === 0) return [];

  const headers = nonEmptyRows[0];
  return nonEmptyRows.slice(1).map((values) => {
    const data = {};
    headers.forEach((header, index) => {
      if (header) {
        data[header] = values[index] ?? '';
      }
    });
    return data;
  });
}

/**
 * Parsea un archivo CSV y devuelve la primera fila como objeto, o null si no hay filas de datos.
 */
export function parseCSV(content) {
  const rows = parseCSVRows(content);
  return rows[0] ?? null;
}

function firstTrimmedString(...values) {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return '';
}

function extractFirstHttpUrl(value) {
  if (typeof value !== 'string') return null;
  const matches = value.match(/https?:\/\/[^\s,\]]+/gi);
  if (!matches) return null;

  for (const candidate of matches) {
    if (isSafeHttpUrl(candidate)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Extrae la primera URL http(s) válida del campo Websites de LinkedIn.
 * Soporta arrays JSON ([{ url }]), cadenas CSV ([PERSONAL:https://...]) y URLs separadas por comas.
 */
export function parseLinkedInWebsite(rawWebsites) {
  if (!rawWebsites) return null;

  if (typeof rawWebsites === 'string') {
    return extractFirstHttpUrl(rawWebsites);
  }

  if (Array.isArray(rawWebsites)) {
    for (const entry of rawWebsites) {
      if (typeof entry === 'string') {
        const url = extractFirstHttpUrl(entry);
        if (url) return url;
      } else if (entry && typeof entry === 'object') {
        const candidate = entry.url ?? entry.URL ?? entry.Url;
        const url = extractFirstHttpUrl(candidate);
        if (url) return url;
      }
    }
  }

  return null;
}

/**
 * Lee un archivo CSV del export de LinkedIn (primera fila)
 */
function readLinkedInCSV(filename, exportDir = EXPORT_DIR) {
  const filePath = join(exportDir, filename);

  if (!existsSync(filePath)) {
    console.warn(`   ⚠️  No encontrado: ${filename}`);
    return null;
  }

  try {
    const content = readFileSync(filePath, 'utf-8');
    return parseCSV(content);
  } catch (error) {
    console.warn(`   ⚠️  Error leyendo ${filename}: ${error.message}`);
    return null;
  }
}

/**
 * Lee y parsea un archivo JSON del export de LinkedIn
 */
function readLinkedInJSON(filename, exportDir = EXPORT_DIR) {
  const filePath = join(exportDir, filename);

  if (!existsSync(filePath)) {
    console.warn(`   ⚠️  No encontrado: ${filename}`);
    return null;
  }

  try {
    const content = readFileSync(filePath, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    console.warn(`   ⚠️  Error leyendo ${filename}: ${error.message}`);
    return null;
  }
}

/**
 * Lee una tabla de sección de LinkedIn desde <baseName>.json o, si no existe, desde <baseName>.csv.
 * Devuelve null si ambos archivos faltan para distinguir ausencia de archivo de una tabla vacía ([]).
 */
function readLinkedInTable(baseName, exportDir = EXPORT_DIR) {
  const jsonFilename = `${baseName}.json`;
  const csvFilename = `${baseName}.csv`;
  const jsonPath = join(exportDir, jsonFilename);
  const csvPath = join(exportDir, csvFilename);

  if (existsSync(jsonPath)) {
    const data = readLinkedInJSON(jsonFilename, exportDir);
    if (Array.isArray(data)) {
      return data;
    }
  }

  if (existsSync(csvPath)) {
    try {
      const content = readFileSync(csvPath, 'utf-8');
      return parseCSVRows(content);
    } catch (error) {
      console.warn(`   ⚠️  Error leyendo ${csvFilename}: ${error.message}`);
      return null;
    }
  }

  console.warn(`   ⚠️  No encontrado: ${jsonFilename} / ${csvFilename}`);
  return null;
}

/**
 * Transforma datos del export de LinkedIn al formato del portfolio
 */
export function transformLinkedInExport({ exportDir = EXPORT_DIR, existingProfile = null } = {}) {
  console.log('📁 Leyendo archivos exportados de LinkedIn...\n');

  const profileJSONPath = join(exportDir, 'Profile.json');
  const profileCSVPath = join(exportDir, 'Profile.csv');

  const profileJSON = existsSync(profileJSONPath)
    ? readLinkedInJSON('Profile.json', exportDir)
    : null;
  const profileCSV =
    !profileJSON && existsSync(profileCSVPath) ? readLinkedInCSV('Profile.csv', exportDir) : null;

  const positions = readLinkedInTable('Positions', exportDir);
  const educations = readLinkedInTable('Education', exportDir);
  const skills = readLinkedInTable('Skills', exportDir);
  const certifications = readLinkedInTable('Certifications', exportDir);
  const projects = readLinkedInTable('Projects', exportDir);
  const languages = readLinkedInTable('Languages', exportDir);
  const honors = readLinkedInTable('Honors', exportDir);

  // Usar datos disponibles (JSON o CSV)
  const profile = profileJSON || profileCSV;

  if (!profile) {
    throw new Error(
      'No se encontró Profile.json ni Profile.csv. Asegúrate de copiar los archivos exportados a scripts/linkedin-export/'
    );
  }

  console.log('✅ Archivos encontrados, procesando...\n');

  const existingExpertMap = new Map(
    (existingProfile?.skills ?? []).map((skill) => [
      skill.name.toLowerCase(),
      Boolean(skill.expert),
    ])
  );
  const existingProjectsByName = new Map(
    (existingProfile?.projects ?? []).map((proj) => [proj.name.trim().toLowerCase(), proj])
  );

  // Extraer datos básicos del perfil
  const firstName = profile['First Name']?.trim() || profile.firstName?.trim() || '';
  const lastName = profile['Last Name']?.trim() || profile.lastName?.trim() || '';
  const fullName = `${firstName} ${lastName}`.trim();
  const headline = profile.Headline?.trim() || profile.headline?.trim() || null;
  const summary = profile.Summary?.trim() || profile.summary?.trim() || null;

  // Parsear ubicación (CSV usa 'Geo Location', JSON usa 'Location')
  const geoLocation =
    profile['Geo Location']?.trim() || profile.Location?.trim() || profile.location?.trim() || '';
  const location = normalizeLocation(geoLocation);

  // Extraer vanity name de la URL pública
  const publicUrl =
    profile['Public Profile URL'] ||
    profile.publicProfileUrl ||
    profile['URL To Your Public Profile'] ||
    '';
  const vanityNameMatch = publicUrl.match(/linkedin\.com\/in\/([^/]+)/);
  const vanityName = vanityNameMatch?.[1] || existingProfile?.vanityName || 'grodriguez1992';

  // Transformar experiencias
  const experience =
    positions === null
      ? (existingProfile?.experience ?? [])
      : positions.map((pos, index) => {
          const title =
            pos.Title || pos.title || pos['Job Title'] || pos.CreditType || 'Sin título';
          const company =
            pos['Company Name'] ||
            pos.company?.name ||
            pos.companyName ||
            pos['Nombre de la organización'] ||
            null;
          const location = pos.Location || pos.location || pos.Locación || null;
          const description =
            pos.Description ||
            pos.description ||
            pos.Descripción ||
            pos['Funciones adicionales'] ||
            null;

          // Parsear fechas
          const startDate = parseRequiredLinkedInDate(
            pos['Started On'] || pos.startDate || pos.startedOn,
            `experience[${index}].startDate`
          );
          const endDate = parseLinkedInDate(pos['Finished On'] || pos.endDate || pos.finishedOn);
          const isCurrent = !endDate;

          const skillsFromPos = pos.Skills || pos.skills || '';
          const skillsArray = Array.isArray(skillsFromPos)
            ? skillsFromPos.map((s) => String(s).trim()).filter(Boolean)
            : skillsFromPos
              ? String(skillsFromPos)
                  .split(/[,;]/)
                  .map((s) => s.trim())
                  .filter((s) => s)
              : [];

          return {
            id: `exp-${String(index + 1).padStart(3, '0')}`,
            title: title.trim(),
            company: company?.trim() || null,
            companyLogoUrl: null,
            location: location?.trim() || null,
            employmentType: null,
            startDate,
            endDate,
            isCurrent,
            description: description?.trim() || null,
            skills: skillsArray,
          };
        });

  // Transformar educación
  const education =
    educations === null
      ? (existingProfile?.education ?? [])
      : educations.map((edu, index) => {
          const school =
            edu['School Name'] || edu.school?.name || edu.schoolName || edu.Institución || '';
          const degree =
            edu['Degree Name'] || edu.degree?.name || edu.degreeName || edu.Titulación || null;
          const fieldOfStudy =
            edu['Field Of Study'] ||
            edu.fieldOfStudy ||
            edu['Campo de estudio'] ||
            edu.CampoDeEstudio ||
            null;
          const grade = edu.Grade || edu.grade || edu.Nota || null;
          const activities =
            edu.Activities || edu.activities || edu['Actividades y sociedades'] || null;

          const startDate = parseRequiredLinkedInDate(
            edu['Start Date'] || edu.startDate || edu.fechaInicio,
            `education[${index}].startDate`
          );
          const endDate = parseLinkedInDate(edu['End Date'] || edu.endDate || edu.fechaFin);

          return {
            id: `edu-${String(index + 1).padStart(3, '0')}`,
            school: school.trim(),
            degree: degree?.trim() || null,
            fieldOfStudy: fieldOfStudy?.trim() || null,
            startDate,
            endDate,
            grade: grade?.trim() || null,
            activities: activities?.trim() || null,
          };
        });

  // Transformar skills
  const skillsList =
    skills === null
      ? (existingProfile?.skills ?? [])
      : (() => {
          const seen = new Set();
          const normalized = [];

          for (const skill of skills) {
            const name =
              typeof skill === 'string'
                ? skill.trim()
                : firstTrimmedString(skill?.Name, skill?.name, skill?.Habilidad);
            if (!name) continue;
            const key = name.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            normalized.push({
              name,
              expert: existingExpertMap.get(key) ?? Boolean(skill?.expert),
            });
          }

          return normalized;
        })();

  // Transformar certificaciones
  const certsList =
    certifications === null
      ? (existingProfile?.certifications ?? [])
      : certifications
          .map((cert, index) => ({
            id: `cert-${String(index + 1).padStart(3, '0')}`,
            name: cert.Name || cert.name || cert.Nombre || '',
            issuingOrganization:
              cert.Authority ||
              cert.authority ||
              cert['Organización emisora'] ||
              cert.issuingOrganization ||
              '',
            issueDate: parseRequiredLinkedInDate(
              cert['Started On'] || cert.startDate || cert.issueDate,
              `certifications[${index}].issueDate`
            ),
            expirationDate: parseLinkedInDate(
              cert['Finished On'] || cert.endDate || cert.expirationDate
            ),
            credentialUrl:
              cert['Certification URL'] ||
              cert.Url ||
              cert.url ||
              cert.URL ||
              cert.credentialUrl ||
              null,
          }))
          .filter((c) => c.name);

  // Transformar proyectos
  const usedProjectIds = new Set();
  const projectsList =
    projects === null
      ? (existingProfile?.projects ?? [])
      : projects
          .filter(
            (proj) =>
              proj &&
              typeof proj === 'object' &&
              !Array.isArray(proj) &&
              Boolean(firstTrimmedString(proj.Name, proj.Title, proj.name, proj.title, proj.Nombre))
          )
          .map((proj, index) => {
            const name = firstTrimmedString(
              proj.Name,
              proj.Title,
              proj.name,
              proj.title,
              proj.Nombre
            );
            const existingProject = existingProjectsByName.get(name.toLowerCase());
            const existingStartDate =
              existingProject?.startDate && existingProject.startDate !== '1970-01-01'
                ? existingProject.startDate
                : null;
            const startDate = parseRequiredLinkedInDate(
              proj['Start Date'] || proj['Started On'] || proj.startDate || proj.startedOn,
              `projects[${index}].startDate`,
              existingStartDate
            );
            const endDate = parseLinkedInDate(
              proj['End Date'] || proj['Finished On'] || proj.endDate || proj.finishedOn
            );
            const baseId = existingProject?.id ?? buildDeterministicProjectId(name);
            const id = allocateUniqueProjectId(baseId, usedProjectIds);

            const normalizedProject = {
              id,
              name,
              description:
                proj.Description ||
                proj.description ||
                proj.Descripción ||
                existingProject?.description ||
                null,
              url: proj.URL || proj.Url || proj.url || existingProject?.url || null,
              technologies: Array.isArray(proj.technologies)
                ? proj.technologies.filter(Boolean)
                : (existingProject?.technologies ?? []),
              startDate,
              endDate,
            };

            const associatedWith = proj.associatedWith ?? existingProject?.associatedWith;
            if (associatedWith !== undefined) {
              normalizedProject.associatedWith = associatedWith;
            }

            const images = Array.isArray(proj.images)
              ? proj.images.filter(Boolean)
              : existingProject?.images;
            if (images !== undefined) {
              normalizedProject.images = images;
            }

            return normalizedProject;
          });

  // Transformar idiomas
  const languagesList =
    languages === null
      ? (existingProfile?.languages ?? [])
      : languages
          .map((lang) => ({
            language: lang.Name || lang.name || lang.Idioma || '',
            proficiency:
              lang.Proficiency ||
              lang.proficiency ||
              lang['Nivel de dominio'] ||
              'Nativo o bilingüe',
          }))
          .filter((l) => l.language);

  // Transformar honores
  const honorsList =
    honors === null
      ? (existingProfile?.honors ?? [])
      : honors
          .map((honor) => {
            if (typeof honor === 'string') {
              const title = honor.trim();
              return title ? { title, description: '' } : null;
            }
            if (!honor || typeof honor !== 'object' || Array.isArray(honor)) {
              return null;
            }
            const title = firstTrimmedString(
              honor.Title,
              honor.title,
              honor.Name,
              honor.name,
              honor.Título
            );
            if (!title) return null;
            const description = firstTrimmedString(
              honor.Description,
              honor.description,
              honor.Summary,
              honor.summary,
              honor.Descripción
            );
            return { title, description };
          })
          .filter(Boolean);

  // Construir datos base del perfil
  const baseProfile = {
    _meta: {
      source: 'linkedin-export',
      syncedAt: new Date().toISOString(),
      profileId: vanityName,
      note: 'Datos obtenidos desde exportación oficial de LinkedIn',
    },
    firstName,
    lastName,
    fullName,
    headline,
    email: existingProfile?.email ?? null,
    linkedInUrl: publicUrl || `https://linkedin.com/in/${vanityName}`,
    vanityName,
    profilePictureUrl: existingProfile?.profilePictureUrl ?? null,
    location,
    summary,
    industry: profile.Industry || profile.industry || null,
    experience,
    education,
    skills: skillsList,
    certifications: certsList,
    projects: projectsList,
    languages: languagesList,
    contactInfo: {
      email:
        profile['Email Address'] || profile.email || existingProfile?.contactInfo?.email || null,
      website:
        parseLinkedInWebsite(profile.Websites) || existingProfile?.contactInfo?.website || null,
      github: existingProfile?.contactInfo?.github ?? null,
      twitter: profile['Twitter Handles'] || existingProfile?.contactInfo?.twitter || null,
    },
    interests: existingProfile?.interests ?? [],
    honors: honorsList,
  };

  return parseLinkedInProfile(sanitizeSyncedProfile(baseProfile));
}

export { parseLinkedInDate };

/**
 * Parsea una fecha obligatoria de LinkedIn.
 * Devuelve un valor por defecto seguro si falta, o lanza error si el valor presente no es parseable.
 */
export function parseRequiredLinkedInDate(dateValue, fieldLabel, fallback = null) {
  if (
    dateValue === null ||
    dateValue === undefined ||
    (typeof dateValue === 'string' && dateValue.trim() === '')
  ) {
    return fallback === '1970-01-01' ? null : fallback;
  }

  const parsed = parseLinkedInDate(dateValue);
  if (!parsed) {
    throw new Error(`Invalid required date for ${fieldLabel}: "${String(dateValue)}"`);
  }

  return parsed;
}

/**
 * Función principal
 */
export async function main() {
  console.log('🚀 Importando datos exportados de LinkedIn...\n');

  try {
    // Verificar directorio de export
    if (!existsSync(EXPORT_DIR)) {
      console.log('📁 Creando directorio para archivos exportados...');
      mkdirSync(EXPORT_DIR, { recursive: true });
      console.log(`\n⚠️  Directorio creado: ${EXPORT_DIR}`);
      console.log('\n💡 Instrucciones:');
      console.log('   1. Ve a linkedin.com/mypreferences/d/download-my-data');
      console.log('   2. Solicita exportación');
      console.log(`   3. Copia los archivos CSV/JSON a: ${EXPORT_DIR}`);
      console.log('   4. Ejecuta: npm run import:linkedin\n');
      process.exit(0);
    }

    const existingProfile = existsSync(OUTPUT_FILE)
      ? JSON.parse(readFileSync(OUTPUT_FILE, 'utf-8'))
      : null;

    // Transformar y validar datos
    const validatedProfile = transformLinkedInExport({ exportDir: EXPORT_DIR, existingProfile });

    // Crear directorio de salida si no existe
    if (!existsSync(OUTPUT_DIR)) {
      mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // Guardar archivo
    writeFileSync(OUTPUT_FILE, `${JSON.stringify(validatedProfile, null, 2)}\n`, 'utf-8');

    console.log('\n✅ Importación completada exitosamente');
    console.log(`📄 Archivo guardado: ${OUTPUT_FILE}`);
    console.log('\n📊 Resumen de datos importados:');
    console.log(`   - Nombre: ${validatedProfile.fullName}`);
    console.log(`   - Headline: ${validatedProfile.headline || '❌'}`);
    console.log(
      `   - Ubicación: ${validatedProfile.location.city || '❌'}, ${validatedProfile.location.country || '❌'}`
    );
    console.log(`   - Experiencias: ${validatedProfile.experience.length}`);
    console.log(`   - Educación: ${validatedProfile.education.length}`);
    console.log(`   - Skills: ${validatedProfile.skills.length}`);
    console.log(`   - Certificaciones: ${validatedProfile.certifications.length}`);
    console.log(`   - Proyectos: ${validatedProfile.projects.length}`);
    console.log(`   - Idiomas: ${validatedProfile.languages.length}`);
    console.log(`   - Honores: ${validatedProfile.honors.length}`);
  } catch (error) {
    console.error('\n❌ Error durante la importación:');
    console.error(error.message);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main();
}
