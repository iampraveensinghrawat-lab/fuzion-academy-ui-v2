/**
 * Fuzion Academy - Enterprise File Upload Safety Engine
 * Validates magic bytes, size limits, dangerous payloads, and enforces storage isolation.
 */

import path from 'path';

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(raw || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const FILE_UPLOAD_LIMITS = {
  pdfMaxBytes: parsePositiveInt(process.env.MAX_PDF_UPLOAD_BYTES, 50 * 1024 * 1024), // 50MB
  htmlMaxBytes: parsePositiveInt(process.env.MAX_GAME_UPLOAD_BYTES, 15 * 1024 * 1024), // 15MB
};

// PDF magic signature: %PDF-
const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d];

// Binary executable magic headers to block completely
const BLOCKED_MAGIC_HEADERS = [
  [0x4d, 0x5a], // Windows PE/EXE (MZ)
  [0x7f, 0x45, 0x4c, 0x46], // Linux ELF
  [0xca, 0xfe, 0xba, 0xbe], // Mach-O / Java Class
  [0xfe, 0xed, 0xfa, 0xce], // Mach-O 32-bit
  [0xfe, 0xed, 0xfa, 0xcf], // Mach-O 64-bit
  [0x50, 0x4b, 0x03, 0x04], // ZIP / JAR / APK (unless explicitly handled)
];

/**
 * Validates PDF file content, magic bytes, and checks for binary tampering
 */
export function validatePdfContent(
  buffer: Buffer,
  declaredName?: string
): { valid: boolean; error?: string } {
  if (!buffer || buffer.length < 32) {
    return { valid: false, error: 'File is empty or corrupted (insufficient byte length).' };
  }

  if (buffer.length > FILE_UPLOAD_LIMITS.pdfMaxBytes) {
    const maxMb = (FILE_UPLOAD_LIMITS.pdfMaxBytes / (1024 * 1024)).toFixed(0);
    return { valid: false, error: `PDF file exceeds maximum allowed size of ${maxMb}MB.` };
  }

  // 1. Verify %PDF- Magic Bytes in the header
  const isPdf = PDF_MAGIC_BYTES.every((byte, idx) => buffer[idx] === byte);
  if (!isPdf) {
    return {
      valid: false,
      error: 'Invalid file signature: Content does not match authentic Adobe PDF specification.',
    };
  }

  // 2. Reject executable signatures disguised as PDF
  for (const sig of BLOCKED_MAGIC_HEADERS) {
    const matches = sig.every((b, i) => buffer[i] === b);
    if (matches) {
      return {
        valid: false,
        error: 'Security violation: Executable binary signatures detected in upload.',
      };
    }
  }

  // 3. Verify %%EOF marker near end of file and block active JS/Launch actions
  const tailSlice = buffer.subarray(Math.max(0, buffer.length - 2048)).toString('latin1');
  if (!tailSlice.includes('%%EOF')) {
    return {
      valid: false,
      error: 'Invalid or truncated PDF structure: missing %%EOF marker.',
    };
  }

  const latinContent = buffer.toString('latin1');
  if (
    /\/(?:JavaScript|JS|Launch|OpenAction|AA|RichMedia|SubmitForm|GoToR|ImportData|XFA)\b/i.test(
      latinContent
    )
  ) {
    return {
      valid: false,
      error: 'Security violation: active scripts or external launch actions inside PDFs are blocked.',
    };
  }

  // 4. Check for safe file extension if declared
  if (declaredName && !declaredName.toLowerCase().endsWith('.pdf')) {
    return { valid: false, error: 'File extension must strictly be .pdf' };
  }

  return { valid: true };
}

/**
 * Validates HTML5 Game file content, prevents server-side scripting injection
 */
export function validateHtmlGameContent(
  buffer: Buffer,
  declaredName?: string
): { valid: boolean; error?: string } {
  if (!buffer || buffer.length < 16) {
    return { valid: false, error: 'Game file is empty or corrupted.' };
  }

  if (buffer.length > FILE_UPLOAD_LIMITS.htmlMaxBytes) {
    const maxMb = (FILE_UPLOAD_LIMITS.htmlMaxBytes / (1024 * 1024)).toFixed(0);
    return { valid: false, error: `HTML game exceeds maximum allowed size of ${maxMb}MB.` };
  }

  // Block executable binaries disguised as HTML files
  for (const sig of BLOCKED_MAGIC_HEADERS) {
    if (buffer.length >= sig.length && sig.every((b, i) => buffer[i] === b)) {
      return {
        valid: false,
        error: 'Security violation: Executable binary signatures detected in upload.',
      };
    }
  }

  const content = buffer.toString('utf-8');

  // 1. Block Server-Side Scripting Injection payloads
  if (content.trimStart().startsWith('#!')) {
    return {
      valid: false,
      error: 'Security violation: Disallowed server-side scripting syntax detected in file.',
    };
  }

  const forbiddenPatterns = [
    /<\?php/i,
    /<\?=/i,
    /<%@/i,
    /<jsp:/i,
    /passthru\s*\(/i,
    /shell_exec\s*\(/i,
  ];

  for (const pattern of forbiddenPatterns) {
    if (pattern.test(content)) {
      return {
        valid: false,
        error: 'Security violation: Disallowed server-side scripting syntax detected in file.',
      };
    }
  }

  // 2. Verify basic HTML markup presence
  const hasHtmlMarkup =
    content.includes('<html') ||
    content.includes('<!DOCTYPE') ||
    content.includes('<body') ||
    content.includes('<script') ||
    content.includes('<canvas');

  if (!hasHtmlMarkup) {
    return {
      valid: false,
      error: 'File does not contain standard HTML5 interactive structure.',
    };
  }

  // 3. Extension check
  if (declaredName) {
    const lower = declaredName.toLowerCase();
    if (!lower.endsWith('.html') && !lower.endsWith('.htm')) {
      return { valid: false, error: 'File extension must be .html or .htm' };
    }
  }

  return { valid: true };
}

/**
 * Strips path traversal sequences, limits length, and creates a sanitized filename
 */
export function sanitizeUploadFilename(rawName: string, allowedExt: 'pdf' | 'html'): string {
  const base = path.basename(rawName).replace(/\.[^/.]+$/, '');
  const cleanBase = base.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 80);
  const ext = allowedExt === 'pdf' ? '.pdf' : '.html';
  return `${cleanBase || 'upload'}${ext}`;
}
