type List = { id: string; title: string };
const identity = (title: string) => 'list-title:' + encodeURIComponent(title);
export function normalizeHiddenLists(stored: string[], lists: List[]) {
  return [
    ...new Set(
      stored.map((id) => {
        const list = lists.find((row) => row.id === id);
        return list ? identity(list.title) : id;
      }),
    ),
  ];
}
export function hiddenLocalIds(stored: string[], lists: List[]) {
  return [
    ...stored,
    ...lists
      .filter((row) => stored.includes(identity(row.title)))
      .map((row) => row.id),
  ];
}
export function toggleHiddenList(stored: string[], id: string, lists: List[]) {
  const normalized = normalizeHiddenLists(stored, lists);
  const title = lists.find((row) => row.id === id)?.title;
  const key = title ? identity(title) : id;
  return normalized.includes(key)
    ? normalized.filter((value) => value !== key)
    : [...normalized, key];
}
