// Minimal geometric brand mark for CiteFlow:
// an open flowing "C" ribbon paired with a crisp citation spark node.
export function CiteFlowLogo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Flowing outer C arc */}
      <path
        d="M23.5 9.2A10.2 10.2 0 1 0 23.5 22.8"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Inner citation flow wave */}
      <path
        d="M19.8 12.6A5.2 5.2 0 1 0 19.8 19.4"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Citation spark node */}
      <circle cx="24.2" cy="16" r="2.6" fill="currentColor" />
    </svg>
  );
}
