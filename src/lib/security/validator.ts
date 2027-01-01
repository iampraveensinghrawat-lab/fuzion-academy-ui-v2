/**
 * Fuzion Academy - Strict Schema Input Validation Engine
 * Enforces strict typing, length, format, regex, and rejects unknown properties.
 */

export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  errors?: string[];
}

// Regex patterns
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const PHONE_REGEX = /^\+?[0-9]{7,16}$/;
const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+\.(pdf|html|htm)$/i;

function getAllowedStorageHosts(): Set<string> {
  const hosts = new Set<string>(['fuzion-academy.vercel.app']);
  const envUrls = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SITE_URL];
  for (const raw of envUrls) {
    if (!raw?.trim()) continue;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.hostname) hosts.add(parsed.hostname.toLowerCase());
    } catch {
      // Ignore malformed env URL
    }
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    hosts.add(vercelUrl.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase());
  }
  if (process.env.NODE_ENV !== 'production') {
    hosts.add('localhost');
    hosts.add('127.0.0.1');
  }
  return hosts;
}

function isAuthorizedStorageUrl(rawUrl: string): { valid: boolean; reason?: string } {
  if (!rawUrl.startsWith('https://')) {
    return { valid: false, reason: 'fileUrl must be a secure HTTPS URL' };
  }
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') {
      return { valid: false, reason: 'fileUrl must be a secure HTTPS URL' };
    }
    const allowedHosts = getAllowedStorageHosts();
    if (!allowedHosts.has(u.hostname.toLowerCase())) {
      return { valid: false, reason: 'fileUrl origin is not an authorized cloud storage domain' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'fileUrl format is invalid' };
  }
}

export const VALID_ROLES = ['student', 'teacher', 'admin', 'parent'] as const;
export type UserRoleType = (typeof VALID_ROLES)[number];

export const VALID_GAME_CATEGORIES = [
  'Grammar',
  'Vocab',
  'Idioms',
  'Business',
  'Speaking',
  'Translation',
  'IELTS',
  'Fluency',
] as const;

const GAME_CATEGORY_ALIASES: Record<string, (typeof VALID_GAME_CATEGORIES)[number]> = {
  grammar: 'Grammar',
  'grammar & structure': 'Grammar',
  'grammar & tenses': 'Grammar',
  vocab: 'Vocab',
  vocabulary: 'Vocab',
  'vocabulary & words': 'Vocab',
  idioms: 'Idioms',
  'idioms & phrases': 'Idioms',
  'idioms & phrasal verbs': 'Idioms',
  business: 'Business',
  'business english': 'Business',
  speaking: 'Speaking',
  'speaking & roleplay': 'Speaking',
  translation: 'Translation',
  'hindi-to-english translation': 'Translation',
  ielts: 'IELTS',
  'ielts & exams': 'IELTS',
  'ielts speaking': 'IELTS',
  fluency: 'Fluency',
  'fluency sprint': 'Fluency',
};

export const VALID_CEFR_LEVELS = [
  'A1 Beginner',
  'A2 Elementary',
  'B1 Intermediate',
  'B2 Upper Intermediate',
  'C1 Advanced',
] as const;

export const VALID_MATERIAL_LEVELS = [
  'A1-A2',
  'B1-B2',
  'C1 Advanced',
  'All Levels',
  'Foundation',
  'Class 6-8',
  'Class 9-10',
  'Class 11-12',
  'Exam Prep',
] as const;

export const VALID_MATERIAL_CATEGORIES = [
  'Speaking & Discussion',
  'Grammar Practice',
  'Debates & Discussions',
  'Pronunciation & Phonetics',
  'ESL Games & Activities',
  'Mathematics',
  'Science',
  'Physics / Chemistry / Biology',
  'Social Studies',
  'Worksheets & Question Papers',
  'Chapter Notes',
  'Other',
] as const;

/**
 * Validates Login Input
 */
export function validateLoginInput(body: any): ValidationResult<{
  emailOrMobile: string;
  password: string;
  role: UserRoleType;
  academySlug?: string;
}> {
  const errors: string[] = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { success: false, errors: ['Request body must be a JSON object'] };
  }

  // Reject unexpected keys
  const allowedKeys = new Set(['emailOrMobile', 'password', 'role', 'academySlug']);
  for (const key of Object.keys(body)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unexpected property: "${key}" is not permitted`);
    }
  }

  // emailOrMobile
  if (typeof body.emailOrMobile !== 'string') {
    errors.push('emailOrMobile must be a string');
  } else {
    const val = body.emailOrMobile.trim();
    if (val.length < 3 || val.length > 100) {
      errors.push('emailOrMobile must be between 3 and 100 characters');
    } else if (!EMAIL_REGEX.test(val) && !PHONE_REGEX.test(val.replace(/\s+/g, ''))) {
      errors.push('emailOrMobile must be a valid email address or phone number');
    }
  }

  // password
  if (typeof body.password !== 'string') {
    errors.push('password must be a string');
  } else if (body.password.length < 1 || body.password.length > 128) {
    errors.push('password cannot be empty');
  }

  // role
  if (!VALID_ROLES.includes(body.role)) {
    errors.push(`role must be one of: ${VALID_ROLES.join(', ')}`);
  }

  // academySlug (optional multi-tenant portal identifier)
  let cleanAcademySlug: string | undefined;
  if (body.academySlug !== undefined && body.academySlug !== null && body.academySlug !== '') {
    if (typeof body.academySlug !== 'string') {
      errors.push('academySlug must be a string');
    } else {
      const slugVal = body.academySlug.trim().toLowerCase();
      if (slugVal.length > 80 || !/^[a-z0-9-]+$/.test(slugVal)) {
        errors.push('academySlug format is invalid');
      } else {
        cleanAcademySlug = slugVal;
      }
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      emailOrMobile: body.emailOrMobile.trim().toLowerCase(),
      password: body.password,
      role: body.role,
      ...(cleanAcademySlug ? { academySlug: cleanAcademySlug } : {}),
    },
  };
}

/**
 * Validates Signup Input
 */
export function validateSignupInput(body: any): ValidationResult<{
  name: string;
  email: string;
  password: string;
  role: UserRoleType;
  invitationCode?: string;
}> {
  const errors: string[] = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { success: false, errors: ['Request body must be a JSON object'] };
  }

  const allowedKeys = new Set(['name', 'email', 'password', 'role', 'invitationCode']);
  for (const key of Object.keys(body)) {
    if (!allowedKeys.has(key)) {
      errors.push(`Unexpected property: "${key}" is not permitted`);
    }
  }

  // name
  if (typeof body.name !== 'string') {
    errors.push('name must be a string');
  } else {
    const trimmed = body.name.trim();
    if (trimmed.length < 2 || trimmed.length > 70) {
      errors.push('name must be between 2 and 70 characters');
    }
  }

  // email
  if (typeof body.email !== 'string') {
    errors.push('email must be a string');
  } else {
    const trimmed = body.email.trim();
    if (!EMAIL_REGEX.test(trimmed) || trimmed.length > 100) {
      errors.push('email must be a valid email address under 100 characters');
    }
  }

  // password
  if (typeof body.password !== 'string') {
    errors.push('password must be a string');
  } else if (body.password.length < 6 || body.password.length > 128) {
    errors.push('password must be at least 6 characters');
  }

  // role
  if (!VALID_ROLES.includes(body.role)) {
    errors.push(`role must be one of: ${VALID_ROLES.join(', ')}`);
  }

  // invitationCode
  if (body.invitationCode !== undefined) {
    if (typeof body.invitationCode !== 'string') {
      errors.push('invitationCode must be a string');
    } else if (body.invitationCode.length > 50) {
      errors.push('invitationCode must be under 50 characters');
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      password: body.password,
      role: body.role,
      invitationCode: body.invitationCode ? body.invitationCode.trim() : undefined,
    },
  };
}

/**
 * Validates Forgot Password Input
 */
export function validateForgotPasswordInput(body: any): ValidationResult<{
  email: string;
  role?: UserRoleType;
}> {
  if (!body || typeof body !== 'object' || typeof body.email !== 'string') {
    return { success: false, errors: ['email must be a valid string'] };
  }
  const email = body.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email) || email.length > 100) {
    return { success: false, errors: ['Invalid email format'] };
  }
  const role =
    typeof body.role === 'string' && VALID_ROLES.includes(body.role as UserRoleType)
      ? (body.role as UserRoleType)
      : undefined;
  return { success: true, data: { email, role } };
}

/**
 * Validates Reset Password Input
 */
export function validateResetPasswordInput(body: any): ValidationResult<{
  token: string;
  newPassword: string;
}> {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') {
    return { success: false, errors: ['Request body must be a JSON object'] };
  }
  if (typeof body.token !== 'string' || body.token.length < 5 || body.token.length > 512) {
    errors.push('token must be between 5 and 512 characters');
  }
  if (typeof body.newPassword !== 'string' || body.newPassword.length < 6 || body.newPassword.length > 128) {
    errors.push('newPassword must be between 6 and 128 characters');
  }
  if (errors.length > 0) return { success: false, errors };
  return { success: true, data: { token: body.token.trim(), newPassword: body.newPassword } };
}

/**
 * Validates Study Material Metadata Input
 */
export function validateMaterialInput(
  body: any,
  isUpdate = false
): ValidationResult<{
  id?: string;
  title: string;
  fileName: string;
  fileUrl: string;
  level: string;
  category: string;
  description: string;
  targetBatch: string;
  watermarkEnabled: boolean;
}> {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') {
    return { success: false, errors: ['Request body must be a JSON object'] };
  }

  if (isUpdate && (typeof body.id !== 'string' || !body.id.trim())) {
    errors.push('id is required for updating study materials');
  }

  if (typeof body.title !== 'string' || body.title.trim().length < 2 || body.title.trim().length > 120) {
    errors.push('title must be between 2 and 120 characters');
  }

  if (typeof body.fileUrl !== 'string') {
    errors.push('fileUrl must be a secure HTTPS URL');
  } else {
    const check = isAuthorizedStorageUrl(body.fileUrl.trim());
    if (!check.valid && check.reason) {
      errors.push(check.reason);
    }
  }

  const level = body.level || 'A1-A2';
  if (!VALID_MATERIAL_LEVELS.includes(level as any)) {
    errors.push(`level must be one of: ${VALID_MATERIAL_LEVELS.join(', ')}`);
  }

  const category = body.category || 'Speaking & Discussion';
  if (!VALID_MATERIAL_CATEGORIES.includes(category as any)) {
    errors.push(`category must be one of: ${VALID_MATERIAL_CATEGORIES.join(', ')}`);
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 1000) {
    errors.push('description cannot exceed 1000 characters');
  }

  const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : `${body.title}.pdf`;
  if (!SAFE_FILENAME_REGEX.test(fileName)) {
    errors.push('fileName must have a valid .pdf extension and alphanumeric filename');
  }

  let targetBatch = 'All Batches';
  if (body.targetBatch !== undefined && body.targetBatch !== null && body.targetBatch !== '') {
    if (typeof body.targetBatch !== 'string') {
      errors.push('targetBatch must be a string');
    } else {
      const trimmedBatch = body.targetBatch.trim();
      if (trimmedBatch.length > 80) {
        errors.push('targetBatch cannot exceed 80 characters');
      } else {
        targetBatch = trimmedBatch || 'All Batches';
      }
    }
  }

  let watermarkEnabled = false;
  if (body.watermarkEnabled !== undefined && body.watermarkEnabled !== null) {
    if (typeof body.watermarkEnabled !== 'boolean') {
      errors.push('watermarkEnabled must be a boolean');
    } else {
      watermarkEnabled = body.watermarkEnabled;
    }
  }

  if (errors.length > 0) return { success: false, errors };

  return {
    success: true,
    data: {
      id: body.id?.trim(),
      title: body.title.trim(),
      fileName: fileName.replace(/[^a-zA-Z0-9._-]/g, '_'),
      fileUrl: body.fileUrl.trim(),
      level,
      category,
      description,
      targetBatch,
      watermarkEnabled,
    },
  };
}

/**
 * Validates HTML Game Metadata Input
 */
export function validateGameInput(
  body: any,
  isUpdate = false
): ValidationResult<{
  id?: string;
  title: string;
  category: string;
  cefrLevel: string;
  description: string;
  questionsCount: number;
  xpReward: number;
  fileUrl: string;
}> {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') {
    return { success: false, errors: ['Request body must be a JSON object'] };
  }

  if (isUpdate && (typeof body.id !== 'string' || !body.id.trim())) {
    errors.push('id is required for updating games');
  }

  if (typeof body.title !== 'string' || body.title.trim().length < 2 || body.title.trim().length > 150) {
    errors.push('title must be between 2 and 150 characters');
  }

  if (typeof body.fileUrl !== 'string' || !body.fileUrl.trim()) {
    errors.push('fileUrl is required');
  } else {
    const trimmedUrl = body.fileUrl.trim();
    const isInternalGamePath =
      (trimmedUrl.startsWith('/games/') || trimmedUrl.startsWith('/api/game-runner')) &&
      !trimmedUrl.includes('..');

    if (!isInternalGamePath) {
      const check = isAuthorizedStorageUrl(trimmedUrl);
      if (!check.valid) {
        errors.push(
          check.reason === 'fileUrl must be a secure HTTPS URL'
            ? 'fileUrl must be a secure HTTPS URL or internal /games/ path'
            : check.reason || 'fileUrl format is invalid'
        );
      }
    }
  }

  const rawCategory = typeof body.category === 'string' ? body.category.trim() : '';
  const category =
    GAME_CATEGORY_ALIASES[rawCategory.toLowerCase()] || rawCategory || 'Speaking';
  if (!VALID_GAME_CATEGORIES.includes(category as any)) {
    errors.push(`category must be one of: ${VALID_GAME_CATEGORIES.join(', ')}`);
  }

  const cefrLevel = body.cefrLevel || 'B1 Intermediate';
  if (!VALID_CEFR_LEVELS.includes(cefrLevel as any)) {
    errors.push(`cefrLevel must be one of: ${VALID_CEFR_LEVELS.join(', ')}`);
  }

  const questionsCount = parseInt(body.questionsCount, 10);
  if (isNaN(questionsCount) || questionsCount < 1 || questionsCount > 500) {
    errors.push('questionsCount must be an integer between 1 and 500');
  }

  const xpReward = parseInt(body.xpReward, 10);
  if (isNaN(xpReward) || xpReward < 5 || xpReward > 1000) {
    errors.push('xpReward must be an integer between 5 and 1000');
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 1000) {
    errors.push('description cannot exceed 1000 characters');
  }

  if (errors.length > 0) return { success: false, errors };

  return {
    success: true,
    data: {
      id: body.id?.trim(),
      title: body.title.trim(),
      category,
      cefrLevel,
      description,
      questionsCount,
      xpReward,
      fileUrl: body.fileUrl.trim(),
    },
  };
}

/**
 * Validates Quiz Creation Input
 */
export function validateQuizInput(body: any): ValidationResult<{
  title: string;
  url: string;
  batch: string;
  questions: number;
}> {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') {
    return { success: false, errors: ['Request body must be a JSON object'] };
  }

  if (typeof body.title !== 'string' || body.title.trim().length < 2 || body.title.trim().length > 120) {
    errors.push('title must be between 2 and 120 characters');
  }

  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (url) {
    if (url.length > 500) {
      errors.push('url cannot exceed 500 characters');
    } else {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') {
          errors.push('url must use secure https:// protocol');
        }
      } catch {
        errors.push('url must be a valid https:// URL');
      }
    }
  }

  const batch = typeof body.batch === 'string' && body.batch.trim() ? body.batch.trim() : 'All Batches';
  if (batch.length > 60) {
    errors.push('batch name cannot exceed 60 characters');
  }

  const questions = parseInt(body.questions, 10);
  if (isNaN(questions) || questions < 1 || questions > 200) {
    errors.push('questions count must be between 1 and 200');
  }

  if (errors.length > 0) return { success: false, errors };

  return {
    success: true,
    data: {
      title: body.title.trim(),
      url: url || 'https://gemini.google.com',
      batch,
      questions: isNaN(questions) ? 15 : questions,
    },
  };
}
