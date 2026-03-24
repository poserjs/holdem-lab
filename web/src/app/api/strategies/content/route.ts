import { NextRequest, NextResponse } from "next/server";

import { loadStrategy } from "@/lib/server/strategy-store";

export async function GET(request: NextRequest) {
  const relativePath = request.nextUrl.searchParams.get("path") ?? "";

  try {
    const strategy = await loadStrategy(relativePath);
    return NextResponse.json({ strategy });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load strategy file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
