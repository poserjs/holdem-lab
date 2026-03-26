import { NextResponse } from "next/server";

import { normalizeGameId } from "@/lib/game-config";
import { listStrategies } from "@/lib/server/strategy-store";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const directory = searchParams.get("directory") ?? "/";
    const gameParam = searchParams.get("game");
    const game = gameParam ? normalizeGameId(gameParam) : undefined;
    const files = await listStrategies(directory, game);
    return NextResponse.json({ files });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list strategy files.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
