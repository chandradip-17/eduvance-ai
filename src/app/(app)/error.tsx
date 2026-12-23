"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div role="alert" className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-xl">This page did not load</h1>
      <p className="mt-2 text-muted">The problem is on our side and your data is safe. Try again, or go back to your dashboard.</p>
      <div className="mt-5 flex justify-center gap-2"><Button onClick={retry}>Try again</Button><ButtonLink href="/dashboard" variant="secondary">Dashboard</ButtonLink></div>
    </div>
  );
}
