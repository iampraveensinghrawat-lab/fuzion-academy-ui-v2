import {
  SAAS_PLAN_MRR_MAP,
  estimatePlanFromStudentSize,
  isValidLeadPhone,
  isValidLeadStage,
  isValidLeadTemperature,
  normalizeLeadPhoneDigits,
  type SaasLeadStage,
  type SaasLeadTemperature,
} from './saasLeadsUtils';

export const MAX_LEAD_IMPORT_ROWS = 500;

export type LeadImportFieldKey =
  | 'ownerName'
  | 'coachingName'
  | 'phone'
  | 'email'
  | 'city'
  | 'niche'
  | 'estimatedStudents'
  | 'source'
  | 'targetPlan'
  | 'expectedMrrInr'
  | 'notes';

export interface LeadImportFieldMeta {
  key: LeadImportFieldKey;
  label: string;
  required?: boolean;
}

export const LEAD_IMPORT_FIELDS: readonly LeadImportFieldMeta[] = [
  { key: 'ownerName', label: 'Owner / Contact Name' },
  { key: 'coachingName', label: 'Coaching / Academy Name' },
  { key: 'phone', label: 'Phone / WhatsApp', required: true },
  { key: 'email', label: 'Email' },
  { key: 'city', label: 'City / Location' },
  { key: 'niche', label: 'Niche / Category' },
  { key: 'estimatedStudents', label: 'Estimated Students' },
  { key: 'source', label: 'Lead Source' },
  { key: 'targetPlan', label: 'Target Plan' },
  { key: 'expectedMrrInr', label: 'Expected MRR (INR)' },
  { key: 'notes', label: 'Notes / Remarks' },
] as const;

export type LeadColumnMap = Partial<Record<LeadImportFieldKey, string>>;

export interface MappedLeadCandidate {
  /** 1-based spreadsheet row number (header is row 1, first data row is row 2). */
  rowIndex: number;
  ownerName: string;
  coachingName: string;
  phone: string;
  email?: string | null;
  city?: string | null;
  niche?: string | null;
  estimatedStudents?: number | null;
  studentSizeLabel?: string | null;
  source?: string;
  stage?: SaasLeadStage;
  temperature?: SaasLeadTemperature;
  targetPlan?: string;
  expectedMrrInr?: number;
  notes?: string | null;
}

export interface InvalidLeadRow {
  rowIndex: number;
  reason: string;
  rawPhone?: string;
  rawName?: string;
}

export interface LeadImportMapDefaults {
  defaultSource?: string;
  defaultTemperature?: SaasLeadTemperature;
  defaultStage?: SaasLeadStage;
}

export interface LeadImportMapResult {
  validLeads: MappedLeadCandidate[];
  invalidRows: InvalidLeadRow[];
  emptyRowsSkipped: number;
}

export interface LeadImportApiResponse {
  importedCount: number;
  skippedDuplicatesCount: number;
  invalidCount: number;
  sampleErrors: InvalidLeadRow[];
}

export const SAMPLE_LEADS_HEADERS: readonly string[] = [
  'Owner Name',
  'Coaching Name',
  'WhatsApp No',
  'Email ID',
  'City',
  'Niche',
  'Approx Students',
  'Source',
  'Target Plan',
  'Expected MRR',
  'Notes',
] as const;

export const SAMPLE_LEADS_ROWS: readonly (readonly (string | number)[])[] = [
  [
    'Rajesh Sharma',
    'Apex Spoken English Institute',
    '9876543210',
    'rajesh@apexspoken.in',
    'Jaipur',
    'Spoken English & IELTS',
    220,
    'Excel Import',
    'pro',
    2999,
    'Interested in branded portal demo next week',
  ],
  [
    'Priya Verma',
    'BrightMinds Tuition Classes',
    '9811223344',
    'priya.verma@brightminds.in',
    'Lucknow',
    'K-12 Tuition',
    85,
    'Referral',
    'starter',
    1499,
    'Asked for direct 0% UPI fee collection details',
  ],
  [
    'Vikram Patel',
    'Navrang Competitive Academy',
    '9825098250',
    'info@navrangacademy.in',
    'Ahmedabad',
    'JEE / NEET / Competitive',
    420,
    'Cold Call',
    'whitelabel',
    5999,
    'Two branches, wants custom subdomain onboarding',
  ],
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELD_ALIASES: Readonly<Record<LeadImportFieldKey, readonly string[]>> = {
  ownerName: [
    'owner name',
    'owner',
    'founder',
    'contact person',
    'full name',
    'teacher name',
    'director',
    'contact',
    'name',
    'sir',
    'maam',
    'ma am',
    'mam',
  ],
  coachingName: [
    'coaching name',
    'academy name',
    'institute name',
    'center name',
    'centre name',
    'coaching',
    'academy',
    'institute',
    'center',
    'centre',
    'business',
    'organization',
    'brand',
  ],
  phone: [
    'contact phone number s',
    'contact phone numbers',
    'contact phone number',
    'contact phone',
    'phone number s',
    'phone numbers',
    'whatsapp number',
    'whatsapp no',
    'whatsapp',
    'contact no',
    'mobile no',
    'mobile number',
    'phone number',
    'phone no',
    'phone',
    'mobile',
    'number',
    'tel',
    'cell',
    'ph',
  ],
  email: ['email address', 'email id', 'e mail', 'email', 'mail'],
  city: [
    'locality sector',
    'locality',
    'sector',
    'city',
    'location',
    'town',
    'area',
    'address',
    'place',
    'district',
    'state',
  ],
  niche: ['niche', 'category', 'course', 'subject', 'type', 'stream'],
  estimatedStudents: [
    'approx students',
    'student count',
    'estimated students',
    'students',
    'batch size',
    'strength',
    'size',
  ],
  source: ['lead source', 'source', 'channel', 'platform'],
  targetPlan: ['target plan', 'plan', 'package', 'tier'],
  expectedMrrInr: ['expected mrr', 'monthly value', 'mrr', 'value', 'price', 'budget', 'fee', 'amount'],
  notes: [
    'key courses timings',
    'courses timings',
    'follow up note',
    'followup note',
    'notes',
    'remarks',
    'comment',
    'comments',
    'description',
    'details',
  ],
};

const FIELD_PRIORITY: readonly LeadImportFieldKey[] = [
  'phone',
  'email',
  'coachingName',
  'ownerName',
  'city',
  'estimatedStudents',
  'niche',
  'source',
  'targetPlan',
  'expectedMrrInr',
  'notes',
];

const SHORT_EXACT_ONLY_ALIASES = new Set(['ph', 'no', 'tel', 'sir', 'mam', 'maam']);

function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scoreAliasMatch(normalizedHeader: string, alias: string): number {
  if (!normalizedHeader || !alias) return 0;
  if (normalizedHeader === alias) {
    return 1000 + alias.length;
  }
  if (SHORT_EXACT_ONLY_ALIASES.has(alias)) {
    return 0;
  }
  const wordRegex = new RegExp(`(?:^|\\s)${escapeRegex(alias)}(?:\\s|$)`);
  if (wordRegex.test(normalizedHeader)) {
    return 500 + alias.length;
  }
  return 0;
}

/**
 * Automatically maps spreadsheet header names to CRM lead fields.
 * Guarantees no two fields are mapped to the same header column.
 */
export function autoDetectColumnMap(headers: string[]): LeadColumnMap {
  const candidates: Array<{
    field: LeadImportFieldKey;
    header: string;
    score: number;
    priority: number;
  }> = [];

  for (const header of headers) {
    if (typeof header !== 'string') continue;
    const trimmed = header.trim();
    if (!trimmed) continue;
    const normalized = normalizeHeader(trimmed);
    if (!normalized) continue;

    for (let p = 0; p < FIELD_PRIORITY.length; p++) {
      const field = FIELD_PRIORITY[p];
      let bestScore = 0;
      for (const alias of FIELD_ALIASES[field]) {
        const s = scoreAliasMatch(normalized, alias);
        if (s > bestScore) {
          bestScore = s;
        }
      }
      if (bestScore > 0) {
        candidates.push({ field, header, score: bestScore, priority: p });
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.priority - b.priority;
  });

  const result: LeadColumnMap = {};
  const usedHeaders = new Set<string>();
  const usedFields = new Set<LeadImportFieldKey>();

  for (const candidate of candidates) {
    if (usedFields.has(candidate.field) || usedHeaders.has(candidate.header)) {
      continue;
    }
    result[candidate.field] = candidate.header;
    usedFields.add(candidate.field);
    usedHeaders.add(candidate.header);
  }

  return result;
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    if (Number.isInteger(value) && Math.abs(value) >= 1e9) {
      return value.toFixed(0);
    }
    return String(value).trim();
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value).trim();
}

export function parseStudentCount(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '').trim();
  const rangeMatch = cleaned.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    if (Number.isFinite(low) && Number.isFinite(high) && low >= 0 && high >= 0) {
      return Math.round((low + high) / 2);
    }
  }
  const numMatch = cleaned.match(/\d+/);
  if (!numMatch) return null;
  const parsed = Number(numMatch[0]);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

export function parseCurrencyNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s]/g, '').replace(/inr|rs\.?/gi, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

export function studentCountToSizeLabel(count: number | null, rawText?: string): string | null {
  if (rawText && rawText.trim()) {
    const lower = rawText.toLowerCase();
    if (
      lower.includes('+') ||
      lower.includes('-') ||
      lower.includes('–') ||
      lower.includes('multi')
    ) {
      return rawText.trim().slice(0, 80);
    }
  }
  if (count === null) return null;
  if (count >= 300) return '300+';
  if (count >= 100) return '100-300';
  return 'Under 100';
}

export function normalizeTargetPlanCode(raw?: string | null): string | null {
  if (!raw) return null;
  const normalized = raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!normalized) return null;
  if (normalized.includes('white')) return 'whitelabel';
  if (normalized.includes('flagship')) return 'flagship';
  if (normalized.includes('pro')) return 'pro';
  if (normalized.includes('starter') || normalized.includes('basic')) return 'starter';
  return null;
}

export interface ExtractedSheetTable {
  headers: string[];
  rows: Record<string, unknown>[];
  /** 1-based Excel row number where headers were detected. */
  headerRowNumber: number;
}

const HEADER_KEYWORD_RE =
  /\b(s\.?\s*no|sr\.?\s*no|institute|academy|coaching|center|centre|owner|founder|director|name|phone|mobile|whatsapp|contact|email|mail|city|locality|sector|area|address|location|course|courses|timings?|rating|reviews?|students?|notes?|remarks?|source|plan|mrr|distance)\b/i;

/**
 * Scans the top rows of a 2D worksheet matrix to automatically detect the real header row
 * (skipping merged title banners, subtitles, and blank spacer rows) and returns structured rows
 * with preserved 1-based Excel row numbers (`__rowNumber`).
 */
export function extractSheetTable(matrix: unknown[][]): ExtractedSheetTable {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    return { headers: [], rows: [], headerRowNumber: 1 };
  }

  const scanLimit = Math.min(matrix.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < scanLimit; i++) {
    const rawRow = Array.isArray(matrix[i]) ? matrix[i] : [];
    const nonEmptyCells = rawRow
      .map((cell) => cellToString(cell))
      .filter((text) => text.length > 0);

    if (nonEmptyCells.length === 0) continue;

    // A single wide merged title/banner cell should score poorly vs. a real multi-column header
    const distinctTexts = new Set(nonEmptyCells.map((t) => t.toLowerCase()));
    const shortTextCount = nonEmptyCells.filter((t) => t.length <= 50).length;
    const keywordMatches = nonEmptyCells.filter((t) => HEADER_KEYWORD_RE.test(t)).length;

    // Penalize rows that look like data (pure numbers or emails/URLs)
    const numericOrUrlCount = nonEmptyCells.filter(
      (t) => /^\d+(\.\d+)?$/.test(t) || /@|https?:\/\//i.test(t)
    ).length;

    const score =
      distinctTexts.size * 2 +
      shortTextCount +
      keywordMatches * 5 -
      numericOrUrlCount * 4;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const rawHeaderRow = Array.isArray(matrix[bestIdx]) ? matrix[bestIdx] : [];
  const colEntries: Array<{ colIdx: number; header: string }> = [];
  const seenHeaders = new Set<string>();

  for (let c = 0; c < rawHeaderRow.length; c++) {
    let text = cellToString(rawHeaderRow[c]);
    if (!text) continue;
    if (seenHeaders.has(text)) {
      let suffix = 2;
      while (seenHeaders.has(`${text} (${suffix})`)) suffix += 1;
      text = `${text} (${suffix})`;
    }
    seenHeaders.add(text);
    colEntries.push({ colIdx: c, header: text });
  }

  const headers = colEntries.map((e) => e.header);
  const rows: Record<string, unknown>[] = [];

  for (let r = bestIdx + 1; r < matrix.length; r++) {
    const rawRow = Array.isArray(matrix[r]) ? matrix[r] : [];
    const obj: Record<string, unknown> = { __rowNumber: r + 1 };
    let hasValue = false;
    for (const { colIdx, header } of colEntries) {
      const val = rawRow[colIdx] ?? '';
      obj[header] = val;
      if (cellToString(val) !== '') {
        hasValue = true;
      }
    }
    if (hasValue) {
      rows.push(obj);
    }
  }

  return {
    headers,
    rows,
    headerRowNumber: bestIdx + 1,
  };
}

/**
 * Splits cells containing multiple phone numbers (e.g. "092207 39819 / 099109 90859")
 * into a primary valid phone number and optional alternate valid phone numbers.
 */
export function extractPrimaryAndAltPhones(raw: unknown): {
  primary: string;
  alternates: string[];
} {
  const text = cellToString(raw);
  if (!text) return { primary: '', alternates: [] };

  const segments = text
    .split(/[\/,;\|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const validNormalized: string[] = [];
  const validDisplay: string[] = [];
  const seenDigits = new Set<string>();

  for (const seg of segments) {
    if (isValidLeadPhone(seg)) {
      const norm = normalizeLeadPhoneDigits(seg);
      if (!seenDigits.has(norm)) {
        seenDigits.add(norm);
        validNormalized.push(norm);
        validDisplay.push(seg);
      }
    }
  }

  if (validNormalized.length === 0) {
    return { primary: '', alternates: [] };
  }

  return {
    primary: validNormalized[0],
    alternates: validDisplay.slice(1),
  };
}

function isSummaryOrTotalRow(
  row: Record<string, unknown>,
  rawOwner: string,
  rawCoaching: string
): boolean {
  const checkTexts = [rawOwner, rawCoaching];
  for (const [k, v] of Object.entries(row)) {
    if (k === '__rowNumber') continue;
    const keyLower = k.toLowerCase();
    if (
      keyLower.includes('s.no') ||
      keyLower.includes('sr.') ||
      keyLower === 'no' ||
      keyLower === '#'
    ) {
      checkTexts.push(cellToString(v));
    }
  }
  for (const t of checkTexts) {
    const clean = t.trim().toLowerCase();
    if (!clean) continue;
    if (
      clean === 'total' ||
      clean === 'grand total' ||
      clean === 'summary' ||
      clean.startsWith('total /') ||
      /^\d+\s+(institutes?|academ(y|ies)|centers?|centres?|leads?)\s+found\*?$/i.test(clean)
    ) {
      return true;
    }
  }
  return false;
}

export function isValidLeadEmail(email: string): boolean {
  return email.length <= 160 && EMAIL_REGEX.test(email);
}

export function mapRawRowsToLeads(
  rows: Record<string, unknown>[],
  columnMap: LeadColumnMap,
  defaults?: LeadImportMapDefaults
): LeadImportMapResult {
  const validLeads: MappedLeadCandidate[] = [];
  const invalidRows: InvalidLeadRow[] = [];
  let emptyRowsSkipped = 0;

  const defaultSource =
    defaults?.defaultSource && defaults.defaultSource.trim()
      ? defaults.defaultSource.trim().slice(0, 80)
      : 'Excel Import';
  const defaultTemperature: SaasLeadTemperature = isValidLeadTemperature(defaults?.defaultTemperature)
    ? defaults.defaultTemperature
    : 'warm';
  const defaultStage: SaasLeadStage = isValidLeadStage(defaults?.defaultStage)
    ? defaults.defaultStage
    : 'new';

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowIndex =
      typeof row?.__rowNumber === 'number' && Number.isFinite(row.__rowNumber)
        ? row.__rowNumber
        : i + 2;

    if (!row || typeof row !== 'object') {
      emptyRowsSkipped += 1;
      continue;
    }

    const hasAnyValue = Object.entries(row).some(
      ([k, val]) => k !== '__rowNumber' && cellToString(val) !== ''
    );
    if (!hasAnyValue) {
      emptyRowsSkipped += 1;
      continue;
    }

    const rawOwner = columnMap.ownerName ? cellToString(row[columnMap.ownerName]) : '';
    const rawCoaching = columnMap.coachingName ? cellToString(row[columnMap.coachingName]) : '';
    const rawPhone = columnMap.phone ? cellToString(row[columnMap.phone]) : '';
    const rawEmail = columnMap.email ? cellToString(row[columnMap.email]).toLowerCase() : '';
    const rawCity = columnMap.city ? cellToString(row[columnMap.city]) : '';
    const rawNiche = columnMap.niche ? cellToString(row[columnMap.niche]) : '';
    const rawStudents = columnMap.estimatedStudents
      ? cellToString(row[columnMap.estimatedStudents])
      : '';
    const rawSource = columnMap.source ? cellToString(row[columnMap.source]) : '';
    const rawPlan = columnMap.targetPlan ? cellToString(row[columnMap.targetPlan]) : '';
    const rawMrr = columnMap.expectedMrrInr ? cellToString(row[columnMap.expectedMrrInr]) : '';
    const rawNotes = columnMap.notes ? cellToString(row[columnMap.notes]) : '';

    if (isSummaryOrTotalRow(row, rawOwner, rawCoaching)) {
      emptyRowsSkipped += 1;
      continue;
    }

    const extractedPhones = extractPrimaryAndAltPhones(rawPhone);
    const normalizedPhone = extractedPhones.primary;
    if (!rawPhone || !normalizedPhone) {
      invalidRows.push({
        rowIndex,
        reason: rawPhone ? 'Invalid phone number' : 'Missing phone number',
        rawPhone: rawPhone || undefined,
        rawName: rawOwner || rawCoaching || undefined,
      });
      continue;
    }

    const altPhoneNote =
      extractedPhones.alternates.length > 0
        ? `Alt phone: ${extractedPhones.alternates.join(', ')}`
        : '';
    const combinedNotes = [rawNotes, altPhoneNote].filter(Boolean).join(' | ');

    if (!rawOwner && !rawCoaching) {
      invalidRows.push({
        rowIndex,
        reason: 'Missing owner and coaching center name',
        rawPhone,
      });
      continue;
    }

    const ownerName = (rawOwner || rawCoaching).slice(0, 120);
    const coachingName = (rawCoaching || `${rawOwner} Academy`).slice(0, 160);

    if (ownerName.length < 2 || coachingName.length < 2) {
      invalidRows.push({
        rowIndex,
        reason: 'Owner / coaching name must be at least 2 characters',
        rawPhone,
        rawName: rawOwner || rawCoaching,
      });
      continue;
    }

    const email = rawEmail && isValidLeadEmail(rawEmail) ? rawEmail : null;
    const estimatedStudents = parseStudentCount(rawStudents);
    const studentSizeLabel = studentCountToSizeLabel(estimatedStudents, rawStudents);

    const estimated =
      studentSizeLabel !== null ? estimatePlanFromStudentSize(studentSizeLabel) : null;
    const normalizedPlan = normalizeTargetPlanCode(rawPlan);
    const targetPlan = normalizedPlan ?? estimated?.targetPlan ?? 'pro';

    const parsedMrr = parseCurrencyNumber(rawMrr);
    const expectedMrrInr =
      parsedMrr !== null
        ? parsedMrr
        : normalizedPlan !== null
          ? SAAS_PLAN_MRR_MAP[normalizedPlan] ?? 2999
          : estimated?.expectedMrrInr ?? SAAS_PLAN_MRR_MAP[targetPlan] ?? 2999;

    validLeads.push({
      rowIndex,
      ownerName,
      coachingName,
      phone: normalizedPhone,
      email,
      city: rawCity ? rawCity.slice(0, 100) : null,
      niche: rawNiche ? rawNiche.slice(0, 100) : 'Spoken English & IELTS',
      estimatedStudents,
      studentSizeLabel,
      source: (rawSource || defaultSource).slice(0, 80),
      stage: defaultStage,
      temperature: defaultTemperature,
      targetPlan,
      expectedMrrInr,
      notes: combinedNotes ? combinedNotes.slice(0, 2000) : null,
    });
  }

  return {
    validLeads,
    invalidRows,
    emptyRowsSkipped,
  };
}
