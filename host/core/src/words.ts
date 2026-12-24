// How hosts name the connected device in a sentence: an air unit (contract headless) is not goggles.
import type { FirmwareInfo } from "./contract.ts";

/** The words for the device: `the` ("the goggles"), the verbs that agree with it (`are`, `were`)
 *  and the object `them`. Without the platform's facts, the Goggles' words. */
export function deviceWords(fw?: Pick<FirmwareInfo, "headless"> | null) {
  return fw?.headless
    ? { the: "the unit", are: "is", were: "was", them: "it" }
    : { the: "the goggles", are: "are", were: "were", them: "them" };
}

/** What `tg reboot`, `tg shutdown` and the app's power buttons say once the session took the request. */
export function powerText(fw: Pick<FirmwareInfo, "headless"> | null | undefined, off: boolean): string {
  const w = deviceWords(fw);
  return `${w.the} ${w.are} ${off ? "switching off" : "rebooting"}`;
}
