/** Builds DOM nodes from data. Text always goes in as text nodes, never as markup. */
export type Kid = Node | string | number | null | undefined | false | readonly Kid[];
export type Props = Readonly<Record<string, unknown>> | null;

export const h = (tag: string, props: Props, ...kids: Kid[]): HTMLElement => {
  const e = document.createElement(tag);
  const entries = Object.entries(props ?? {}).filter(([, v]) => v != null && v !== false);
  entries.filter(([k]) => k !== 'value').forEach(([k, v]) => {
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'checked' || k === 'disabled') (e as HTMLInputElement)[k] = !!v;
    else e.setAttribute(k, v === true ? '' : String(v));
  });
  const flat = (k: Kid): ReadonlyArray<Node | string> => (Array.isArray(k) ? k.flatMap(flat) : k == null || k === false ? [] : [typeof k === 'number' ? String(k) : (k as Node | string)]);
  e.append(...kids.flatMap(flat));
  const value = entries.find(([k]) => k === 'value');
  if (value) (e as HTMLInputElement).value = String(value[1]);
  return e;
};
export const $ = <E extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): E | null => root.querySelector<E>(sel);
export const val = (el: HTMLElement): string => (el as HTMLInputElement).value;
