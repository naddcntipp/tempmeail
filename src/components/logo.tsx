// Logo amplop: hitam solid di mode light, putih garis di mode dark. Digambar ulang sebagai SVG bersih.
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <>
      <svg viewBox="60 70 616 600" width={size} height={size} className="block dark:hidden" aria-hidden>
        <defs>
          <mask id="logo-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="736" height="736">
            <rect width="736" height="736" fill="#fff" />
            <g stroke="#000" strokeWidth="26" strokeLinejoin="round" fill="#000">
              <path d="M72 300 L300 470 L72 636 Z" /><path d="M664 300 L436 470 L664 636 Z" />
              <path d="M84 651 L316 480 Q368 520 420 480 L652 651 Z" />
            </g>
          </mask>
        </defs>
        <g fill="#0b1220">
          <path d="M232 182 L360 90 Q368 85 376 90 L504 182 Z" />
          <g mask="url(#logo-cut)">
            <path d="M162 195 H583 V345 L440 472 L368 505 L296 472 L162 345 Z" />
            <path d="M84 296 L150 244 V344 Z" /><path d="M652 296 L596 252 V338 Z" />
          </g>
          <path d="M72 300 L300 470 L72 636 Z" /><path d="M664 300 L436 470 L664 636 Z" />
          <path d="M84 651 L316 480 Q368 520 420 480 L652 651 Z" />
        </g>
        <g fill="none" stroke="#fff" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 4)">
          <circle cx="366" cy="333" r="33" />
          <path d="M399 305 V345 Q399 368 421 368 Q446 368 446 332 A78 78 0 1 0 400 402" />
        </g>
      </svg>
      <svg viewBox="50 60 636 616" width={size} height={size} className="hidden dark:block" aria-hidden>
        <g fill="none" stroke="#fff" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round">
          <path d="M262 160 L346 96 Q368 82 390 96 L474 160" />
          <path d="M132 318 V188 Q132 162 158 162 H578 Q604 162 604 188 V318" />
          <path d="M118 268 L96 284 Q72 302 72 332 V610 Q72 648 110 648 H626 Q664 648 664 610 V332 Q664 302 640 284 L618 268" />
          <path d="M84 318 L298 462" /><path d="M652 318 L438 462" />
          <path d="M90 632 L350 446 Q368 434 386 446 L646 632" />
          <g strokeWidth="20" transform="translate(0 -4)">
            <circle cx="366" cy="296" r="30" />
            <path d="M396 270 V306 Q396 330 418 330 Q442 330 442 296 A74 74 0 1 0 398 362" />
          </g>
        </g>
      </svg>
    </>
  );
}
