// Each kind of device's logo and name, for "Where You're Signed In".

const WINDOWS =
  "M2 4.6 10.6 3.4v8.1H2zM11.6 3.25 22 1.8v9.7H11.6zM2 12.5h8.6v8.1L2 19.4zM11.6 12.5H22v9.7l-10.4-1.45z";
const APPLE =
  "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";
const ANDROID =
  "M7.1 6.3 5.6 3.7l.9-.5L8 5.8a9.6 9.6 0 0 1 8 0l1.5-2.6.9.5-1.5 2.6A9 9 0 0 1 21.5 14h-19a9 9 0 0 1 4.6-7.7zM8 11.4a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM2.5 15h19v3.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5z";
const LINUX =
  "M12 1.5c-2.7 0-4 2-4 4.5 0 2.4-.3 3.6-1.5 5.4C5.3 13.2 4.7 15 5 17l-2 2.6c-.4.6 0 1.3.7 1.4l4 .9c.9.2 1.7-.2 2-.9h4.6c.3.7 1.1 1.1 2 .9l4-.9c.7-.1 1.1-.8.7-1.4L19 17c.3-2-.3-3.8-1.5-5.6C16.3 9.6 16 8.4 16 6c0-2.5-1.3-4.5-4-4.5zM10.4 5a.9 1.1 0 1 1 0 2.2.9 1.1 0 0 1 0-2.2zm3.2 0a.9 1.1 0 1 1 0 2.2.9 1.1 0 0 1 0-2.2zM12 7.6l1.9 1L12 10l-1.9-1.4zM12 11c2.3 0 3.7 2.7 3.7 5.3 0 1.5-1.5 2.7-3.7 2.7s-3.7-1.2-3.7-2.7C8.3 13.7 9.7 11 12 11z";
const SCREEN =
  "M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6v2h3v2H7v-2h3v-2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v10h16V5z";

/** The server's kinds (Device.kt). */
const DEVICES = {
  WINDOWS: { name: "Windows", logo: WINDOWS },
  MAC: { name: "Mac", logo: APPLE },
  IPHONE: { name: "iPhone", logo: APPLE },
  IPAD: { name: "iPad", logo: APPLE },
  ANDROID_PHONE: { name: "Android phone", logo: ANDROID },
  ANDROID_TABLET: { name: "Android tablet", logo: ANDROID },
  LINUX: { name: "Linux", logo: LINUX },
};
export type DeviceKind = keyof typeof DEVICES;

/** "Windows · Chrome"; "Unknown device" when the browser didn't say. */
export function deviceName(kind: DeviceKind | null, browser: string | null): string {
  return [kind ? DEVICES[kind].name : "Unknown device", browser].filter(Boolean).join(" · ");
}

export function DeviceLogo({ kind }: { kind: DeviceKind | null }) {
  return (
    <svg className="pa-device-logo" viewBox="0 0 24 24" width={24} height={24}>
      <path fillRule="evenodd" d={kind ? DEVICES[kind].logo : SCREEN} />
    </svg>
  );
}
