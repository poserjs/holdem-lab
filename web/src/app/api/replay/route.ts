import { NextRequest, NextResponse } from "next/server";

import { replayStrategy } from "@/lib/server/strategy-store";
import { isStrategyReport, normalizeStrategyReport } from "@/lib/strategy-types";

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      throw new Error("Request body must be an object.");
    }

    const candidate = body as {
      hands?: unknown;
      seed?: unknown;
      strategy?: unknown;
    };

    if (!isStrategyReport(candidate.strategy)) {
      throw new Error("The provided strategy payload is invalid.");
    }

    const hands = Number(candidate.hands);
    const seed = Number(candidate.seed);

    if (!Number.isInteger(hands) || hands <= 0) {
      throw new Error("Hands must be a positive integer.");
    }

    if (!Number.isInteger(seed) || seed < 0) {
      throw new Error("Seed must be a non-negative integer.");
    }

    const replay = await replayStrategy(
      normalizeStrategyReport(candidate.strategy),
      hands,
      seed,
    );
    return NextResponse.json({ replay });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Replay failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
