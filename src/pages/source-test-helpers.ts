/** 测试辅助：数字层为 Markdown 渲染视图，编辑正文源码统一在底部「编码层」进行（不挂载应用，仅操作 app 句柄）。 */

export async function ensureCodeLayer(app: any): Promise<void> {
  if (app.shows("id:codeLayerEditor")) return;
  await app.press("id:detailStackPoly-code");
  await app.waitFor("id:codeLayerEditor");
}

export async function sourceValue(app: any): Promise<string> {
  await ensureCodeLayer(app);
  return String(app.value("id:codeLayerEditor") ?? "");
}

/** 读取编码层中的纯正文部分（剥离统一的首行 `# 标题` 与其后空行，只比正文 body，不做模糊 trim）。 */
export async function bodySourceValue(app: any): Promise<string> {
  const full = await sourceValue(app);
  if (/^#{1,6} /.test(full)) {
    const nl = full.indexOf("\n");
    if (nl === -1) return "";
    if (full[nl + 1] === "\n") return full.slice(nl + 2);
  }
  return full;
}

export async function typeSource(app: any, text: string): Promise<void> {
  await ensureCodeLayer(app);
  await app.type("id:codeLayerEditor", text);
}