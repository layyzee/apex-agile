import { sql } from "../../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../../lib/auth/require";
import { fireAutomation } from "../../../../../lib/suite";
import { canWrite } from "../../../../../lib/roles";
import { recordStatusHistory } from "../../../../../lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(req,{params}){const user=await requireUser();if(!user)return Response.json({error:"unauthenticated"},{status:401});const {id}=await params;const rows=await sql`select i.*,p.key as project_key,p.name as project_name from issues i join projects p on p.id=i.project_id where i.id=${id} limit 1`;if(!rows[0])return Response.json({error:"not_found"},{status:404});const role=await requireMembership(user.id,rows[0].workspace_id);if(!role)return Response.json({error:"forbidden"},{status:403});return Response.json({issue:rows[0]});}
export async function PATCH(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const rows = await sql`select i.workspace_id,i.project_id,i.sprint_id,i.key,i.title as old_title,i.description as old_description,i.blocked as old_blocked,i.priority as old_priority,i.type as old_type,i.status as old_status,i.points as old_points,p.key as project_key, p.name as project_name from issues i join projects p on p.id=i.project_id where i.id = ${id} limit 1`;
  if (!rows[0]) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, rows[0].workspace_id);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const status = /^[a-z][a-z0-9_]{0,39}$/.test(body.status||"") ? body.status : null;
  const title = body.title ? String(body.title).trim().slice(0, 200) : null;
  const blocked = typeof body.blocked === "boolean" ? body.blocked : null;
  const priority = ["critical", "high", "medium", "low"].includes(body.priority) ? body.priority : null;
  const type = ["story", "task", "bug", "epic"].includes(body.type) ? body.type : null;
  const points = Number.isFinite(body.points)
    ? Math.max(0, Math.min(100, Math.round(body.points))) : null;
  // description: absent -> keep (null coalesces), present -> set, "" clears.
  const description = "description" in body
    ? String(body.description ?? "").slice(0, 5000) : null;
  let sprintId=rows[0].sprint_id;
  if("sprint_id" in body){sprintId=body.sprint_id||null;if(sprintId){const sp=await sql`select id from sprints where id=${sprintId} and workspace_id=${rows[0].workspace_id} and project_id=${rows[0].project_id} limit 1`;if(!sp[0])return Response.json({error:"invalid_sprint"},{status:400});}}
  const updated = await sql`
    update issues set
      status = coalesce(${status}, status),
      title = coalesce(${title}, title),
      blocked = coalesce(${blocked}, blocked), sprint_id=${sprintId},
      priority = coalesce(${priority}, priority),
      type = coalesce(${type}, type),
      points = coalesce(${points}, points),
      description = coalesce(${description}, description),
      updated_at = now()
    where id = ${id}
    returning id, key, title, description, type, status, priority, points, blocked, labels, sprint_id, project_id, updated_at`;
  const changed=[]; const pairs=[["status",rows[0].old_status,status],["title",rows[0].old_title,title],["blocked",rows[0].old_blocked,blocked],["priority",rows[0].old_priority,priority],["type",rows[0].old_type,type],["points",rows[0].old_points,points],["sprint_id",rows[0].sprint_id,sprintId]]; for(const [k,oldV,newV] of pairs) if(newV!==null&&newV!==undefined&&String(oldV??"")!==String(newV??"")) changed.push(k); if("description" in body && String(rows[0].old_description||"")!==String(description||"")) changed.push("description");
  if(changed.length) { try{ await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id, detail) values (${rows[0].workspace_id}, ${user.id}, 'updated', 'issue', ${id}, ${JSON.stringify({key:rows[0].key,changed,from_status:rows[0].old_status,to_status:status||rows[0].old_status})}::jsonb)`; }catch{} }
  updated[0].project_key = rows[0].project_key; updated[0].project_name = rows[0].project_name;
  if(status&&status!==rows[0].old_status){try{await sql`insert into workspace_suite_items(id,workspace_id,kind,data,created_by) values(${crypto.randomUUID()},${rows[0].workspace_id},'transition',${JSON.stringify({issueId:id,issueKey:rows[0].key,projectKey:rows[0].project_key,projectId:rows[0].project_id,sprintId,from:rows[0].old_status,to:status,at:new Date().toISOString(),points:updated[0].points??rows[0].old_points??0,actor:user.name||user.email})}::jsonb,${user.id})`;}catch{}}
  if (status && status !== rows[0].old_status)
    await recordStatusHistory({ workspaceId: rows[0].workspace_id, issueId: id,
      issueKey: rows[0].key, fromStatus: rows[0].old_status, toStatus: status,
      source: "apex", actorUserId: user.id });
  const automation = status ? await fireAutomation(rows[0].workspace_id, "issue_transitioned", updated[0]) : [];
  return Response.json({ issue: updated[0], automation });
}

export async function DELETE(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const rows = await sql`select workspace_id,key,title from issues where id = ${id} limit 1`;
  if (!rows[0]) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, rows[0].workspace_id);
  if (!["owner", "admin", "scrum_master"].includes(role)) return Response.json({ error: "forbidden" }, { status: 403 });
  await sql`delete from issues where id = ${id}`;
  try{ await sql`insert into audit_log (workspace_id,actor_user_id,action,entity,entity_id,detail) values (${rows[0].workspace_id},${user.id},'deleted','issue',${id},${JSON.stringify({key:rows[0].key,title:rows[0].title})}::jsonb)`; }catch{}
  return Response.json({ ok: true });
}
