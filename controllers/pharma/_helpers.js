// Shared helpers for pharma controllers.

// Wrap an async controller so thrown errors with .status become clean responses.
export const handler = (fn) => async (req, res) => {
  try { await fn(req, res); }
  catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error("[pharma]", e);
    res.status(status).json({ message: e.message, code: e.code });
  }
};

export class AppError extends Error {
  constructor(message, status = 400, code) { super(message); this.status = status; this.code = code; }
}

// Optimistic concurrency: reject stale concurrent edits.
// Only enforced when the client supplies expectedRev.
export const assertRev = (record, body) => {
  if (body?.expectedRev === undefined || body?.expectedRev === null) return;
  if (Number(body.expectedRev) !== Number(record.rev)) {
    throw new AppError(
      `Stale edit: record is at rev ${record.rev}, you sent rev ${body.expectedRev}`,
      409, "STALE_EDIT");
  }
};
