/* Service worker de Light Delay: precarga la app y muestra los avisos push (PR 7.2). */
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// La versión nueva espera hasta que la persona toque "Recargar" en el cartel (la app manda este mensaje).
self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** FCM manda mensajes de solo datos (titulo, texto, etiqueta, enlace); acá se arma la notificación. */
self.addEventListener('push', (evento) => {
  let carga = {};
  try {
    carga = evento.data ? evento.data.json() : {};
  } catch {
    return;
  }
  const d = carga.data ?? carga;
  if (!d.titulo) return;
  evento.waitUntil(
    self.registration.showNotification(d.titulo, {
      body: d.texto ?? '',
      tag: d.etiqueta ?? 'light-delay', // un aviso nuevo con la misma etiqueta reemplaza al anterior
      renotify: true,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      ...(d.imagen ? { image: d.imagen } : {}),
      data: { enlace: d.enlace ?? '/' },
    }),
  );
});

/** Tocar el aviso abre la app en la pestaña que corresponde (o enfoca la ya abierta). */
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = new URL(evento.notification.data?.enlace ?? '/', self.location.origin).href;
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas[0];
      if (abierta) {
        return abierta.navigate(destino).then((c) => (c ?? abierta).focus());
      }
      return self.clients.openWindow(destino);
    }),
  );
});
