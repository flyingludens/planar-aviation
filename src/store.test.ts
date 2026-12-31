import { expect, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { screen } from "./store/ui";
import { saveNow } from "./store/save";
import { addNode, book, books, closeBook, createBook, currentFolder, lastError, library, openBook, openDirectory, setLibrary, updateNodeText } from "./store/book";
import { resetRuntimeSettingsPath, setRuntimeSettingsPath } from "./data/runtime.js";
import { readBook } from "./data/store.js";
import { ensureDir, readTextFile, removePath } from "./data/io.js";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

test("状态层直调领域函数：打开书库、建书开书、改正文经 saveNow 落盘，失败文案可读", async () => {
  const root = join("/tmp", `nsh-state-test-${randomUUID()}`);
  const libDir = join(root, "library");
  setRuntimeSettingsPath(join(root, "settings.json"));
  try {
    await ensureDir(libDir);
    await setLibrary(libDir);
    expect(library()).toBe(libDir);
    expect(books()).toEqual([]);

    let badDirCaught: any = null;
    try {
      await openDirectory("relative/only");
    } catch (error) {
      badDirCaught = error;
    }
    expect(badDirCaught !== null).toBe(true);
    expect(badDirCaught?.message).toBe("目录要写绝对路径。");

    await createBook("状态层测试书");
    expect(books().length).toBe(1);
    const folder = books()[0].folder;
    await openBook(folder);
    expect(screen()).toBe("write");
    expect(currentFolder()).toBe(folder);
    expect(book()?.title).toBe("状态层测试书");

    addNode("chapter");
    await sleep(200);
    expect(lastError()).toBe("");
    const chapterId = book()?.chapters?.[0]?.id;
    expect(typeof chapterId).toBe("string");
    expect(chapterId !== "").toBe(true);

    updateNodeText(chapterId, "新写的一段话");
    expect(book()?.chapters?.[0]?.text).toBe("新写的一段话");
    const saved = await saveNow();
    expect(saved !== null).toBe(true);
    expect(lastError()).toBe("");
    expect(saved.savedAt > 0).toBe(true);

    const onDisk = await readBook(libDir, folder);
    expect(onDisk.book.chapters.length).toBe(1);
    expect(onDisk.book.chapters[0].text).toBe("新写的一段话");
    // 锚点跟随：保存不再镜像写 manuscript.md，正文落盘直接验 book.json。
    expect(String(await readTextFile(join(libDir, folder, "book.json")))).toContain("新写的一段话");

    closeBook();
    await sleep(250);
    expect(screen()).toBe("shelf");
    expect(book()).toBe(null);
  } finally {
    closeBook();
    await sleep(250);
    resetRuntimeSettingsPath();
    await removePath(root, { recursive: true, force: true });
  }
});
