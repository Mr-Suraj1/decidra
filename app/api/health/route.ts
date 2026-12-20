export function GET() {
  return Response.json({ status: "ok", app: "decidra", version: "0.1.0" });
}
