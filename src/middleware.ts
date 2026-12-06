import { NextResponse, type NextRequest } from "next/server";

/** Barreira inicial (sem acesso ao banco): exige cookie de sessão nas rotas internas. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/app") && !req.cookies.get("isa_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/app/:path*"] };
