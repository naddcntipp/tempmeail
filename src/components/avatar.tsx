"use client";
import { useState } from "react";
import { initialOf, logoDomain, toneOf } from "@/lib/avatar";

const failed = new Set<string>(); // domain tanpa logo, agar tidak diminta berulang

/** Logo pengirim jika ada; kalau tidak, huruf awal berwarna. */
export function Avatar({ from, fromName, size = 36 }: { from: string; fromName?: string | null; size?: number }) {
  const domain = logoDomain(from);
  const [ready, setReady] = useState(false);
  const [bad, setBad] = useState(!!domain && failed.has(domain));
  const showImg = !!domain && !bad;
  return (
    <span className={`avatar ${toneOf(from)}`} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
      {initialOf({ from, fromName })}
      {showImg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v1/logo?d=${domain}`} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
          className={`avatar-img ${ready ? "in" : ""}`}
          onLoad={() => setReady(true)} onError={() => { failed.add(domain); setBad(true); }} />
      )}
    </span>
  );
}
