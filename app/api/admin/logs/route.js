import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();
    const issueEvents = db.prepare(`
      SELECT h.id, h.actor as actor, h.field_changed as action, h.old_value, h.new_value, h.changed_at as timestamp, i.key as target
      FROM issue_history h
      LEFT JOIN issues i ON h.issue_id = i.id
      ORDER BY h.changed_at DESC
      LIMIT 25
    `).all();

    const pageEvents = db.prepare(`
      SELECT id, author_name as actor, 'updated page' as action, '' as old_value, status as new_value, updated_at as timestamp, title as target
      FROM pages
      ORDER BY updated_at DESC
      LIMIT 10
    `).all();

    const logs = [...issueEvents, ...pageEvents]
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 20);

    return NextResponse.json({ success: true, logs });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
