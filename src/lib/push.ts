import {Platform} from 'react-native';
import {supabase} from './supabase';
// Only the public P-256 key is shipped in the bundle; never the private JWK.
export function publicPushKey():Uint8Array<ArrayBuffer>|null{
 const value=process.env.EXPO_PUBLIC_VAPID_KEY?.trim();
 if(!value||!/^[A-Za-z0-9_-]{87}$/.test(value))return null;
 try{
  const bytes=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  return bytes.length===65&&bytes[0]===4?bytes:null;
 }catch{return null;}
}
export function pushSupported(){
 return Platform.OS==='web'&&typeof window!=='undefined'&&window.isSecureContext&&
  'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
}
export async function preparePush(){
 if(!pushSupported())return null;
 await navigator.serviceWorker.register('/reminder-sw.js',{scope:'/'});
 return await navigator.serviceWorker.ready;
}
export async function deviceRegistered(registration:ServiceWorkerRegistration){
 const existing=await registration.pushManager.getSubscription();
 if(!existing||!supabase)return false;
 const {data,error}=await supabase.rpc('push_device_registered',{p_endpoint:existing.endpoint});
 if(error)throw new Error('Falha na consulta');
 return data===true;
}
// Must be called from an explicit user gesture after registration is ready.
export async function activateDevice(registration:ServiceWorkerRegistration){
 const key=publicPushKey();
 if(!key||!pushSupported()||!supabase)return 'Notificações indisponíveis neste dispositivo.';
 if(Notification.permission==='denied')return 'Os avisos foram bloqueados. Revise as permissões do site no navegador.';
 // Request permission synchronously before the first awaited operation.
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')return 'Permissão não concedida. Sua agenda continua funcionando.';
 let existing:PushSubscription|null=null;
 let created=false;
 try{
  existing=await registration.pushManager.getSubscription();
  if(existing){
   // A subscription may belong to an earlier signed-in account. Do not silently reassign.
   const old=await supabase.rpc('push_device_registered',{p_endpoint:existing.endpoint});
   if(old.error)throw new Error('Unavailable');
   if(old.data===true)return null;
   const removed=await existing.unsubscribe();
   if(!removed)throw new Error('Unavailable');
   existing=null;
  }
  existing=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  created=true;
  const {data,error}=await supabase.rpc('register_push_device',{p_endpoint:existing.endpoint});
  if(error||data!==true)throw new Error('Registration rejected');
  return null;
 }catch{
  if(created&&existing){await existing.unsubscribe().catch(()=>false);
   await supabase.rpc('unregister_push_device',{p_endpoint:existing.endpoint}).then(()=>{},()=>{});
  }
  return 'Não foi possível ativar os avisos. Confira a liberação dos pais, a conexão e as permissões do aparelho.';
 }
}
// Remove only the current browser subscription and its server mapping. Calling
// from logout also handles an already-blocked account and a previous browser user.
export async function stopDevice():Promise<boolean>{
 if(!pushSupported()||!supabase)return true;
 try{
  const reg=await navigator.serviceWorker.getRegistration('/');
  const existing=await reg?.pushManager.getSubscription();
  if(!existing)return true;
  let serverRemoved=false,browserRemoved=false;
  try{const {data,error}=await supabase.rpc('unregister_push_device',{p_endpoint:existing.endpoint});serverRemoved=!error&&data===true;}catch{}
  try{browserRemoved=await existing.unsubscribe();}catch{}
  return serverRemoved||browserRemoved;
 }catch{return false;}
}
