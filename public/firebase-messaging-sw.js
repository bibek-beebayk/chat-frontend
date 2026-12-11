// Activate new versions immediately instead of waiting for every tab to close.
self.addEventListener('install', function () {
    self.skipWaiting();
});

self.addEventListener('activate', function (event) {
    event.waitUntil(self.clients.claim());
});

// Must be registered before firebase.messaging() so it runs ahead of the SDK's
// own click handler, which focuses an open window without navigating it.
self.addEventListener('notificationclick', function (event) {
    event.stopImmediatePropagation();
    event.notification.close();

    // Notifications displayed by the FCM SDK keep their payload under FCM_MSG.
    const data = event.notification.data || {};
    const fcm = data.FCM_MSG || {};
    const link = (fcm.data && fcm.data.link) || (fcm.fcmOptions && fcm.fcmOptions.link) || data.link || '/';

    // Always open on this app's own origin, whatever domain the sender used.
    const parsed = new URL(link, self.location.origin);
    const url = self.location.origin + parsed.pathname + parsed.search + parsed.hash;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
            const client = clientList[0];
            if (!client) return self.clients.openWindow(url);
            if (client.url === url) return client.focus();
            return client.focus()
                .then(function (focused) { return focused.navigate(url); })
                .catch(function () { return self.clients.openWindow(url); });
        })
    );
});

importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js');

// Initialize Firebase
// TODO: Replace with your project's config
const firebaseConfig = {
    apiKey: "AIzaSyDMQQCGPet6Jlj8_RWzNPcFnCaeKVH8oQs",
    authDomain: "community-499908.firebaseapp.com",
    projectId: "community-499908",
    storageBucket: "community-499908.firebasestorage.app",
    messagingSenderId: "178215873544",
    appId: "1:178215873544:web:50fa4fa0360dc0eb51f5bd"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
    console.log('[firebase-messaging-sw.js] Received background message ', payload);
    // console.log("Payload content:", JSON.stringify(payload));

    // We rely on the OS (iOS/Android) to handle the 'notification' payload automatically.
    // Manually calling showNotification() here causes DUPLICATE notifications.
    // So we do NOTHING here, just log it.

    /*
    if (payload.notification) {
        return; 
    }
    const notificationTitle = payload.data.title || 'New Message';
    const notificationOptions = {
        body: payload.data.body,
        icon: payload.data.icon || '/logo.png',
        data: {
            link: payload.data.link || '/'
        }
    };
    self.registration.showNotification(notificationTitle, notificationOptions);
    */
});
