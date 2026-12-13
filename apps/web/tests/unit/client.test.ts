import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api, getAccessToken, refreshSession, setAccessToken } from "@/lib/api/client";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const auth = (token: string) => ({
  access_token: token,
  token_type: "bearer",
  expires_in: 900,
  user: { id: "u1", email: "a@b.co", display_name: "A", workspaces: [] },
});

describe("api client", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setAccessToken(null);
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("sends the in-memory bearer token", async () => {
    setAccessToken("t1");
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await api("/api/thing");
    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer t1");
  });

  it("refreshes once on 401 and retries the request", async () => {
    setAccessToken("expired");
    fetchMock
      .mockResolvedValueOnce(json(401, { detail: "Not signed in" }))
      .mockResolvedValueOnce(json(200, auth("fresh")))
      .mockResolvedValueOnce(json(200, { ok: true }));
    await expect(api("/api/thing")).resolves.toEqual({ ok: true });
    expect(getAccessToken()).toBe("fresh");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/auth/refresh");
    const retryHeaders = fetchMock.mock.calls[2][1].headers as Headers;
    expect(retryHeaders.get("Authorization")).toBe("Bearer fresh");
  });

  it("shares one refresh between concurrent callers", async () => {
    fetchMock.mockResolvedValue(json(200, auth("x")));
    await Promise.all([refreshSession(), refreshSession(), refreshSession()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("turns FastAPI validation errors into a readable message", async () => {
    fetchMock.mockResolvedValueOnce(
      json(422, { detail: [{ msg: "Value error, Use a mix of letters and numbers or symbols" }] }),
    );
    await expect(api("/api/auth/register", { method: "POST", body: "{}" })).rejects.toMatchObject({
      status: 422,
      message: "Use a mix of letters and numbers or symbols",
    });
  });

  it("reports network failure as status 0", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const err = (await api("/api/x").catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });
});
