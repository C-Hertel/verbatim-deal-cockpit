/** Small functional toolkit. Everything here is pure. */

export type Option<A> = { readonly tag: 'none' } | { readonly tag: 'some'; readonly value: A };
export const none: Option<never> = { tag: 'none' };
export const some = <A>(value: A): Option<A> => ({ tag: 'some', value });
export const fromNullable = <A>(a: A | null | undefined): Option<A> => (a == null ? none : some(a));
export const mapO = <A, B>(o: Option<A>, f: (a: A) => B): Option<B> => (o.tag === 'some' ? some(f(o.value)) : none);
export const getOrElse = <A>(o: Option<A>, fallback: A): A => (o.tag === 'some' ? o.value : fallback);

export type Result<A> = { readonly tag: 'ok'; readonly value: A } | { readonly tag: 'err'; readonly error: string };
export const ok = <A>(value: A): Result<A> => ({ tag: 'ok', value });
export const err = (error: string): Result<never> => ({ tag: 'err', error });

export type Rec<A> = Readonly<Record<string, A>>;
export const values = <A>(r: Rec<A>): readonly A[] => Object.values(r);
export const put = <A extends { id: string }>(r: Rec<A>, a: A): Rec<A> => ({ ...r, [a.id]: a });
export const drop = <A>(r: Rec<A>, id: string): Rec<A> => Object.fromEntries(Object.entries(r).filter(([k]) => k !== id));
export const keep = <A>(r: Rec<A>, p: (a: A) => boolean): Rec<A> => Object.fromEntries(Object.entries(r).filter(([, v]) => p(v)));
export const sortBy = <A>(xs: readonly A[], ...keys: ReadonlyArray<(a: A) => number | string>): A[] =>
  [...xs].sort((a, b) => {
    for (const k of keys) {
      const x = k(a), y = k(b);
      if (x < y) return -1;
      if (x > y) return 1;
    }
    return 0;
  });
export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
export const clamp = (lo: number, hi: number, n: number): number => Math.max(lo, Math.min(hi, n));

/** Decoders for untrusted JSON (model output, imports). Total: they never throw. */
export const str = (x: unknown): string => (typeof x === 'string' ? x : x == null ? '' : String(x));
export const num = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);
export const arr = (x: unknown): readonly unknown[] => (Array.isArray(x) ? x : []);
export const obj = (x: unknown): Readonly<Record<string, unknown>> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
/** JSON with object keys in a fixed order, so two values compare by content. */
export const canon = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
