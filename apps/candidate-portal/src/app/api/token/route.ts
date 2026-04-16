import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:3001";

export async function POST(request: NextRequest) {
  const cookie = request.headers.get("cookie") || "";
  const body = await request.json();

  const res = await fetch(`${AUTH_SERVICE_URL}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({ error: "Auth service error" }));
  return NextResponse.json(data, { status: res.status });
}
