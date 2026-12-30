// The side panel, a tab and the background can all change the same list. This lets one after the other read and write
// it, so that nothing gets lost in between.
export async function alone<T>(name: string, what: () => Promise<T>): Promise<T> {
  let out!: T;
  await navigator.locks.request(name, async () => { out = await what(); });
  return out;
}
