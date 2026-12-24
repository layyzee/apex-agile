import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const spaceId = searchParams.get('space_id');

    const spaces = db.prepare(`
      SELECT * FROM spaces ORDER BY is_starred DESC, name ASC
    `).all();

    let pages;
    if (spaceId) {
      pages = db.prepare(`
        SELECT p.*, s.name as space_name, s.key as space_key
        FROM pages p
        JOIN spaces s ON p.space_id = s.id
        WHERE p.space_id = ?
        ORDER BY p.updated_at DESC
      `).all(spaceId);
    } else {
      pages = db.prepare(`
        SELECT p.*, s.name as space_name, s.key as space_key
        FROM pages p
        JOIN spaces s ON p.space_id = s.id
        ORDER BY p.updated_at DESC
      `).all();
    }

    return NextResponse.json({ success: true, spaces, pages });
  } catch (err) {
    console.error('GET /api/pages error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const db = getDb();
    const body = await request.json();

    if (body.kind === 'space') {
      const id = `spc-${Date.now()}`;
      const key = (body.key || body.name || 'SPACE')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 8) || `SP${Date.now().toString().slice(-3)}`;
      const name = (body.name || 'Untitled space').trim();
      const description = (body.description || '').trim();

      db.prepare(`
        INSERT INTO spaces (id, key, name, description, is_starred)
        VALUES (?, ?, ?, ?, 1)
      `).run(id, key, name, description);

      const space = db.prepare('SELECT * FROM spaces WHERE id = ?').get(id);
      return NextResponse.json({ success: true, space }, { status: 201 });
    }

    const id = `pg-${Date.now()}`;
    const spaceId = body.space_id || 'spc-plat';
    const parentId = body.parent_id || null;
    const title = (body.title || 'Untitled page').trim();
    const content = body.content || '';
    const status = body.status === 'draft' ? 'draft' : 'published';
    const templateType = body.template_type || 'blank';
    const authorName = body.author_name || 'Balaji Palani';
    const linkedIssueKeys = body.linked_issue_keys || '';

    db.prepare(`
      INSERT INTO pages (
        id, space_id, parent_id, title, content, status, template_type, author_name, linked_issue_keys
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, spaceId, parentId, title, content, status, templateType, authorName, linkedIssueKeys);

    const page = db.prepare(`
      SELECT p.*, s.name as space_name, s.key as space_key
      FROM pages p
      JOIN spaces s ON p.space_id = s.id
      WHERE p.id = ?
    `).get(id);

    return NextResponse.json({ success: true, page }, { status: 201 });
  } catch (err) {
    console.error('POST /api/pages error:', err);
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

    if (body.kind === 'space') {
      if (typeof body.is_starred === 'number' || typeof body.is_starred === 'boolean') {
        db.prepare('UPDATE spaces SET is_starred = ? WHERE id = ?').run(body.is_starred ? 1 : 0, body.id);
      }
      const space = db.prepare('SELECT * FROM spaces WHERE id = ?').get(body.id);
      return NextResponse.json({ success: true, space });
    }

    const existing = db.prepare('SELECT * FROM pages WHERE id = ?').get(body.id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Page not found' }, { status: 404 });
    }

    const title = body.title !== undefined ? body.title : existing.title;
    const content = body.content !== undefined ? body.content : existing.content;
    const status = body.status !== undefined ? body.status : existing.status;
    const isStarred = body.is_starred !== undefined ? (body.is_starred ? 1 : 0) : existing.is_starred;
    const linkedIssueKeys = body.linked_issue_keys !== undefined ? body.linked_issue_keys : existing.linked_issue_keys;

    db.prepare(`
      UPDATE pages
      SET title = ?, content = ?, status = ?, is_starred = ?, linked_issue_keys = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(title, content, status, isStarred, linkedIssueKeys, body.id);

    const page = db.prepare(`
      SELECT p.*, s.name as space_name, s.key as space_key
      FROM pages p
      JOIN spaces s ON p.space_id = s.id
      WHERE p.id = ?
    `).get(body.id);

    return NextResponse.json({ success: true, page });
  } catch (err) {
    console.error('PATCH /api/pages error:', err);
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

    db.prepare('DELETE FROM pages WHERE id = ? OR parent_id = ?').run(id, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/pages error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
