"use client";
import { Moon } from "lucide-react";

export function ThemeToggle() {
  return (
    <button className="btn" aria-label="Ganti tema" onClick={() => {
      const dark = document.documentElement.classList.toggle("dark");
      try { localStorage.theme = dark ? "dark" : "light"; } catch {}
    }}><Moon size={16} /></button>
  );
}
