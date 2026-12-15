import React from "react";

interface RakitLogoProps {
  className?: string;
  size?: number;
}

export function RakitLogo({ className = "", size = 32 }: RakitLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-label="Logo Rakit.in"
    >
      <rect
        width="40"
        height="40"
        rx="12"
        fill="#FFFFFF"
        stroke="#DADCE0"
        strokeWidth="1.2"
      />
      <rect x="7" y="12" width="12" height="16" rx="4" fill="#4285F4" />
      <circle cx="13" cy="17" r="2" fill="#E8F0FE" />
      <circle cx="13" cy="23" r="2" fill="#E8F0FE" />
      <rect x="21" y="12" width="12" height="16" rx="4" fill="#34A853" />
      <circle cx="27" cy="17" r="2" fill="#E6F4EA" />
      <circle cx="27" cy="23" r="2" fill="#E6F4EA" />
      <path
        d="M13 17C16.5 13 23.5 13 27 17"
        stroke="#FBBC04"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M13 23C16.5 27 23.5 27 27 23"
        stroke="#EA4335"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
