"use client";

import { useLayoutEffect } from "react";

let lockCount = 0;
let htmlOverflow = "";
let bodyOverflow = "";

export function useDocumentScrollLock(locked: boolean) {
  useLayoutEffect(() => {
    if (!locked) {
      return;
    }

    if (lockCount === 0) {
      htmlOverflow = document.documentElement.style.overflow;
      bodyOverflow = document.body.style.overflow;
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    lockCount += 1;

    return () => {
      lockCount -= 1;
      if (lockCount === 0) {
        document.documentElement.style.overflow = htmlOverflow;
        document.body.style.overflow = bodyOverflow;
      }
    };
  }, [locked]);
}
