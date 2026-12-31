import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 34, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M7 34V18C7 10.8203 12.8203 5 20 5C27.1797 5 33 10.8203 33 18V34"
      stroke="currentColor"
      strokeWidth="1.2"
      opacity="0.82"
    />
    <path d="M5 34H35" stroke="currentColor" strokeWidth="1.1" opacity="0.6" />
    <text
      x="20"
      y="24.5"
      textAnchor="middle"
      fill="currentColor"
      style={{
        fontFamily: 'Cormorant Garamond, Georgia, serif',
        fontSize: '14px',
        fontWeight: 500,
        letterSpacing: '0.08em',
      }}
    >
      LZ
    </text>
    <circle cx="20" cy="11" r="1.2" fill="#b49257" />
  </svg>
);
