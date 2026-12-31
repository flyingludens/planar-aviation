/**
 * 标题栏面包屑纯函数（不依赖框架与 IO）：
 * 侧边栏折叠时，内容区顶部当前标题行仍可见则标题栏只显示上一级标题；滚出视口才用圆点 · 接上当前标题。
 * 上一级标题：有父条目取祖先链；当前为顶级条目（如第一卷）时上一级为书籍标题。
 */

export function headerBreadcrumbItems(path, bookTitle, contentTitleVisible) {
  const list = Array.isArray(path) ? path : [];
  const bt = String(bookTitle ?? '').trim();
  if (list.length === 0) {
    return bt !== '' ? [{ id: '__book__', title: bt, current: false }] : [];
  }
  if (!contentTitleVisible) {
    const tail = list.map((it, i) => ({ id: String(it.id), title: String(it.title), current: i === list.length - 1 }));
    if (list.length === 1 && bt !== '' && tail[0].title !== bt) {
      return [{ id: '__book__', title: bt, current: false }, ...tail];
    }
    return tail;
  }
  if (list.length > 1) {
    return list.slice(0, -1).map((it) => ({ id: String(it.id), title: String(it.title), current: false }));
  }
  return bt !== '' ? [{ id: '__book__', title: bt, current: false }] : [];
}