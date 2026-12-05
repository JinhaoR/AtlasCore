import { setAttribute } from '../../dom.js';

export function icon(name: string): SVGSVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); node.classList.add('icon'); setAttribute(node, 'aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); setAttribute(use, 'href', `#icon-${name}`); node.append(use); return node;
}
