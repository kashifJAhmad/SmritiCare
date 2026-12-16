import { loadCaregiverCognitiveSections } from "../caregiverCognitiveApi";

function fakeResponse(status: number, contentType: string, body: string): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => name.toLowerCase() === "content-type" ? contentType : null } as any,
    text: async () => body,
  } as Response;
}

describe("loadCaregiverCognitiveSections", () => {
  it("keeps patient game scores visible when optional assessment routes return HTML 404s", async () => {
    const sections = await loadCaregiverCognitiveSections({
      scores: Promise.resolve(fakeResponse(200, "application/json", JSON.stringify({ success: true, scores: [{ id: "score-1", score: 96, recordedAt: "2026-12-16T10:00:00.000Z" }] }))),
      gameResults: Promise.resolve(fakeResponse(200, "application/json", JSON.stringify({ success: true, results: [{ id: "game-1", score: 96, playedAt: "2026-12-16T10:00:00.000Z", game: { name: "guess-food" } }] }))),
      assessments: Promise.resolve(fakeResponse(404, "text/html", "<html>Not Found</html>")),
      audit: Promise.resolve(fakeResponse(404, "text/html", "<html>Not Found</html>")),
    });

    expect(sections.scores.body?.scores?.[0].score).toBe(96);
    expect(sections.gameResults.body?.results?.[0].score).toBe(96);
    expect(sections.assessments.body).toBeNull();
    expect(sections.assessments.error).toMatch(/API is unavailable/);
    expect(sections.audit.error).toMatch(/API is unavailable/);
  });
});
