import { NextRequest, NextResponse } from "next/server";

import { optimizeStrategy } from "@/lib/server/strategy-store";
import { isStrategyReport, normalizeStrategyReport } from "@/lib/strategy-types";

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      throw new Error("Request body must be an object.");
    }

    const candidate = body as {
      path?: unknown;
      iterations?: unknown;
      strategy?: unknown;
    };

    if (typeof candidate.path !== "string") {
      throw new Error("A strategy path is required.");
    }

    if (!isStrategyReport(candidate.strategy)) {
      throw new Error("The provided strategy payload is invalid.");
    }

    const iterations = Number(candidate.iterations);
    if (!Number.isInteger(iterations) || iterations <= 0) {
      throw new Error("Iterations must be a positive integer.");
    }

    const path = await optimizeStrategy(
      normalizeStrategyReport(candidate.strategy),
      candidate.path,
      iterations,
    );

    return NextResponse.json({ path });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Optimization failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
