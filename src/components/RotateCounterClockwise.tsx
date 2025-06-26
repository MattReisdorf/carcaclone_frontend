import React from "react";

interface RotateCounterClockwiseProps {
  fill?: string;
  width?: number | string;
  height?: number | string;
  outline?: string | undefined;
  outlineWidth?: number | string;
}

const RotateCounterClockwise: React.FC<RotateCounterClockwiseProps> = ({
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
        xmlns="http://www.w3.org/2000/svg"
        d="M12.5 20.5C17.1944 20.5 21 16.6944 21 12C21 7.30558 17.1944 3.5 12.5 3.5C7.80558 3.5 4 7.30558 4 12C4 13.5433 4.41128 14.9905 5.13022 16.238M1.5 15L5.13022 16.238M6.82531 12.3832L5.47107 16.3542L5.13022 16.238"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export default RotateCounterClockwise;
