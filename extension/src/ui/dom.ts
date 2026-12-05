/** Resolve fixed markup once inside its owning subtree. Dynamic rows keep their own references. */
export function within(root: ParentNode) {
  const nodes = new Map<string, HTMLElement>();
  return <T extends HTMLElement = HTMLElement>(id: string): T => {
    let node = nodes.get(id);
    if (!node) {
      node = 'id' in root && root.id === id ? root as HTMLElement : root.querySelector<HTMLElement>(`#${id}`) ?? undefined;
      if (!node) throw new Error(`Missing UI element #${id}`);
      nodes.set(id, node);
    }
    return node as T;
  };
}

/** Native DOM setters can mutate or blur controls even when the value is unchanged. */
export function setProperty<T, K extends keyof T>(node: T, key: K, value: T[K]): void {
  if (node[key] !== value) node[key] = value;
}

export function setAttribute(node: Element, name: string, value: string | null): void {
  if (node.getAttribute(name) === value) return;
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
}

/** Retain native controls/listeners while an existing list changes order or membership. */
export function reconcileChildren(parent: Element, children: readonly Element[]): void {
  const keep = new Set(children);
  for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
  children.forEach((child, index) => {
    if (parent.children[index] !== child) parent.insertBefore(child, parent.children[index] ?? null);
  });
}
