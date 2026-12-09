import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppStore } from "@/store/index.js";
import { setSession } from "@/store/authSlice.js";
import { NotificationBell } from "@/components/NotificationBell.jsx";

// Some Node versions ship a stub global localStorage that shadows jsdom's.
vi.hoisted(() => {
  const data = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
      clear: () => data.clear(),
    },
  });
});

// jsdom's AbortSignal is rejected by Node's native Request; RTK builds one per call.
class TestRequest {
  constructor(input, init = {}) {
    this.url = typeof input === "string" ? input : input.url;
    this.method = init.method || "GET";
    this.headers = new Headers(init.headers);
    this.body = init.body;
    this.signal = init.signal;
  }

  clone() {
    return this;
  }
}

function jsonResponse(data) {
  return new Response(JSON.stringify({ data, meta: null, errors: null }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function renderBell(module, session = { ghl_user_id: "u-1", ghl_location_id: "loc-1" }) {
  const store = createAppStore();
  store.dispatch(setSession(session));
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <NotificationBell module={module} />
      </MemoryRouter>
    </Provider>,
  );
}

describe("NotificationBell", () => {
  let calls;

  beforeEach(() => {
    calls = [];
    vi.stubGlobal("Request", TestRequest);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input) => {
        const url = new URL(typeof input === "string" ? input : input.url, "http://localhost");
        calls.push(url);
        if (url.pathname.endsWith("/notifications/unread-count/")) {
          return jsonResponse({ count: 3, latest_id: "n-1" });
        }
        if (url.pathname.endsWith("/notifications/")) {
          return jsonResponse([
            {
              id: "n-1",
              module: url.searchParams.get("module"),
              title: "Ben assigned you “Website”",
              body: "",
              link: "/?task=t-1",
              is_read: false,
              created_at: new Date().toISOString(),
            },
          ]);
        }
        return jsonResponse(null);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the unread badge and requests only its own module", async () => {
    renderBell("perfect10");
    expect(await screen.findByText("3")).toBeInTheDocument();
    const countCalls = calls.filter((u) => u.pathname.endsWith("/unread-count/"));
    expect(countCalls.length).toBeGreaterThan(0);
    expect(countCalls.every((u) => u.searchParams.get("module") === "perfect10")).toBe(true);
  });

  it("loads the list only when opened", async () => {
    renderBell("projects");
    await screen.findByText("3");
    expect(calls.some((u) => u.pathname.endsWith("/notifications/"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    expect(await screen.findByText("Ben assigned you “Website”")).toBeInTheDocument();
    await waitFor(() => {
      const listCall = calls.find((u) => u.pathname.endsWith("/notifications/"));
      expect(listCall?.searchParams.get("module")).toBe("projects");
    });
  });

  it("renders nothing for sessions without a GHL user (super admin)", () => {
    const { container } = renderBell("projects", { is_super_admin: true });
    expect(container).toBeEmptyDOMElement();
    expect(calls.length).toBe(0);
  });
});
