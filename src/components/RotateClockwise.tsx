import React from "react";

interface RotateClockwiseProps {
  fill?: string;
  width?: number | string;
  height?: number | string;
  outline?: string | undefined;
  outlineWidth?: number | string;
}

const RotateClockwise: React.FC<RotateClockwiseProps> = ({
  fill = "none",
  width = 24,
  height = 24,
  outline = "white",
  outlineWidth = 1,
}) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill={fill}
      viewBox="0 0 24 24"
      strokeWidth={outlineWidth}
      stroke={outline}
      height={height}
      width={width}
    >
      <path
        d="M11.5 20.5C6.80558 20.5 3 16.6944 3 12C3 7.30558 6.80558 3.5 11.5 3.5C16.1944 3.5 20 7.30558 20 12C20 13.5433 19.5887 14.9905 18.8698 16.238M22.5 15L18.8698 16.238M17.1747 12.3832L18.5289 16.3542L18.8698 16.238"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export default RotateClockwise;
