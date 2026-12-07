import { isAxiosError } from "axios";

interface ApiErrorBody {
  message?: string;
}

/** HTTP status of a failed axios request, or undefined for any other error. */
export const getApiErrorStatus = (error: unknown): number | undefined =>
  isAxiosError(error) ? error.response?.status : undefined;

/** Server-provided `message` from a failed axios request, falling back to `fallback`. */
export const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (isAxiosError<ApiErrorBody>(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
};

/** Response body of a failed axios request (for logging), or the error itself. */
export const getApiErrorDetails = (error: unknown): unknown =>
  isAxiosError(error) ? error.response?.data ?? error.message : error;
