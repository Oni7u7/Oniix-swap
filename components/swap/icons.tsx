import type { ReactNode, SVGProps } from "react";

/**
 * Íconos propios en trazo de 1.5, puntas cuadradas y uniones en ángulo (los del mockup).
 * Decorativos: el nombre accesible lo pone el control que los contiene.
 */
interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  size?: number;
}

function Icon({ size = 16, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const ChevronDown = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 9l6 6 6-6" />
  </Icon>
);

export const Gear = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10.19 5.24 L10.35 2.64 L13.65 2.64 L13.81 5.24 L15.5 5.94 L17.45 4.22 L19.78 6.55 L18.06 8.5 L18.76 10.19 L21.36 10.35 L21.36 13.65 L18.76 13.81 L18.06 15.5 L19.78 17.45 L17.45 19.78 L15.5 18.06 L13.81 18.76 L13.65 21.36 L10.35 21.36 L10.19 18.76 L8.5 18.06 L6.55 19.78 L4.22 17.45 L5.94 15.5 L5.24 13.81 L2.64 13.65 L2.64 10.35 L5.24 10.19 L5.94 8.5 L4.22 6.55 L6.55 4.22 L8.5 5.94 Z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

export const InvertIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" />
  </Icon>
);

export const SwapHorizontal = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
  </Icon>
);

export const Check = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);

export const Minus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12h14" />
  </Icon>
);

export const Close = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const Search = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M16.5 16.5L21 21" />
  </Icon>
);

export const Refresh = (p: IconProps) => (
  <Icon {...p}>
    <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" />
  </Icon>
);

export const ArrowUpRight = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 17L17 7M9 7h8v8" />
  </Icon>
);

export const ArrowDownRight = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 7l10 10M17 9v8H9" />
  </Icon>
);

export const Warning = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 4L20.5 19H3.5z" />
    <path d="M12 10v4M12 16.5v.25" />
  </Icon>
);

export const ErrorOctagon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M15.44 3.69L20.31 8.56L20.31 15.44L15.44 20.31L8.56 20.31L3.69 15.44L3.69 8.56L8.56 3.69Z" />
    <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
  </Icon>
);

/** Spinner de 16 px (arco de acento sobre su pista); con movimiento reducido pasa a un punto. */
export function Spinner() {
  return (
    <>
      <svg className="sw-spinner" width={16} height={16} viewBox="0 0 24 24" fill="none" strokeWidth={2} aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8.25" stroke="var(--accent-track)" />
        <path className="sw-spinner__arc" d="M12 3.75a8.25 8.25 0 0 1 8.25 8.25" stroke="var(--accent)" />
      </svg>
      <span className="sw-spinner-dot" aria-hidden="true" />
    </>
  );
}
