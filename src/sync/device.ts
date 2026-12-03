import { DEVICE_KEY } from "../constants.ts";
import { t } from "../strings.ts";

export interface IDevice {
  id: string;
  label: string;
}

const BROWSERS: Array<[string, string]> = [
  ["Firefox/", "Firefox"],
  ["Edg/", "Edge"],
  ["OPR/", "Opera"],
  ["Chrome/", "Chrome"],
  ["Safari/", "Safari"],
];

const SYSTEMS: Array<[RegExp, string]> = [
  [/Windows/, "Windows"],
  [/Android/, "Android"],
  [/iPhone|iPad/, "iOS"],
  [/Mac OS/, "macOS"],
  [/Linux/, "Linux"],
];

function describeDevice(): string {
  const ua = navigator.userAgent;
  const browser = BROWSERS.find(([needle]) => ua.includes(needle))?.[1] ?? t.sync.unknownBrowser;
  const os = SYSTEMS.find(([re]) => re.test(ua))?.[1] ?? t.sync.unknownOs;
  return t.sync.device(browser, os);
}

export function getDevice(): IDevice {
  let id = localStorage.getItem(DEVICE_KEY);
  if (id === null) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return { id, label: describeDevice() };
}
