import { sql } from "../../../lib/neon";
import { createHash } from "crypto";
export const dynamic = "force-dynamic";
const ALLOWED = new Set(["https://layyzee.github.io","http://localhost","https://localhost","capacitor://localhost"]);
const hits = new Map();
function cors(req){const o=req.headers.get("origin")||"";return {"Access-Control-Allow-Origin":ALLOWED.has(o)?o:"https://layyzee.github.io","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"content-type,x-sync-code","Vary":"Origin"};}
function limited(req){const ip=(req.headers.get("x-forwarded-for")||"unknown").split(",")[0];const now=Date.now();const arr=(hits.get(ip)||[]).filter(t=>now-t<3600000);arr.push(now);hits.set(ip,arr);return arr.length>60;}
async function ensure(){await sql`create table if not exists sai_sync(code_hash text primary key,state jsonb not null,updated_at timestamptz not null default now())`;}
function hash(code){return createHash("sha256").update(code).digest("hex");}
export async function OPTIONS(req){return new Response(null,{status:204,headers:cors(req)});}
export async function GET(req){
  if(limited(req))return Response.json({error:"rate_limited"},{status:429,headers:cors(req)});
  const code=(req.headers.get("x-sync-code")||"").trim().toUpperCase();
  if(code.length<6)return Response.json({error:"code_required"},{status:400,headers:cors(req)});
  await ensure();
  const rows=await sql`select state,updated_at from sai_sync where code_hash=${hash(code)}`;
  if(!rows.length)return Response.json({found:false},{headers:cors(req)});
  return Response.json({found:true,state:rows[0].state,updated_at:rows[0].updated_at},{headers:cors(req)});
}
export async function POST(req){
  if(limited(req))return Response.json({error:"rate_limited"},{status:429,headers:cors(req)});
  const code=(req.headers.get("x-sync-code")||"").trim().toUpperCase();
  if(code.length<6)return Response.json({error:"code_required"},{status:400,headers:cors(req)});
  const body=await req.json().catch(()=>null);
  if(!body||typeof body.state!=="object")return Response.json({error:"state_required"},{status:400,headers:cors(req)});
  if(JSON.stringify(body.state).length>262144)return Response.json({error:"too_large"},{status:413,headers:cors(req)});
  await ensure();
  await sql`insert into sai_sync(code_hash,state,updated_at) values(${hash(code)},${JSON.stringify(body.state)}::jsonb,now()) on conflict(code_hash) do update set state=excluded.state,updated_at=now()`;
  return Response.json({ok:true,updated_at:new Date().toISOString()},{headers:cors(req)});
}
