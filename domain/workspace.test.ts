import { expect, test } from "nsh/test";
import { composeWorkspaceView, workspaceBlocks, workspaceTargetNode } from "./workspace.js";

const tree = [
  {
    id: "v1", title: "第一卷", text: "卷首语", children: [
      { id: "c1", title: "起笔", text: "雨落在旧城。", children: [] },
      {
        id: "g0", title: "中段", text: "", children: [
          { id: "g1", title: "暗线", text: "灯下有人。", children: [] },
        ],
      },
    ],
  },
  { id: "v2", title: "第二卷", text: "尾声正文", children: [] },
];

test("工作区目标节点：优先选中项（含容器），空选中回退 chapterId，再回退首个叶子，坏输入安全兜底", () => {
  expect(workspaceTargetNode(tree, "g0", "c1").id).toBe("g0");
  expect(workspaceTargetNode(tree, "missing", "v2").id).toBe("v2");
  expect(workspaceTargetNode(tree, "", "v1").id).toBe("v1");
  expect(workspaceTargetNode(tree, "", "").id).toBe("c1");
  expect(workspaceTargetNode([], "", "")).toBeUndefined();
  expect(workspaceTargetNode(null, "x", "y")).toBeUndefined();
});

test("块序列：子标题层级递增且位置紧跟对应正文；空正文子条目也保留正文块方便书写；根标题不混入正文", () => {
  const blocks = workspaceBlocks(tree[0]);
  expect(blocks.map((b: any) => [b.kind, b.nodeId, b.level])).toEqual([
    ["body", "v1", 0],
    ["title", "c1", 1], ["body", "c1", 1],
    ["title", "g0", 1], ["body", "g0", 1],
    ["title", "g1", 2], ["body", "g1", 2],
  ]);
  const view = composeWorkspaceView(tree[0]);
  expect(view.text).toBe("卷首语\n\n起笔\n\n雨落在旧城。\n\n中段\n\n暗线\n\n灯下有人。");
  expect(view.charCount).toBe("卷首语雨落在旧城。灯下有人。".length);
  // 叶子块是单个 body 块；坏输入回空数组。
  expect(workspaceBlocks(tree[1])).toEqual([{ kind: "body", nodeId: "v2", text: "尾声正文", level: 0 }]);
  expect(workspaceBlocks(null)).toEqual([]);
});
