import { NextResponse } from "next/server";

import { listStrategies } from "@/lib/server/strategy-store";

export async function GET() {
  try {
    const files = await listStrategies();
    return NextResponse.json({ files });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list strategy files.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
