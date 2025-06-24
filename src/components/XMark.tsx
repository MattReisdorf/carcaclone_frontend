import React from "react";

interface XMarkProps {
  fill?: string;
  width?: number | string;
  height?: number | string;
  outline?: string | undefined;
  outlineWidth?: number | string;
}

const XMark: React.FC<XMarkProps> = ({
  fill = "black",
  width = 24,
  height = 24,
  outline = "none",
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
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 18 18 6M6 6l12 12"
      />
    </svg>
  );
};

export default XMark;




{/* <svg
  xmlns="http://www.w3.org/2000/svg"
  fill="none"
  viewBox="0 0 24 24"
  stroke-width="1.5"
  stroke="currentColor"
  class="size-6"
>
  <path
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M6 18 18 6M6 6l12 12"
  />
</svg>; */}


