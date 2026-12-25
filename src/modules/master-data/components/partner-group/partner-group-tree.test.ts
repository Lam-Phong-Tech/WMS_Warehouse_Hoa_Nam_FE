import { describe, expect, it } from "vitest";
import { groupAncestors, groupBranch, groupTree } from "./partner-group-tree";

const group = (id: string, parent_id: string | null = null) => ({
  id,
  group_code: id.toUpperCase(),
  group_name: id,
  parent_id,
});
const groups = [
  group("c", "b"),
  group("z"),
  group("b", "a"),
  group("a"),
  group("a2", "a"),
];
const view = (rows: ReturnType<typeof groupTree>) =>
  rows.map(({ group: item, depth }) => `${depth}${item.id}`);

describe("cây nhóm khách hàng", () => {
  it("xếp cha trước con theo mã và ẩn nhánh thu gọn", () => {
    expect(view(groupTree(groups))).toEqual(["0a", "1a2", "1b", "2c", "0z"]);
    const rows = groupTree(groups, new Set(["a"]));
    expect(view(rows)).toEqual(["0a", "0z"]);
    expect(rows[0].hasChildren).toBe(true);
  });

  it("không làm mất nhóm thiếu cha hoặc nhóm tạo thành vòng", () => {
    expect(
      view(groupTree([group("x", "lost"), group("m", "n"), group("n", "m")])),
    ).toEqual(["0x", "0m", "1n"]);
    expect(groupAncestors([group("m", "n"), group("n", "m")], "m")).toEqual([
      "n",
      "m",
    ]);
  });

  it("tìm nhánh con và các nhóm cha", () => {
    expect([...groupBranch(groups, "a")].sort()).toEqual(["a", "a2", "b", "c"]);
    expect(groupAncestors(groups, "c")).toEqual(["b", "a"]);
  });
});
