interface PlasterWallIconProps {
  className?: string;
}

export function PlasterWallIcon({ className = 'w-5 h-5' }: PlasterWallIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Brick Wall (Deewar) */}
      <rect
        x="2.5"
        y="3.5"
        width="14"
        height="16.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M2.5 9H16.5M2.5 14.5H16.5M9.5 3.5V9M6 9V14.5M13 9V14.5M9.5 14.5V20"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      {/* Plaster coat highlight */}
      <path
        d="M4 5.5H8V7.5H4V5.5Z"
        fill="currentColor"
        fillOpacity="0.22"
      />
      {/* Steel Trowel / Karandi + Wooden Handle */}
      <path
        d="M12.5 15.2L17.6 10.1L21.5 14L14.2 18.6C13.3 19.1 12.1 18.2 12.4 17.2L12.5 15.2Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M19.2 11.7L21.5 9.4M21.5 9.4L22.2 8.7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
