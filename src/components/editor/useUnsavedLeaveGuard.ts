"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { applyBeforeUnloadWarning, officialInternalLeaveHref } from "@/lib/unsaved-leave";

/**
 * Native beforeunload when closing or reloading a dirty official editor,
 * and a block on in-app Next.js route changes so the official leave dialog can run.
 * Does not save on close or when the tab is hidden.
 */
export function useUnsavedLeaveGuard(shouldWarn: boolean): {
  leaveOpen: boolean;
  cancelLeave: () => void;
  confirmLeave: () => void;
} {
  const router = useRouter();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const pendingRef = useRef<{ type: "href" | "back"; href?: string } | null>(null);
  const allowNextPopRef = useRef(false);

  const cancelLeave = useCallback(() => {
    pendingRef.current = null;
    setLeaveOpen(false);
  }, []);

  const confirmLeave = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    setLeaveOpen(false);
    if (pending?.type === "href" && pending.href) {
      router.push(pending.href);
      return;
    }
    if (pending?.type === "back") {
      allowNextPopRef.current = true;
      history.go(-1);
    }
  }, [router]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      applyBeforeUnloadWarning(shouldWarn, event);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [shouldWarn]);

  useEffect(() => {
    if (!shouldWarn) {
      pendingRef.current = null;
      setLeaveOpen(false);
      return;
    }

    const onClick = (event: MouseEvent) => {
      const href = officialInternalLeaveHref(event, window.location);
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      pendingRef.current = { type: "href", href };
      setLeaveOpen(true);
    };

    const onPopState = () => {
      if (allowNextPopRef.current) {
        allowNextPopRef.current = false;
        return;
      }
      history.go(1);
      pendingRef.current = { type: "back" };
      setLeaveOpen(true);
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [shouldWarn]);

  return { leaveOpen, cancelLeave, confirmLeave };
}
