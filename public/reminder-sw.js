/* No fetch handler, offline cache, user/session data or notification payload. */
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Meu Dinheirinho',{
  body:'Você tem uma atividade programada. Entre no aplicativo para conferir.',
  icon:'/icons/icon-192.png', tag:'activity-reminders', renotify:false,
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.openWindow('/'));
});
