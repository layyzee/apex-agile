import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite } from "../../../../lib/roles";

export const dynamic = "force-dynamic";

// GET ?workspace_id= -> sprints in the workspace. Members only.
// Lets seeded/server sprint history (e.g. the demo workspace) drive
// Reports velocity instead of a browser-local overlay alone.
export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const rows = await sql`
    select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, created_at
    from sprints where workspace_id = ${workspaceId}
    order by starts_on nulls last, created_at`;
  return Response.json({ sprints: rows });
}

export async function POST(req){const user=await requireUser();if(!user)return Response.json({error:"unauthenticated"},{status:401});const b=await req.json().catch(()=>({}));const ws=String(b.workspace_id||"");const role=await requireMembership(user.id,ws);if(!canWrite(role))return Response.json({error:"forbidden"},{status:403});const name=String(b.name||"").trim().slice(0,80);if(!name)return Response.json({error:"name_required"},{status:400});const proj=b.project_id?await sql`select id,key,name from projects where id=${b.project_id} and workspace_id=${ws} limit 1`:await sql`select id,key,name from projects where workspace_id=${ws} order by case key when 'NW' then 1 else 2 end,created_at limit 1`;if(!proj[0])return Response.json({error:"no_project"},{status:400});const rows=await sql`insert into sprints(workspace_id,project_id,name,goal,state,starts_on,ends_on) values(${ws},${proj[0].id},${name},${String(b.goal||"No goal set").slice(0,300)},'planned',current_date+7,current_date+20) returning id,workspace_id,project_id,name,goal,state,starts_on,ends_on,created_at`;rows[0].project_key=proj[0].key;rows[0].project_name=proj[0].name;return Response.json({sprint:rows[0]},{status:201});}
export async function PATCH(req){const user=await requireUser();if(!user)return Response.json({error:"unauthenticated"},{status:401});const b=await req.json().catch(()=>({}));const id=String(b.id||"");const state=["planned","active","completed"].includes(b.state)?b.state:null;if(!id||!state)return Response.json({error:"id_and_state_required"},{status:400});const cur=await sql`select * from sprints where id=${id} limit 1`;if(!cur[0])return Response.json({error:"not_found"},{status:404});const role=await requireMembership(user.id,cur[0].workspace_id);if(!canWrite(role))return Response.json({error:"forbidden"},{status:403});let returned=0;if(state==="active"){await sql`update sprints set state='completed' where workspace_id=${cur[0].workspace_id} and project_id=${cur[0].project_id} and state='active' and id<>${id}`;}if(state==="completed"){const r=await sql`update issues set sprint_id=null,updated_at=now() where sprint_id=${id} and status<>'done' returning id`;returned=r.length;}const rows=await sql`update sprints set state=${state},goal=coalesce(${b.goal?String(b.goal).slice(0,300):null},goal),name=coalesce(${b.name?String(b.name).trim().slice(0,80):null},name) where id=${id} returning id,workspace_id,project_id,name,goal,state,starts_on,ends_on,created_at`;return Response.json({sprint:rows[0],returned});}
