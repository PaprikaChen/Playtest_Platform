import { describe, expect, it } from "vitest";
import { inviteTokenFrom, joinRedirect } from "@/lib/invite-link";

const TOKEN = "Lvm520kcryeYGtnCASG2gxW0";

describe("homepage join box: reading an invite from what the player pasted", () => {
  it("takes the token from a full invite link, with or without a host", () => {
    expect(inviteTokenFrom(`http://localhost:3000/t/${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenFrom(`https://playmur.app/t/${TOKEN}/`)).toBe(TOKEN);
    expect(inviteTokenFrom(`playmur.app/t/${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenFrom(`/t/${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenFrom(`https://playmur.app/t/${TOKEN}/survey/ses_1?x=1#top`)).toBe(TOKEN);
  });

  it("accepts a bare token and trims whitespace and line breaks from copy-paste", () => {
    expect(inviteTokenFrom(TOKEN)).toBe(TOKEN);
    expect(inviteTokenFrom(`  ${TOKEN}\n`)).toBe(TOKEN);
    expect(inviteTokenFrom(`\t<https://playmur.app/t/${TOKEN}>`)).toBe(TOKEN);
  });

  it("finds the link inside a copied sentence, ignoring punctuation around it", () => {
    expect(inviteTokenFrom(`Here's the link: https://playmur.app/t/${TOKEN}.`)).toBe(TOKEN);
    expect(inviteTokenFrom(`(https://playmur.app/t/${TOKEN})`)).toBe(TOKEN);
    expect(inviteTokenFrom(`试玩链接：https://playmur.app/t/${TOKEN}。谢谢！`)).toBe(TOKEN);
    expect(inviteTokenFrom(`Hi! Play my game https://playmur.app/t/${TOKEN} and tell me what you think`)).toBe(TOKEN);
    expect(inviteTokenFrom(`"${TOKEN}",`)).toBe(TOKEN);
  });

  it("returns null for anything that isn't an invite", () => {
    for (const bad of ["", "   ", "hello", "https://playmur.app/", "https://playmur.app/t/", "https://playmur.app/projects/p1",
      "游戏邀请", `https://playmur.app/t/${TOKEN.slice(0, 6)}`, "../../etc/passwd", `/t/${TOKEN.slice(0, 10)}%2F..`, "x".repeat(500)]) {
      expect(inviteTokenFrom(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("GET /join (the join box without JavaScript)", () => {
  it("sends a valid invite to the tester page and anything else back to the box with an error", () => {
    expect(joinRedirect(`https://playmur.app/t/${TOKEN}`)).toBe(`/t/${TOKEN}`);
    expect(joinRedirect("nope")).toBe("/?join=invalid#join");
    expect(joinRedirect(null)).toBe("/?join=invalid#join");
  });
});
