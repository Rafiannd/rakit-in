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
        rx="10"
        fill="#F8FAFC"
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />
      <rect x="7" y="12" width="12" height="16" rx="3" fill="#3B82F6" />
      <circle cx="13" cy="17" r="2" fill="#DBEAFE" />
      <circle cx="13" cy="23" r="2" fill="#DBEAFE" />
      <rect x="21" y="12" width="12" height="16" rx="3" fill="#10B981" />
      <circle cx="27" cy="17" r="2" fill="#D1FAE5" />
      <circle cx="27" cy="23" r="2" fill="#D1FAE5" />
      <path
        d="M13 17C16.5 13 23.5 13 27 17"
        stroke="#F59E0B"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M13 23C16.5 27 23.5 27 27 23"
        stroke="#EF4444"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
