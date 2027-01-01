interface AssetsBinding {
  fetch: (request: Request | string) => Promise<Response>;
}

export interface Env {
  ASSETS: AssetsBinding;
  BACKEND_ORIGIN?: string;
}

const PROXY_PREFIXES = ['/api/', '/media/'];
const PROXY_EXACT = new Set(['/api', '/robots.txt', '/sitemap.xml']);

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function shouldProxy(pathname: string): boolean {
  if (PROXY_EXACT.has(pathname)) return true;
  return PROXY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function buildUpstreamUrl(requestUrl: URL, backendOrigin: string): URL {
  const parsed = new URL(backendOrigin.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported BACKEND_ORIGIN protocol');
  }
  return new URL(`${parsed.origin}${requestUrl.pathname}${requestUrl.search}`);
}

async function proxyToBackend(request: Request, requestUrl: URL, env: Env): Promise<Response> {
  const origin = (env.BACKEND_ORIGIN || '').trim();
  if (!origin) {
    return jsonResponse(
      {
        error:
          'BACKEND_ORIGIN is not configured on this Cloudflare Worker. Set BACKEND_ORIGIN to your deployed Node.js VYRAAN backend URL (hosting server.ts, PostgreSQL, Sharp, Firebase Admin, and Gemini API) in Cloudflare Dashboard -> Workers & Pages -> Settings -> Variables and Secrets.',
      },
      503
    );
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = buildUpstreamUrl(requestUrl, origin);
  } catch {
    return jsonResponse(
      { error: 'BACKEND_ORIGIN is not a valid http/https URL. Example: https://vyraan-api.onrender.com' },
      500
    );
  }

  const headers = new Headers(request.headers);
  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp && !headers.has('x-forwarded-for')) {
    headers.set('x-forwarded-for', clientIp);
  }
  headers.set('x-forwarded-host', requestUrl.host);
  headers.set('x-forwarded-proto', requestUrl.protocol.replace(':', ''));
  headers.delete('host');

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  try {
    const upstreamRes = await fetch(upstreamUrl.toString(), {
      method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });

    const responseHeaders = new Headers(upstreamRes.headers);
    const contentType = (responseHeaders.get('content-type') || '').toLowerCase();
    if (requestUrl.pathname === '/api' || requestUrl.pathname.startsWith('/api/')) {
      if (contentType.includes('text/event-stream')) {
        responseHeaders.set('Cache-Control', 'no-cache, no-store, no-transform');
        responseHeaders.set('X-Accel-Buffering', 'no');
      } else {
        responseHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        responseHeaders.set('Pragma', 'no-cache');
        responseHeaders.set('Expires', '0');
      }
    }
    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Upstream connection failed';
    console.error('[VYRAAN Worker Proxy Error]', upstreamUrl.pathname, detail);
    return jsonResponse(
      {
        error: 'Unable to reach the VYRAAN Node.js backend API right now. Please try again shortly.',
      },
      502
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Proxy all API, media (Sharp WebP/thumbnails), robots.txt, and sitemap.xml to the Node.js backend
    if (shouldProxy(pathname)) {
      return proxyToBackend(request, url, env);
    }

    // 2. Redirect legacy admin path cleanly
    if (pathname === '/vyraan-control' || pathname.startsWith('/vyraan-control/')) {
      return Response.redirect(new URL('/admin', url.origin).toString(), 302);
    }

    // 3. Serve SPA static assets built into ./dist
    const assetRes = await env.ASSETS.fetch(request);

    // 4. Protect /admin responses from indexing and caching
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      const headers = new Headers(assetRes.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }

    return assetRes;
  },
};
