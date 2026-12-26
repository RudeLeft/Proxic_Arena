// A page whose code is fetched when it is first opened -- spec 0296.
//
// React's own way (`lazy` in a `Suspense`) holds a page back until 300 ms
// after its empty place was drawn, so that a "loading" picture never
// flickers (React 19; React 18 did not). Ours draws nothing while the code
// is on its way, so every signed-in page came up to 300 ms late.

import { useEffect, useState, type ComponentType } from "react";

/** The page [load] brings: nothing until its code is in, then drawn at once. */
export function lazyPage(load: () => Promise<{ default: ComponentType }>): ComponentType {
  let ready: ComponentType | null = null;
  return function LazyPage() {
    const [state, setState] = useState<{ page: ComponentType | null; error?: Error }>({
      page: ready,
    });
    useEffect(() => {
      let here = true;
      const got = ready ? Promise.resolve({ default: ready }) : load();
      got.then(
        (m) => {
          ready = m.default;
          if (here) setState((was) => (was.page === ready ? was : { page: ready }));
        },
        (error: Error) => here && setState({ page: null, error }),
      );
      return () => {
        here = false;
      };
    }, []);
    // Not fetched: the error screen's to say, or an update's to reload for (ErrorBoundary.tsx).
    if (state.error) throw state.error;
    const Page = state.page;
    return Page && <Page />;
  };
}
