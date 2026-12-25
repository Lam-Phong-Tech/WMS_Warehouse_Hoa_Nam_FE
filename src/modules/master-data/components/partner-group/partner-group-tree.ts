/** Dựng cây nhóm khách hàng, nhà cung cấp từ danh sách phẳng `parent_id`. */
import type { PartnerGroup } from "@/modules/master-data/services/customer.service";

export type TreeGroup = PartnerGroup & { parent_id?: string | null };
export interface TreeRow<T> {
  group: T;
  depth: number;
  hasChildren: boolean;
}

/** Cha đứng trước con, cùng cấp xếp theo mã. Nhóm nằm trong `collapsed` thì ẩn các nhóm con. */
export function groupTree<T extends TreeGroup>(
  groups: readonly T[],
  collapsed: ReadonlySet<string> = new Set(),
): TreeRow<T>[] {
  const known = new Set(groups.map((group) => group.id));
  const children = new Map<string, T[]>();
  const sorted = [...groups].sort((a, b) =>
    a.group_code.localeCompare(b.group_code, "vi"),
  );
  for (const group of sorted) {
    // Không thấy nhóm cha thì coi là nhóm gốc, để không nhóm nào biến mất khỏi danh sách.
    const parent =
      group.parent_id && known.has(group.parent_id) ? group.parent_id : "";
    children.set(parent, [...(children.get(parent) ?? []), group]);
  }
  const rows: TreeRow<T>[] = [];
  const seen = new Set<string>();
  const walk = (group: T, depth: number, hidden: boolean) => {
    if (seen.has(group.id)) return;
    seen.add(group.id);
    const nested = children.get(group.id) ?? [];
    if (!hidden) rows.push({ group, depth, hasChildren: nested.length > 0 });
    for (const child of nested)
      walk(child, depth + 1, hidden || collapsed.has(group.id));
  };
  for (const group of children.get("") ?? []) walk(group, 0, false);
  // Dữ liệu lỗi tạo thành vòng thì vẫn hiện ra để người dùng sửa được.
  for (const group of sorted) walk(group, 0, false);
  return rows;
}

/** Chính nhóm đó và mọi nhóm con, cháu: không được chọn làm nhóm cha của nó. */
export function groupBranch(
  groups: readonly TreeGroup[],
  id: string,
): Set<string> {
  const branch = new Set([id]);
  for (let size = 0; size !== branch.size;) {
    size = branch.size;
    for (const group of groups)
      if (group.parent_id && branch.has(group.parent_id)) branch.add(group.id);
  }
  return branch;
}

/** Các nhóm cha, từ gần tới xa. */
export function groupAncestors(
  groups: readonly TreeGroup[],
  id: string,
): string[] {
  const parents = new Map(groups.map((group) => [group.id, group.parent_id]));
  const path: string[] = [];
  let parent = parents.get(id);
  while (parent && !path.includes(parent)) {
    path.push(parent);
    parent = parents.get(parent);
  }
  return path;
}
