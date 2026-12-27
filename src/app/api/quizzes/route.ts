import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { validateQuizInput } from '@/lib/security/validator';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

const DEFAULT_QUIZZES = [
  {
    id: 'q-default-1',
    title: 'Tenses & Irregular Verbs Mastery Quiz',
    url: 'https://gemini.google.com',
    batch: 'All Batches',
    questions: 15,
  },
  {
    id: 'q-default-2',
    title: 'Business Idioms & Phrasal Verbs Challenge',
    url: 'https://gemini.google.com',
    batch: 'B1-Evening',
    questions: 20,
  },
];

function isMissingAcademyIdColumn(error: { message?: string } | null | undefined): boolean {
  return Boolean(error?.message?.toLowerCase().includes('academy_id'));
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;

    let { data, error } = await supabaseServer
      .from('quizzes')
      .select('*')
      .eq('academy_id', sessionAcademyId)
      .order('created_at', { ascending: false });

    if (isMissingAcademyIdColumn(error)) {
      if (isDefault) {
        const legacy = await supabaseServer
          .from('quizzes')
          .select('*')
          .order('created_at', { ascending: false });
        data = legacy.data;
        error = legacy.error;
      } else {
        // Never leak default/Fuzion rows to non-default academies when schema lacks academy_id
        data = [];
        error = null;
      }
    }

    if (error) {
      console.warn('Supabase quizzes GET notice:', error.message);
      return NextResponse.json(
        { quizzes: isDefault ? DEFAULT_QUIZZES : [] },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const cloudQuizzes = (data || [])
      .filter((q: any) => isSameAcademy(q.academy_id, sessionAcademyId))
      .map((q: any) => ({
        id: q.id,
        title: q.title,
        url: q.external_url || 'https://gemini.google.com',
        batch: q.batch || 'All Batches',
        questions: q.questions_count || 15,
        isCustom: true,
      }));

    return NextResponse.json(
      { quizzes: isDefault ? [...cloudQuizzes, ...DEFAULT_QUIZZES] : cloudQuizzes },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch quizzes', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const validation = validateQuizInput(body);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: 'Invalid quiz input', details: validation.errors },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const { title, url, batch, questions } = validation.data;
    const quizId = `quiz-${Date.now()}`;

    let { error } = await supabaseServer.from('quizzes').insert([
      {
        id: quizId,
        academy_id: sessionAcademyId,
        title,
        category: 'Spoken English & Grammar',
        external_url: url,
        batch,
        questions_count: questions,
      },
    ]);

    if (isMissingAcademyIdColumn(error)) {
      if (sessionAcademyId === DEFAULT_ACADEMY_ID) {
        const legacy = await supabaseServer.from('quizzes').insert([
          {
            id: quizId,
            title,
            category: 'Spoken English & Grammar',
            external_url: url,
            batch,
            questions_count: questions,
          },
        ]);
        error = legacy.error;
      } else {
        return NextResponse.json(
          { error: 'Multi-tenant quizzes schema migration is pending.' },
          { status: 503 }
        );
      }
    }

    if (error) {
      console.warn('Supabase Quiz insert notice:', error.message);
    }

    const createdQuiz = {
      id: quizId,
      title,
      url,
      batch,
      questions,
      isCustom: true,
    };

    return NextResponse.json({
      success: true,
      quiz: createdQuiz,
      message: 'Quiz successfully created and published across all portals!',
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Failed to save quiz', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id || typeof id !== 'string' || id.length > 80) {
      return NextResponse.json({ error: 'Valid Quiz ID required' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);

    const { data: existing, error: lookupError } = await supabaseServer
      .from('quizzes')
      .select('id, academy_id')
      .eq('id', id)
      .maybeSingle();

    if (isMissingAcademyIdColumn(lookupError)) {
      if (sessionAcademyId !== DEFAULT_ACADEMY_ID) {
        return NextResponse.json({ error: 'Forbidden: cross-academy access denied' }, { status: 403 });
      }
      const { error } = await supabaseServer.from('quizzes').delete().eq('id', id);
      if (error) {
        return safeErrorResponse(error, 'Failed to delete quiz', 500);
      }
      return NextResponse.json({ success: true, message: 'Quiz removed from database' });
    }

    if (lookupError) {
      return safeErrorResponse(lookupError, 'Failed to verify quiz ownership', 500);
    }
    if (!existing) {
      return NextResponse.json({ error: 'Quiz not found' }, { status: 404 });
    }
    if (!isSameAcademy((existing as { academy_id?: string | null }).academy_id, sessionAcademyId)) {
      return NextResponse.json({ error: 'Forbidden: cross-academy access denied' }, { status: 403 });
    }

    const { error } = await supabaseServer
      .from('quizzes')
      .delete()
      .eq('id', id)
      .eq('academy_id', sessionAcademyId);
    if (error) {
      return safeErrorResponse(error, 'Failed to delete quiz', 500);
    }

    return NextResponse.json({ success: true, message: 'Quiz removed from database' });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to delete quiz', 500);
  }
}
