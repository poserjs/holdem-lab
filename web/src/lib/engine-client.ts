import { executeBrowserEngineCommand } from "@/lib/browser-engine-client";
import { fetchJson } from "@/lib/http";
import type {
  EngineBackend,
  EngineCommandRequest,
  EngineCommandResponse,
} from "@/lib/engine-types";
import { saveStrategy } from "@/lib/strategy-storage";

type EngineResponseEnvelope = {
  response: EngineCommandResponse;
  error?: string;
};

function assertMatchingResponse(
  request: EngineCommandRequest,
  response: EngineCommandResponse,
) {
  if (request.command !== response.command) {
    throw new Error("Engine response did not match the request command.");
  }
}

export async function executeEngineCommand(
  backend: EngineBackend,
  request: EngineCommandRequest,
): Promise<EngineCommandResponse> {
  if (backend === "browser-wasm") {
    const response = await executeBrowserEngineCommand(request);
    assertMatchingResponse(request, response);

    if (response.command === "replay") {
      return response;
    }

    const path = await saveStrategy(response.path, response.strategy);
    return {
      ...response,
      path,
    };
  }

  const data = await fetchJson<EngineResponseEnvelope>("/api/engine", {
    method: "POST",
    body: JSON.stringify(request),
  });
  assertMatchingResponse(request, data.response);
  return data.response;
}
