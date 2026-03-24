import { NextRequest, NextResponse } from "next/server";

import { saveStrategy } from "@/lib/server/strategy-store";
import { isStrategyReport, normalizeStrategyReport } from "@/lib/strategy-types";

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      throw new Error("Request body must be an object.");
    }

    const candidate = body as { path?: unknown; strategy?: unknown };
    if (typeof candidate.path !== "string") {
      throw new Error("A target path is required.");
    }

    if (!isStrategyReport(candidate.strategy)) {
      throw new Error("The provided strategy payload is invalid.");
    }

    const path = await saveStrategy(
      candidate.path,
      normalizeStrategyReport(candidate.strategy),
    );
    return NextResponse.json({ path });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save strategy file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
