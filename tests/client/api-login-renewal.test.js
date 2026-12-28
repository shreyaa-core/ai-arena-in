// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../../client/src/services/apiClient.js";

const answer = (status, data) => ({ ok: status < 400, status, text: async () => JSON.stringify(data) });

describe("a login that ran out", () => {
  beforeEach(() => {
    document.cookie = "ai_arena_csrf=abc";
  });
  afterEach(() => {
    document.cookie = "ai_arena_csrf=; max-age=0";
    vi.unstubAllGlobals();
  });
  const site = (canRenew) => {
    let fresh = false;
    const calls = [];
    vi.stubGlobal("fetch", async (path) => {
      calls.push(path);
      if (path === "/api/auth/refresh") {
        fresh = canRenew;
        return answer(canRenew ? 200 : 401, {});
      }
      return fresh ? answer(200, { ok: true }) : answer(401, { error: "expired" });
    });
    return calls;
  };

  it("is renewed once for all requests that need it", async () => {
    const calls = site(true);
    expect(await Promise.all([apiRequest("/api/a"), apiRequest("/api/b")])).toEqual([{ ok: true }, { ok: true }]);
    expect(calls.filter((path) => path === "/api/auth/refresh")).toHaveLength(1);
  });
  it("stays out when it cannot be renewed", async () => {
    const calls = site(false);
    await expect(apiRequest("/api/a")).rejects.toMatchObject({ status: 401 });
    expect(calls).toEqual(["/api/a", "/api/auth/refresh"]);
  });
  it("does not try for guests, nor for a wrong password", async () => {
    const calls = site(true);
    await expect(apiRequest("/api/auth/login", { method: "POST" })).rejects.toMatchObject({ status: 401 });
    document.cookie = "ai_arena_csrf=; max-age=0";
    await expect(apiRequest("/api/a")).rejects.toMatchObject({ status: 401 });
    expect(calls).toEqual(["/api/auth/login", "/api/a"]);
  });
});
