import { Suspense } from "react";
import AssessmentPage from "./AssessmentPage";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<main style={{ padding: "2rem" }}>Loading assessment...</main>}>
      <AssessmentPage />
    </Suspense>
  );
}
