import { ApiResponseError, readApiJson } from "../apiResponse";

function fakeResponse(status: number, contentType: string, body: string): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => name.toLowerCase() === "content-type" ? contentType : null } as any,
    text: async () => body,
  } as Response;
}

describe("readApiJson", () => {
  it("returns a valid JSON body", async () => {
    await expect(readApiJson(fakeResponse(200, "application/json", '{"success":true,"results":[]}'), "Could not load results"))
      .resolves.toEqual({ success: true, results: [] });
  });

  it("turns an HTML 404 page into a route-specific error", async () => {
    await expect(readApiJson(fakeResponse(404, "text/html", "<html>not found</html>"), "Could not load results"))
      .rejects.toMatchObject({ name: "ApiResponseError", status: 404, message: expect.stringContaining("API is unavailable") });
  });

  it("distinguishes an expired session from an HTML response", async () => {
    await expect(readApiJson(fakeResponse(401, "text/html", "<html>login</html>"), "Could not load results"))
      .rejects.toMatchObject({ name: "ApiResponseError", status: 401, message: expect.stringContaining("sign-in has expired") });
  });

  it("rejects malformed JSON without exposing a parser exception", async () => {
    await expect(readApiJson(fakeResponse(200, "application/json", "{"), "Could not load results"))
      .rejects.toBeInstanceOf(ApiResponseError);
  });
});
