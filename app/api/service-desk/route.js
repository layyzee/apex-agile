import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();
    const requests = db.prepare('SELECT * FROM service_requests ORDER BY sla_urgent DESC, created_at DESC').all();
    return NextResponse.json({ success: true, requests });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const db = getDb();
    const body = await request.json();
    const title = (body.title || '').trim();
    if (!title) {
      return NextResponse.json({ success: false, error: 'Title is required' }, { status: 400 });
    }

    const num = Math.floor(910 + (Date.now() % 900));
    const id = `itsd-${Date.now()}`;
    const key = `ITSD-${num}`;

    db.prepare(`
      INSERT INTO service_requests (id, key, title, reporter, reporter_email, sla, sla_urgent, status, category, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      key,
      title,
      body.reporter || 'Balaji Palani',
      body.reporter_email || 'balajinia@gmail.com',
      body.sla || '4h left',
      body.sla_urgent ? 1 : 0,
      'Investigating',
      body.category || 'incidents',
      body.description || ''
    );

    const created = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(id);
    return NextResponse.json({ success: true, request: created }, { status: 201 });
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

    const existing = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(body.id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
    }

    const status = body.status !== undefined ? body.status : existing.status;
    const replyNote = body.reply_note !== undefined ? body.reply_note : existing.reply_note;
    const slaUrgent = status === 'Resolved' ? 0 : existing.sla_urgent;

    db.prepare(`
      UPDATE service_requests SET status = ?, reply_note = ?, sla_urgent = ? WHERE id = ?
    `).run(status, replyNote, slaUrgent, body.id);

    const updated = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(body.id);
    return NextResponse.json({ success: true, request: updated });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
