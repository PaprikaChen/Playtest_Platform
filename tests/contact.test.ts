import { describe, expect, it } from "vitest";
import { formatPhone, telHref, team } from "@/lib/contact";

describe("contact card", () => {
  it("hides phone and WeChat unless the deploy sets them (they are not in the repo)", () => {
    const [amilia] = team({});
    expect(amilia.phone).toBeUndefined();
    expect(amilia.wechat).toBeUndefined();
    const [withEnv] = team({ CONTACT_PHONE: " 555 010 0199 ", CONTACT_WECHAT: "someone" });
    expect(withEnv.phone).toBe("555 010 0199");
    expect(withEnv.wechat).toBe("someone");
  });

  it("formats US numbers and builds dialable tel: links", () => {
    expect(formatPhone("5550100199")).toBe("(555) 010-0199");
    expect(formatPhone("+1 555 010 0199")).toBe("(555) 010-0199");
    expect(formatPhone("+86 138 0000 0000")).toBe("+86 138 0000 0000");
    expect(telHref("5550100199")).toBe("tel:+15550100199");
    expect(telHref("+86 138 0000 0000")).toBe("tel:+8613800000000");
  });
});
