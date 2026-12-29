# Request limits counted in PostgreSQL

Realizes the limits of [PRD 001 — List ownership without sign-up](../prd/001-list-ownership-without-sign-up.prd.md#limits-on-recovery-emails-and-new-lists), which owns the numbers and what people see. Every action that counts toward a limit is one short-lived row in PostgreSQL, taken before the action and given back if the action fails. The database is already there, survives restarts and is shared by every server instance, so the limits need no new service.

## Decision

- **One row per counted action.** `limit_slots` holds the limit's name, its subject and the time. A limit is reached when the subject has as many rows as allowed in the last hour. The hour slides, so there is no reset moment to wait for or to exploit.
- **Check and take are one locked step.** A PostgreSQL advisory lock on the limit and subject makes parallel requests count one after the other. It lasts for one short transaction and never for the length of an SMTP send.
- **A slot is taken before the email is sent, and given back if the send fails.** Counting afterwards would let parallel requests through while the first is still sending. The sequence cannot be interrupted, so closing the connection mid-send does not win the slot back. If the server dies mid-send the slot stays taken for at most an hour.
- **A new List and its slot are written in the same transaction.** A claim refused for a taken email or username rolls its slot back.
- **Recovery emails are counted by List id, not by address.** An Email backs one List, so the id stands for every spelling of the address without storing it again. This holds because a domain is converted to its ASCII form before an address is stored or looked up, as mail delivery does: otherwise `ｇmail.com` and `gmail.com` would be two Lists, and two limits, for one inbox.
- **IPv4 is counted per address, IPv6 per /64**, because one person usually controls a whole /64. A request with no readable address counts under one shared subject, so it never escapes the limit.
- **The client address is the socket's, unless the peer is a configured proxy.** `TRUSTED_PROXIES` lists the proxies' networks. Only then is `X-Forwarded-For` read, from the right, skipping trusted proxies, so what a client writes in it is ignored.
- **IP addresses are deleted on a timer**, at startup and every 5 minutes, so they are kept for about an hour even with no traffic. Queries that bind one fail without their values, which keeps addresses out of the logs.
- **The daily total has its own table.** `recovery_email_days` holds one row per UTC day with a count and no personal data. The request that passes the threshold marks the day as alerted before emailing the operator, so only one does. If the alert fails, the mark is removed and the next recovery email tries again.

## Considered options

- **Process memory.** Rejected: a restart or a deployment would reset every limit, and each extra instance would multiply them.
- **Redis, or another dedicated store.** Rejected: one more service to run, for a volume PostgreSQL does not notice.
- **One counter per fixed hour.** Rejected: twice the limit fits around the hour's turn, and "try again in an hour" would not be true.
- **Hashing IP addresses.** Rejected: there are few enough IPv4 addresses to reverse a plain hash by trying them all, and it would still be personal data. Deleting them early is the actual protection.
- **Limits at the reverse proxy only.** Rejected: a proxy sees neither the address typed nor whether a request succeeded, and hosting is not chosen.

## Consequences

- Behind a proxy that is not listed in `TRUSTED_PROXIES`, every visitor has the proxy's address and shares one limit: after 20 recovery emails in an hour, nobody can recover. Setting it is part of deploying.
- The browser must call the backend directly, as it does today. Claims or recovery requests relayed by the frontend server would all come from that server's address.
- Someone who controls many addresses, or an IPv6 block larger than a /64, gets that many times the per-network limits. The per-address limit still protects each inbox, and the daily alert reveals the volume.
