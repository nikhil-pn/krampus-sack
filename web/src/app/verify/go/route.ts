import { NextResponse, type NextRequest } from "next/server";
export function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  return NextResponse.redirect(new URL(/^\d+$/.test(id) ? `/verify/${id}` : "/verify", req.url));
}
