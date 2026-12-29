import {validEndpoint} from './handler.ts';
export type DeviceTestAdmin={
 authenticate:(token:string)=>Promise<string|null>;
 claim:(actor:string,endpoint:string)=>Promise<string|null>;
 send:(endpoint:string)=>Promise<number>;
};
export async function handleDeviceTest(req:Request,allowedOrigin:string,admin:DeviceTestAdmin){
 const origin=req.headers.get('origin');
 // The browser sends the current endpoint only. No names, child IDs, tasks or other device endpoints.
 const headers={'Access-Control-Allow-Origin':allowedOrigin,'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type, x-push-test',
  'Vary':'Origin','Cache-Control':'no-store'};
 const reply=(status:number,code:string)=>Response.json({code},{status,headers});
 if(origin!==null&&origin!==allowedOrigin)return new Response('Origin denied',{status:403});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('x-push-test')!=='1')return reply(405,'method');
 const token=req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
 if(!token||token.length>8192)return reply(401,'unauthorized');
 try{
  const actor=await admin.authenticate(token);
  if(!actor)return reply(401,'unauthorized');
  const raw=await req.text();
  if(raw.length>4096)return reply(400,'invalid');
  let input:unknown;
  try{input=JSON.parse(raw);}catch{return reply(400,'invalid');}
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!('endpoint' in input)||typeof input.endpoint!=='string'||!validEndpoint(input.endpoint))return reply(400,'invalid');
  const endpoint=await admin.claim(actor,input.endpoint);
  if(!endpoint||endpoint!==input.endpoint)return reply(403,'not_allowed_or_wait');
  const status=await admin.send(endpoint);
  if(status===404||status===410)return reply(410,'expired');
  if(status<200||status>=300)return reply(502,'provider_rejected');
  // Provider acceptance is not proof of display or delivery.
  return reply(200,'accepted');
 }catch{return reply(503,'unavailable');}
}
