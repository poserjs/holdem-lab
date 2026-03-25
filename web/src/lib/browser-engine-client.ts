import type {
  EngineCommandRequest,
  EngineCommandResponse,
  EngineWorkerRequestMessage,
  EngineWorkerResponseMessage,
} from "@/lib/engine-types";

type PendingRequest = {
  reject: (reason?: unknown) => void;
  resolve: (value: EngineCommandResponse) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

class BrowserEngineWorkerClient {
  private static readonly requestTimeoutMs = 15_000;

  private nextRequestId = 0;

  private readonly pending = new Map<string, PendingRequest>();

  private worker: Worker | null = null;

  private readonly handleMessage = (event: MessageEvent<EngineWorkerResponseMessage>) => {
    const pending = this.pending.get(event.data.id);
    if (!pending) {
      return;
    }

    this.pending.delete(event.data.id);
    clearTimeout(pending.timeoutId);

    if (event.data.ok) {
      pending.resolve(event.data.response);
      return;
    }

    pending.reject(new Error(event.data.error));
  };

  private readonly handleError = (event: ErrorEvent) => {
    const reason = event.message || "Browser WASM worker failed.";
    this.rejectAll(new Error(reason));
  };

  private ensureWorker(): Worker {
    if (this.worker) {
      return this.worker;
    }

    if (typeof Worker === "undefined") {
      throw new Error("Browser WASM execution requires Web Worker support.");
    }

    const worker = new Worker(new URL("../workers/engine.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.addEventListener("message", this.handleMessage);
    worker.addEventListener("error", this.handleError);
    this.worker = worker;

    return worker;
  }

  async execute(request: EngineCommandRequest): Promise<EngineCommandResponse> {
    const worker = this.ensureWorker();
    const id = `${Date.now()}-${this.nextRequestId}`;
    this.nextRequestId += 1;

    return new Promise<EngineCommandResponse>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.rejectAll(
          new Error(
            `Browser WASM ${request.command} timed out waiting for a worker response.`,
          ),
        );
      }, BrowserEngineWorkerClient.requestTimeoutMs);

      this.pending.set(id, {
        resolve,
        reject,
        timeoutId,
      });

      const message: EngineWorkerRequestMessage = {
        id,
        request,
      };
      worker.postMessage(message);
    });
  }

  private rejectAll(error: Error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeoutId);
      pending.reject(error);
    }

    this.pending.clear();

    if (this.worker) {
      this.worker.removeEventListener("message", this.handleMessage);
      this.worker.removeEventListener("error", this.handleError);
      this.worker.terminate();
      this.worker = null;
    }
  }
}

let browserEngineWorkerClient: BrowserEngineWorkerClient | null = null;

export async function executeBrowserEngineCommand(
  request: EngineCommandRequest,
): Promise<EngineCommandResponse> {
  browserEngineWorkerClient ??= new BrowserEngineWorkerClient();
  return browserEngineWorkerClient.execute(request);
}
