// The Account page's "Deck Builder Computers" panel — specs 0021 and 0022;
// laid out by spec 0138 (Link a computer in the panel's top; the count it put
// beside the title went with spec 0140: titles stand alone).
//
// Link a computer: a one-time code to type into the Proxic Deck Builder,
// which then checks its exports against this Arena's deck rules and sends
// them to the Deck Depot. Below it, the computers already linked, each
// with Remove.

import { useRef, useState } from "react";
import { Ask } from "./Ask";
import { LoadFailed, useRead } from "./LoadState";
import {
  clockTime,
  listDevices,
  makeDeviceCode,
  removeDevice,
  shortDate,
  type DeviceCode,
  type LinkedDevice,
} from "./devices";

export function DeckBuilderLink() {
  const [code, setCode] = useState<DeviceCode | null>(null);
  const [devices, setDevices] = useState<LinkedDevice[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const { failed, again: refresh } = useRead(listDevices, setDevices);

  const link = async () => {
    setProblem(null);
    const made = await makeDeviceCode();
    if (made === null) {
      setProblem("A code could not be made just now. Try again.");
      return;
    }
    setCode(made);
  };

  /** Spec 0244 -- the computer being asked about, and its button, which gets the keyboard back. */
  const [asking, setAsking] = useState<string | null>(null);
  const lastAsked = useRef<string | null>(null);
  const asked = useRef<HTMLButtonElement | null>(null);

  const remove = async (device: LinkedDevice) => {
    setProblem(null);
    if (!(await removeDevice(device.deviceId))) {
      setProblem(`${device.name} could not be removed. Try again.`);
      return;
    }
    setDevices((was) => was?.filter((d) => d.deviceId !== device.deviceId) ?? null);
    await refresh();
  };

  return (
    <section className="pa-panel" aria-labelledby="deck-builder-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="deck-builder-head">
          Deck Builder Computers
        </h2>
        <div className="pa-panel-actions">
          <button
            type="button"
            className="pa-btn pa-btn-sm pa-btn-main"
            onClick={() => void link()}
          >
            Link a computer
          </button>
        </div>
      </div>
      <div className="pa-account-body">
        <p className="pa-account-sub pa-device-intro">
          A linked computer sends decks, card pictures and tokens from the Proxic Deck Builder to
          your Deck Depot. It can&apos;t play, join rooms, share or delete decks, or change your
          account.
        </p>
        {code && (
          <div className="pa-device-code" role="status" aria-live="polite">
            <span className="pa-device-code-value" aria-label="Link code">
              {code.code}
            </span>
            <span className="pa-help">
              Type it into the Proxic Arena Export window in the Deck Builder. It works once, until{" "}
              {clockTime(code.expiresAt)}.
            </span>
          </div>
        )}
        {devices === null && failed && (
          <LoadFailed text="Your linked computers could not be loaded." onRetry={refresh} />
        )}
        {devices !== null && devices.length > 0 && (
          <ul className="pa-device-list" aria-label="Linked computers">
            {devices.map((device) => (
              <li className="pa-account-line pa-device-row" key={device.deviceId}>
                <div className="pa-account-line-text">
                  <div className="pa-account-strong">{device.name}</div>
                  <div className="pa-account-sub">
                    Linked {shortDate(device.createdAt)}
                    {device.lastUsedAt
                      ? ` · last used ${shortDate(device.lastUsedAt)}`
                      : " · not used yet"}
                  </div>
                </div>
                {asking === device.deviceId ? (
                  <Ask
                    ask={`Remove ${device.name}?`}
                    why="It can't send decks until you link it again."
                    no="Keep it linked"
                    yes="Remove"
                    back={asked}
                    onNo={() => setAsking(null)}
                    onYes={() => {
                      setAsking(null);
                      void remove(device);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="pa-btn pa-btn-sm pa-btn-danger"
                    aria-label={`Remove ${device.name}`}
                    ref={(button) => {
                      if (button && lastAsked.current === device.deviceId) asked.current = button;
                    }}
                    onClick={() => {
                      lastAsked.current = device.deviceId;
                      setAsking(device.deviceId);
                    }}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {problem && (
          <div role="alert" className="pa-notice pa-notice-bad pa-account-message">
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">{problem}</span>
          </div>
        )}
      </div>
    </section>
  );
}
