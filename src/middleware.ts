import { NextResponse, type NextRequest } from "next/server";
import { officialFrameHeadersForPath } from "@/lib/official-embed";

export function middleware(req: NextRequest) {
  const res = NextResponse.next();
  const headers = officialFrameHeadersForPath(req.nextUrl.pathname);
  for (const [key, value] of Object.entries(headers)) {
    res.headers.set(key, value);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|apple-touch-icon.png).*)"],
};
