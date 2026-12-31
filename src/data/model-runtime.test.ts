import { test, expect } from "nsh/test";
import { ensureDir, removePath, writeTextFile } from "./io.js";
import { createModelRuntime as createModelRuntimeImpl } from "./model-runtime.js";

const createModelRuntime = (options: any): any => createModelRuntimeImpl(options);
const encoder = new TextEncoder();

function sseResponse(chunks: Uint8Array[], onCancel?: () => void): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
    cancel() { onCancel?.(); },
  });
  return { ok: true, status: 200, body } as unknown as Response;
}

async function collect(stream: AsyncIterable<any>) {
  const events: any[] = [];
  let text = "";
  for await (const event of stream) {
    events.push(event);
    if (event.type === "text-delta") text += event.text;
  }
  return { text, events };
}

async function withTempSettings<T>(providers: any[], fn: (settingsFile: string) => Promise<T>): Promise<T> {
  const dir = `/tmp/planar-model-rt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const file = `${dir}/settings.json`;
  await ensureDir(dir);
  await writeTextFile(file, JSON.stringify({ providers }));
  try {
    return await fn(file);
  } finally {
    await removePath(dir, { recursive: true, force: true });
  }
}

const demoProvider = {
  id: "custom:demo",
  name: "Demo",
  baseURL: "http://127.0.0.1:9/v1",
  apiKey: "test-key-123",
  models: [{ id: "m1", name: "M1", enabled: true }],
};

test("字符串分片逐段产出 text-delta，[DONE] 立即收尾且全流只有一个 finish", async () => {
  let cancelled = false;
  const firstPart = [
    'data: {"choices":[{"delta":{"content":"第一段"}}]}',
    "",
    'data: {"choices":[{"delta":{"content":"第二段"},"finish_reason":"stop"}]}',
    "",
    "data: [DONE]",
    "",
    "",
  ].join("\n");
  const extra = 'data: {"choices":[{"delta":{"content":"绝不应读到"}}]}\n\n';
  let readCalls = 0;
  const fetchImpl = async () => {
    const a = encoder.encode(firstPart);
    const b = encoder.encode(extra);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(a);
        controller.enqueue(b);
        controller.close();
      },
      cancel() { cancelled = true; },
    });
    const getReader = body.getReader.bind(body);
    (body as any).getReader = () => {
      const reader = getReader();
      return {
        read: () => { readCalls += 1; return reader.read(); },
        cancel: (reason?: any) => reader.cancel(reason),
      };
    };
    return { ok: true, status: 200, body } as unknown as Response;
  };
  await withTempSettings([demoProvider], async (settingsFile) => {
    const rt = createModelRuntime({ settingsFile, fetchImpl });
    const { text, events } = await collect(rt.stream({
      provider: "custom:demo", model: "m1", messages: [{ role: "user", content: "hi" }],
    }));
    expect(text).toBe("第一段第二段");
    expect(events.filter((e: any) => e.type === "finish")).toEqual([{ type: "finish", reason: { kind: "stop" } }]);
    expect(cancelled).toBe(true);
    expect(readCalls).toBe(1);
  });
});

test("delta.content 为 parts 数组时拼接 part.text，多行 data 与无尾空行尾帧都解析", async () => {
  const frame1 = `data: ${JSON.stringify({ choices: [{ delta: { content: [{ type: "text", text: "你" }, { type: "text", text: "好" }, { type: "image_url" }] } }] })}`;
  const pretty = JSON.stringify({ choices: [{ delta: { content: "世界" } }] }, null, 2);
  const multiLine = pretty.split("\n").map((line) => `data: ${line}`).join("\n");
  const tailFrame = `data: ${JSON.stringify({ choices: [{ delta: { content: "呀" }, finish_reason: "length" }] })}`;
  // 最后一帧故意不带末尾空行
  const full = [frame1, "", multiLine, "", tailFrame].join("\n");
  await withTempSettings([demoProvider], async (settingsFile) => {
    const rt = createModelRuntime({ settingsFile, fetchImpl: async () => sseResponse([encoder.encode(full)]) });
    const { text, events } = await collect(rt.stream({ provider: "custom:demo", model: "m1", messages: [] }));
    expect(text).toBe("你好世界呀");
    expect(events[events.length - 1]).toEqual({ type: "finish", reason: { kind: "max-tokens" } });
    expect(events.filter((e: any) => e.type === "finish").length).toBe(1);
  });
});

test("跨 chunk 拆开的 CRLF 与三字节汉字都能正确拼回", async () => {
  const sse = 'data: {"choices":[{"delta":{"content":"汉字甲"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"尾"}}]}\r\n\r\n';
  const bytes = encoder.encode(sse);
  const hanStart = bytes.indexOf(encoder.encode("汉")[0]);
  const crlfPos = bytes.indexOf(13, hanStart);
  const slices = [
    bytes.slice(0, hanStart + 1),
    bytes.slice(hanStart + 1, crlfPos + 1),
    bytes.slice(crlfPos + 1),
  ];
  await withTempSettings([demoProvider], async (settingsFile) => {
    const rt = createModelRuntime({ settingsFile, fetchImpl: async () => sseResponse(slices) });
    const { text, events } = await collect(rt.stream({ provider: "custom:demo", model: "m1", messages: [] }));
    expect(text).toBe("汉字甲尾");
    expect(events.filter((e: any) => e.type === "finish")).toEqual([{ type: "finish", reason: { kind: "stop" } }]);
  });
});

test("未知 provider、未配置的 custom 与 image 类型 provider 都抛明确中文错误而不发请求", async () => {
  let fetchCalled = false;
  const fetchImpl = async () => { fetchCalled = true; throw new Error("should not fetch"); };
  await withTempSettings([demoProvider, { ...demoProvider, id: "custom:img", kind: "image" }], async (settingsFile) => {
    const rt = createModelRuntime({ settingsFile, fetchImpl });
    for (const provider of ["host-only", "custom:missing", "custom:img"]) {
      let caught: any = null;
      try {
        await collect(rt.stream({ provider, model: "m1", messages: [] }));
      } catch (error) { caught = error; }
      expect(caught?.message).toContain(`未配置模型服务商：${provider}`);
    }
    expect(await rt.listModels("host-only")).toEqual([]);
    expect((await rt.listProviders()).map((p: any) => p.id)).toEqual(["agnes", "custom:demo"]);
    expect(await rt.resolveModelInfo("custom:demo", "m1")).toEqual({});
    expect(fetchCalled).toBe(false);
  });
});

test("自定义 provider 请求带 reasoning_effort 与 Bearer 头；空 effort 不发送该字段", async () => {
  const seen: any[] = [];
  const fetchImpl = async (_url: any, init: any) => {
    seen.push(init);
    return sseResponse([encoder.encode('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n')]);
  };
  await withTempSettings([demoProvider], async (settingsFile) => {
    const rt = createModelRuntime({ settingsFile, fetchImpl });
    await collect(rt.stream({ provider: "custom:demo", model: "m1", messages: [], reasoningEffort: "high" }));
    await collect(rt.stream({ provider: "custom:demo", model: "m1", messages: [], reasoningEffort: "" }));
    expect(seen[0].headers.authorization).toBe("Bearer test-key-123");
    expect(JSON.parse(seen[0].body).reasoning_effort).toBe("high");
    expect("reasoning_effort" in JSON.parse(seen[1].body)).toBe(false);
  });
});

test("外部 signal 中途 abort 抛 AbortError 而非超时，且不遗留定时器", async () => {
  const activeTimers = new Set<any>();
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = ((fn: any, ms?: number, ...args: any[]) => {
    const id = origSetTimeout(fn, ms, ...args);
    activeTimers.add(id);
    return id;
  }) as any;
  globalThis.clearTimeout = ((id: any) => { activeTimers.delete(id); return origClearTimeout(id); }) as any;

  let pullCount = 0;
  const fetchImpl = async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pullCount += 1;
        if (pullCount === 1) {
          controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"前"}}]}\n\n'));
          return;
        }
        return new Promise<void>(() => {});
      },
      cancel() {},
    });
    return { ok: true, status: 200, body } as unknown as Response;
  };

  const external = new AbortController();
  try {
    await withTempSettings([demoProvider], async (settingsFile) => {
      const rt = createModelRuntime({ settingsFile, fetchImpl });
      const iterator = rt.stream({ provider: "custom:demo", model: "m1", messages: [], signal: external.signal, timeoutMs: 60000 })[Symbol.asyncIterator]();
      const first = await iterator.next();
      expect(first.value).toEqual({ type: "text-delta", text: "前" });
      const second = iterator.next().catch((error: any) => error);
      external.abort();
      const outcome = await second;
      expect(outcome?.name).toBe("AbortError");
    });
    expect(activeTimers.size).toBe(0);
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }
});

test("内部超时且外部未取消时报中文超时错误；SSE error 帧抛出服务商消息且不误抛心跳", async () => {
  const hangingFetch = async () => {
    const body = new ReadableStream<Uint8Array>({ pull: () => new Promise<void>(() => {}), cancel() {} });
    return { ok: true, status: 200, body } as unknown as Response;
  };
  await withTempSettings([demoProvider], async (settingsFile) => {
    const rtTimeout = createModelRuntime({ settingsFile, fetchImpl: hangingFetch, timeoutMs: 30 });
    let timeoutErr: any = null;
    try { await collect(rtTimeout.stream({ provider: "custom:demo", model: "m1", messages: [] })); } catch (e) { timeoutErr = e; }
    expect(timeoutErr?.message).toBe("模型响应超时，请稍后重试");
    expect(timeoutErr?.name).not.toBe("AbortError");

    const errorFetch = async () => sseResponse([encoder.encode(
      ': keep-alive ping\n\ndata: not-json\n\ndata: {"error":{"message":"额度不足，请充值"}}\n\n'
    )]);
    const rtError = createModelRuntime({ settingsFile, fetchImpl: errorFetch });
    let sseErr: any = null;
    try { await collect(rtError.stream({ provider: "custom:demo", model: "m1", messages: [] })); } catch (e) { sseErr = e; }
    expect(sseErr?.message).toBe("额度不足，请充值");
  });
});
