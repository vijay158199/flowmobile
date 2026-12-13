"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { WorkflowEditor } from "@/components/editor/WorkflowEditor";

// One static route for every workflow (/workflows/edit?id=...), so the service worker can keep a
// single cached copy that opens any workflow offline.
function Editor() {
  const id = useSearchParams().get("id");
  const valid = id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  return <WorkflowEditor workflowId={valid} />;
}

export default function WorkflowEditPage() {
  return (
    <Suspense>
      <Editor />
    </Suspense>
  );
}
