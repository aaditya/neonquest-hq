import { describe, expect, it } from "vitest";
import { parseLine } from "../src/armagetron/ladderlog.js";

describe("ladderlog parser", () => {
  it("parses PLAYER_ENTERED_GRID with auth name and screen name with spaces", () => {
    const ev = parseLine("PLAYER_ENTERED_GRID alice@forums 10.0.0.1 Cool Alice");
    expect(ev).toEqual({
      kind: "PLAYER_ENTERED_GRID",
      name: "alice@forums",
      ip: "10.0.0.1",
      screenName: "Cool Alice",
    });
  });

  it("parses PLAYER_AI_ENTERED (no IP field — bots don't have one)", () => {
    const ev = parseLine("PLAYER_AI_ENTERED gdb GDB the AI");
    expect(ev).toEqual({
      kind: "PLAYER_AI_ENTERED",
      name: "gdb",
      screenName: "GDB the AI",
    });
  });

  it("PLAYER_AI_ENTERED with single-word screen name", () => {
    const ev = parseLine("PLAYER_AI_ENTERED latex Latex");
    expect(ev).toEqual({
      kind: "PLAYER_AI_ENTERED",
      name: "latex",
      screenName: "Latex",
    });
  });

  it("PLAYER_AI_ENTERED missing screen name is UNKNOWN", () => {
    expect(parseLine("PLAYER_AI_ENTERED gdb")).toMatchObject({ kind: "UNKNOWN" });
  });

  it("parses PLAYER_LEFT", () => {
    const ev = parseLine("PLAYER_LEFT bob@forums extra ignored fields");
    expect(ev).toEqual({ kind: "PLAYER_LEFT", name: "bob@forums" });
  });

  it("parses DEATH_FRAG with predator + prey", () => {
    const ev = parseLine("DEATH_FRAG alice@forums bob@forums extra");
    expect(ev).toEqual({ kind: "DEATH_FRAG", prey: "alice@forums", predator: "bob@forums" });
  });

  it("parses DEATH_SUICIDE", () => {
    const ev = parseLine("DEATH_SUICIDE alice@forums");
    expect(ev).toEqual({ kind: "DEATH_SUICIDE", name: "alice@forums" });
  });

  it("parses ROUND_STARTED / ROUND_ENDED", () => {
    expect(parseLine("ROUND_STARTED")).toEqual({ kind: "ROUND_STARTED" });
    expect(parseLine("ROUND_ENDED")).toEqual({ kind: "ROUND_ENDED" });
  });

  it("parses CHAT with multi-word text", () => {
    const ev = parseLine("CHAT alice@forums hello world from chat");
    expect(ev).toEqual({ kind: "CHAT", name: "alice@forums", text: "hello world from chat" });
  });

  it("parses INVALID_COMMAND with arguments appended after access level", () => {
    // Real engine format: INVALID_COMMAND <cmd> <name> <ip> <level> [args...]
    const ev = parseLine("INVALID_COMMAND /party alice@forums 10.0.0.1 16 invite bob");
    expect(ev).toEqual({
      kind: "INVALID_COMMAND",
      text: "/party invite bob",
      name: "alice@forums",
      ip: "10.0.0.1",
      accessLevel: 16,
    });
  });

  it("parses INVALID_COMMAND with a single-word command (no args)", () => {
    const ev = parseLine("INVALID_COMMAND /stats alice@forums 10.0.0.1 16");
    expect(ev).toEqual({
      kind: "INVALID_COMMAND",
      text: "/stats",
      name: "alice@forums",
      ip: "10.0.0.1",
      accessLevel: 16,
    });
  });

  it("parses /drink red and /craft red red as observed in the live probe", () => {
    expect(parseLine("INVALID_COMMAND /drink admin 192.168.65.1 20 red")).toEqual({
      kind: "INVALID_COMMAND",
      text: "/drink red",
      name: "admin",
      ip: "192.168.65.1",
      accessLevel: 20,
    });
    expect(parseLine("INVALID_COMMAND /craft admin 192.168.65.1 20 red red")).toEqual({
      kind: "INVALID_COMMAND",
      text: "/craft red red",
      name: "admin",
      ip: "192.168.65.1",
      accessLevel: 20,
    });
  });

  it("handles UTF-8 names", () => {
    const ev = parseLine("PLAYER_ENTERED_GRID müller@forums 10.0.0.1 Sir Müller");
    expect(ev).toEqual({
      kind: "PLAYER_ENTERED_GRID",
      name: "müller@forums",
      ip: "10.0.0.1",
      screenName: "Sir Müller",
    });
  });

  it("yields UNKNOWN for malformed input", () => {
    expect(parseLine("DEATH_FRAG only_one_name")).toMatchObject({ kind: "UNKNOWN" });
  });

  it("returns null for empty / whitespace-only lines", () => {
    expect(parseLine("")).toBeNull();
    expect(parseLine("   ")).toBeNull();
  });

  it("strips trailing \\r", () => {
    const ev = parseLine("ROUND_STARTED\r");
    expect(ev).toEqual({ kind: "ROUND_STARTED" });
  });
});
