// Tests only: what the tests of a page share.

import { act } from "@testing-library/react";

/** The server's answer, as JSON. */
export const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

/** Lets the answers land. No page needs more turns than this between a request and its drawing. */
export const settle = () =>
  act(async () => {
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
