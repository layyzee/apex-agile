import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const body = await request.json();
    const mode = body?.mode || 'refine_issue';
    const requirement = String(body?.requirement || '').trim().slice(0, 3000);
    if (!requirement) {
      return NextResponse.json({ aiUsed: false, reason: 'Input is required' }, { status: 400 });
    }

    // Proxy through FlowPulse's secured Vercel Groq endpoint so no extra env var setup is required
    const endpoint = 'https://flow-pulse-one.vercel.app/api/specforge';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://apex-agile.vercel.app',
      },
      body: JSON.stringify({ mode, requirement }),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return NextResponse.json({ aiUsed: false, reason: err.message }, { status: 500 });
  }
}
