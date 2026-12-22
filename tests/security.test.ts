import { NextRequest } from "next/server";
import { test, expect } from "vitest";
import { proxy } from "../proxy";

test.each(["/", "/api/health"])("headers and production nonce on %s", path => {
  const check = () => proxy(new NextRequest("https://example.test" + path)).headers;
  const headers = check();
  expect(headers.get("x-frame-options")).toBe("DENY");
  expect(headers.get("referrer-policy")).toBe("no-referrer");
  expect(headers.get("x-content-type-options")).toBe("nosniff");
  const policy = headers.get("content-security-policy");
  expect(policy).toContain("script-src 'self' 'nonce-");
  expect(policy).not.toContain("unsafe-eval");
  expect(policy).not.toBe(check().get("content-security-policy"));
});
