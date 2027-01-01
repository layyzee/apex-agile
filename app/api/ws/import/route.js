import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite } from "../../../../lib/roles";
import { previewImport } from "../../../../lib/csv";
import { writeAudit } from "../../../../lib/audit";
import { recordStatusHistory } from "../../../../lib/integrations";
export const dynamic = "force-dynamic";
// POST {workspace_id, csv, mapping?, project_key?} commit import to backlog.
export async function POST(req){
 const user=await requireUser(); if(!user) return Response.json({error:"unauthenticated"},{status:401});
 const body=await req.json().catch(()=>({})); const ws=String(body.workspace_id||"");
 if(!ws) return Response.json({error:"workspace_id_required"},{status:400});
 const role=await requireMembership(user.id,ws); if(!canWrite(role)) return Response.json({error:"forbidden",detail:"viewer/guest roles are read-only"},{status:403});
 const csv=typeof body.csv==="string"?body.csv:""; if(!csv.trim()) return Response.json({error:"csv_required"},{status:400});
 if(new TextEncoder().encode(csv).length>512*1024) return Response.json({error:"csv_too_large"},{status:413});
 const result=previewImport(csv,{mapping:body.mapping||null,previewLimit:5000,errorLimit:100});
 if(result.error) return Response.json({error:result.error},{status:400});
 const projects=await sql`select id,key,name from projects where workspace_id=${ws} order by case key when 'NW' then 1 else 2 end,created_at`;
 if(!projects.length) return Response.json({error:"no_project"},{status:400});
 const byKey=new Map(projects.map(p=>[p.key,p])); const counters=new Map();
 for(const p of projects){const m=await sql`select coalesce(max((regexp_match(key,'-(\\d+)$'))[1]::int),100) as n from issues where workspace_id=${ws} and project_id=${p.id}`;counters.set(p.id,Math.max(100,Number(m[0].n)||100));}
 let imported=0; const keys=[];
 for(const r of result.preview){
   if(!r.title||!r.valid) continue;
   const p=byKey.get(r.project_key)||projects[0]; const n=counters.get(p.id)+1; counters.set(p.id,n); const key=`${p.key}-${n}`;
   const labels=Array.isArray(r.labels)?r.labels.slice(0,8):[];
   const labelSql=`{${labels.map(x=>`"${String(x).replaceAll('"','').slice(0,60)}"`).join(",")}}`;
   try{
     const ins=await sql`insert into issues(workspace_id,project_id,sprint_id,key,title,description,type,status,priority,points,blocked,labels,reporter_user_id,assignee_user_id) values(${ws},${p.id},null,${key},${r.title},${r.description||"Imported from CSV."},${["story","bug","task","epic"].includes(r.type)?r.type:"story"},${r.status||"todo"},${["critical","high","medium","low"].includes(r.priority)?r.priority:"medium"},${r.points},false,${labelSql}::text[],${user.id},${user.id}) returning id,status`;
     // Imported status is recorded as arriving now, source 'import' —
     // never backdated to the source system's history.
     await recordStatusHistory({workspaceId:ws,issueId:ins[0].id,issueKey:key,fromStatus:null,toStatus:ins[0].status,source:"import",actorUserId:user.id});
     imported++; keys.push(key);
   }catch(e){ if(e?.code!=="23505") throw e; }
 }
 await writeAudit(ws,user.id,"imported","workspace",ws,{imported,source:result.source});
 return Response.json({ok:true,imported,keys:keys.slice(0,20),valid_rows:result.valid_rows,invalid_rows:result.invalid_rows,errors:result.errors},{status:201});
}
