import { expect, test } from "vitest";
import { GET } from "../app/api/health/route";

test("health reports the Decidra release", async () => {
  const response = GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    app: "decidra",
    version: "0.1.0",
  });
});
