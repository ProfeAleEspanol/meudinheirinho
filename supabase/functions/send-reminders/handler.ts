// Web Push with an empty body and VAPID (RFC 8292). No task or child data
// is ever transmitted. The worker displays a fixed generic message.
const endpointPattern = /^https:\/\/(fcm\.googleapis\.com\/fcm\/send\/|updates\.push\.services\.mozilla\.com\/wpush\/v2\/|web\.push\.apple\.com\/)[A-Za-z0-9_.~:/%+-]+$/;
export function validEndpoint(endpoint:string):boolean {
 if(endpoint.length<40||endpoint.length>2048||!endpointPattern.test(endpoint))return false;
 try{
  const u=new URL(endpoint);
  return u.href===endpoint && !u.username&&!u.password&&!u.port&&!u.search&&!u.hash &&
    endpointPattern.test(u.href)&&!/%(?:2e|2f|5c|00|0a|0d)/i.test(u.pathname);
 }catch{return false;}
}
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const b64text=(text:string)=>b64(new TextEncoder().encode(text));
function unb64(text:string){return Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}

export async function createVapidSigner(jwk:JsonWebKey,subject:string){
 if(jwk.kty!=='EC'||jwk.crv!=='P-256'||!jwk.d||!jwk.x||!jwk.y||!/^https:\/\/[^\s]+$/.test(subject))throw new Error('Configuration invalid');
 const x=unb64(jwk.x),y=unb64(jwk.y);
 if(x.length!==32||y.length!==32)throw new Error('Configuration invalid');
 const raw=new Uint8Array(65);raw[0]=4;raw.set(x,1);raw.set(y,33);
 const publicKey=b64(raw);
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const cache=new Map<string,{authorization:string;expires:number}>();
 return async (endpoint:string,now=Date.now())=>{
  if(!validEndpoint(endpoint))throw new Error('Unsupported endpoint');
  const audience=new URL(endpoint).origin;
  const old=cache.get(audience);
  if(old&&old.expires>now+60*60_000)return old.authorization;
  const exp=Math.floor(now/1000)+2*60*60;
  const input=b64text(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+b64text(JSON.stringify({aud:audience,exp,sub:subject}));
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(input));
  const authorization='vapid t='+input+'.'+b64(new Uint8Array(signature))+', k='+publicKey;
  cache.set(audience,{authorization,expires:exp*1000});
  return authorization;
 };
}
export type PushAdmin={
 claim:()=>Promise<string[]>;
 validate:(attempt:string)=>Promise<string|null>;
 expire:(attempt:string)=>Promise<void>;
 send:(endpoint:string)=>Promise<number>;
};
async function constantEqual(a:string,b:string){
 const [ha,hb]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))));
 return new Uint8Array(ha).reduce((diff,v,i)=>diff|(v^new Uint8Array(hb)[i]),0)===0;
}
export async function handlePushRequest(req:Request,secret:string|undefined,enabled:boolean,admin:PushAdmin){
 if(req.method!=='POST')return new Response('Method not allowed',{status:405});
 if(!secret||secret.length<32||!await constantEqual(secret,req.headers.get('x-reminder-token')??''))return new Response('Unauthorized',{status:401});
 if(!enabled)return new Response('Disabled',{status:503});
 let ids:string[];
 try{ids=(await admin.claim()).slice(0,200);}catch{return new Response('Scheduler unavailable',{status:503});}
 const summary={claimed:ids.length,accepted:0,skipped:0,expired:0,failed:0};
 const start=Date.now();
 // At-most-once: claim is committed before the network call; no retries after ambiguous delivery.
 // Up to 8 requests concurrently and stop processing old jobs rather than delivering a burst.
 const sendOne=async(id:string)=>{
  if(Date.now()-start>20_000){summary.skipped++;return;}
  try{
   const endpoint=await admin.validate(id);
   if(!endpoint||!validEndpoint(endpoint)){summary.skipped++;return;}
   const status=await admin.send(endpoint);
   if(status===404||status===410){await admin.expire(id);summary.expired++;}
   else if(status>=200&&status<300)summary.accepted++;
   else summary.failed++;
  }catch{summary.failed++;}
 };
 for(let i=0;i<ids.length;i+=8)await Promise.all(ids.slice(i,i+8).map(sendOne));
 return Response.json(summary,{headers:{'Cache-Control':'no-store'}});
}
