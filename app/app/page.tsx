import Home from "../../components/Home";
import { demoKeys, localEnabled } from "../../lib/demo";

// Per-request CSP nonce and current deployment configuration.
export const dynamic = "force-dynamic";

export default function Page() {
  return <Home demo={!!demoKeys()} local={localEnabled()} />;
}
