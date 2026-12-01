"use client";

import { useEffect } from "react";

/**
 * Marks <html data-input="keyboard"> while someone navigates with the
 * keyboard (Tab), and clears it on any tap or click. globals.css only draws
 * focus rings in keyboard mode, so phones and mouse users never see them.
 * (Typing in a field doesn't count: phone keyboards send key presses too.)
 */
export function InputModality() {
  useEffect(() => {
    const root = document.documentElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") root.dataset.input = "keyboard";
    };
    const onPointer = () => {
      delete root.dataset.input;
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
  return null;
}
