// In-memory party state. Parties don't persist across server restarts in MVP.
// A party is identified by its leader's auth name; membership is a Set.

import { sayTo } from "../armagetron/commands.js";
import { info, ok, warn, err } from "../armagetron/colors.js";
import { PARTY } from "../config.js";
import { active } from "./session.js";

interface Party {
  leader: string;
  members: Set<string>;
}

// Maps any member's auth -> party they belong to (shared object reference).
const memberToParty = new Map<string, Party>();

// Pending invites: invitee -> { leader, expiresAt }
const invites = new Map<string, { leader: string; expiresAt: number }>();

function nowSec(): number {
  return Date.now() / 1000;
}

function partyOf(name: string): Party | undefined {
  return memberToParty.get(name);
}

export function invite(leader: string, invitee: string): void {
  if (!active.has(invitee)) {
    sayTo(leader, err(`${invitee} is not online.`));
    return;
  }
  if (memberToParty.has(invitee)) {
    sayTo(leader, warn(`${invitee} is already in a party.`));
    return;
  }
  let p = partyOf(leader);
  if (!p) {
    p = { leader, members: new Set([leader]) };
    memberToParty.set(leader, p);
  }
  if (p.members.size >= PARTY.MAX_MEMBERS) {
    sayTo(leader, warn(`Party is full (${PARTY.MAX_MEMBERS} members).`));
    return;
  }
  invites.set(invitee, { leader: p.leader, expiresAt: nowSec() + PARTY.INVITE_EXPIRY_SEC });
  sayTo(invitee, info(`${leader} invited you to a party. /party accept within ${PARTY.INVITE_EXPIRY_SEC}s.`));
  sayTo(leader, ok(`Invite sent to ${invitee}.`));
}

export function accept(invitee: string): void {
  const inv = invites.get(invitee);
  if (!inv || inv.expiresAt < nowSec()) {
    sayTo(invitee, err("No active party invite."));
    invites.delete(invitee);
    return;
  }
  invites.delete(invitee);
  const p = memberToParty.get(inv.leader);
  if (!p) {
    sayTo(invitee, err("Party no longer exists."));
    return;
  }
  p.members.add(invitee);
  memberToParty.set(invitee, p);
  for (const m of p.members) sayTo(m, ok(`${invitee} joined the party.`));
}

export function leave(name: string): void {
  const p = partyOf(name);
  if (!p) {
    sayTo(name, warn("You are not in a party."));
    return;
  }
  p.members.delete(name);
  memberToParty.delete(name);
  for (const m of p.members) sayTo(m, info(`${name} left the party.`));
  if (p.members.size <= 1) {
    for (const m of p.members) {
      memberToParty.delete(m);
      sayTo(m, info("Party disbanded."));
    }
  } else if (name === p.leader) {
    const next = p.members.values().next().value;
    if (next) {
      p.leader = next;
      for (const m of p.members) sayTo(m, info(`${next} is now the party leader.`));
    }
  }
}

export function broadcast(sender: string, message: string): void {
  const p = partyOf(sender);
  if (!p) {
    sayTo(sender, warn("You are not in a party. /party invite <name> to start one."));
    return;
  }
  for (const m of p.members) {
    sayTo(m, `${info("[party]")} ${sender}: ${message}`);
  }
}
