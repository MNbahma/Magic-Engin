type Listener<T> = (payload: T) => void;

/** Small typed event bus. Subscriptions return an unsubscribe function. */
export class EventBus<Events extends object> {
  private listeners = new Map<keyof Events, Set<Listener<unknown>>>();

  on<K extends keyof Events>(event: K, listener: Listener<Events[K]>) {
    const group = this.listeners.get(event) ?? new Set<Listener<unknown>>();
    group.add(listener as Listener<unknown>);
    this.listeners.set(event, group);
    return () => this.off(event, listener);
  }

  once<K extends keyof Events>(event: K, listener: Listener<Events[K]>) {
    let unsubscribe = () => {};
    unsubscribe = this.on(event, (payload) => {
      unsubscribe();
      listener(payload);
    });
    return unsubscribe;
  }

  off<K extends keyof Events>(event: K, listener: Listener<Events[K]>) {
    const group = this.listeners.get(event);
    if (!group) return;
    group.delete(listener as Listener<unknown>);
    if (!group.size) this.listeners.delete(event);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]) {
    const group = this.listeners.get(event);
    if (!group) return;
    for (const listener of [...group]) (listener as Listener<Events[K]>)(payload);
  }

  clear() { this.listeners.clear(); }
  listenerCount<K extends keyof Events>(event: K) { return this.listeners.get(event)?.size ?? 0; }
}
