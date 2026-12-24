import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();
    const deployments = db.prepare('SELECT * FROM deployments').all();
    const pullRequests = db.prepare('SELECT * FROM pull_requests WHERE is_merged = 0 ORDER BY pr_number DESC').all();
    return NextResponse.json({ success: true, deployments, pullRequests });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const db = getDb();
    const body = await request.json();

    if (body.action === 'promote_production') {
      const staging = db.prepare("SELECT * FROM deployments WHERE environment = 'Staging'").get();
      const nextVer = staging?.version || 'v2.14.0';
      const by = body.deployed_by || 'Balaji Palani';
      const nowLabel = 'Deployed just now';
      db.prepare(`
        UPDATE deployments SET version = ?, status = 'Healthy', deployed_by = ?, deployed_at = ?
        WHERE environment = 'Production'
      `).run(nextVer, by, nowLabel);
      const deployments = db.prepare('SELECT * FROM deployments').all();
      return NextResponse.json({ success: true, deployments });
    }

    if (body.action === 'merge_pr' && body.id) {
      db.prepare('UPDATE pull_requests SET is_merged = 1 WHERE id = ?').run(body.id);
      const pullRequests = db.prepare('SELECT * FROM pull_requests WHERE is_merged = 0 ORDER BY pr_number DESC').all();
      return NextResponse.json({ success: true, pullRequests });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
