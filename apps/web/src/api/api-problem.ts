import { HTTP_STATUS } from "@/http-status.ts";

// The error codes the API answers with.
const API_PROBLEM_CODES = [
  "updating",
  "invalid_input",
  "authorization_required",
  "performance_required",
  "not_found",
  "conflict",
  "server_error",
] as const;

type ApiProblemCode = (typeof API_PROBLEM_CODES)[number];

// A problem's status, and whether the same request may succeed if sent
// again later.
interface ProblemKind {
  readonly status: number;
  readonly retryable: boolean;
}

function problemKind(code: ApiProblemCode): ProblemKind {
  switch (code) {
    case "invalid_input":
      return { status: HTTP_STATUS.badRequest, retryable: false };
    case "authorization_required":
      return { status: HTTP_STATUS.unauthorized, retryable: false };
    case "performance_required":
      return { status: HTTP_STATUS.forbidden, retryable: false };
    case "not_found":
      return { status: HTTP_STATUS.notFound, retryable: false };
    case "conflict":
      return { status: HTTP_STATUS.conflict, retryable: false };
    case "updating":
      return { status: HTTP_STATUS.serviceUnavailable, retryable: true };
    case "server_error":
      return { status: HTTP_STATUS.internalServerError, retryable: true };
    default:
      return code satisfies never;
  }
}

// A failure as the API answers with it.
interface ProblemBody {
  readonly code: ApiProblemCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly field?: string;
}

// A failure the caller can act on: its code, a message for people and,
// when one input was wrong, which.
function apiProblem(
  code: ApiProblemCode,
  message: string,
  field?: string,
): Response {
  const { status, retryable } = problemKind(code);
  let error: ProblemBody = { code, message, retryable };
  if (field !== undefined && field !== "") {
    error = { ...error, field };
  }
  return Response.json({ error }, { status });
}

export type { ApiProblemCode };
export { apiProblem };
