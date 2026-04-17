import { NextRequest, NextResponse } from "next/server";

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:3001";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cookie = request.headers.get("cookie") || "";

  const res = await fetch(`${AUTH_SERVICE_URL}/applications`, {
    headers: {
      Cookie: cookie,
    },
  });

  const data = await res.json().catch(() => ({ error: "Auth service error" }));
  return NextResponse.json(data, { status: res.status });
}
