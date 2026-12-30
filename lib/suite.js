import { sql } from "./neon";
// "transition" rows are the issue status history (seeded demo history plus
// live status changes logged by the client). They live in the suite table
// so CFD / control-chart data needs no extra migration; bootstrap returns
// them aggregated, never mixed into the regular suite payload.
export const SUITE_KINDS=["service","incident","automation","automation_log","workflow","issue_type","transition","github","slack","billing_profile","attachment","automation_template"];
// billing_profile holds GST/billing identity: owner/admin only to read or
// write, and it is excluded from bootstrap/search/export-for-non-admins so
// viewer/guest members never receive it. Canonical billing/integration
// settings live in workspace_settings (lib/settings.js); these kinds exist
// for UI settings cards that already speak suite items.
export const SENSITIVE_SUITE_KINDS=["billing_profile"];
// DDL runs at most once per server process (write paths only; GET routes
// and bootstrap never call this — a missing table reads as empty there).
let suiteTableReady=null;
export function ensureSuiteTable(){
 if(!suiteTableReady){
  suiteTableReady=(async()=>{
   await sql`create table if not exists workspace_suite_items(
    id text primary key, workspace_id text not null, kind text not null,
    data jsonb not null default '{}'::jsonb, created_by text,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
   await sql`create index if not exists idx_suite_ws_kind on workspace_suite_items(workspace_id,kind,updated_at desc)`;
  })().catch((e)=>{ suiteTableReady=null; throw e; });
 }
 return suiteTableReady;
}
// Fire enabled automation rules for an issue event; log every firing honestly.
export async function fireAutomation(workspaceId,event,issue){
 try{
  await ensureSuiteTable();
  const rules=await sql`select id,data from workspace_suite_items where workspace_id=${workspaceId} and kind='automation'`;
  const fired=[];
  for(const r of rules){
   const d=r.data||{}; if(d.enabled===false) continue;
   if(d.when && d.when!==event) continue;
   if(d.projectKey && issue.project_key && d.projectKey!==issue.project_key) continue;
   // If condition: field equals value (priority/type/status/title contains)
   if(d.ifField && d.ifValue){
     const actual=String(issue[d.ifField]??"").toLowerCase();
     if(!actual.includes(String(d.ifValue).toLowerCase())) continue;
   }
   let actionResult="logged";
   // Then actions that mutate the issue server-side
   if(d.thenAction==="set_priority" && ["critical","high","medium","low"].includes(d.thenValue)){
     await sql`update issues set priority=${d.thenValue},updated_at=now() where id=${issue.id}`; actionResult=`priority set to ${d.thenValue}`;
   } else if(d.thenAction==="set_blocked"){
     await sql`update issues set blocked=true,updated_at=now() where id=${issue.id}`; actionResult="marked blocked";
   } else if(d.thenAction==="add_comment"){
     actionResult=`comment noted: ${String(d.thenValue||"").slice(0,200)}`;
   }
   const logId=crypto.randomUUID();
   const logData={ruleId:r.id,ruleName:d.name||"Automation",event,issueKey:issue.key||"",issueId:issue.id,action:d.thenAction||"log",result:actionResult,at:new Date().toISOString(),projectKey:d.projectKey||issue.project_key||null,projectName:d.projectName||issue.project_name||null};
   await sql`insert into workspace_suite_items(id,workspace_id,kind,data) values(${logId},${workspaceId},'automation_log',${JSON.stringify(logData)}::jsonb)`;
   fired.push(logData);
  }
  return fired;
 }catch(e){ console.error("automation fire failed",e?.message); return []; }
}
