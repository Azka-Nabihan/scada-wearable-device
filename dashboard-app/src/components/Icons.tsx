import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function UsbIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 17V3m0 0L7.5 5.5M10 3l2.5 2.5" />
      <circle cx="10" cy="17" r="1.5" fill="currentColor" stroke="none" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 13l4-2V8.5M10 11L6 9V7" />
      <rect x="12.75" y="6.25" width="2.5" height="2.5" rx="0.5" fill="currentColor" stroke="none" />
      <circle cx="6" cy="6" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ShieldCheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 2.5l6 2.25v4.75c0 3.9-2.55 7.2-6 8.25-3.45-1.05-6-4.35-6-8.25V4.75L10 2.5z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 10.25l1.75 1.75 3.5-3.75" />
    </svg>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.85 3.6a1.3 1.3 0 012.3 0l6.2 11.1A1.3 1.3 0 0116.2 16.5H3.8a1.3 1.3 0 01-1.15-1.8l6.2-11.1z"
      />
      <path strokeLinecap="round" d="M10 7.75v3.75" />
      <circle cx="10" cy="13.75" r="0.85" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function RadioSignalOffIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path strokeLinecap="round" d="M3.5 3.5l13 13" />
      <path strokeLinecap="round" d="M6.2 6.2A5.5 5.5 0 005 9.8c0 1.6.7 3.1 1.8 4.1M13.8 13.8A5.5 5.5 0 0015 9.8a5.5 5.5 0 00-1.6-3.9" />
      <circle cx="10" cy="10" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SirenMuteIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8h3l4.5-3.5v11L6 12H3V8z" />
      <path strokeLinecap="round" d="M13.5 7.5l4 5m0-5l-4 5" />
    </svg>
  );
}

export function SirenActiveIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8h3l4.5-3.5v11L6 12H3V8z" />
      <path strokeLinecap="round" d="M13.5 7.5a3.5 3.5 0 010 5m2.25-7a6.5 6.5 0 010 9" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 3.5v9m0 0l-3.25-3.25M10 12.5l3.25-3.25" />
      <path strokeLinecap="round" d="M4 15.5h12" />
    </svg>
  );
}

export function PulseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.5 10.5h3l2-5 3 9 2-4h5"
      />
    </svg>
  );
}

export function OxygenDropletIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 3c-2.8 3.6-4.75 6.1-4.75 8.6a4.75 4.75 0 009.5 0C14.75 9.1 12.8 6.6 10 3z"
      />
      <path strokeLinecap="round" d="M8.5 12.25a2.1 2.1 0 002 2" />
    </svg>
  );
}

export function ThermometerIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11.75 11.4V4.75a1.75 1.75 0 10-3.5 0v6.65a3 3 0 103.5 0z"
      />
      <circle cx="10" cy="13.75" r="1.15" fill="currentColor" stroke="none" />
      <path strokeLinecap="round" d="M10 12.6V8.25" />
    </svg>
  );
}

export function UserPlusIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <circle cx="8" cy="6.5" r="2.75" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16a5 5 0 0110 0" />
      <path strokeLinecap="round" d="M15.5 7v5M13 9.5h5" />
    </svg>
  );
}

export function EditPencilIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.8 3.6a1.6 1.6 0 012.26 2.26l-8.4 8.4-3.16.74.74-3.16 8.56-8.24z"
      />
    </svg>
  );
}
