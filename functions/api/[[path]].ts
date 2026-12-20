const API_ORIGIN = 'https://angela.nickvincentgultiano01.workers.dev';

export async function onRequest(context: { request: Request }): Promise<Response> {
  const { request } = context;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${API_ORIGIN}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(request.headers);
  headers.delete('host');

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
  }

  return fetch(targetUrl, init);
}
