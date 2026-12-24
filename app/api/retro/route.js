import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();
    const items = db.prepare('SELECT * FROM retro_items ORDER BY votes DESC, created_at ASC').all();
    return NextResponse.json({ success: true, items });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const db = getDb();
    const body = await request.json();
    const content = (body.content || '').trim();
    if (!content) {
      return NextResponse.json({ success: false, error: 'Content required' }, { status: 400 });
    }

    const id = `ret-${Date.now()}`;
    const col = ['went_well', 'improve', 'action'].includes(body.column_key) ? body.column_key : 'went_well';
    const author = body.author_name || 'Balaji Palani';
    const sprintName = body.sprint_name || 'PLAT Sprint 42';

    db.prepare(`
      INSERT INTO retro_items (id, sprint_name, column_key, content, author_name, votes)
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(id, sprintName, col, content, author);

    const item = db.prepare('SELECT * FROM retro_items WHERE id = ?').get(id);
    return NextResponse.json({ success: true, item }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const db = getDb();
    const body = await request.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: 'Missing id' }, { status: 400 });
    }

    if (body.action === 'upvote') {
      db.prepare('UPDATE retro_items SET votes = votes + 1 WHERE id = ?').run(body.id);
    } else if (body.converted_issue_key !== undefined) {
      db.prepare('UPDATE retro_items SET converted_issue_key = ? WHERE id = ?').run(body.converted_issue_key, body.id);
    }

    const item = db.prepare('SELECT * FROM retro_items WHERE id = ?').get(body.id);
    return NextResponse.json({ success: true, item });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing id' }, { status: 400 });
    }
    db.prepare('DELETE FROM retro_items WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
