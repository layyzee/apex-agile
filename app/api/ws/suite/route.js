import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { ensureSuiteTable, SUITE_KINDS } from "../../../../lib/suite";
export const dynamic="force-dynamic";
const clean=(d)=>{ if(!d||typeof d!=="object"||Array.isArray(d)) return {}; const s=JSON.stringify(d); return s.length>20000?{}:d; };
export async function GET(req){
 const user=await requireUser(); if(!user) return Response.json({error:"unauthenticated"},{status:401});
 const u=new URL(req.url); const ws=u.searchParams.get("workspace_id")||""; const kind=u.searchParams.get("kind")||"";
 if(!ws) return Response.json({error:"workspace_id_required"},{status:400});
 const role=await requireMembership(user.id,ws); if(!role) return Response.json({error:"forbidden"},{status:403});
 // GET never runs DDL: a missing table reads as empty. Transition history
 // is excluded from the unfiltered list (bootstrap aggregates it instead);
 // ask for kind=transition explicitly to read it raw.
 let rows=[];
 try{
  rows=kind&&SUITE_KINDS.includes(kind)
   ? await sql`select id,kind,data,created_at,updated_at from workspace_suite_items where workspace_id=${ws} and kind=${kind} order by updated_at desc limit 300`
   : await sql`select id,kind,data,created_at,updated_at from workspace_suite_items where workspace_id=${ws} and kind<>'transition' order by updated_at desc limit 500`;
 }catch(e){ if(e?.code!=="42P01") throw e; }
 return Response.json({items:rows});
}
export async function POST(req){
 const user=await requireUser(); if(!user) return Response.json({error:"unauthenticated"},{status:401});
 const body=await req.json().catch(()=>({})); const ws=String(body.workspace_id||""); const kind=String(body.kind||"");
 if(!ws||!SUITE_KINDS.includes(kind)||kind==="automation_log") return Response.json({error:"workspace_id_and_kind_required"},{status:400});
 const role=await requireMembership(user.id,ws); if(!role||role==="viewer") return Response.json({error:"forbidden"},{status:403});
 await ensureSuiteTable(); const id=crypto.randomUUID(); const data=clean(body.data);
 const rows=await sql`insert into workspace_suite_items(id,workspace_id,kind,data,created_by) values(${id},${ws},${kind},${JSON.stringify(data)}::jsonb,${user.id}) returning id,kind,data,created_at,updated_at`;
 return Response.json({item:rows[0]},{status:201});
}
export async function PATCH(req){
 const user=await requireUser(); if(!user) return Response.json({error:"unauthenticated"},{status:401});
 const body=await req.json().catch(()=>({})); const id=String(body.id||""); if(!id) return Response.json({error:"id_required"},{status:400});
 await ensureSuiteTable();
 const cur=await sql`select workspace_id,kind,data from workspace_suite_items where id=${id} limit 1`;
 if(!cur[0]) return Response.json({error:"not_found"},{status:404});
 const role=await requireMembership(user.id,cur[0].workspace_id); if(!role||role==="viewer") return Response.json({error:"forbidden"},{status:403});
 const data={...(cur[0].data||{}),...clean(body.data)};
 const rows=await sql`update workspace_suite_items set data=${JSON.stringify(data)}::jsonb,updated_at=now() where id=${id} returning id,kind,data,created_at,updated_at`;
 return Response.json({item:rows[0]});
}
export async function DELETE(req){
 const user=await requireUser(); if(!user) return Response.json({error:"unauthenticated"},{status:401});
 const id=new URL(req.url).searchParams.get("id")||""; if(!id) return Response.json({error:"id_required"},{status:400});
 await ensureSuiteTable();
 const cur=await sql`select workspace_id from workspace_suite_items where id=${id} limit 1`;
 if(!cur[0]) return Response.json({error:"not_found"},{status:404});
 const role=await requireMembership(user.id,cur[0].workspace_id); if(!role||role==="viewer") return Response.json({error:"forbidden"},{status:403});
 await sql`delete from workspace_suite_items where id=${id}`;
 return Response.json({ok:true});
}
