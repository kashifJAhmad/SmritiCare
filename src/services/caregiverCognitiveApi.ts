import { readApiJson } from "./apiResponse";

export type CognitiveRecord = {
  id: string;
  score: number;
  memory?: number | null;
  attention?: number | null;
  reaction?: number | null;
  recordedAt: string;
};

export type GameRecord = {
  id: string;
  score: number;
  duration?: number | null;
  playedAt: string;
  game?: { name?: string };
};

export type CaregiverAssessmentRecord = { id: string; score: number | null; category: string; notes: string | null; reason: string; recordedAt: string };
export type CaregiverAuditRecord = { id: string; recordType: string; reason: string; createdAt: string };
type ApiBody<T> = { success?: boolean; message?: string } & T;
export type ApiSection<T> = { body: ApiBody<T> | null; error: string | null };

async function readSection<T>(response: Promise<Response>, fallbackMessage: string): Promise<ApiSection<T>> {
  try {
    const body = await readApiJson<ApiBody<T>>(await response, fallbackMessage);
    if (!body.success) throw new Error(body.message || fallbackMessage);
    return { body, error: null };
  } catch (error) {
    return { body: null, error: error instanceof Error ? error.message : fallbackMessage };
  }
}

/** Each endpoint is independent: an optional assessment route must not hide game data. */
export function loadCaregiverCognitiveSections(responses: {
  scores: Promise<Response>;
  gameResults: Promise<Response>;
  assessments: Promise<Response>;
  audit: Promise<Response>;
}): Promise<{
  scores: ApiSection<{ scores?: CognitiveRecord[] }>;
  gameResults: ApiSection<{ results?: GameRecord[] }>;
  assessments: ApiSection<{ assessments?: CaregiverAssessmentRecord[] }>;
  audit: ApiSection<{ audit?: CaregiverAuditRecord[] }>;
}> {
  return Promise.all([
    readSection<{ scores?: CognitiveRecord[] }>(responses.scores, "Unable to load the patient's saved practice scores."),
    readSection<{ results?: GameRecord[] }>(responses.gameResults, "Unable to load completed game activities."),
    readSection<{ assessments?: CaregiverAssessmentRecord[] }>(responses.assessments, "Caregiver assessments are unavailable on the backend."),
    readSection<{ audit?: CaregiverAuditRecord[] }>(responses.audit, "Assessment audit history is unavailable on the backend."),
  ]).then(([scores, gameResults, assessments, audit]) => ({ scores, gameResults, assessments, audit }));
}
