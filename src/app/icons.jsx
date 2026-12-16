export function Icon({ children, className = "i" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export function IconBack() {
  return (
    <Icon>
      <path {...stroke} d="M15 18l-6-6 6-6" />
    </Icon>
  );
}

export function IconChevron() {
  return (
    <Icon>
      <path {...stroke} d="M9 6l6 6-6 6" />
    </Icon>
  );
}

export function IconCheck() {
  return (
    <Icon>
      <path {...stroke} strokeWidth="2.4" d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function IconLook() {
  return (
    <Icon>
      <circle {...stroke} strokeWidth="2.4" cx="10.5" cy="10.5" r="6" />
      <path {...stroke} strokeWidth="2.4" d="M15 15l5 5" />
    </Icon>
  );
}

export function IconCam() {
  return (
    <Icon>
      <path {...stroke} d="M4 8h3l2-2h6l2 2h3v11H4z" />
      <circle {...stroke} cx="12" cy="13" r="3.2" />
    </Icon>
  );
}

export function IconUpload() {
  return (
    <Icon>
      <path {...stroke} d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v5h14v-5" />
    </Icon>
  );
}

export function IconTrash() {
  return (
    <Icon>
      <path {...stroke} d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 11v5M13.5 11v5" />
    </Icon>
  );
}

export function IconMic() {
  return (
    <Icon>
      <rect {...stroke} x="9" y="3" width="6" height="11" rx="3" />
      <path {...stroke} d="M6 11a6 6 0 0 0 12 0M12 17v4M8 21h8" />
    </Icon>
  );
}

export function IconTarget() {
  return (
    <Icon>
      <circle {...stroke} cx="12" cy="12" r="7" />
      <circle {...stroke} cx="12" cy="12" r="2" />
      <path {...stroke} d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </Icon>
  );
}

export function SignalIcon() {
  return (
    <svg viewBox="0 0 18 12" aria-hidden="true">
      <rect x="0" y="8" width="3" height="4" rx="1" />
      <rect x="5" y="5" width="3" height="7" rx="1" />
      <rect x="10" y="2.5" width="3" height="9.5" rx="1" />
      <rect x="15" y="0" width="3" height="12" rx="1" />
    </svg>
  );
}

export function BatteryIcon() {
  return (
    <svg viewBox="0 0 27 12" aria-hidden="true">
      <rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity="0.4" />
      <rect x="2" y="2" width="17" height="8" rx="2" />
      <rect x="24" y="4" width="2" height="4" rx="1" />
    </svg>
  );
}
