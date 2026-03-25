import { NextResponse } from "next/server";

import { listStrategies } from "@/lib/server/strategy-store";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const directory = searchParams.get("directory") ?? "/";
    const files = await listStrategies(directory);
    return NextResponse.json({ files });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list strategy files.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
