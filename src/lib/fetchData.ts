// 同一会话内缓存已加载的 JSON（含进行中的请求），避免来回切换日期/周期时重复请求
const cache = new Map<string, Promise<unknown>>();

export function fetchJSON<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit) return hit as Promise<T>;

  const promise = (async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${url}`);
    }
    return (await res.json()) as T;
  })();

  cache.set(url, promise);
  // 失败的请求不缓存，允许下次重试
  promise.catch(() => cache.delete(url));
  return promise as Promise<T>;
}
