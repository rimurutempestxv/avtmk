import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/src/modules/auth/service";

export async function POST() {
  const response = NextResponse.json({
    success: true,
    data: { authenticated: false },
  });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
