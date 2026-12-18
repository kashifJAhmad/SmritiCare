export class ApiResponseError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiResponseError";
  }
}

function messageForStatus(status: number, fallback: string): string {
  if (status === 401) return "Your sign-in has expired. Please sign in again.";
  if (status === 403) return "You do not have permission to view this patient's records.";
  if (status === 404) return `${fallback} The API is unavailable at the requested route or the record was not found.`;
  if (status >= 500) return `${fallback} The server could not complete this request. Please try again later.`;
  return fallback;
}

/** Reads API JSON without surfacing HTML/proxy errors as a JSON parse exception. */
export async function readApiJson<T>(response: Response, fallbackMessage: string): Promise<T> {
  const status = response.status;
  const contentType = response.headers?.get("content-type")?.toLowerCase() || "";
  const rawBody = await response.text().catch(() => "");
  const isJson = /\bapplication\/(?:[\w.+-]+\+)?json\b/i.test(contentType);
  let body: unknown;

  // Check the HTTP status before trying to decode the body. Error pages may be HTML.
  if (!response.ok) {
    if (isJson && rawBody.trim()) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        // Use the status-based message below for invalid error bodies.
      }
    }
    const serverMessage = body && typeof body === "object" && "message" in body
      ? String((body as { message?: unknown }).message || "")
      : "";
    throw new ApiResponseError(serverMessage || messageForStatus(status, fallbackMessage), status);
  }

  if (isJson && rawBody.trim()) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      throw new ApiResponseError("The server returned invalid JSON. Please retry.", status);
    }
  }

  if (!isJson) throw new ApiResponseError("The server returned a non-JSON response. Please check the backend deployment and retry.", status);
  if (!rawBody.trim() || body === undefined) throw new ApiResponseError("The server response was empty or unreadable. Please retry.", status);
  return body as T;
}
