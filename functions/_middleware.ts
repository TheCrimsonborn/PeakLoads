interface PagesContext {
  request: Request;
  next: () => Promise<Response>;
  env: { ASSETS: { fetch: (req: Request) => Promise<Response> } };
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, next, env } = context;
  const accept = request.headers.get('accept') || '';
  const url = new URL(request.url);

  if (
    request.method === 'GET' &&
    (url.pathname === '/' || url.pathname === '/index.html') &&
    accept.includes('text/markdown')
  ) {
    const mdRes = await env.ASSETS.fetch(new Request(new URL('/llms-full.txt', url.origin)));
    if (mdRes.ok) {
      const text = await mdRes.text();
      const approxTokens = Math.ceil(text.length / 4);
      return new Response(text, {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'x-markdown-tokens': String(approxTokens),
          'Vary': 'Accept',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
  }

  return next();
}
