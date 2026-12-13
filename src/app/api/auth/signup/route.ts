import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      error:
        'Direct signup endpoint is deprecated. Please register through the portal signup page.',
    },
    { status: 410 }
  );
}
