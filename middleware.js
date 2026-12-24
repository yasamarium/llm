const CUTOFF_MS = Date.UTC(2026, 11, 25, 18, 30, 0); // 2026-12-26 00:00:00 IST

export const config = {
  matcher: ["/birthday/simrans", "/birthday/simrans/:path*"],
};

export default function middleware() {
  if (Date.now() >= CUTOFF_MS) {
    return new Response("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  return new Response(null, {
    headers: {
      "x-middleware-next": "1",
    },
  });
}
