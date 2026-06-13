"use client";

import { useState } from "react";
import { TreeNode } from "@/lib/library/tree";

export function TreeView({
  nodes,
  selectedPath,
  onSelect,
  total,
}: {
  nodes: TreeNode[];
  selectedPath: string[];
  onSelect: (path: string[]) => void;
  total: number;
}) {
  const allActive = selectedPath.length === 0;
  return (
    <div className="text-sm">
      <button
        onClick={() => onSelect([])}
        className={`mb-1 flex w-full items-center justify-between rounded-lg px-2 py-1.5 ${
          allActive ? "bg-amber-100 font-medium text-amber-800" : "hover:bg-gray-100"
        }`}
      >
        <span>すべて</span>
        <span className="text-xs text-gray-400">{total}</span>
      </button>
      {nodes.map((node) => (
        <TreeRow
          key={node.path.join("/")}
          node={node}
          depth={0}
          selectedPath={selectedPath}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function TreeRow({
  node,
  depth,
  selectedPath,
  onSelect,
}: {
  node: TreeNode;
  depth: number;
  selectedPath: string[];
  onSelect: (path: string[]) => void;
}) {
  const onSelectedBranch = node.path.every((p, i) => selectedPath[i] === p);
  const [open, setOpen] = useState(depth < 1 || onSelectedBranch);
  const isSelected =
    selectedPath.length === node.path.length && node.path.every((p, i) => selectedPath[i] === p);
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        className={`flex items-center rounded-lg ${
          isSelected ? "bg-amber-100 font-medium text-amber-800" : "hover:bg-gray-100"
        }`}
        style={{ paddingLeft: depth * 12 }}
      >
        <button
          onClick={() => setOpen((v) => !v)}
          className={`w-5 shrink-0 text-gray-400 ${hasChildren ? "" : "invisible"}`}
        >
          {open ? "▾" : "▸"}
        </button>
        <button
          onClick={() => onSelect(node.path)}
          className="flex flex-1 items-center justify-between py-1.5 pr-2 text-left"
        >
          <span className="truncate">{node.label}</span>
          <span className="ml-2 shrink-0 text-xs text-gray-400">{node.count}</span>
        </button>
      </div>
      {open &&
        node.children.map((child) => (
          <TreeRow
            key={child.path.join("/")}
            node={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelect={onSelect}
          />
        ))}
    </div>
  );
}
