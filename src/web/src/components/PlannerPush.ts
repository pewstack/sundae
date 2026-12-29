import type { CommunicationActions, PlannerResult } from '@sundae/app-planner/contracts';

async function registration() {
  const worker = await navigator.serviceWorker.register('/api/planner/push-worker');
  const pending = worker.installing ?? worker.waiting;
  if (!worker.active && pending) {
    const { promise, resolve, reject } = Promise.withResolvers<null>();
    pending.addEventListener('statechange', () => {
      if (pending.state === 'activated') {
        resolve(null);
      } else if (pending.state === 'redundant') {
        reject(new Error('Worker installation failed'));
      }
    });
    await promise;
  }
  return worker;
}

export async function changePlannerPush(
  actions: CommunicationActions,
  enable: boolean,
): Promise<PlannerResult> {
  if (
    !actions.pushKey ||
    !('PushManager' in window) ||
    !('serviceWorker' in navigator) ||
    !('Notification' in window)
  ) {
    return 'unavailable';
  }
  if (enable && (await Notification.requestPermission()) !== 'granted') {
    return 'unavailable';
  }
  const worker = await registration();
  const existing = await worker.pushManager.getSubscription();
  if (!enable) {
    return existing
      ? await actions.save({ type: 'unsubscribe', endpoint: existing.endpoint })
      : 'ok';
  }
  const subscription =
    existing ??
    (await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: actions.pushKey,
    }));
  const { keys } = subscription.toJSON();
  if (!keys?.auth || !keys.p256dh) {
    return 'failed';
  }
  return await actions.save({
    type: 'subscribe',
    device: { endpoint: subscription.endpoint, keys: { auth: keys.auth, p256dh: keys.p256dh } },
  });
}
