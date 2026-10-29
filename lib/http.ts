import { NextResponse } from "next/server";

// Route handlers use this single helper so every browser error is readable.
export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
