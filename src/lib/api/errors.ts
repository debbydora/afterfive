import { isAxiosError } from "axios";

/** Normalised error every API call rejects with */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number | null = null,
    /** Field-level validation errors, e.g. { email: "Already taken" } */
    public fields: Record<string, string> = {},
    public code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Error envelope returned by the Afterfive API */
type ErrorBody = {
  isSuccess?: boolean;
  message?: string | null;
  error?: {
    code?: string | null;
    details?: { field?: string; code?: string; message?: string }[] | null;
    traceId?: string | null;
  } | null;
};

/** "Email" → "email", "NewPassword" → "newPassword" */
const fieldKey = (f: string) => f.charAt(0).toLowerCase() + f.slice(1);

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;

  if (isAxiosError<ErrorBody>(err)) {
    if (!err.response) {
      return new ApiError(
        err.code === "ECONNABORTED"
          ? "The request took too long. Please try again."
          : "Can’t reach the server. Check your connection.",
        null,
      );
    }
    const { status, data } = err.response;
    const fields: Record<string, string> = {};
    const details = Array.isArray(data?.error?.details)
      ? data.error.details
      : [];
    for (const d of details) {
      // Keep the first message per field
      if (d.field && d.message) fields[fieldKey(d.field)] ??= d.message;
    }
    // "Validation failed." is vague – show the first real reason instead
    const generic = !data?.message || data.error?.code === "validation_failed";
    const message =
      (generic && details[0]?.message) ||
      data?.message ||
      defaultMessage(status);
    return new ApiError(
      message,
      status,
      fields,
      data?.error?.code ?? undefined,
    );
  }

  return new ApiError(
    err instanceof Error ? err.message : "Something went wrong.",
  );
}

function defaultMessage(status: number) {
  if (status === 401) return "Your session has expired. Please log in again.";
  if (status === 403) return "You don’t have access to this.";
  if (status === 404) return "We couldn’t find that.";
  if (status === 429) return "Too many attempts. Please wait a moment.";
  if (status >= 500)
    return "Something went wrong on our side. Please try again.";
  return "Something went wrong.";
}
