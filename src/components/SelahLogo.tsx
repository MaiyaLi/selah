import React from 'react';

interface SelahLogoProps {
  className?: string;
}

/**
 * Selah brand mark: open journal/Bible in warm parchment with a sage badge and gold bookmark ribbon.
 */
export function SelahLogo({ className = 'w-9 h-9' }: SelahLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="128" height="128" rx="28" fill="#45594B" />
      <path
        d="M64 38C55 32 42 30 28 32C25.8 32.3 24 34.2 24 36.5V86.5C24 89.2 26.4 91.2 29 90.8C42.5 88.8 55 90.8 64 96C73 90.8 85.5 88.8 99 90.8C101.6 91.2 104 89.2 104 86.5V36.5C104 34.2 102.2 32.3 100 32C86 30 73 32 64 38Z"
        fill="#F4F0E8"
      />
      <path d="M64 38V96" stroke="#D5CBB8" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M35 47H53M35 57H53M35 67H49"
        stroke="#B7AD9B"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M75 47H93M75 57H93M75 67H89"
        stroke="#B7AD9B"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M60 35H68V73L64 69L60 73V35Z" fill="#D4A662" />
    </svg>
  );
}
