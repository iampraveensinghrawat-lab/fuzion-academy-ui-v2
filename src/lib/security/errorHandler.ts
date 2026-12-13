/**
 * Fuzion Academy - Enterprise Safe Error Handling & Anti-Information Leakage Engine
 * Prevents stack traces, database internals, and filesystem paths from reaching clients.
 */

import { NextResponse } from 'next/server';

export interface ApiErrorResponse {
  error: string;
  code?: string;
  details?: string[];
  referenceId?: string;
}

/**
 * Sanitizes any error and returns a secure HTTP response.
 * Server logs complete diagnostics while clients receive safe, generic messages.
 */
export function safeErrorResponse(
  error: unknown,
  fallbackMessage = 'An internal error occurred. Please try again later.',
  status = 500,
  details?: string[]
): NextResponse<ApiErrorResponse> {
  const referenceId = `ERR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  // Full diagnostic logging server-side only
  console.error(`[SecureServerError] [Ref: ${referenceId}]`, {
    timestamp: new Date().toISOString(),
    status,
    error: error instanceof Error ? error.stack || error.message : error,
    details,
  });

  // Client-safe response formatting
  let clientMessage = fallbackMessage;

  // Allow explicit client-safe 4xx messages while stripping potential internal leaks
  if (status < 500 && error instanceof Error && error.message) {
    const rawMsg = error.message;
    const lowerMsg = rawMsg.toLowerCase();
    // Check if the message contains sensitive keywords (case-insensitive)
    const containsSensitiveData =
      lowerMsg.includes('postgres') ||
      lowerMsg.includes('supabase') ||
      lowerMsg.includes('sql') ||
      lowerMsg.includes('syntax') ||
      lowerMsg.includes('database') ||
      lowerMsg.includes('\\') ||
      lowerMsg.includes('/node_modules/') ||
      lowerMsg.includes('password') ||
      lowerMsg.includes('token') ||
      lowerMsg.includes('jwt') ||
      lowerMsg.includes('key');

    if (!containsSensitiveData) {
      clientMessage = rawMsg;
    }
  }

  return NextResponse.json(
    {
      error: clientMessage,
      referenceId,
      ...(details && details.length > 0 ? { details } : {}),
    },
    { status }
  );
}
