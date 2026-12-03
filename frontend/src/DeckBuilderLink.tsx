// The Account page's "Deck Builder computers" panel — specs 0021 and 0022;
// laid out by spec 0138 (Link a computer in the panel's top, the count beside
// the title).
//
// Link a computer: a one-time code to type into the Proxic Deck Builder,
// which then checks its exports against this Arena's deck rules and sends
// them to the Deck Depot. Below it, the computers already linked, each
// with Remove.

import { useEffect, useState } from "react";
import {
  clockTime,
  listDevices,
  makeDeviceCode,
  removeDevice,
  shortDate,
  type DeviceCode,
  type LinkedDevice,
} from "./devices";
import { numberWord } from "./words";

export function DeckBuilderLink() {
  const [code, setCode] = useState<DeviceCode | null>(null);
  const [devices, setDevices] = useState<LinkedDevice[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = async () => {
    const list = await listDevices();
    if (list === null) {
      setProblem("Your linked computers could not be loaded. Reload the page to try again.");
    } else {
      setDevices(list);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const link = async () => {
    setProblem(null);
    const made = await makeDeviceCode();
    if (made === null) {
      setProblem("A code could not be made just now. Try again.");
      return;
    }
    setCode(made);
  };

  const remove = async (device: LinkedDevice) => {
    setProblem(null);
    if (!(await removeDevice(device.deviceId))) {
      setProblem(`${device.name} could not be removed. Try again.`);
    }
    await refresh();
  };

  return (
    <section className="pa-panel" aria-labelledby="deck-builder-head">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" id="deck-builder-head">
          Deck Builder computers
        </h2>
        {/* Spec 0138: the count where "Linked computers" was its own heading. */}
        <span className="pa-panel-note">
          {devices === null
            ? ""
            : devices.length === 0
              ? "none linked"
              : `${numberWord(devices.length)} linked`}
        </span>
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
                <button
                  type="button"
                  className="pa-btn pa-btn-sm pa-btn-danger"
                  aria-label={`Remove ${device.name}`}
                  onClick={() => void remove(device)}
                >
                  Remove
                </button>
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
