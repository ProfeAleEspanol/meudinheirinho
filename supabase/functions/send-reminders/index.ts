import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { createVapidSigner, handlePushRequest, validEndpoint } from './handler.ts';

// No request payload is accepted; only the dedicated cron token can initiate processing.
// Do not use the public project key as the token or log endpoint URLs or provider responses.
let signer: Awaited<ReturnType<typeof createVapidSigner>> | undefined;
Deno.serve(async req=>{
 try{
  const enabled=Deno.env.get('PUSH_ENABLED')==='true';
  const token=Deno.env.get('PUSH_CRON_TOKEN');
  const url=Deno.env.get('SUPABASE_URL');
  const key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')??'{}').default;
  const jwk=Deno.env.get('PUSH_VAPID_PRIVATE_JWK');
  const subject=Deno.env.get('PUSH_VAPID_SUBJECT');
  if(!url||typeof key!=='string'||!key.startsWith('sb_secret_')||!jwk||!subject)
   return new Response('Unavailable',{status:503});
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  return await handlePushRequest(req,token,enabled,{
   async claim(){
    signer??=await createVapidSigner(JSON.parse(jwk),subject);
    const {data,error}=await client.rpc('claim_push_due');
    if(error||!Array.isArray(data))throw new Error('Unavailable');
    return data.map((d:{attempt_id:string})=>d.attempt_id);
   },
   async validate(attempt){
    const {data,error}=await client.rpc('validate_push_attempt',{p_attempt:attempt});
    if(error)throw new Error('Unavailable');return typeof data==='string'?data:null;
   },
   async expire(attempt){
    const {error}=await client.rpc('expire_push_device',{p_attempt:attempt});if(error)throw new Error('Unavailable');
   },
   async send(endpoint){
    if(!validEndpoint(endpoint))throw new Error('Invalid endpoint');
    signer??=await createVapidSigner(JSON.parse(jwk),subject);
    const result=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{
     Authorization:await signer(endpoint),TTL:'60',Urgency:'normal',Topic:'activity-reminders',
    }});
    await result.body?.cancel().catch(()=>{});return result.status;
   },
  });
 }catch{return new Response('Unavailable',{status:503});}
});
