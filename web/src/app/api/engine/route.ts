import { NextRequest, NextResponse } from "next/server";

import { parseEngineCommandRequest } from "@/lib/engine-types";
import { executeEngineCommand } from "@/lib/server/engine";

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const engineRequest = parseEngineCommandRequest(body);
    const response = await executeEngineCommand(engineRequest);
    return NextResponse.json({ response });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Engine execution failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
