/**
 * Web Push: notifications on this device even when no Afterfive tab is open
 * (and on phones, when the browser/app is closed).
 *
 * Behind a flag: set NEXT_PUBLIC_WEB_PUSH=on (Vercel → Environment Variables)
 * and redeploy to switch it on.
 *
 * Backend contract (API guide → Push notifications):
 *   GET    /push/public-key           → { publicKey } (503 push_not_configured
 *                                       when the server has push off)
 *   POST   /me/push-subscriptions     { endpoint, keys: { p256dh, auth } }
 *                                       – upsert, re-sent on every app start
 *   DELETE /me/push-subscriptions     { endpoint } – on toggle-off and
 *                                       BEFORE /auth/revoke on logout
 * Push payload + tap routing: see public/sw.js
 *
 * Files:
 *   device.ts                  browser support, service worker, subscription
 *   subscription.ts            subscribe/unsubscribe with the API, logout
 *   use-push-notifications.ts  shared state + hook for the toggle and card
 *   push-sync.tsx              app-wide sync + notification-tap handling
 */
export { PUSH_ENABLED, type PushSupport } from "./device";
export {
  closePushNotifications,
  forgetPushDevice,
  pushActiveHere,
} from "./subscription";
export { usePushNotifications } from "./use-push-notifications";
export { PushSync } from "./push-sync";
