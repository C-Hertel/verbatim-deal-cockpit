/** Three builds from one source.
 *  app:   the owner's working copy.
 *  demo:  fixed to the fictional deal: no storage, no Claude calls, no connectors.
 *  share: the copy to hand out. Full product for whoever owns a copy; a visitor to the public link, for whom Claude is not available, gets the demo. */
declare const __DEMO__: boolean | undefined;
declare const __SHARE__: boolean | undefined;
export const SHARE: boolean = typeof __SHARE__ !== 'undefined' && __SHARE__ === true;
/** True in the demo build, and in the share build once the page has learned that this viewer cannot use Claude. Set once at start, before the first screen is drawn. */
export let DEMO: boolean = typeof __DEMO__ !== 'undefined' && __DEMO__ === true;
export const visitorMode = (): void => { DEMO = true; };
export const REPO_HINT = SHARE
  ? 'To run it on your own calls, sign in to Claude and choose "Make your own" on this page. Your copy is private and runs on your own Claude plan.'
  : 'To analyze your own calls, publish Verbatim from its repository into your own Claude account.';
