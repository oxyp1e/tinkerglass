// Boot start through a permanent /vendor init stanza (the O4 Air Unit's tgd build:
// platforms.za530.boot_trigger): arm and disarm only set the armed flag, never a /cache trigger,
// and the stanza's `tgd boot` does nothing unless armed. Arming needs the stanza's file
// (platforms.za530.boot_stanza), which openO4 plants, not tinkerglass.
// Run: pnpm test (or tsx --test device/runtime/tgd/test/tgd-stanza.test.ts)
import "./headless-platform.ts";
import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import firmware from "../../../../contract/firmware.json" with { type: "json" };
import { FAKE_LINK, fakeMem } from "./hostbuild.ts";
import { PLATFORM, CACHE, makeRoot, plantStanza, stage, tgd, read, until, session, exited, triggerPresent, describe, test, type Root } from "./tgd.fixture.ts";

describe("vendor init stanza boot start (za530)", () => {
  const armedFlag = (r: Root) => existsSync(join(r.dir, "data/tinkerglass/state/armed"));
  const noCache = (r: Root) => !existsSync(join(r.dir, CACHE, "UP_INFO_BLK_UP_TEST_SAVED_CMD")) && !existsSync(join(r.dir, CACHE, "upgrade_info"));
  const STANZA = firmware.platforms.za530.boot_stanza;
  function installed(r: Root, stanza = true) {
    fakeMem(r.dir, { [Number(firmware.platforms.za530.selinux_state[0])]: 0x01000100 });
    const c = tgd(r, "commit", stage(r, { link: FAKE_LINK }));
    assert.equal(c.ok, true);
    if (stanza) plantStanza(r, STANZA);
    return c;
  }

  test("the build is the O4's, with the stanza trigger", () => {
    assert.equal(PLATFORM, "za530");
    assert.equal(firmware.platforms.za530.boot_trigger, "vendor_init_stanza");
  });

  test("arm and disarm set only the armed flag; the trigger reads as present", () => {
    const r = makeRoot();
    installed(r);
    assert.equal(tgd(r, "arm").ok, true);
    assert.equal(armedFlag(r), true);
    assert.equal(noCache(r), true, "arm plants nothing in /cache");
    assert.equal(triggerPresent(r), true, "the stanza's file counts as the trigger");
    assert.equal(tgd(r, "disarm").ok, true);
    assert.equal(armedFlag(r), false);
    assert.equal(noCache(r), true);
  });

  test("arming refuses while the stanza is missing; disarm and the kill switch need none", () => {
    const r = makeRoot();
    installed(r, false);
    assert.equal(triggerPresent(r), false, "status reports the missing stanza");
    const a = tgd(r, "arm");
    assert.equal(a.ok, false);
    assert.match(String(a.error), new RegExp(`${STANZA.replace(/[.]/g, "\\.")}.*openO4`));
    assert.equal(armedFlag(r), false);
    assert.equal(tgd(r, "disarm").ok, true);
    assert.equal(tgd(r, "safe", "on").ok, true);
    assert.equal(tgd(r, "safe", "off").ok, true);
    plantStanza(r, STANZA);
    assert.equal(tgd(r, "arm").ok, true, "arms once the stanza is there");
  });

  test("an armed unit whose stanza went missing still disarms and switches the kill switch", () => {
    const r = makeRoot();
    installed(r);
    assert.equal(tgd(r, "arm").ok, true);
    rmSync(join(r.dir, STANZA));
    assert.equal(triggerPresent(r), false);
    assert.equal(tgd(r, "safe", "on").ok, true);
    assert.equal(tgd(r, "safe", "off").ok, true, "safe off while armed plants nothing here");
    assert.equal(tgd(r, "disarm").ok, true);
    assert.equal(armedFlag(r), false);
  });

  test("an install's settle does not arm without the stanza", async () => {
    const r = makeRoot();
    const c = installed(r, false);
    assert.equal(tgd(r, "start", "--detach").ok, true);
    await until(() => / ui 0, healthy, /.test(String((tgd(r, "status").session as { text: unknown }).text)));
    const s = tgd(r, "settle", String(c.dir), String(c.install_id), "arm");
    assert.equal(s.ok, false);
    assert.match(String(s.error), /openO4/);
    assert.equal(armedFlag(r), false);
    assert.equal(tgd(r, "stop").ok, true);
  });

  test("an armed boot runs the session and plants nothing", async () => {
    const r = makeRoot();
    installed(r);
    assert.equal(tgd(r, "arm").ok, true);
    const c = session(r, "boot");
    await until(() => /^\S+ ok/.test(read(r, "data/tinkerglass/state/last_boot")));
    assert.match(read(r, "link.log"), /^start pid=\d+/m);
    assert.equal(noCache(r), true, "a boot plants no /cache trigger");
    assert.equal(tgd(r, "stop").ok, true);
    await exited(c);
  });

  test("a disarmed boot and a kill-switch boot leave the unit stock", async () => {
    const r = makeRoot();
    installed(r);
    await exited(session(r, "boot"));
    assert.equal(read(r, "link.log"), "", "not armed: nothing runs");
    assert.equal(tgd(r, "arm").ok, true);
    assert.equal(tgd(r, "safe", "on").ok, true);
    await exited(session(r, "boot"));
    assert.equal(read(r, "link.log"), "", "kill switch: nothing runs");
    assert.equal(noCache(r), true);
  });
});
