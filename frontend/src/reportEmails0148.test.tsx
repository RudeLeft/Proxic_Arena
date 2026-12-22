// @vitest-environment jsdom

// Spec 0148 -- Admin › Reports, "Email new reports": the switch shows what
// the server keeps (on when it says nothing), and a click sends the new
// choice to the server and reads the list again.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportsPanel, type ReportsList } from "./AdminReports";

const list = (emailNew?: boolean): ReportsList => ({
  reports: [],
  newCount: 0,
  ...(emailNew === undefined ? {} : { emailNew }),
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function draw(shown: ReportsList | null, refresh = vi.fn(() => Promise.resolve())) {
  render(
    <ReportsPanel list={shown} failed={false} open={null} onOpen={() => {}} refresh={refresh} />,
  );
  return screen.getByRole("checkbox", { name: "Email new reports" });
}

describe("Email new reports (spec 0148)", () => {
  it("shows the server's choice: on, off, and on when the server says nothing", () => {
    expect((draw(list(true)) as HTMLInputElement).checked).toBe(true);
    document.body.innerHTML = "";
    expect((draw(list(false)) as HTMLInputElement).checked).toBe(false);
    document.body.innerHTML = "";
    expect((draw(list()) as HTMLInputElement).checked).toBe(true);
  });

  it("is not shown until the list says how it is set, so it never flips on load", () => {
    render(
      <ReportsPanel
        list={null}
        failed={false}
        open={null}
        onOpen={() => {}}
        refresh={() => Promise.resolve()}
      />,
    );
    expect(screen.queryByRole("checkbox", { name: "Email new reports" })).toBeNull();
  });

  it("says what it does", () => {
    const toggle = draw(list(true));
    // Its hover tip.
    expect(toggle.closest("label")!.getAttribute("title")).toMatch(
      /emailed in full to every administrator/,
    );
  });

  it("a click sends the new choice to the server, then reads the list again", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ on: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const refresh = vi.fn(() => Promise.resolve());
    const toggle = draw(list(true), refresh);
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = fetchMock.mock.calls[0];
    const url = sent?.[0];
    const init = sent?.[1];
    expect(url).toBe("/api/admin/report-emails");
    expect(init?.method).toBe("PUT");
    expect(init?.body).toBe(JSON.stringify({ on: false }));
    expect(refresh).toHaveBeenCalled();
    expect(document.querySelector(".pa-notice-bad")).toBeNull();
  });

  it("a refused switch goes back and says so", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("{}", { status: 500 }))),
    );
    const toggle = draw(list(true)) as HTMLInputElement;
    await act(async () => {
      fireEvent.click(toggle);
      await Promise.resolve();
    });
    expect(toggle.checked).toBe(true);
    expect(document.querySelector(".pa-notice-bad")!.textContent).toContain("could not be saved");
  });
});
