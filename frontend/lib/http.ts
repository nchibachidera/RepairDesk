export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
};

type ErrorBody = { error?: string; details?: { message: string }[] } | null;

export async function http<T = unknown>(
  path: string,
  { method = "GET", body, query }: Options = {}
): Promise<T> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();

  let res: Response;
  try {
    res = await fetch(`/api${path}${qs ? `?${qs}` : ""}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }

  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? ((await res.json().catch(() => null)) as unknown)
    : null;

  // The server answered with something that is not JSON (for example a web page)
  if (data === null) {
    throw new ApiError(
      res.status,
      `Unexpected response from the server (status ${res.status}, type "${contentType || "none"}")`
    );
  }

  if (!res.ok) {
    // Session ended: let the rest of the app know so it can show the login page
    if (res.status === 401 && !path.startsWith("/auth/login") && typeof window !== "undefined") {
      window.dispatchEvent(new Event("repairdesk:unauthorized"));
    }
    const err = data as ErrorBody;
    const detail = Array.isArray(err?.details) ? err.details.map((d) => d.message).join(". ") : "";
    throw new ApiError(res.status, detail || err?.error || "Something went wrong");
  }
  return data as T;
}